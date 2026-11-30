// Open a Cmd-clicked link in the preview, or pass it on to the OS opener.
// Pure, so node --test covers it. No imports.

// Extensions the preview cannot show: they would open as garbage in the code
// viewer.
export const BINARY = [
  "zip", "gz", "tgz", "bz2", "xz", "7z", "dmg", "pkg", "app", "iso",
  "exe", "dll", "so", "dylib", "o", "a", "class", "jar",
  "mov", "mp4", "m4v", "mkv", "avi", "mp3", "wav", "flac",
  "ttf", "otf", "woff", "woff2", "sqlite", "db",
];

const extension = (path) => {
  const name = path.split("/").pop() ?? "";
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};

// link: the click's `link`. isDir: the path is a directory.
export function decide(link, isDir) {
  if (link.kind !== "file" || link.path == null || isDir) return "pass";
  return BINARY.includes(extension(link.path)) ? "pass" : "open";
}
