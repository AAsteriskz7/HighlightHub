"use client";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MediaDragContext } from "@/components/MediaDragContext";
import { MEDIA_DRAG_MIME } from "@/lib/mediaDragPayload";
import { captureThumbnailFromVideo } from "@/lib/thumbnailCapture";
import styles from "./uiPrimitives.module.css";

export type VideoThumbnailProps = {
  filename: string;
  /** When set, shows the first frame / poster area via a muted video preview. */
  previewSrc?: string;
  /** When true (default), thumbnail can be dragged to the dock drop zone. */
  draggable?: boolean;
  /** Fired when a drag session starts (e.g. to sync parent `isDragging` state). */
  onMediaDragStart?: () => void;
  /** Fired when a drag session ends. */
  onMediaDragEnd?: () => void;
  className?: string;
};

const VIEWPORT_TOP_FLIP = 96;

export function VideoThumbnail({
  filename,
  previewSrc,
  draggable = true,
  onMediaDragStart,
  onMediaDragEnd,
  className,
}: VideoThumbnailProps) {
  const mediaDrag = useContext(MediaDragContext);
  const [active, setActive] = useState(false);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  const [flipBelow, setFlipBelow] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [posterDataUrl, setPosterDataUrl] = useState<string | null>(null);
  const captureAttemptedRef = useRef<string | null>(null);

  useEffect(() => {
    captureAttemptedRef.current = null;
    const resetTimer = requestAnimationFrame(() => setPosterDataUrl(null));
    return () => cancelAnimationFrame(resetTimer);
  }, [previewSrc]);

  const onEnter = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    setActive(true);
    setCursor({ x: e.clientX, y: e.clientY });
    setFlipBelow(e.clientY < VIEWPORT_TOP_FLIP);
  }, []);

  const onMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    setCursor({ x: e.clientX, y: e.clientY });
    setFlipBelow(e.clientY < VIEWPORT_TOP_FLIP);
  }, []);

  const onLeave = useCallback(() => {
    setActive(false);
  }, []);

  const previewSrcRef = useRef(previewSrc);
  useEffect(() => {
    previewSrcRef.current = previewSrc;
  }, [previewSrc]);

  const tryCapturePoster = useCallback((video: HTMLVideoElement) => {
    const src = previewSrcRef.current;
    if (!src) return;
    if (captureAttemptedRef.current === src) return;
    captureAttemptedRef.current = src;

    captureThumbnailFromVideo(video, (dataUrl) => {
      const latest = previewSrcRef.current;
      if (!dataUrl || !latest) return;
      if (latest !== src) return;
      setPosterDataUrl(dataUrl);
    });
  }, []);

  const onDragStart = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      setActive(false);
      setDragging(true);
      mediaDrag?.startMediaDrag();
      onMediaDragStart?.();
      try {
        e.dataTransfer.effectAllowed = "copy";
        e.dataTransfer.setData(
          MEDIA_DRAG_MIME,
          JSON.stringify({ filename, streamUrl: previewSrc ?? null }),
        );
        e.dataTransfer.setData("text/plain", filename);
      } catch {
        /* ignore */
      }
    },
    [filename, previewSrc, mediaDrag, onMediaDragStart],
  );

  const onDragEnd = useCallback(() => {
    setDragging(false);
    mediaDrag?.endMediaDrag();
    onMediaDragEnd?.();
  }, [mediaDrag, onMediaDragEnd]);

  const classes = [
    styles.videoThumb,
    dragging && styles.videoThumbDragging,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const tooltip =
    active &&
    typeof document !== "undefined" &&
    createPortal(
      <div
        className={
          flipBelow
            ? `${styles.videoThumbTooltipFloat} ${styles.videoThumbTooltipFloatBelow}`
            : styles.videoThumbTooltipFloat
        }
        role="tooltip"
        style={{ left: cursor.x, top: cursor.y }}
      >
        {filename}
      </div>,
      document.body,
    );

  return (
    <>
      <div
        className={classes}
        aria-label={filename}
        draggable={draggable}
        onDragStart={draggable ? onDragStart : undefined}
        onDragEnd={draggable ? onDragEnd : undefined}
        onMouseEnter={onEnter}
        onMouseMove={onMove}
        onMouseLeave={onLeave}
      >
        <div className={styles.videoThumbSurface} aria-hidden>
          {previewSrc ? (
            posterDataUrl ? (
              <img
                className={styles.videoThumbMedia}
                src={posterDataUrl}
                alt=""
                aria-hidden
                draggable={false}
              />
            ) : (
              <video
                className={styles.videoThumbMedia}
                src={previewSrc}
                muted
                playsInline
                preload="auto"
                aria-hidden
                onCanPlay={(e) => tryCapturePoster(e.currentTarget)}
              />
            )
          ) : null}
        </div>
      </div>
      {tooltip}
    </>
  );
}
