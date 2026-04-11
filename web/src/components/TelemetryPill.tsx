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
  /** Fires once when the ~8s progress run reaches 100%. */
  onRunComplete?: () => void;
};

export function TelemetryPill({ active, onRunComplete }: TelemetryPillProps) {
  const [slideVisible, setSlideVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const [etaLabel, setEtaLabel] = useState(formatEta(8));
  const [readoutIndex, setReadoutIndex] = useState(0);
  const [phaseComplete, setPhaseComplete] = useState(false);
  const rafRef = useRef<number>(0);
  const completeFiredRef = useRef(false);
  const onRunCompleteRef = useRef(onRunComplete);
  onRunCompleteRef.current = onRunComplete;

  useEffect(() => {
    if (!active) {
      setSlideVisible(false);
      setProgress(0);
      setEtaLabel(formatEta(8));
      setReadoutIndex(0);
      setPhaseComplete(false);
      completeFiredRef.current = false;
      return;
    }

    const slideTimer = requestAnimationFrame(() => setSlideVisible(true));

    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / DURATION_MS);
      setProgress(t * 100);
      setEtaLabel(formatEta((1 - t) * (DURATION_MS / 1000)));
      if (t >= 1) {
        setProgress(100);
        setPhaseComplete(true);
        setEtaLabel(formatEta(0));
        if (!completeFiredRef.current) {
          completeFiredRef.current = true;
          onRunCompleteRef.current?.();
        }
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(slideTimer);
      cancelAnimationFrame(rafRef.current);
    };
  }, [active]);

  useEffect(() => {
    if (!active || phaseComplete) return;
    const id = window.setInterval(() => {
      setReadoutIndex((i) => (i + 1) % READOUT_MESSAGES.length);
    }, MESSAGE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [active, phaseComplete]);

  if (!active) return null;

  const readout = phaseComplete
    ? READOUT_MESSAGES[READOUT_MESSAGES.length - 1]
    : READOUT_MESSAGES[readoutIndex];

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
          <span className={styles.etaMeta}>{etaLabel}</span>
        </div>
      </PanelGlass>
    </div>
  );
}
