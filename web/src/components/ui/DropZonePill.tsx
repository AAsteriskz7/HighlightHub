"use client";

import { Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { useMediaDragOptional } from "@/components/MediaDragContext";
import {
  parseDroppedMedia,
  type MediaDragPayload,
} from "@/lib/mediaDragPayload";
import styles from "./uiPrimitives.module.css";

export type DropZonePillProps = {
  className?: string;
  /** When set, overrides context for “drag in progress” visuals. */
  isDragging?: boolean;
  selectedVideo?: string | null;
  onVideoDrop?: (clip: MediaDragPayload) => void;
};

export function DropZonePill({
  className,
  isDragging: isDraggingProp,
  selectedVideo = null,
  onVideoDrop,
}: DropZonePillProps) {
  const mediaDrag = useMediaDragOptional();
  const effectiveDragging =
    isDraggingProp !== undefined
      ? isDraggingProp
      : (mediaDrag?.isDraggingMedia ?? false);

  const [dragOver, setDragOver] = useState(false);

  const onDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    setDragOver(true);
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setDragOver(false);
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragOver(false);
      const clip = parseDroppedMedia(e.dataTransfer);
      if (clip) onVideoDrop?.(clip);
    },
    [onVideoDrop],
  );

  const loaded = Boolean(selectedVideo);
  const showDragVisual = effectiveDragging && !loaded;

  const classes = [
    styles.dropPill,
    showDragVisual && styles.dropPillDragIntent,
    dragOver && !loaded && styles.dropPillDragOver,
    loaded && styles.dropPillLoaded,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={classes}
      role="group"
      aria-label={loaded ? `Loaded clip: ${selectedVideo}` : "Drop zone"}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {loaded ? (
        <div className={styles.dropPillLoadedInner}>
          <span className={styles.dropPillStatusDot} aria-hidden />
          <span className={styles.dropPillFileName}>{selectedVideo}</span>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--text-muted)", fontSize: "0.9375rem", fontWeight: 600 }}>
          <Plus className={styles.plusIcon} size={22} strokeWidth={2} aria-hidden />
          <span>Drag the Video Here</span>
        </div>
      )}
    </div>
  );
}
