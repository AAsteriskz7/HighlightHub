import os, uuid, logging
from fastapi import FastAPI, BackgroundTasks
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse, FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from pipeline import process_video

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("uvicorn.error")

app = FastAPI(title="HighlightHub API")

# Allow the Next.js frontend to talk to this backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

os.makedirs("videos/raw", exist_ok=True)
os.makedirs("videos/processed", exist_ok=True)
jobs: dict[str, dict] = {}

# Serve processed videos as static files
app.mount("/videos", StaticFiles(directory="videos"), name="videos")


@app.get("/raw-video")
async def get_raw_video(path: str):
    """Proxy local video files so the frontend can stream them."""
    full_path = os.path.abspath(path)
    if not os.path.exists(full_path):
        return JSONResponse(status_code=404, content={"error": "File not found"})
    return FileResponse(full_path)


def process_video_background(job_id: str, raw_path: str, processed_path: str, user_keyframes: list = None):
    import time as _time
    start = _time.time()
    try:
        def progress_cb(prog: float, status: str):
            jobs[job_id]["progress"] = round(prog, 1)
            jobs[job_id]["status"] = status

        process_video(raw_path, processed_path, progress_callback=progress_cb, user_keyframes=user_keyframes)

        jobs[job_id]["status"] = "completed"
        jobs[job_id]["progress"] = 100
        jobs[job_id]["processing_time_s"] = round(_time.time() - start, 1)
    except Exception as e:
        logger.error(f"Error processing job {job_id}: {e}")
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["error"] = str(e)


class ConvertRequest(BaseModel):
    input_path: str
    keyframes: list[dict] = []


@app.post("/convert")
async def convert_video(request: ConvertRequest, background_tasks: BackgroundTasks):
    raw_path = os.path.abspath(request.input_path)

    if not os.path.exists(raw_path):
        return JSONResponse(
            status_code=404,
            content={"error": f"File not found: {request.input_path}"},
        )

    job_id = str(uuid.uuid4())
    ext = os.path.splitext(raw_path)[1]
    proc_path = f"videos/processed/{job_id}{ext}"

    jobs[job_id] = {
        "status": "pending",
        "progress": 0,
        "output_path": f"/videos/processed/{job_id}{ext}",
    }

    background_tasks.add_task(process_video_background, job_id, raw_path, proc_path, request.keyframes)
    return {"status": "success", "job_id": job_id}


@app.get("/status/{job_id}")
async def get_status(job_id: str):
    job = jobs.get(job_id)
    if job is None:
        return JSONResponse(status_code=404, content={"error": "Job not found"})
    return job


@app.get("/processed")
async def list_processed():
    """List all processed videos in the output directory."""
    proc_dir = "videos/processed"
    if not os.path.isdir(proc_dir):
        return []
    results = []
    for fname in os.listdir(proc_dir):
        fpath = os.path.join(proc_dir, fname)
        if not os.path.isfile(fpath):
            continue
        ext = os.path.splitext(fname)[1].lower()
        if ext not in (".mp4", ".mov", ".mkv", ".avi", ".webm"):
            continue
        stat = os.stat(fpath)
        results.append({
            "filename": fname,
            "url": f"/videos/processed/{fname}",
            "size_mb": round(stat.st_size / (1024 * 1024), 1),
            "created": stat.st_mtime,
        })
    results.sort(key=lambda x: x["created"], reverse=True)
    return results
