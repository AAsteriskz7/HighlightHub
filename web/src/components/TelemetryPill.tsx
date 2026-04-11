"use client";

import { useEffect, useRef, useState } from "react";
import { LinearProgress } from "@/components/ui/LinearProgress";
import { PanelGlass } from "@/components/ui/PanelGlass";
import styles from "./TelemetryPill.module.css";

const READOUT_MESSAGES = [
  "Extracting frame data...",
  "Detecting subject vector...",
  "Applying 9:16 crop window...",
  "Finalizing render...",
] as const;

const DURATION_MS = 8000;
const MESSAGE_INTERVAL_MS = 2000;

function formatEta(secondsRemaining: number): string {
  const s = Math.max(0, Math.min(5999, Math.ceil(secondsRemaining)));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `ETA: ${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

export type TelemetryPillProps = {
  active: boolean;
  progress?: number;
  status?: string;
  onRunComplete?: () => void;
};

const STATUS_LABELS: Record<string, string> = {
  "pending":        "Queueing process...",
  "processing":     "AI detecting subjects...",
  "tracking":       "AI detecting subjects...",
  "smoothing":      "Smoothing camera path...",
  "rendering":      "Applying 9:16 crop...",
  "merging audio":  "Merging audio...",
  "completed":      "Highlight ready!",
  "failed":         "Processing failed.",
};

export function TelemetryPill({ 
  active, 
  progress = 0, 
  status = "pending",
  onRunComplete 
}: TelemetryPillProps) {
  const [slideVisible, setSlideVisible] = useState(false);
  const completeFiredRef = useRef(false);
  const onRunCompleteRef = useRef(onRunComplete);
  useEffect(() => {
    onRunCompleteRef.current = onRunComplete;
  }, [onRunComplete]);

  useEffect(() => {
    if (!active) {
      setSlideVisible(false);
      completeFiredRef.current = false;
      return;
    }
    const slideTimer = requestAnimationFrame(() => setSlideVisible(true));
    return () => cancelAnimationFrame(slideTimer);
  }, [active]);

  useEffect(() => {
    if (active && progress >= 100 && !completeFiredRef.current) {
      completeFiredRef.current = true;
      onRunCompleteRef.current?.();
    }
  }, [active, progress]);

  if (!active) return null;

  const readout = STATUS_LABELS[status] || "Processing...";
  const shellClass = [styles.shell, slideVisible ? styles.shellVisible : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={styles.anchor}>
      <PanelGlass
        className={shellClass}
        role="status"
        aria-live="polite"
        aria-label="Analysis telemetry"
      >
        <LinearProgress
          value={progress}
          aria-label="Analysis progress"
          className={styles.progressSlot}
        />
        <div className={styles.metaRow}>
          <p className={styles.readout}>{readout}</p>
          <span className={styles.etaMeta}>{Math.round(progress)}%</span>
        </div>
      </PanelGlass>
    </div>
  );
}
