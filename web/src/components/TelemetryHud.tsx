import React, { useState, useEffect, useRef } from "react";
import styles from "./TelemetryHud.module.css";

interface TelemetryHudProps {
  active: boolean;
}

const LOG_MESSAGES = [
  "INITIALIZING YOLOv8m...",
  "LOADING CUSTOM_BYTETRACK.YAML...",
  "DETECTION CLASS: SPORTS_BALL (32)",
  "DETECTION CLASS: PERSON (0)",
  "KALMAN FILTER STABILIZED",
  "SCANNING FRAME 042...",
  "BALL TRACK LOCKED [CONF: 0.89]",
  "CLUSTERING ACTION ZONE...",
  "CALCULATING LOOK-AHEAD BIAS...",
  "GAUSSIAN SMOOTHING APPLIED",
  "CROP WINDOW: 1080x1920",
  "SHARPENING [LANCZOS4]...",
  "OPTIMIZING BITRATE [8M]...",
  "BALL TRAJECTORY PREDICTED",
  "VELOCITY CAP: 0.05",
  "DEAD ZONE CLAMPED",
  "MERGING AAC AUDIO...",
];

export function TelemetryHud({ active }: TelemetryHudProps) {
  const [logs, setLogs] = useState<string[]>([]);
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [mounted, setMounted] = useState(false);
  const logContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(timer);
  }, []);

  useEffect(() => {
    if (!active) {
      const resetTimer = requestAnimationFrame(() => setLogs([]));
      return () => cancelAnimationFrame(resetTimer);
    }

    const logInterval = setInterval(() => {
      setLogs((prev) => {
        const nextLog = LOG_MESSAGES[Math.floor(Math.random() * LOG_MESSAGES.length)];
        const newLogs = [...prev, nextLog];
        return newLogs.slice(-6); // Keep last 6 logs
      });
    }, 800);

    const coordInterval = setInterval(() => {
      setCoords({
        x: Math.floor(Math.random() * 10000) / 10,
        y: Math.floor(Math.random() * 10000) / 10,
      });
    }, 150);

    return () => {
      clearInterval(logInterval);
      clearInterval(coordInterval);
    };
  }, [active]);

  if (!active || !mounted) return null;

  return (
    <div className={styles.hudOverlay}>
      <div className={styles.topRegion}>
        <div className={styles.dataPoint}>
          <span className={styles.label}>TRACK_X:</span>
          <span className={styles.value}>{coords.x.toFixed(1)}</span>
        </div>
        <div className={styles.dataPoint}>
          <span className={styles.label}>TRACK_Y:</span>
          <span className={styles.value}>{coords.y.toFixed(1)}</span>
        </div>
      </div>

      <div className={styles.logRegion} ref={logContainerRef}>
        {logs.map((log, i) => (
          <div key={i} className={styles.logLine}>
            <span className={styles.timestamp}>[{new Date().toLocaleTimeString([], { hour12: false, minute: '2-digit', second: '2-digit' })}]</span> {log}
          </div>
        ))}
      </div>

      <div className={styles.cornerMarker + " " + styles.topLeft} />
      <div className={styles.cornerMarker + " " + styles.topRight} />
      <div className={styles.cornerMarker + " " + styles.bottomLeft} />
      <div className={styles.cornerMarker + " " + styles.bottomRight} />
    </div>
  );
}
