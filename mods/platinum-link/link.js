// Cmd-click on a file path in a terminal: show it in a cria-file-preview split
// beside the focused pane. URLs, directories, binaries and remote paths pass
// to the OS opener (see decide.js).
import { run, exec } from "herdr";
import { decide } from "./decide.js";

export async function handleLink(click) {
  const { link, source } = click;
  if (link.kind !== "file" || link.path == null) return "pass";
  const on = source.machine ?? null;
  // A failed or missing test counts as "not a directory".
  const dir = await exec("test", ["-d", link.path], { on }).catch(() => null);
  if (decide(link, dir?.code === 0) !== "open") return "pass";
  run("pane.split", { direction: "right", mod: "cria-file-preview", props: { file: link.path, on } });
  return "handled";
}
