import cv2, numpy as np, os, uuid, time
from ultralytics import YOLO
from moviepy import VideoFileClip
from scipy.ndimage import gaussian_filter1d

MODEL = YOLO('yolov8m.pt')
DETECTION_CLASSES = [0, 32]
FRAME_SKIP = 5

def apply_smoothing(data):
    if not data: return []
    # Gaussian filter gives incredibly smooth, professional camera movements (look-ahead)
    # sigma=15 means it smooths over roughly +/- 30 frames (about 1 second of action)
    smoothed = gaussian_filter1d(data, sigma=15)
    return [int(x) for x in smoothed]

def process_video(input_path, output_path):
    cap = cv2.VideoCapture(input_path)
    width, height = int(cap.get(3)), int(cap.get(4))
    fps, total_frames = cap.get(5), int(cap.get(7))
    target_width, target_height = int(height * (9/16)), height
    
    results = MODEL.track(source=input_path, stream=True, persist=True, verbose=True, classes=DETECTION_CLASSES, vid_stride=FRAME_SKIP)
    detected_centers = {}
    for i, r in enumerate(results):
        ball_x, players = None, []
        for box in r.boxes:
            if int(box.cls[0]) == 32: ball_x = int(box.xywh[0][0])
            else: players.append(int(box.xywh[0][0]))
        target = ball_x if ball_x else (sum(players)//len(players) if players else width//2)
        detected_centers[i * FRAME_SKIP] = target
    cap.release()

    crop_centers = []
    sorted_keys = sorted(detected_centers.keys())
    last = detected_centers.get(sorted_keys[0], width//2)
    for i in range(total_frames):
        if i in detected_centers: last = detected_centers[i]
        else:
            pk = max((k for k in sorted_keys if k <= i), default=None)
            nk = min((k for k in sorted_keys if k > i), default=None)
            if pk is not None and nk is not None:
                last = int(detected_centers[pk] + (i - pk) / (nk - pk) * (detected_centers[nk] - detected_centers[pk]))
        crop_centers.append(last)
    smoothed = apply_smoothing(crop_centers)

    temp_vid = os.path.join("videos", f"tmp_{uuid.uuid4().hex}.mp4")
    out = cv2.VideoWriter(temp_vid, cv2.VideoWriter_fourcc(*'mp4v'), fps, (target_width, target_height))
    if not out.isOpened():
        raise Exception(f"VideoWriter failed to open for {temp_vid}")

    cap = cv2.VideoCapture(input_path)
    frames_written = 0
    for idx, sx in enumerate(smoothed):
        ret, frame = cap.read()
        if not ret or frame is None:
            break
        try:
            fh, fw = frame.shape[:2]
            # Clamp target_width to actual frame width (handles weird edge frames)
            tw = min(target_width, fw)
            l = max(0, min(sx - tw // 2, fw - tw))
            cropped = frame[:, l:l + tw]
            # Force-resize to exact target dims so VideoWriter never gets a surprise
            if cropped.shape[1] != target_width or cropped.shape[0] != target_height:
                cropped = cv2.resize(cropped, (target_width, target_height))
            out.write(cropped)
            frames_written += 1
        except Exception:
            # Skip any single bad frame rather than crashing the whole job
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
        final.write_videofile(output_path, codec="libx264", audio_codec="aac", logger=None)
    finally:
        for c in [final, crop_clip, orig]:
            try:
                if c: c.close()
            except Exception:
                pass
        time.sleep(0.5)
        if os.path.exists(temp_vid):
            os.remove(temp_vid)
