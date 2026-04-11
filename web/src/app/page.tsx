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
  const [selectedClip, setSelectedClip] = useState<MediaDragPayload | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [scanSettled, setScanSettled] = useState(false);
  const [pipelineEstimatesReady, setPipelineEstimatesReady] = useState(false);
  const [videoDetails, setVideoDetails] = useState({
    duration: "0.0s",
    size: "0.0 MB",
    extension: "MP4",
    time: "0.0s",
    cost: "$0.00",
    model: "Detecting..."
  });

  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("pending");
  const [progress, setProgress] = useState<number>(0);
  const [processedVideoUrl, setProcessedVideoUrl] = useState<string | null>(null);

  const focusExitTimerRef = useRef<number | null>(null);
  const pipelineEstimateTimerRef = useRef<number | null>(null);

  const BACKEND_URL = "http://localhost:8000";

  // Polling for job status
  useEffect(() => {
    if (!jobId || !isProcessing) return;

    let timer: NodeJS.Timeout;
    const poll = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/status/${jobId}`);
        if (!res.ok) return;
        const data = await res.json();
        
        setStatus(data.status);
        if (data.progress !== undefined) {
          setProgress(data.progress);
        }

        if (data.status === "completed") {
          setProcessedVideoUrl(`${BACKEND_URL}${data.output_path || ""}`);
          // Wait a bit before showing the completion screen to allow the UI scanner to settle
          setTimeout(() => {
            setIsProcessing(false);
            setIsCompleted(true);
          }, 1000);
        } else if (data.status === "failed") {
          setIsProcessing(false);
          alert("Processing failed: " + (data.error || "unknown error"));
        } else {
          timer = setTimeout(poll, 1000);
        }
      } catch (err) {
        console.error("Polling error:", err);
        timer = setTimeout(poll, 2000);
      }
    };

    poll();
    return () => clearTimeout(timer);
  }, [jobId, isProcessing]);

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

  const handleStartProcessing = useCallback(async () => {
    if (!selectedClip?.streamUrl) return;

    if (focusExitTimerRef.current) {
      clearTimeout(focusExitTimerRef.current);
      focusExitTimerRef.current = null;
    }

    setIsProcessing(true);
    setIsCompleted(false);
    setScanSettled(false);
    setProgress(0);
    setStatus("pending");

    try {
      // Resolve the local path from the streamUrl parameters
      const urlParams = new URL(selectedClip.streamUrl, "http://x").searchParams;
      const folder = urlParams.get("folder");
      const filename = urlParams.get("file");
      const inputPath = `${folder}/${filename}`;

      const res = await fetch(`${BACKEND_URL}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input_path: inputPath }),
      });

      if (!res.ok) throw new Error("Backend conversion failed to start");
      const data = await res.json();
      setJobId(data.job_id);
    } catch (err) {
      console.error("Start processing error:", err);
      setIsProcessing(false);
      alert("Could not start processing. Is the backend running at " + BACKEND_URL + "?");
    }
  }, [selectedClip]);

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
    setJobId(null);
    setProgress(0);
    setStatus("pending");
    setVideoDetails({
      duration: "0.0s",
      size: "0.0 MB",
      extension: "MP4",
      time: "0.0s",
      cost: "$0.00",
      model: "Detecting..."
    });
  }, []);

  const handleLoadedMetadata = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
    const video = e.currentTarget;
    const duration = video.duration;
    
    // Simulations and extraction for "real" details
    const ext = selectedClip?.filename.split(".").pop()?.toUpperCase() ?? "MP4";
    const estSize = (duration * 0.72).toFixed(1); // Simulated size based on avg bitrate
    const estTime = (duration * 1.45).toFixed(1);
    const estCost = (0.01 + duration * 0.004).toFixed(3);
    
    const model = duration > 15 ? "YOLOv8m (High)" : "YOLOv8s (Fast)";

    setVideoDetails({
      duration: `${duration.toFixed(1)}s`,
      size: `${estSize} MB`,
      extension: ext,
      time: `${estTime}s`,
      cost: `$${estCost} / clip`,
      model: model
    });
    setPipelineEstimatesReady(true);
  }, [selectedClip]);

  const shellClass = [
    styles.shell,
    isProcessing || isCompleted ? styles.shellProcessing : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={shellClass}>
      <div className="aurora-fixed-bg" aria-hidden="true" />
      <div className="aurora-base-wash" aria-hidden="true" />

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
                  videoSrc={processedVideoUrl || selectedClip.streamUrl}
                  rawSrc={selectedClip.streamUrl}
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
                      onLoadedMetadata={handleLoadedMetadata}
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
        aria-label="Video details"
      >
        <SidebarContainer className={styles.sidebarPanel}>
          <div className={styles.exportHeader}>
            <h2 className={styles.mediaBinLabel}>Video Details</h2>
          </div>

          <div className={styles.exportBody}>
            <section aria-label="Video metadata">
              <div className={styles.metricsStack}>
                <MetricCard
                  label="Duration"
                  value={pipelineEstimatesReady ? videoDetails.duration : "--"}
                />
                <MetricCard
                  label="Approx. Size"
                  value={pipelineEstimatesReady ? videoDetails.size : "--"}
                />
                <MetricCard
                  label="Format"
                  value={pipelineEstimatesReady ? videoDetails.extension : "--"}
                />
                
                <div className={styles.divider} aria-hidden />

                <MetricCard
                  label="Est. Processing Time"
                  value={
                    pipelineEstimatesReady ? videoDetails.time : "--"
                  }
                />
                <MetricCard
                  label="Est. Compute Cost"
                  value={
                    pipelineEstimatesReady ? videoDetails.cost : "--"
                  }
                />
                <MetricCard
                  label="Tracking Model"
                  value={
                    pipelineEstimatesReady
                      ? videoDetails.model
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
        progress={progress}
        status={status}
        onRunComplete={handleTelemetryComplete}
      />
    </div>
  );
}
