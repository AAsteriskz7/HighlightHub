import os
from fastapi import FastAPI, File, UploadFile, BackgroundTasks
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
import shutil
import uuid
from pipeline import process_video

app = FastAPI(title="HighlightHub API")

# Ensure required directories exist
os.makedirs("videos/raw", exist_ok=True)
os.makedirs("videos/processed", exist_ok=True)

# Mount the static frontend
app.mount("/app", StaticFiles(directory="static", html=True), name="static")

@app.post("/convert")
async def convert_video(file: UploadFile = File(...)):
    if not file.filename.endswith(('.mp4', '.mov', '.avi')):
        return JSONResponse(status_code=400, content={"error": "Invalid file format. Please upload a video."})
    
    # Generate unique ID for this processing job
    job_id = str(uuid.uuid4())
    ext = os.path.splitext(file.filename)[1]
    
    raw_path = f"videos/raw/{job_id}{ext}"
    processed_path = f"videos/processed/{job_id}{ext}"
    
    # Save uploaded file
    with open(raw_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    try:
        # Run the CV tracking and cropping pipeline
        process_video(raw_path, processed_path)
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": f"Video processing failed: {str(e)}"})
    
    # The frontend expects URLs relative to the root to fetch the videos back
    # In a real app we'd map these to a router, but for simplicity we will serve them too
    return {
        "status": "success",
        "job_id": job_id,
        "original_video_url": f"/videos/raw/{job_id}{ext}",
        "processed_video_url": f"/videos/processed/{job_id}{ext}"
    }

# Endpoint to serve the actual video files back to the frontend
app.mount("/videos", StaticFiles(directory="videos"), name="videos")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
