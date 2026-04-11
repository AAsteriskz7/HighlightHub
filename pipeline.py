import cv2, numpy as np, os, uuid, time
from ultralytics import YOLO
from moviepy import VideoFileClip

MODEL = YOLO('yolov8m.pt')
DETECTION_CLASSES = [0, 32]
FRAME_SKIP = 5

def apply_kalman_filter(data):
    if not data: return []
    smoothed, x_est, p_est, q, r = [], data[0], 1.0, 0.05, 0.5
    for z in data:
        p_pred = p_est + q
        k = p_pred / (p_pred + r)
        x_est = x_est + k * (z - x_est)
        p_est = (1 - k) * p_pred
        smoothed.append(int(x_est))
    return smoothed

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
    smoothed = apply_kalman_filter(crop_centers)

    temp_vid = os.path.join("videos", f"tmp_{uuid.uuid4().hex}.mp4")
    out = cv2.VideoWriter(temp_vid, cv2.VideoWriter_fourcc(*'mp4v'), fps, (target_width, target_height))
    cap = cv2.VideoCapture(input_path)
    for idx, sx in enumerate(smoothed):
        ret, frame = cap.read()
        if not ret: break
        l = max(0, min(sx - target_width//2, frame.shape[1] - target_width))
        cropped = frame[:, l:l+target_width]
        if cropped.shape[1] != target_width: cropped = cv2.resize(cropped, (target_width, target_height))
        out.write(cropped)
    cap.release(); out.release()

    orig = VideoFileClip(input_path); crop = VideoFileClip(temp_vid)
    final = crop.with_audio(orig.audio) if orig.audio else crop
    final.write_videofile(output_path, codec="libx264", audio_codec="aac", logger=None)
    final.close(); crop.close(); orig.close()
    time.sleep(0.5)
    if os.path.exists(temp_vid): os.remove(temp_vid)
