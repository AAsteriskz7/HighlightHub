const MAX_EDGE = 360;
const JPEG_QUALITY = 0.74;

export function snapshotVideoToJpegDataUrl(video: HTMLVideoElement): string | null {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) return null;

  const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  try {
    ctx.drawImage(video, 0, 0, cw, ch);
    return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  } catch {
    return null;
  }
}

function pickSeekTime(video: HTMLVideoElement): number {
  const d = video.duration;
  if (Number.isFinite(d) && d > 0) {
    const pct = Math.max(0.15, d * 0.12);
    const cap = Math.max(0.15, d - 0.05);
    return Math.min(pct, cap);
  }
  return 0.25;
}

function runAfterDecodedFrame(
  video: HTMLVideoElement,
  fn: () => void,
): void {
  const v = video as HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: () => void) => number;
  };
  if (typeof v.requestVideoFrameCallback === "function") {
    v.requestVideoFrameCallback(() => {
      requestAnimationFrame(fn);
    });
    return;
  }
  requestAnimationFrame(() => {
    requestAnimationFrame(fn);
  });
}

/**
 * Seeks past t=0, waits for a presented frame, then snapshots.
 */
export function captureThumbnailFromVideo(
  video: HTMLVideoElement,
  onDone: (dataUrl: string | null) => void,
): void {
  let finished = false;
  const done = (url: string | null) => {
    if (finished) return;
    finished = true;
    onDone(url);
  };

  const snap = () => {
    runAfterDecodedFrame(video, () => {
      done(snapshotVideoToJpegDataUrl(video));
    });
  };

  let target = pickSeekTime(video);
  const dur = video.duration;
  if (Number.isFinite(dur) && dur > 0 && Math.abs(video.currentTime - target) < 0.04) {
    target = Math.min(target + 0.12, dur - 0.03);
  }

  const onSeeked = () => {
    video.removeEventListener("seeked", onSeeked);
    snap();
  };

  video.addEventListener("seeked", onSeeked, { once: true });

  try {
    video.currentTime = target;
  } catch {
    video.removeEventListener("seeked", onSeeked);
    snap();
    return;
  }

  if (!video.seeking) {
    video.removeEventListener("seeked", onSeeked);
    snap();
  }
}
