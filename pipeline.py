import cv2
import numpy as np
from ultralytics import YOLO
from moviepy.editor import VideoFileClip
import os
import uuid

# Load YOLO tracking model once when module is imported
# 'n' is nano (fastest). We can swap to 's' (small) if we need better accuracy
MODEL = YOLO('yolov8s.pt') 

def apply_kalman_filter(data):
    """
    Applies a basic 1D Kalman filter to smooth a sequence of X coordinates.
    This prevents the camera crop from jittering around.
    """
    if not data:
        return []
    
    smoothed = []
    # Initial guesses
    x_est = data[0]
    p_est = 1.0
    q = 0.05  # process noise (how much we expect the actual value to change)
    r = 0.5   # measurement noise (how much we trust the YOLO detection)

    for z in data:
        # Predict
        x_pred = x_est
        p_pred = p_est + q
        
        # Update
        k = p_pred / (p_pred + r)
        x_est = x_pred + k * (z - x_pred)
        p_est = (1 - k) * p_pred
        
        smoothed.append(int(x_est))
        
    return smoothed

def process_video(input_path: str, output_path: str):
    """
    Reads the input video, tracks the ball and players, crops to 9:16, 
    and writes the final video with audio to output_path.
    """
    cap = cv2.VideoCapture(input_path)
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS)
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

    # Target 9:16 aspect ratio based on original height
    target_height = height
    target_width = int(height * (9 / 16))
    
    # First pass: Track to find crop centers
    crop_centers_x = []
    
    # We use persist=True to track objects across frames
    results = MODEL.track(source=input_path, stream=True, persist=True, verbose=False)
    
    current_frame = 0
    for r in results:
        boxes = r.boxes
        
        ball_x = None
        persons_x = []
        
        if boxes is not None:
            for box in boxes:
                cls_id = int(box.cls[0])
                # COCO classes: 0 = person, 32 = sports ball
                center_x = int(box.xywh[0][0])
                
                if cls_id == 32:
                    ball_x = center_x
                elif cls_id == 0:
                    persons_x.append(center_x)
                    
        # Decision Logic for camera center
        if ball_x is not None:
            target_x = ball_x
        elif persons_x:
            # If no ball, center on the average position of all detected players
            target_x = sum(persons_x) // len(persons_x)
        else:
            # If nothing detected, stay in center of original video
            target_x = width // 2
            
        crop_centers_x.append(target_x)
        current_frame += 1
        
    cap.release()

    if not crop_centers_x:
        raise Exception("Could not process any frames.")

    # Apply smoothing to the camera movements
    smoothed_centers_x = apply_kalman_filter(crop_centers_x)

    # Second pass: Crop and create temporary video
    temp_vid_path = f"temp_no_audio_{uuid.uuid4().hex}.mp4"
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    out = cv2.VideoWriter(temp_vid_path, fourcc, fps, (target_width, target_height))

    cap = cv2.VideoCapture(input_path)
    frame_idx = 0
    
    while cap.isOpened():
        ret, frame = cap.read()
        if not ret or frame_idx >= len(smoothed_centers_x):
            break
            
        center_x = smoothed_centers_x[frame_idx]
        
        # Calculate bounds, ensuring we don't go outside the image
        left_bound = max(0, center_x - (target_width // 2))
        right_bound = left_bound + target_width
        
        # Adjust if we hit the right boundary
        if right_bound > width:
            right_bound = width
            left_bound = width - target_width
            
        cropped_frame = frame[:, left_bound:right_bound]
        out.write(cropped_frame)
        
        frame_idx += 1

    cap.release()
    out.release()

    # Final pass: Merge original audio with the new cropped video
    try:
        original_clip = VideoFileClip(input_path)
        cropped_clip = VideoFileClip(temp_vid_path)
        
        # Assign audio if it exists
        if original_clip.audio is not None:
            final_clip = cropped_clip.set_audio(original_clip.audio)
        else:
            final_clip = cropped_clip
            
        final_clip.write_videofile(
            output_path, 
            codec="libx264", 
            audio_codec="aac", 
            temp_audiofile='temp-audio.m4a', 
            remove_temp=True,
            logger=None
        )
        
        # Cleanup
        original_clip.close()
        cropped_clip.close()
        final_clip.close()
    finally:
        if os.path.exists(temp_vid_path):
            os.remove(temp_vid_path)
