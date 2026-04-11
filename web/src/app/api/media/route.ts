import { mkdir, readdir } from "fs/promises";
import { existsSync } from "fs";
import { NextRequest, NextResponse } from "next/server";
import {
  isSafeNewFolderName,
  isVideoFileName,
  listMediaFolderIds,
  resolveFolderDir,
} from "@/lib/mediaRoots";

async function folderPayload(id: string) {
  const dir = resolveFolderDir(id);
  if (!dir) {
    return { id, videos: [] as { name: string; streamUrl: string }[] };
  }
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    const names = entries
      .filter((e) => e.isFile() && isVideoFileName(e.name))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    return {
      id,
      videos: names.map((name) => ({
        name,
        streamUrl: `/api/media/stream?folder=${encodeURIComponent(id)}&file=${encodeURIComponent(name)}`,
      })),
    };
  } catch {
    return { id, videos: [] as { name: string; streamUrl: string }[] };
  }
}

export async function GET() {
  const ids = await listMediaFolderIds();
  const folders = await Promise.all(ids.map((id) => folderPayload(id)));
  return NextResponse.json({ folders });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const name =
    typeof body === "object" &&
    body !== null &&
    "name" in body &&
    typeof (body as { name: unknown }).name === "string"
      ? (body as { name: string }).name.trim()
      : "";

  if (!isSafeNewFolderName(name)) {
    return NextResponse.json(
      {
        error:
          "Invalid folder name. Use letters, numbers, spaces, dot, underscore, or hyphen (max 79 characters).",
      },
      { status: 400 },
    );
  }

  const dir = resolveFolderDir(name);
  if (!dir) {
    return NextResponse.json({ error: "Invalid folder path" }, { status: 400 });
  }

  if (existsSync(dir)) {
    return NextResponse.json(
      { error: "A folder with that name already exists." },
      { status: 409 },
    );
  }

  try {
    await mkdir(dir, { recursive: false });
  } catch {
    return NextResponse.json({ error: "Could not create folder." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, id: name });
}
