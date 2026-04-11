"use client";

import { Pause, Play, ArrowLeft } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
} from "react";
import styles from "./ReviewDesk.module.css";

export type ReviewDeskProps = {
  /** The 9:16 processed highlight URL. */
  videoSrc: string;
  /** The original 16:9 broadcast URL. */
  rawSrc: string;
  /** Actual backend processing duration in seconds, shown in the header. */
  processingTimeSec?: number;
  onExport?: () => void;
  onHome?: () => void;
  onManual?: () => void;
};

export function ReviewDesk({ videoSrc, rawSrc, processingTimeSec, onExport, onHome, onManual }: ReviewDeskProps) {
  const ref169 = useRef<HTMLVideoElement>(null);
  const ref916 = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [viewMode, setViewMode] = useState<"side" | "overlay">("side");
  const [overlayOpacity, setOverlayOpacity] = useState(0.5);
  const scrubbingRef = useRef(false);

  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (current / duration) * 100)) : 0;

  const syncTimeTo = useCallback((t: number) => {
    const a = ref169.current;
    const b = ref916.current;
    if (a) a.currentTime = t;
    if (b) b.currentTime = t;
    setCurrent(t);
  }, []);

  const onMeta169 = useCallback(() => {
    const el = ref169.current;
    if (el && Number.isFinite(el.duration)) {
      setDuration(el.duration);
    }
  }, []);

  const onTime169 = useCallback(() => {
    if (scrubbingRef.current) return;
    const el = ref169.current;
    if (!el) return;
    setCurrent(el.currentTime);
    const other = ref916.current;
    if (
      other &&
      Math.abs(other.currentTime - el.currentTime) > 0.12
    ) {
      other.currentTime = el.currentTime;
    }
  }, []);

  const togglePlay = useCallback(() => {
    const a = ref169.current;
    const b = ref916.current;
    if (!a) return;
    if (a.paused) {
      void a.play();
      void b?.play().catch(() => {});
    } else {
      a.pause();
      b?.pause();
    }
  }, []);

  const onRangeChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const d = duration;
      if (d <= 0) return;
      const t = (Number(e.target.value) / 1000) * d;
      syncTimeTo(t);
    },
    [duration, syncTimeTo],
  );

  const onRangeDown = useCallback(() => {
    scrubbingRef.current = true;
  }, []);

  const onRangeUp = useCallback(() => {
    scrubbingRef.current = false;
  }, []);

  useEffect(() => {
    const a = ref169.current;
    const b = ref916.current;
    if (!a) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    b?.addEventListener("play", onPlay);
    b?.addEventListener("pause", onPause);
    setPlaying(!a.paused);
    return () => {
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onPause);
      b?.removeEventListener("play", onPlay);
      b?.removeEventListener("pause", onPause);
    };
  }, [videoSrc]);

  const timelineStyle = {
    "--range-pct": `${progressPct}%`,
  } as CSSProperties;

  const rangeValue =
    duration > 0 ? Math.round((current / duration) * 1000) : 0;

  return (
    <div className={styles.root}>
      <div className={`panel-glass ${styles.outerShell}`}>
        <div className={styles.topHeader}>
          <button 
            type="button" 
            className={styles.homeBtn}
            onClick={() => onHome?.()}
          >
            <ArrowLeft size={18} strokeWidth={2.5} />
            <span>Return home</span>
          </button>

          <div style={{ flex: 1 }} />

          {processingTimeSec != null && (
            <span className={styles.timeBadge}>
              Processed in {processingTimeSec >= 60
                ? `${Math.floor(processingTimeSec / 60)}m ${Math.round(processingTimeSec % 60)}s`
                : `${processingTimeSec}s`}
            </span>
          )}

          <div className={styles.viewSwitcher}>
            <button
              className={`${styles.viewBtn} ${viewMode === "side" ? styles.viewBtnActive : ""}`}
              onClick={() => setViewMode("side")}
            >
              Side-by-Side
            </button>
            <button
              className={`${styles.viewBtn} ${viewMode === "overlay" ? styles.viewBtnActive : ""}`}
              onClick={() => setViewMode("overlay")}
            >
              Overlay View
            </button>
          </div>
        </div>
        <div className={styles.innerStack}>
          <div className={styles.contentTrack}>
            <div className={styles.sizingBlock}>
              {viewMode === "side" ? (
                <div className={styles.videoRow}>
                  <div className={`${styles.column} ${styles.video169}`}>
                    <div className={`panel-glass-inner ${styles.videoFrame}`}>
                      <div className={styles.columnHeader}>
                        <h3 className={styles.columnTitle}>Raw Broadcast</h3>
                      </div>
                      <div className={styles.videoShell}>
                        <video
                          ref={ref169}
                          className={styles.video}
                          src={rawSrc}
                          playsInline
                          preload="auto"
                          onLoadedMetadata={onMeta169}
                          onTimeUpdate={onTime169}
                          onError={(e) => console.error("Raw Broadcast Playback Error:", (e.target as HTMLVideoElement).error)}
                        />
                      </div>
                    </div>
                  </div>

                  <div className={`${styles.column} ${styles.video916}`}>
                    <div className={`panel-glass-inner ${styles.videoFrame}`}>
                      <div className={styles.columnHeader}>
                        <h3 className={styles.columnTitle}>Social Cut</h3>
                      </div>
                      <div className={styles.videoShell}>
                        <video
                          ref={ref916}
                          className={styles.video}
                          src={videoSrc}
                          playsInline
                          preload="auto"
                          onError={(e) => console.error("Social Cut Playback Error:", (e.target as HTMLVideoElement).error)}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div 
                  className={styles.overlayStage}
                  style={{ 
                    "--bg-opacity": 1 - overlayOpacity,
                    "--fg-opacity": 1
                  } as CSSProperties}
                >
                  <video
                    ref={ref169}
                    className={styles.bgVideo}
                    src={rawSrc}
                    playsInline
                    preload="auto"
                    onLoadedMetadata={onMeta169}
                    onTimeUpdate={onTime169}
                  />
                  <div className={styles.fgVideoContainer} style={{ opacity: overlayOpacity }}>
                    <video
                      ref={ref916}
                      className={styles.video}
                      src={videoSrc}
                      playsInline
                      preload="auto"
                    />
                  </div>
                </div>
              )}

              <div className={`panel-glass-inner ${styles.deck}`}>
                <button
                  type="button"
                  className={styles.playBtn}
                  aria-label={playing ? "Pause" : "Play"}
                  onClick={togglePlay}
                >
                  {playing ? (
                    <Pause size={22} strokeWidth={2} aria-hidden />
                  ) : (
                    <Play size={22} strokeWidth={2} aria-hidden />
                  )}
                </button>

                <div
                  className={styles.timelineWrap}
                  style={timelineStyle}
                >
                  <input
                    type="range"
                    className={styles.range}
                    min={0}
                    max={1000}
                    step={1}
                    value={rangeValue}
                    aria-label="Playback position"
                    disabled={duration <= 0}
                    onChange={onRangeChange}
                    onMouseDown={onRangeDown}
                    onMouseUp={onRangeUp}
                    onMouseLeave={onRangeUp}
                    onTouchStart={onRangeDown}
                    onTouchEnd={onRangeUp}
                  />
                </div>

                {viewMode === "overlay" && (
                  <div className={styles.opacityControl}>
                    <span className={styles.opacityLabel}>Overlay</span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={overlayOpacity}
                      onChange={(e) => setOverlayOpacity(parseFloat(e.target.value))}
                      className={styles.range}
                    />
                  </div>
                )}

                <button
                  type="button"
                  className={styles.manualBtn}
                  onClick={() => onManual?.()}
                >
                  Manual Adjust
                </button>

                <button
                  type="button"
                  className={styles.exportBtn}
                  onClick={() => onExport?.()}
                >
                  Save to Gallery
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
