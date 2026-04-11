"use client";

import { Pause, Play } from "lucide-react";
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
  /** Same URL used for both panes until a real 9:16 asset exists. */
  videoSrc: string;
  onExport?: () => void;
};

export function ReviewDesk({ videoSrc, onExport }: ReviewDeskProps) {
  const ref169 = useRef<HTMLVideoElement>(null);
  const ref916 = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [showCrop, setShowCrop] = useState(false);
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
        <div className={styles.innerStack}>
          <div className={styles.contentTrack}>
            <div className={styles.sizingBlock}>
              <div className={styles.videoRow}>
                <div className={`${styles.column} ${styles.video169}`}>
                  <div className={`panel-glass ${styles.videoFrame}`}>
                    <div className={styles.columnHeader}>
                      <h3 className={styles.columnTitle}>Raw Broadcast (16:9)</h3>
                    </div>
                    <div className={styles.toggleRow}>
                      <span id="crop-toggle-label" className={styles.toggleLabel}>
                        Show Tracking Window
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showCrop}
                        aria-labelledby="crop-toggle-label"
                        className={`${styles.switch} ${showCrop ? styles.switchOn : ""}`}
                        onClick={() => setShowCrop((v) => !v)}
                      >
                        <span className={styles.switchKnob} aria-hidden />
                      </button>
                    </div>
                    <div className={styles.videoShell}>
                      <video
                        ref={ref169}
                        className={styles.video}
                        src={videoSrc}
                        muted
                        playsInline
                        preload="metadata"
                        onLoadedMetadata={onMeta169}
                        onTimeUpdate={onTime169}
                      />
                      {showCrop ? (
                        <div className={styles.cropOverlay} aria-hidden>
                          <div className={styles.cropWindow} />
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className={`${styles.column} ${styles.video916}`}>
                  <div className={`panel-glass ${styles.videoFrame}`}>
                    <div className={styles.columnHeader}>
                      <h3 className={styles.columnTitle}>Social Cut (9:16)</h3>
                    </div>
                    <div className={styles.videoShell}>
                      <video
                        ref={ref916}
                        className={styles.video}
                        src={videoSrc}
                        muted
                        playsInline
                        preload="metadata"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className={`panel-glass ${styles.deck}`}>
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

                <button
                  type="button"
                  className={styles.exportBtn}
                  onClick={() => onExport?.()}
                >
                  Export to Social
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
