import cv2, numpy as np, os, uuid, time
from ultralytics import YOLO
from moviepy import VideoFileClip
from scipy.ndimage import gaussian_filter1d

MODEL = YOLO('yolov8m.pt')
DETECTION_CLASSES = [0, 32]
FRAME_SKIP = 5

# --- Tuning constants ---
GAUSSIAN_SIGMA = 25        # Higher = smoother camera (25 ≈ ~1.7 seconds of lookahead at 30fps)
DEAD_ZONE_PCT = 0.08       # Ignore movement smaller than 8% of frame width
MAX_VELOCITY_PCT = 0.03    # Camera can move at most 3% of frame width per detection
CLUSTER_RADIUS_PCT = 0.20  # Players within 20% of frame width are considered one group

# --- Output quality ---
OUTPUT_WIDTH = 1080        # Standard 9:16 portrait width (TikTok/Reels/Shorts)
OUTPUT_HEIGHT = 1920       # Standard 9:16 portrait height
OUTPUT_BITRATE = "8M"      # High quality encoding bitrate

def apply_smoothing(data):
    if not data: return []
    smoothed = gaussian_filter1d(data, sigma=GAUSSIAN_SIGMA)
    return [int(x) for x in smoothed]

def sharpen_frame(frame):
    """Apply a subtle unsharp mask to restore crispness lost from cropping."""
    blurred = cv2.GaussianBlur(frame, (0, 0), sigmaX=3)
    return cv2.addWeighted(frame, 1.4, blurred, -0.4, 0)

def find_action_cluster(player_xs, frame_width):
    """Find the center of the densest cluster of players instead of averaging everyone.
    This keeps the camera on the scrimmage/play, not on random sideline players."""
    if not player_xs:
        return None
    if len(player_xs) <= 2:
        return int(np.mean(player_xs))

    radius = int(frame_width * CLUSTER_RADIUS_PCT)
    best_center = None
    best_count = 0

    for px in player_xs:
        # Count how many players are within 'radius' of this player
        count = sum(1 for other in player_xs if abs(other - px) <= radius)
        if count > best_count:
            best_count = count
            # Center on the mean of this cluster, not just the anchor player
            cluster = [other for other in player_xs if abs(other - px) <= radius]
            best_center = int(np.mean(cluster))

    return best_center

def process_video(input_path, output_path, progress_callback=None):
    if progress_callback: progress_callback(0, "processing")
    cap = cv2.VideoCapture(input_path)
    width, height = int(cap.get(3)), int(cap.get(4))
    fps, total_frames = cap.get(5), int(cap.get(7))
    target_width, target_height = int(height * (9/16)), height

    dead_zone = int(width * DEAD_ZONE_PCT)
    max_velocity = int(width * MAX_VELOCITY_PCT)

    # --- First pass: YOLO tracking ---
    results = MODEL.track(source=input_path, stream=True, persist=True, verbose=False, classes=DETECTION_CLASSES, vid_stride=FRAME_SKIP)
    detected_centers = {}
    for i, r in enumerate(results):
        ball_x, players = None, []
        for box in r.boxes:
            if int(box.cls[0]) == 32:
                ball_x = int(box.xywh[0][0])
            else:
                players.append(int(box.xywh[0][0]))

        # Priority: ball > densest player cluster > frame center
        if ball_x is not None:
            target = ball_x
        else:
            cluster_center = find_action_cluster(players, width)
            target = cluster_center if cluster_center is not None else width // 2

        detected_centers[i * FRAME_SKIP] = target
        
        # Report progress: Tracking is ~40% of the total time
        if progress_callback:
            prog = (i * FRAME_SKIP / total_frames) * 40
            progress_callback(prog, "processing")

    cap.release()

    # --- Interpolate + dead zone + velocity cap ---
    crop_centers = []
    sorted_keys = sorted(detected_centers.keys())
    if not sorted_keys:
        # Fallback if no detections
        crop_centers = [width // 2] * total_frames
    else:
        current = detected_centers.get(sorted_keys[0], width // 2)
        for i in range(total_frames):
            if i in detected_centers:
                raw_target = detected_centers[i]
            else:
                pk = max((k for k in sorted_keys if k <= i), default=None)
                nk = min((k for k in sorted_keys if k > i), default=None)
                if pk is not None and nk is not None:
                    raw_target = int(detected_centers[pk] + (i - pk) / (nk - pk) * (detected_centers[nk] - detected_centers[pk]))
                else:
                    raw_target = current

            if abs(raw_target - current) < dead_zone:
                crop_centers.append(current)
                continue

            delta = raw_target - current
            if abs(delta) > max_velocity:
                delta = max_velocity if delta > 0 else -max_velocity
            current += delta
            crop_centers.append(current)

    smoothed = apply_smoothing(crop_centers)

    if progress_callback: progress_callback(45, "rendering")
    temp_vid = os.path.join("videos", f"tmp_{uuid.uuid4().hex}.mp4")
    out = cv2.VideoWriter(temp_vid, cv2.VideoWriter_fourcc(*'mp4v'), fps, (OUTPUT_WIDTH, OUTPUT_HEIGHT))
    
    cap = cv2.VideoCapture(input_path)
    frames_written = 0
    for idx, sx in enumerate(smoothed):
        ret, frame = cap.read()
        if not ret or frame is None:
            break
        try:
            fh, fw = frame.shape[:2]
            tw = min(target_width, fw)
            l = max(0, min(sx - tw // 2, fw - tw))
            cropped = frame[:, l:l + tw]
            cropped = cv2.resize(cropped, (OUTPUT_WIDTH, OUTPUT_HEIGHT), interpolation=cv2.INTER_LANCZOS4)
            cropped = sharpen_frame(cropped)
            out.write(cropped)
            frames_written += 1
            
            # Report progress: Rendering is ~50% of the total time
            if progress_callback and idx % 10 == 0:
                prog = 45 + (idx / total_frames) * 50
                progress_callback(prog, "rendering")
        except Exception:
            continue
    cap.release()
    out.release()

    if frames_written == 0:
        if os.path.exists(temp_vid): os.remove(temp_vid)
        raise Exception("No frames were written during cropping.")

    # Merge audio
    orig, crop_clip, final = None, None, None
    try:
        orig = VideoFileClip(input_path)
        crop_clip = VideoFileClip(temp_vid)
        final = crop_clip.with_audio(orig.audio) if orig.audio else crop_clip
        final.write_videofile(output_path, codec="libx264", audio_codec="aac", bitrate=OUTPUT_BITRATE, logger=None)
    finally:
        for c in [final, crop_clip, orig]:
            try:
                if c: c.close()
            except Exception:
                pass
        time.sleep(0.5)
        if os.path.exists(temp_vid):
            os.remove(temp_vid)
