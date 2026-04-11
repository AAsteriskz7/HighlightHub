import os, shutil, uuid, logging
from fastapi import FastAPI, File, UploadFile, BackgroundTasks
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse, RedirectResponse
from pipeline import process_video

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("uvicorn.error")

app = FastAPI(title="HighlightHub API")

os.makedirs("videos/raw", exist_ok=True)
os.makedirs("videos/processed", exist_ok=True)
jobs = {}

@app.get("/")
async def root():
    return RedirectResponse(url="/app/index.html")

app.mount("/app", StaticFiles(directory="static", html=True), name="frontend")
app.mount("/videos", StaticFiles(directory="videos"), name="videos")

def process_video_background(job_id, raw_path, processed_path):
    try:
        jobs[job_id]["status"] = "processing"
        process_video(raw_path, processed_path)
        jobs[job_id]["status"] = "completed"
    except Exception as e:
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["error"] = str(e)

@app.post("/convert")
async def convert_video(file: UploadFile = File(...), background_tasks: BackgroundTasks = None):
    job_id = str(uuid.uuid4())
    ext = os.path.splitext(file.filename)[1]
    raw_path, proc_path = f"videos/raw/{job_id}{ext}", f"videos/processed/{job_id}{ext}"
    with open(raw_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    jobs[job_id] = {"status": "pending", "original_video_url": f"/videos/raw/{job_id}{ext}", "processed_video_url": f"/videos/processed/{job_id}{ext}"}
    background_tasks.add_task(process_video_background, job_id, raw_path, proc_path)
    return {"status": "success", "job_id": job_id}

@app.get("/status/{job_id}")
async def get_status(job_id: str):
    return jobs.get(job_id, JSONResponse(status_code=404, content={"error": "Not found"}))
