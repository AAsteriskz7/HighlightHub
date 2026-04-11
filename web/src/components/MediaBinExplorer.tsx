"use client";

import { ChevronRight, Folder, FolderPlus, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { VideoThumbnail } from "@/components/ui";
import styles from "./MediaBinExplorer.module.css";

type MediaVideo = { name: string; streamUrl: string };
type MediaFolder = { id: string; videos: MediaVideo[] };

async function fetchMedia(): Promise<MediaFolder[]> {
  const res = await fetch("/api/media");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { folders: MediaFolder[] };
  return data.folders ?? [];
}

type MediaBinExplorerProps = {
  onMediaDragStart?: () => void;
  onMediaDragEnd?: () => void;
};

export function MediaBinExplorer({
  onMediaDragStart,
  onMediaDragEnd,
}: MediaBinExplorerProps) {
  const [folders, setFolders] = useState<MediaFolder[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [addOpen, setAddOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const next = await fetchMedia();
    setFolders(next);
    setLoadError(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const next = await fetchMedia();
        if (!cancelled) {
          setFolders(next);
          setLoadError(null);
        }
      } catch {
        if (!cancelled) {
          setFolders(null);
          setLoadError("Could not load media folders.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = useCallback((id: string) => {
    setOpen((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const submitNewFolder = useCallback(async () => {
    const name = newFolderName.trim();
    if (!name) {
      setAddError("Enter a folder name.");
      return;
    }
    setAddBusy(true);
    setAddError(null);
    try {
      const res = await fetch("/api/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        id?: string;
      };
      if (!res.ok) {
        setAddError(data.error ?? "Could not create folder.");
        return;
      }
      setNewFolderName("");
      setAddOpen(false);
      await reload();
      if (data.id) {
        setOpen((prev) => ({ ...prev, [data.id!]: true }));
      }
    } catch {
      setAddError("Could not create folder.");
    } finally {
      setAddBusy(false);
    }
  }, [newFolderName, reload]);

  const cancelAdd = useCallback(() => {
    setAddOpen(false);
    setNewFolderName("");
    setAddError(null);
  }, []);

  if (loadError) {
    return <p className={styles.hint}>{loadError}</p>;
  }

  if (!folders) {
    return (
      <div className={styles.loading} aria-busy="true">
        <Loader2 className={styles.spinner} aria-hidden size={20} strokeWidth={2} />
        <span className={styles.hint}>Loading media…</span>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      {folders.map((f) => {
        const expanded = !!open[f.id];
        return (
          <div key={f.id} className={styles.folderBlock}>
            <button
              type="button"
              className={styles.folderToggle}
              aria-expanded={expanded}
              onClick={() => toggle(f.id)}
            >
              <span className={styles.folderToggleIcon} aria-hidden>
                {expanded ? (
                  <ChevronRight
                    size={16}
                    strokeWidth={2}
                    className={styles.chevronOpen}
                  />
                ) : (
                  <ChevronRight size={16} strokeWidth={2} />
                )}
              </span>
              <Folder size={16} strokeWidth={2} className={styles.folderGlyph} />
              <span className={styles.folderName}>{f.id}</span>
              <span className={styles.folderCount}>
                {f.videos.length} video{f.videos.length === 1 ? "" : "s"}
              </span>
            </button>
            {expanded ? (
              f.videos.length > 0 ? (
                <div className={styles.videoGrid}>
                  {f.videos.map((v) => (
                    <VideoThumbnail
                      key={v.name}
                      filename={v.name}
                      previewSrc={v.streamUrl}
                      onMediaDragStart={onMediaDragStart}
                      onMediaDragEnd={onMediaDragEnd}
                    />
                  ))}
                </div>
              ) : (
                <p className={styles.emptyFolder}>No videos in this folder.</p>
              )
            ) : null}
          </div>
        );
      })}

      <div className={styles.addFolderWrap}>
        {addOpen ? (
          <div className={styles.addFolderForm}>
            <input
              className={styles.addFolderInput}
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="New folder name"
              aria-label="New folder name"
              disabled={addBusy}
              onKeyDown={(e) => {
                if (e.key === "Enter") void submitNewFolder();
                if (e.key === "Escape") cancelAdd();
              }}
              autoFocus
            />
            {addError ? <p className={styles.addFolderError}>{addError}</p> : null}
            <div className={styles.addFolderActions}>
              <button
                type="button"
                className={styles.addFolderCancel}
                onClick={cancelAdd}
                disabled={addBusy}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.addFolderSubmit}
                onClick={() => void submitNewFolder()}
                disabled={addBusy}
              >
                {addBusy ? "Creating…" : "Create"}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className={styles.addFolderBtn}
            onClick={() => {
              setAddOpen(true);
              setAddError(null);
            }}
          >
            <FolderPlus size={18} strokeWidth={2} aria-hidden />
            Add new folder
          </button>
        )}
      </div>
    </div>
  );
}
