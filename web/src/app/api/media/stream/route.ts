import { createReadStream, statSync, existsSync } from "fs";
import type { ReadStream } from "fs";
import { NextRequest, NextResponse } from "next/server";
import {
  mimeForVideoPath,
  resolveVideoFilePath,
} from "@/lib/mediaRoots";

/**
 * Wraps a Node.js ReadStream in a Web ReadableStream.
 * Handles client disconnects gracefully — no "Controller is already closed" crashes.
 */
function toWebStream(
  nodeStream: ReadStream,
  signal?: AbortSignal
): ReadableStream<Uint8Array> {
  // Destroy the underlying file stream when the client disconnects
  signal?.addEventListener("abort", () => nodeStream.destroy(), { once: true });

  return new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream.on("data", (chunk: Buffer | string) => {
        try {
          controller.enqueue(chunk instanceof Buffer ? chunk : Buffer.from(chunk));
        } catch {
          // Controller closed mid-stream (client navigated away); stop reading
          nodeStream.destroy();
        }
      });

      nodeStream.on("end", () => {
        try {
          controller.close();
        } catch {
          // Already closed — nothing to do
        }
      });

      nodeStream.on("error", (err: NodeJS.ErrnoException) => {
        // ERR_STREAM_DESTROYED means we intentionally destroyed it on abort
        if (err.code === "ERR_STREAM_DESTROYED") {
          try { controller.close(); } catch { /* already closed */ }
        } else {
          try { controller.error(err); } catch { /* already closed */ }
        }
      });
    },
    cancel() {
      nodeStream.destroy();
    },
  });
}

export async function GET(request: NextRequest) {
  const folder = request.nextUrl.searchParams.get("folder") ?? "";
  const file = request.nextUrl.searchParams.get("file") ?? "";
  const full = resolveVideoFilePath(folder, file);
  if (!full || !existsSync(full)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const stat = statSync(full);
  const size = stat.size;
  const mime = mimeForVideoPath(full);
  const range = request.headers.get("range");

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
    if (!match) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    }
    const start = match[1] ? parseInt(match[1], 10) : 0;
    let end = match[2] ? parseInt(match[2], 10) : size - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= size) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    }
    end = Math.min(end, size - 1);
    const chunkSize = end - start + 1;
    const nodeStream = createReadStream(full, { start, end });
    return new NextResponse(toWebStream(nodeStream, request.signal), {
      status: 206,
      headers: {
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(chunkSize),
        "Content-Type": mime,
      },
    });
  }

  const nodeStream = createReadStream(full);
  return new NextResponse(toWebStream(nodeStream, request.signal), {
    headers: {
      "Content-Length": String(size),
      "Content-Type": mime,
      "Accept-Ranges": "bytes",
    },
  });
}
