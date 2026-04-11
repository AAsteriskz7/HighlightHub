"""
HighlightHub — Broadcast-Grade Video Processing Pipeline
=========================================================
Converts landscape (16:9) sports highlights to portrait (9:16) with
intelligent ball + action tracking, Kalman-filtered smoothing, and
look-ahead camera bias.

Key improvements over the baseline:
  1. High-res inference (imgsz=1280) for small-ball detection
  2. Custom ByteTrack config with extended track_buffer for occlusions
  3. 1D Kalman Filter to predict ball position during occlusions
  4. Directional "look-ahead" bias so the camera anticipates the play
  5. Sport-aware tuning (basketball is faster/snappier than football)
"""

import cv2
import numpy as np
import os
import shutil
import subprocess
import uuid
import time
import logging
from ultralytics import YOLO
from scipy.ndimage import gaussian_filter1d

logger = logging.getLogger("uvicorn.error")


def _find_ffmpeg() -> str:
    """Locate the FFmpeg binary: system PATH first, then imageio-ffmpeg bundle."""
    sys_ffmpeg = shutil.which("ffmpeg")
    if sys_ffmpeg:
        return sys_ffmpeg
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        pass
    raise RuntimeError(
        "FFmpeg not found. Install it via your system package manager or "
        "`pip install imageio-ffmpeg`."
    )


FFMPEG_BIN = _find_ffmpeg()
logger.info(f"Using FFmpeg: {FFMPEG_BIN}")

# ─── Model ────────────────────────────────────────────────────────────────────
MODEL = YOLO("yolov8m.pt")
TRACKER_CONFIG = os.path.join(os.path.dirname(__file__), "custom_bytetrack.yaml")

# COCO class IDs
CLASS_PERSON = 0
CLASS_SPORTS_BALL = 32
DETECTION_CLASSES = [CLASS_PERSON, CLASS_SPORTS_BALL]

# ─── Sport-Aware Tuning ──────────────────────────────────────────────────────
# Basketball: fast cuts, tight courts, need snappy camera
# Football:   wide fields, slower sweeping motion
SPORT_PROFILES = {
    "basketball": {
        "gaussian_sigma": 15,       # Snappier camera (~0.5s lookahead at 30fps)
        "dead_zone_pct": 0.05,      # Smaller dead zone — follow every move
        "max_velocity_pct": 0.05,   # Allow faster camera panning
        "cluster_radius_pct": 0.25, # Tighter clustering for a smaller court
        "look_ahead_factor": 0.18,  # Strong anticipation — lead the play
        "ball_conf_thresh": 0.12,   # Very low confidence to catch the ball
    },
    "football": {
        "gaussian_sigma": 25,       # Smoother camera (~1.7s lookahead)
        "dead_zone_pct": 0.08,      # Larger dead zone for stability
        "max_velocity_pct": 0.03,   # Slower panning across the field
        "cluster_radius_pct": 0.20, # Standard cluster radius
        "look_ahead_factor": 0.12,  # Moderate anticipation
        "ball_conf_thresh": 0.15,   # Standard confidence
    },
}

# ─── Output Quality ──────────────────────────────────────────────────────────
OUTPUT_WIDTH = 1080
OUTPUT_HEIGHT = 1920
OUTPUT_BITRATE = "8M"

# ─── Kalman Filter Constants ─────────────────────────────────────────────────
KALMAN_MAX_COAST_FRAMES = 30  # Max frames to predict without a measurement
KALMAN_PROCESS_NOISE = 50.0   # Higher = trust measurements more, less smooth
KALMAN_MEASUREMENT_NOISE = 25.0  # Higher = trust predictions more, smoother


# ═══════════════════════════════════════════════════════════════════════════════
# Kalman Filter for 1D Ball Tracking
# ═══════════════════════════════════════════════════════════════════════════════
class BallKalmanFilter:
    """
    A 1D Kalman filter that tracks the ball's X position and velocity.
    When the ball is detected, we call `update(x)` to correct the estimate.
    When it's lost, we call `predict()` to coast on momentum.
    """

    def __init__(self):
        # State vector: [position, velocity]
        self.kf = cv2.KalmanFilter(2, 1)

        # State transition: x_new = x + v*dt (dt=1 frame)
        self.kf.transitionMatrix = np.array(
            [[1.0, 1.0],
             [0.0, 1.0]], dtype=np.float32
        )

        # We only measure position, not velocity
        self.kf.measurementMatrix = np.array(
            [[1.0, 0.0]], dtype=np.float32
        )

        # Process noise — how much we expect the ball to change trajectory
        self.kf.processNoiseCov = np.eye(2, dtype=np.float32) * KALMAN_PROCESS_NOISE

        # Measurement noise — how noisy we expect YOLO detections to be
        self.kf.measurementNoiseCov = np.array(
            [[KALMAN_MEASUREMENT_NOISE]], dtype=np.float32
        )

        # Initial covariance
        self.kf.errorCovPost = np.eye(2, dtype=np.float32) * 100.0

        self.initialized = False
        self.frames_since_update = 0
        self.last_velocity = 0.0

    def init_state(self, x: float):
        """Initialize the filter with the first detection."""
        self.kf.statePost = np.array([[x], [0.0]], dtype=np.float32)
        self.initialized = True
        self.frames_since_update = 0

    def predict(self) -> float:
        """Predict next position. Call every frame."""
        if not self.initialized:
            return 0.0
        prediction = self.kf.predict()
        self.frames_since_update += 1
        self.last_velocity = float(prediction[1][0])
        return float(prediction[0][0])

    def update(self, x: float) -> float:
        """Correct the prediction with a real detection."""
        if not self.initialized:
            self.init_state(x)
            return x
        measurement = np.array([[x]], dtype=np.float32)
        corrected = self.kf.correct(measurement)
        self.frames_since_update = 0
        self.last_velocity = float(corrected[1][0])
        return float(corrected[0][0])

    @property
    def is_coasting(self) -> bool:
        """True if we're predicting without recent measurements."""
        return self.frames_since_update > 0

    @property
    def coast_expired(self) -> bool:
        """True if we've been coasting too long to trust the prediction."""
        return self.frames_since_update > KALMAN_MAX_COAST_FRAMES

    @property
    def velocity(self) -> float:
        """Current estimated velocity (px/frame)."""
        return self.last_velocity


# ═══════════════════════════════════════════════════════════════════════════════
# Helper Functions
# ═══════════════════════════════════════════════════════════════════════════════
def detect_sport(input_path: str) -> str:
    """Auto-detect sport from filename. Default to basketball."""
    name = os.path.basename(input_path).lower()
    if "football" in name:
        return "football"
    return "basketball"


def apply_smoothing(data, sigma):
    """Apply Gaussian smoothing to a sequence of crop centers."""
    if not data:
        return []
    smoothed = gaussian_filter1d(data, sigma=sigma)
    return [int(x) for x in smoothed]


def sharpen_frame(frame):
    """Apply a subtle unsharp mask to restore crispness lost from cropping."""
    blurred = cv2.GaussianBlur(frame, (0, 0), sigmaX=3)
    return cv2.addWeighted(frame, 1.4, blurred, -0.4, 0)


def find_action_cluster(player_xs, frame_width, cluster_radius_pct):
    """
    Find the center of the densest cluster of players.
    This keeps the camera on the action, not on bench players or refs.
    """
    if not player_xs:
        return None
    if len(player_xs) <= 2:
        return int(np.mean(player_xs))

    radius = int(frame_width * cluster_radius_pct)
    best_center = None
    best_count = 0

    for px in player_xs:
        count = sum(1 for other in player_xs if abs(other - px) <= radius)
        if count > best_count:
            best_count = count
            cluster = [other for other in player_xs if abs(other - px) <= radius]
            best_center = int(np.mean(cluster))

    return best_center


# ═══════════════════════════════════════════════════════════════════════════════
# Main Pipeline
# ═══════════════════════════════════════════════════════════════════════════════
def process_video(input_path, output_path, progress_callback=None, user_keyframes=None):
    """
    Full processing pipeline:
      Pass 1 — YOLO detection + ByteTrack + Kalman filtering (per-frame)
              OR linear interpolation from user-provided keyframes (manual override)
      Pass 2 — Look-ahead bias + velocity capping + Gaussian smoothing
      Pass 3 — Crop, resize, sharpen, merge audio
    """
    sport = detect_sport(input_path)
    profile = SPORT_PROFILES[sport]
    logger.info(f"Detected sport: {sport} | Profile: {profile}")

    if progress_callback:
        progress_callback(0, "processing")

    # ── Video metadata ────────────────────────────────────────────────────
    cap = cv2.VideoCapture(input_path)
    if not cap.isOpened():
        raise Exception(f"Failed to open video: {input_path}")

    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS)
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    cap.release()

    if fps <= 0:
        fps = 30.0
    if total_frames <= 0:
        raise Exception("Could not determine frame count")

    target_crop_width = int(height * (9 / 16))
    target_crop_width = min(target_crop_width, width)  # Can't crop wider than src

    logger.info(
        f"Video: {width}x{height} @ {fps:.1f}fps, {total_frames} frames | "
        f"Crop width: {target_crop_width}px"
    )

    # ── Tuning values from profile ────────────────────────────────────────
    dead_zone = int(width * profile["dead_zone_pct"])
    max_velocity = int(width * profile["max_velocity_pct"])
    look_ahead_factor = profile["look_ahead_factor"]
    ball_conf_thresh = profile["ball_conf_thresh"]
    cluster_radius_pct = profile["cluster_radius_pct"]

    # ══════════════════════════════════════════════════════════════════════
    # PASS 1 (MANUAL OVERRIDE): Interpolate from user keyframes
    # ══════════════════════════════════════════════════════════════════════
    if user_keyframes and len(user_keyframes) >= 1:
        logger.info(f"Pass 1 (manual override): Interpolating from {len(user_keyframes)} user keyframe(s)...")
        if progress_callback:
            progress_callback(5, "applying keyframes")

        # Sort keyframes by time so np.interp works correctly
        sorted_kf = sorted(user_keyframes, key=lambda k: k["time"])

        # Convert timestamps → frame indices and extract x coordinates
        kf_frames = np.array([kf["time"] * fps for kf in sorted_kf], dtype=float)
        kf_xs = np.array([kf["x"] for kf in sorted_kf], dtype=float)

        all_frame_indices = np.arange(total_frames, dtype=float)

        # Clamp extrapolation: hold the first/last keyframe value outside the range
        frame_targets_raw = np.interp(all_frame_indices, kf_frames, kf_xs)

        half_crop = target_crop_width // 2
        frame_targets = [
            int(max(half_crop, min(float(x), width - half_crop)))
            for x in frame_targets_raw
        ]

        if progress_callback:
            progress_callback(40, "smoothing")

        logger.info(f"Pass 1 (manual override) complete: {len(frame_targets)} frame targets generated.")

    else:
        # ══════════════════════════════════════════════════════════════════════
        # PASS 1: YOLO Detection + ByteTrack + Kalman Filter
        # ══════════════════════════════════════════════════════════════════════
        logger.info("Pass 1: Running YOLO detection with ByteTrack at imgsz=1280...")

        ball_kalman = BallKalmanFilter()

        # Run YOLO with high-res inference and custom tracker
        # vid_stride=1 processes EVERY frame for maximum tracking accuracy
        results = MODEL.track(
            source=input_path,
            stream=True,
            persist=True,
            verbose=False,
            classes=DETECTION_CLASSES,
            imgsz=1280,
            conf=0.1,            # Low global conf — let ByteTrack filter
            tracker=TRACKER_CONFIG,
            vid_stride=1,         # Process EVERY frame — no skipping
        )

        # Per-frame tracking data
        frame_targets = []  # One target X per frame
        ball_detected_count = 0
        total_processed = 0

        # Immediately show the bar has started (YOLO can take 30+ seconds to
        # reach frame 30, so without this the bar looks frozen at 0%)
        if progress_callback:
            progress_callback(2, "tracking")

        for frame_idx, r in enumerate(results):
            # ── Extract detections ───────────────────────────────────────
            ball_detections = []
            player_xs_list = []

            for box in r.boxes:
                cls_id = int(box.cls[0])
                conf_val = float(box.conf[0])
                cx = float(box.xywh[0][0])

                if cls_id == CLASS_SPORTS_BALL and conf_val >= ball_conf_thresh:
                    ball_detections.append((cx, conf_val))
                elif cls_id == CLASS_PERSON:
                    player_xs_list.append(int(cx))

            # ── Ball tracking with Kalman filter ─────────────────────────
            if ball_detections:
                # If multiple ball detections, pick the highest confidence one
                best_ball_x = max(ball_detections, key=lambda d: d[1])[0]
                ball_kalman.predict()  # Advance state
                kalman_x = ball_kalman.update(best_ball_x)
                target = int(kalman_x)
                ball_detected_count += 1
            elif ball_kalman.initialized and not ball_kalman.coast_expired:
                # Ball lost but Kalman filter still has momentum — coast
                kalman_x = ball_kalman.predict()
                target = int(kalman_x)
            else:
                # Ball lost for too long — fall back to player cluster
                if ball_kalman.initialized:
                    ball_kalman.predict()  # Keep filter state advancing
                cluster = find_action_cluster(player_xs_list, width, cluster_radius_pct)
                target = cluster if cluster is not None else width // 2

            # ── Look-ahead bias ──────────────────────────────────────────
            # Shift the crop center in the direction of ball travel
            if ball_kalman.initialized and not ball_kalman.coast_expired:
                velocity = ball_kalman.velocity
                bias = int(velocity * look_ahead_factor * fps * 0.1)
                # Clamp bias to prevent crazy overshoots
                max_bias = int(width * 0.12)
                bias = max(-max_bias, min(max_bias, bias))
                target += bias

            # Clamp target to valid range
            half_crop = target_crop_width // 2
            target = max(half_crop, min(target, width - half_crop))

            frame_targets.append(target)
            total_processed += 1

            # Report progress (Pass 1 is ~40% of total; starts at 2% so bar moves immediately)
            if progress_callback and frame_idx % 10 == 0:
                prog = 2 + (frame_idx / total_frames) * 38
                progress_callback(min(prog, 39.9), "tracking")

        ball_pct = (ball_detected_count / max(total_processed, 1)) * 100
        logger.info(
            f"Pass 1 complete: {total_processed} frames processed, "
            f"ball detected in {ball_detected_count} ({ball_pct:.1f}%)"
        )

    # ══════════════════════════════════════════════════════════════════════
    # PASS 2: Velocity Capping + Gaussian Smoothing
    # ══════════════════════════════════════════════════════════════════════
    if progress_callback:
        progress_callback(40, "smoothing")

    logger.info("Pass 2: Applying velocity cap and Gaussian smoothing...")

    # Apply velocity cap to prevent impossible camera jumps
    smoothed_targets = []
    current = frame_targets[0] if frame_targets else width // 2

    for raw_target in frame_targets:
        delta = raw_target - current
        if abs(delta) < dead_zone:
            smoothed_targets.append(current)
            continue
        if abs(delta) > max_velocity:
            delta = max_velocity if delta > 0 else -max_velocity
        current += delta
        smoothed_targets.append(current)

    # Final Gaussian smoothing for silky-smooth output
    final_centers = apply_smoothing(smoothed_targets, sigma=profile["gaussian_sigma"])

    if not final_centers:
        raise Exception("No frame targets were generated during tracking.")

    # ══════════════════════════════════════════════════════════════════════
    # PASS 3: Render Cropped Frames + Audio Merge
    # ══════════════════════════════════════════════════════════════════════
    if progress_callback:
        progress_callback(45, "rendering")

    logger.info("Pass 3: Rendering cropped portrait video...")

    temp_vid = os.path.join("videos", f"tmp_{uuid.uuid4().hex}.mp4")
    out = cv2.VideoWriter(
        temp_vid,
        cv2.VideoWriter_fourcc(*"mp4v"),
        fps,
        (OUTPUT_WIDTH, OUTPUT_HEIGHT),
    )

    if not out.isOpened():
        logger.error(f"Failed to open VideoWriter for {temp_vid}")
        raise RuntimeError("Could not initialize video writer. Check permissions and disk space.")

    cap = cv2.VideoCapture(input_path)
    frames_written = 0

    for idx in range(len(final_centers)):
        ret, frame = cap.read()
        if not ret or frame is None:
            break
        try:
            fh, fw = frame.shape[:2]
            tw = min(target_crop_width, fw)
            sx = final_centers[idx]
            left = max(0, min(sx - tw // 2, fw - tw))
            cropped = frame[:, left : left + tw]
            cropped = cv2.resize(
                cropped,
                (OUTPUT_WIDTH, OUTPUT_HEIGHT),
                interpolation=cv2.INTER_LANCZOS4,
            )
            cropped = sharpen_frame(cropped)
            out.write(cropped)
            frames_written += 1

            # Report progress (Pass 3 is ~50% of total)
            if progress_callback and idx % 15 == 0:
                prog = 45 + (idx / len(final_centers)) * 50
                progress_callback(min(prog, 94.9), "rendering")
        except Exception as e:
            logger.warning(f"Frame {idx} render error: {e}")
            continue

    cap.release()
    out.release()

    if frames_written == 0:
        if os.path.exists(temp_vid):
            os.remove(temp_vid)
        raise Exception("No frames were written during cropping.")

    logger.info(f"Rendered {frames_written} frames to temp file.")

    # ── Merge audio via FFmpeg (-c:v libx264 = re-encode for browser compatibility) ──
    if progress_callback:
        progress_callback(95, "merging audio")

    try:
        cmd = [
            FFMPEG_BIN, "-y",
            "-i", temp_vid,       # Input 1: silent cropped video
            "-i", input_path,     # Input 2: original (for audio)
            "-c:v", "libx264",    # RE-ENCODE to H.264 for browser compatibility
            "-pix_fmt", "yuv420p", # Essential for Safari/Quicktime/Web compatibility
            "-profile:v", "main",
            "-level", "4.0",
            "-crf", "18",         # High quality
            "-preset", "veryfast",
            "-c:a", "aac",
            "-map", "0:v:0",      # Video from input 1
            "-map", "1:a:0?",     # Audio from input 2 (? = optional)
            "-shortest",
            "-movflags", "+faststart",
            output_path,
        ]
        logger.info(f"FFmpeg merge: {' '.join(cmd)}")
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=120,
        )
        if result.returncode != 0:
            logger.error(f"FFmpeg stderr: {result.stderr}")
            raise RuntimeError(f"FFmpeg exited with code {result.returncode}")
    finally:
        time.sleep(0.3)
        if os.path.exists(temp_vid):
            os.remove(temp_vid)

    logger.info(f"Pipeline complete: {output_path}")
