import path from "path";
import { readdir } from "fs/promises";

/** Shown first when present (stable product order). */
export const FOLDER_SORT_PRIORITY = ["BasketballVids", "FootballVids"] as const;

const VIDEO_EXT_RE = /\.(mp4|webm|mov|mkv|avi|m4v)$/i;

/** Repo-root dirs that are never treated as user media folders. */
const RESERVED_ROOT_DIR_NAMES = new Set(
  [
    "web",
    "static",
    "src",
    "node_modules",
    ".git",
    "__pycache__",
    ".venv",
    "venv",
    "videos",
    ".github",
    "dist",
    "build",
    ".next",
    ".cursor",
    ".codex",
  ].map((s) => s.toLowerCase()),
);

const MEDIA_FOLDER_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9 _.-]{0,78}$/;

export function getMediaRepoRoot(): string {
  const fromEnv = process.env.MEDIA_ROOT?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.resolve(process.cwd(), "..");
}

export function isSafeNewFolderName(name: string): boolean {
  const t = name.trim();
  if (!MEDIA_FOLDER_NAME_RE.test(t)) return false;
  if (RESERVED_ROOT_DIR_NAMES.has(t.toLowerCase())) return false;
  return true;
}

export function isVideoFileName(name: string): boolean {
  return VIDEO_EXT_RE.test(name);
}

function isReservedDirName(name: string): boolean {
  return RESERVED_ROOT_DIR_NAMES.has(name.toLowerCase());
}

export async function listMediaFolderIds(): Promise<string[]> {
  const root = getMediaRepoRoot();
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const ids = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .filter((name) => isSafeNewFolderName(name) && !isReservedDirName(name));
  return sortFolderIds(ids);
}

export function sortFolderIds(ids: string[]): string[] {
  const priority = new Map<string, number>(
    FOLDER_SORT_PRIORITY.map((id, i) => [id, i]),
  );
  return [...ids].sort((a, b) => {
    const pa = priority.has(a) ? priority.get(a)! : Number.POSITIVE_INFINITY;
    const pb = priority.has(b) ? priority.get(b)! : Number.POSITIVE_INFINITY;
    if (pa !== pb) return pa - pb;
    return a.localeCompare(b, undefined, { sensitivity: "base" });
  });
}

export function resolveFolderDir(folderId: string): string | null {
  if (!isSafeNewFolderName(folderId)) return null;
  if (isReservedDirName(folderId)) return null;
  const root = getMediaRepoRoot();
  const dir = path.join(root, folderId);
  const normalizedRoot = path.resolve(root) + path.sep;
  const normalizedDir = path.resolve(dir);
  if (!normalizedDir.startsWith(normalizedRoot)) return null;
  return normalizedDir;
}

export function resolveVideoFilePath(
  folderId: string,
  fileName: string,
): string | null {
  if (
    !fileName ||
    fileName !== path.basename(fileName) ||
    fileName.includes("..") ||
    /[/\\]/.test(fileName)
  ) {
    return null;
  }
  if (!isVideoFileName(fileName)) return null;
  const dir = resolveFolderDir(folderId);
  if (!dir) return null;
  const full = path.resolve(path.join(dir, fileName));
  const rel = path.relative(dir, full);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return full;
}

export function mimeForVideoPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".mkv": "video/x-matroska",
    ".avi": "video/x-msvideo",
    ".m4v": "video/x-m4v",
  };
  return map[ext] ?? "application/octet-stream";
}
