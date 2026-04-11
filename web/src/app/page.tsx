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
import { TelemetryHud } from "@/components/TelemetryHud";
import { BackgroundParticles } from "@/components/BackgroundParticles";
import styles from "./page.module.css";

const PIPELINE_ESTIMATE_DELAY_MS = 600;

export default function Home() {
  const [selectedClip, setSelectedClip] = useState<MediaDragPayload | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [scanSettled, setScanSettled] = useState(false);
  const [pipelineEstimatesReady, setPipelineEstimatesReady] = useState(false);
  const [userKeyframes, setUserKeyframes] = useState<{time: number, x: number, y: number}[]>([]);

  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("pending");
  const [progress, setProgress] = useState<number>(0);
  const [processedVideoUrl, setProcessedVideoUrl] = useState<string | null>(null);
  const [processingTimeSec, setProcessingTimeSec] = useState<number | null>(null);

  const focusExitTimerRef = useRef<number | null>(null);
  const pipelineEstimateTimerRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const BACKEND_URL = "http://localhost:8000";

  useEffect(() => {
    if (selectedClip && !isProcessing && !isCompleted) {
      if (pipelineEstimateTimerRef.current) clearTimeout(pipelineEstimateTimerRef.current);
      pipelineEstimateTimerRef.current = window.setTimeout(() => {
        setPipelineEstimatesReady(true);
      }, PIPELINE_ESTIMATE_DELAY_MS);
    } else {
      setPipelineEstimatesReady(false);
      if (pipelineEstimateTimerRef.current) clearTimeout(pipelineEstimateTimerRef.current);
    }
    return () => {
      if (pipelineEstimateTimerRef.current) clearTimeout(pipelineEstimateTimerRef.current);
    };
  }, [selectedClip, isProcessing, isCompleted]);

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
          if (data.processing_time_s != null) setProcessingTimeSec(data.processing_time_s);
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
    setUserKeyframes([]);
  }, []);

  const handleVideoClick = useCallback((e: React.MouseEvent<HTMLVideoElement>) => {
    const video = videoRef.current;
    if (!video) return;

    const rect = video.getBoundingClientRect();
    // Calculate click position relative to the video element's CSS width/height
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;

    // Convert to actual video coordinates
    const x = (clientX / rect.width) * video.videoWidth;
    const y = (clientY / rect.height) * video.videoHeight;
    const time = video.currentTime;

    setUserKeyframes(prev => [...prev, { time, x, y }]);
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
        body: JSON.stringify({ 
          input_path: inputPath,
          keyframes: userKeyframes
        }),
      });

      if (!res.ok) throw new Error("Backend conversion failed to start");
      const data = await res.json();
      setJobId(data.job_id);
    } catch (err) {
      console.error("Start processing error:", err);
      setIsProcessing(false);
      alert("Could not start processing. Is the backend running at " + BACKEND_URL + "?");
    }
  }, [selectedClip, userKeyframes]);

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
    setProcessedVideoUrl(null);
    setProcessingTimeSec(null);
    setUserKeyframes([]);
  }, []);

  const shellClass = [
    styles.shell,
    isProcessing || isCompleted ? styles.shellProcessing : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
    <BackgroundParticles />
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
                  videoSrc={processedVideoUrl || selectedClip.streamUrl}
                  rawSrc={selectedClip.streamUrl}
                  processingTimeSec={processingTimeSec ?? undefined}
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
                    <>
                      <video
                        ref={videoRef}
                        className={styles.stageVideo}
                        src={selectedClip.streamUrl}
                        muted
                        loop
                        playsInline
                        preload="metadata"
                        autoPlay={isProcessing}
                        aria-label="Clip preview"
                        onClick={!isProcessing ? handleVideoClick : undefined}
                        style={{ cursor: !isProcessing ? 'crosshair' : 'default' }}
                      />
                      {userKeyframes.length > 0 && !isProcessing && (
                         <div style={{ position: 'absolute', top: '20px', right: '20px', background: 'rgba(0,0,0,0.85)', color: 'white', padding: '6px 12px', borderRadius: '4px', fontSize: '14px', zIndex: 10, display: 'flex', alignItems: 'center', gap: '10px' }}>
                           Manual Keyframes: {userKeyframes.length}
                           <button onClick={(e) => { e.stopPropagation(); setUserKeyframes([]); }} style={{ cursor: 'pointer', background: 'white', color: 'black', border: 'none', borderRadius: '4px', padding: '4px 8px', fontWeight: 'bold' }}>Clear</button>
                         </div>
                      )}
                    </>
                  ) : (
                    <div className={styles.stageClipPlaceholder} aria-hidden />
                  )}
                  {isProcessing ? (
                    <div className={styles.scannerOverlay} aria-hidden>
                      <TelemetryHud active={isProcessing && !scanSettled} />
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
                    pipelineEstimatesReady ? "2–15 min" : "--"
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
        progress={progress}
        status={status}
        onRunComplete={handleTelemetryComplete}
      />
    </div>
    </>
  );
}
