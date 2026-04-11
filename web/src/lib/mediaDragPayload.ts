export const MEDIA_DRAG_MIME = "application/x-highlighthub-media" as const;

export type MediaDragPayload = {
  filename: string;
  streamUrl: string | null;
  sourceId?: string;
};

export function parseDroppedMedia(dt: DataTransfer): MediaDragPayload | null {
  try {
    const raw = dt.getData(MEDIA_DRAG_MIME);
    if (raw) {
      const o = JSON.parse(raw) as {
        filename?: string;
        streamUrl?: string | null;
      };
      if (typeof o.filename === "string" && o.filename.trim()) {
        return {
          filename: o.filename.trim(),
          streamUrl:
            typeof o.streamUrl === "string" && o.streamUrl.length > 0
              ? o.streamUrl
              : null,
        };
      }
    }
  } catch {
    /* ignore */
  }
  const plain = dt.getData("text/plain").trim();
  return plain ? { filename: plain, streamUrl: null } : null;
}

/** @deprecated Prefer parseDroppedMedia for stream URL support. */
export function parseDroppedMediaFilename(dt: DataTransfer): string | null {
  return parseDroppedMedia(dt)?.filename ?? null;
}
