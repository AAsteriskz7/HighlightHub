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
  const [videoPaused, setVideoPaused] = useState(true);
  const [videoCurrentTime, setVideoCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);

  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("pending");
  const [progress, setProgress] = useState<number>(0);
  const [processedVideoUrl, setProcessedVideoUrl] = useState<string | null>(null);
  const [processingTimeSec, setProcessingTimeSec] = useState<number | null>(null);
  const [processedVideos, setProcessedVideos] = useState<{filename: string, url: string, raw_url?: string | null, size_mb: number, created: number}[]>([]);

  const focusExitTimerRef = useRef<number | null>(null);
  const pipelineEstimateTimerRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const BACKEND_URL = "http://localhost:8000";

  const fetchProcessed = useCallback(async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/processed`);
      if (res.ok) setProcessedVideos(await res.json());
    } catch { /* backend may be offline */ }
  }, [BACKEND_URL]);

  // Fetch processed videos gallery on mount and periodically
  useEffect(() => {
    fetchProcessed();
    
    // Auto-refresh gallery every 30 seconds so you see progress while away
    const interval = setInterval(fetchProcessed, 30000);
    return () => clearInterval(interval);
  }, [fetchProcessed]);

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
          
          // Refresh gallery immediately so it's ready when the user returns
          void fetchProcessed();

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
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;

    const x = (clientX / rect.width) * video.videoWidth;
    const y = (clientY / rect.height) * video.videoHeight;
    const time = video.currentTime;

    setUserKeyframes(prev => [...prev, { time, x, y }]);
  }, []);

  const handleTogglePlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play();
    } else {
      video.pause();
    }
  }, []);

  const handleScrub = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video || videoDuration <= 0) return;
    const t = (Number(e.target.value) / 1000) * videoDuration;
    video.currentTime = t;
    setVideoCurrentTime(t);
  }, [videoDuration]);

  const handleVideoTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setVideoCurrentTime(video.currentTime);
    setVideoPaused(video.paused);
  }, []);

  const handleVideoLoaded = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (Number.isFinite(video.duration)) setVideoDuration(video.duration);
    setVideoPaused(video.paused);
  }, []);

  const removeKeyframe = useCallback((index: number) => {
    setUserKeyframes(prev => prev.filter((_, i) => i !== index));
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

  const handleManualAdjust = useCallback(() => {
    setIsCompleted(false);
    setIsProcessing(false);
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
                  onExport={handleReturnHome}
                  onHome={handleReturnHome}
                  onManual={handleManualAdjust}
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
                        onTimeUpdate={handleVideoTimeUpdate}
                        onLoadedMetadata={handleVideoLoaded}
                        onPlay={() => setVideoPaused(false)}
                        onPause={() => setVideoPaused(true)}
                      />
                      {/* Keyframe dot overlay — shows where user clicked on the landscape video */}
                      {!isProcessing && userKeyframes.length > 0 && (
                        <svg
                          className={styles.keyframeOverlay}
                          viewBox={`0 0 ${videoRef.current?.videoWidth || 1920} ${videoRef.current?.videoHeight || 1080}`}
                          preserveAspectRatio="none"
                        >
                          {userKeyframes.map((kf, i) => (
                            <g key={i} onClick={(e) => { e.stopPropagation(); removeKeyframe(i); }} style={{ cursor: 'pointer' }}>
                              {/* 9:16 crop zone preview rectangle centered on this keyframe */}
                              <rect
                                x={kf.x - ((videoRef.current?.videoHeight || 1080) * 9 / 16) / 2}
                                y={0}
                                width={(videoRef.current?.videoHeight || 1080) * 9 / 16}
                                height={videoRef.current?.videoHeight || 1080}
                                fill="none"
                                stroke="rgba(74,222,128,0.3)"
                                strokeWidth="3"
                                strokeDasharray="12 6"
                                opacity={Math.abs(videoCurrentTime - kf.time) < 0.5 ? 1 : 0.25}
                              />
                              {/* Center dot */}
                              <circle cx={kf.x} cy={kf.y} r="12" fill="rgba(74,222,128,0.9)" stroke="#fff" strokeWidth="2" />
                              <text x={kf.x} y={kf.y + 5} textAnchor="middle" fill="#000" fontSize="11" fontWeight="bold">{i + 1}</text>
                            </g>
                          ))}
                        </svg>
                      )}
                      {/* Manual editing controls bar */}
                      {!isProcessing && (
                        <div className={styles.editBar}>
                          <button
                            type="button"
                            className={styles.editPlayBtn}
                            onClick={(e) => { e.stopPropagation(); handleTogglePlayback(); }}
                            aria-label={videoPaused ? "Play" : "Pause"}
                          >
                            {videoPaused ? "▶" : "⏸"}
                          </button>
                          <input
                            type="range"
                            className={styles.editScrubber}
                            min={0}
                            max={1000}
                            step={1}
                            value={videoDuration > 0 ? Math.round((videoCurrentTime / videoDuration) * 1000) : 0}
                            onChange={handleScrub}
                            onClick={(e) => e.stopPropagation()}
                            aria-label="Scrub video"
                          />
                          <span className={styles.editTime}>
                            {Math.floor(videoCurrentTime / 60)}:{String(Math.floor(videoCurrentTime % 60)).padStart(2, '0')}
                            {" / "}
                            {Math.floor(videoDuration / 60)}:{String(Math.floor(videoDuration % 60)).padStart(2, '0')}
                          </span>
                          {userKeyframes.length > 0 && (
                            <>
                              <span className={styles.editKfBadge}>{userKeyframes.length} keyframe{userKeyframes.length !== 1 ? 's' : ''}</span>
                              <button
                                className={styles.editClearBtn}
                                onClick={(e) => { e.stopPropagation(); setUserKeyframes([]); }}
                              >
                                Clear
                              </button>
                            </>
                          )}
                        </div>
                      )}
                      {/* Hint text when no keyframes placed yet */}
                      {!isProcessing && userKeyframes.length === 0 && (
                        <div className={styles.editHint}>
                          Click on the video to place crop center points — or skip for auto-tracking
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
          ) : processedVideos.length > 0 ? (
            <div className={styles.galleryWrap}>
              <h2 className={styles.galleryTitle}>Processed Highlights</h2>
              <div className={styles.galleryGrid}>
                {processedVideos.map((v) => (
                  <div 
                    key={v.filename} 
                    className={`panel-glass-inner ${styles.galleryCard}`}
                    onClick={() => {
                      // Open this processed video in the review desk
                      const videoUrl = `${BACKEND_URL}${v.url}`;
                      // Use the raw_url if available, fallback to the processed one
                      const rawUrl = v.raw_url ? v.raw_url : videoUrl;
                      
                      setProcessedVideoUrl(videoUrl);
                      setSelectedClip({
                        filename: v.filename,
                        sourceId: "Processed",
                        streamUrl: rawUrl 
                      });
                      setIsCompleted(true);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <video
                      className={styles.galleryVideo}
                      src={`${BACKEND_URL}${v.url}`}
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      onMouseEnter={(e) => { void (e.target as HTMLVideoElement).play(); }}
                      onMouseLeave={(e) => { (e.target as HTMLVideoElement).pause(); (e.target as HTMLVideoElement).currentTime = 0; }}
                    />
                    <div className={styles.galleryMeta}>
                      <span className={styles.galleryName}>{v.filename}</span>
                      <span className={styles.gallerySize}>{v.size_mb} MB</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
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
                      ? "HighlightHub V1 (Fast)"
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
