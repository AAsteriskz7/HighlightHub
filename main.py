import os
from fastapi import FastAPI, File, UploadFile, BackgroundTasks
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse, RedirectResponse
import shutil
import uuid
from pipeline import process_video

app = FastAPI(title="HighlightHub API")

# Ensure required directories exist
os.makedirs("videos/raw", exist_ok=True)
os.makedirs("videos/processed", exist_ok=True)

# In-memory store for tracking job status
# For production, this should be Redis or a Database
jobs = {}

@app.get("/")
async def root():
    return RedirectResponse(url="/app/index.html")

# Mount the static frontend
app.mount("/app", StaticFiles(directory="static", html=True), name="frontend")

def process_video_background(job_id: str, raw_path: str, processed_path: str):
    """Background task to run the video processing pipeline."""
    try:
        jobs[job_id]["status"] = "processing"
        process_video(raw_path, processed_path)
        jobs[job_id]["status"] = "completed"
    except Exception as e:
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["error"] = str(e)


@app.post("/convert")
async def convert_video(file: UploadFile = File(...), background_tasks: BackgroundTasks = None):
    if not file.filename.endswith(('.mp4', '.mov', '.avi', '.mkv')):
        return JSONResponse(status_code=400, content={"error": "Invalid file format. Please upload a video."})
    
    # Generate unique ID for this processing job
    job_id = str(uuid.uuid4())
    ext = os.path.splitext(file.filename)[1]
    
    raw_path = f"videos/raw/{job_id}{ext}"
    processed_path = f"videos/processed/{job_id}{ext}"
    
    # Save uploaded file
    with open(raw_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    # Initialize job state
    jobs[job_id] = {
        "status": "pending",
        "original_video_url": f"/videos/raw/{job_id}{ext}",
        "processed_video_url": f"/videos/processed/{job_id}{ext}"
    }

    # Queue background task
    background_tasks.add_task(process_video_background, job_id, raw_path, processed_path)
    
    return {
        "status": "success",
        "job_id": job_id
    }

@app.get("/status/{job_id}")
async def get_status(job_id: str):
    if job_id not in jobs:
        return JSONResponse(status_code=404, content={"error": "Job not found"})
    return jobs[job_id]

# Endpoint to serve the actual video files back to the frontend
app.mount("/videos", StaticFiles(directory="videos"), name="videos")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
