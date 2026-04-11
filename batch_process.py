import os
import time
import logging
from pipeline import process_video

# ─── Configuration ───────────────────────────────────────────────────────────
INPUT_DIRS = ["BasketballVids", "FootballVids"]
OUTPUT_DIR = "videos/processed"
LOG_FILE = "batch_process.log"

# Setup logging to both file and console
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    handlers=[
        logging.FileHandler(LOG_FILE),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger("BatchProcessor")

def get_all_videos(dirs):
    video_files = []
    extensions = ('.mp4', '.mov', '.mkv', '.avi', '.webm')
    for d in dirs:
        if not os.path.isdir(d):
            logger.warning(f"Directory not found: {d}")
            continue
        for f in os.listdir(d):
            if f.lower().endswith(extensions):
                video_files.append(os.path.join(d, f))
    return video_files

def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    
    videos = get_all_videos(INPUT_DIRS)
    total = len(videos)
    logger.info(f"Found {total} videos to process.")
    
    start_time = time.time()
    processed_count = 0
    failed_count = 0
    
    for i, input_path in enumerate(videos, 1):
        filename = os.path.basename(input_path)
        name_no_ext, ext = os.path.splitext(filename)
        output_filename = f"{name_no_ext}_9x16{ext}"
        output_path = os.path.join(OUTPUT_DIR, output_filename)
        
        # User requested overwrites, so we no longer skip. 
        # This ensures fresh renders if the pipeline has changed.
        logger.info(f"[{i}/{total}] Starting: {filename}")
        
        def progress_cb(prog, status):
            # We don't want to spam the logs with every % change
            if int(prog) % 25 == 0:
                logger.info(f"  > {status}: {prog:.1f}%")

        try:
            job_start = time.time()
            process_video(input_path, output_path, progress_callback=progress_cb)
            duration = time.time() - job_start
            logger.info(f"  ✓ Success! Saved to {output_filename} ({duration:.1f}s)")
            processed_count += 1
        except Exception as e:
            logger.error(f"  ✗ Failed processing {filename}: {e}")
            failed_count += 1
            
    total_duration = time.time() - start_time
    logger.info("=" * 60)
    logger.info("BATCH PROCESSING COMPLETE")
    logger.info(f"Total time: {total_duration/60:.1f} minutes")
    logger.info(f"Successfully processed: {processed_count}")
    logger.info(f"Failed: {failed_count}")
    logger.info("=" * 60)

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        logger.info("\nBatch processing interrupted by user.")
    except Exception as e:
        logger.critical(f"Unhandled exception in main: {e}")
