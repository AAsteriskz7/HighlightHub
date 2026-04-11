import { createReadStream, statSync, existsSync } from "fs";
import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";
import {
  mimeForVideoPath,
  resolveVideoFilePath,
} from "@/lib/mediaRoots";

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
    let start = match[1] ? parseInt(match[1], 10) : 0;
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
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
    return new NextResponse(webStream, {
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
  const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
  return new NextResponse(webStream, {
    headers: {
      "Content-Length": String(size),
      "Content-Type": mime,
      "Accept-Ranges": "bytes",
    },
  });
}
