"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MediaBinExplorer } from "@/components/MediaBinExplorer";
import { ReviewDesk } from "@/components/ReviewDesk";
import { TelemetryPill } from "@/components/TelemetryPill";
import {
  ActionPill,
  DropZonePill,
  MetricCard,
  SidebarContainer,
} from "@/components/ui";
import type { MediaDragPayload } from "@/lib/mediaDragPayload";
import styles from "./page.module.css";

const PIPELINE_ESTIMATE_DELAY_MS = 600;

export default function Home() {
  const [selectedClip, setSelectedClip] = useState<MediaDragPayload | null>(
    null,
  );
  const [pipelineEstimatesReady, setPipelineEstimatesReady] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [scanSettled, setScanSettled] = useState(false);
  const focusExitTimerRef = useRef<number | null>(null);
  const pipelineEstimateTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (focusExitTimerRef.current) {
        clearTimeout(focusExitTimerRef.current);
        focusExitTimerRef.current = null;
      }
    };
  }, []);

  const handleVideoDrop = useCallback((clip: MediaDragPayload) => {
    setSelectedClip(clip);
    setIsCompleted(false);
  }, []);

  const handleStartProcessing = useCallback(() => {
    if (focusExitTimerRef.current) {
      clearTimeout(focusExitTimerRef.current);
      focusExitTimerRef.current = null;
    }
    setIsProcessing(true);
    setIsCompleted(false);
    setScanSettled(false);
  }, []);

  const handleTelemetryComplete = useCallback(() => {
    setScanSettled(true);
    const holdMs = 1800;
    if (focusExitTimerRef.current) clearTimeout(focusExitTimerRef.current);
    focusExitTimerRef.current = window.setTimeout(() => {
      focusExitTimerRef.current = null;
      setIsProcessing(false);
      setIsCompleted(true);
      setScanSettled(false);
    }, holdMs);
  }, []);

  const handleReturnHome = useCallback(() => {
    setSelectedClip(null);
    setIsCompleted(false);
    setIsProcessing(false);
    setPipelineEstimatesReady(false);
  }, []);

  const shellClass = [
    styles.shell,
    isProcessing || isCompleted ? styles.shellProcessing : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={shellClass}>
      <aside className={styles.leftRail} aria-label="Media">
        <SidebarContainer
          className={`${styles.sidebarPanel} ${styles.mediaBinPanel}`}
        >
          <div className={styles.mediaBinSection}>
            <h2 className={styles.mediaBinLabel}>Media</h2>
            <MediaBinExplorer
              onMediaDragStart={() => setIsDragging(true)}
              onMediaDragEnd={() => setIsDragging(false)}
            />
          </div>
        </SidebarContainer>
      </aside>

      <div className={styles.center}>
        <div
          id="video-stage"
          className={styles.stage}
          aria-label="Preview stage"
        >
          {selectedClip ? (
            isCompleted && selectedClip.streamUrl ? (
              <div className={styles.stageReview} role="region" aria-label="Review desk">
                <ReviewDesk
                  videoSrc={selectedClip.streamUrl}
                  onExport={() => {
                    /* wire to export / GoFan when API exists */
                  }}
                  onHome={handleReturnHome}
                />
              </div>
            ) : (
              <div
                className={`panel-glass ${styles.stageLoadedPanel}`}
                role="region"
                aria-label="Loaded broadcast clip"
              >
                <div className={styles.stageClipFrame}>
                  {selectedClip.streamUrl ? (
                    <video
                      className={styles.stageVideo}
                      src={selectedClip.streamUrl}
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      autoPlay={isProcessing}
                      aria-label="Clip preview"
                    />
                  ) : (
                    <div className={styles.stageClipPlaceholder} aria-hidden />
                  )}
                  {isProcessing ? (
                    <div className={styles.scannerOverlay} aria-hidden>
                      <div
                        className={`${styles.scannerLine} ${scanSettled ? styles.scannerLineComplete : ""}`}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            )
          ) : null}
        </div>
        <div className={styles.dock}>
          <DropZonePill
            className={styles.dockDrop}
            isDragging={isDragging}
            selectedVideo={selectedClip?.filename ?? null}
            onVideoDrop={handleVideoDrop}
          />
          <ActionPill
            className={styles.dockAction}
            ready={
              selectedClip !== null && !isProcessing && !isCompleted
            }
            onStartProcessing={handleStartProcessing}
          />
        </div>
      </div>

      <aside 
        className={`${styles.rightRail} ${ (isDragging || selectedClip) && !isProcessing && !isCompleted ? styles.rightRailVisible : ""}`} 
        aria-label="Pipeline estimates"
      >
        <SidebarContainer className={styles.sidebarPanel}>
          <div className={styles.exportHeader}>
            <h2 className={styles.mediaBinLabel}>Pipeline Estimates</h2>
          </div>

          <div className={styles.exportBody}>
            <section aria-label="Pipeline metrics">
              <div className={styles.metricsStack}>
                <MetricCard
                  label="Est. Processing Time"
                  value={
                    pipelineEstimatesReady ? "12.4s" : "--"
                  }
                />
                <MetricCard
                  label="Est. Compute Cost"
                  value={
                    pipelineEstimatesReady ? "$0.02 / clip" : "--"
                  }
                />
                <MetricCard
                  label="Tracking Model"
                  value={
                    pipelineEstimatesReady
                      ? "PlayOn V1 (Fast)"
                      : "Pending..."
                  }
                />
              </div>
            </section>
          </div>
        </SidebarContainer>
      </aside>

      <TelemetryPill
        active={isProcessing}
        onRunComplete={handleTelemetryComplete}
      />
    </div>
  );
}
