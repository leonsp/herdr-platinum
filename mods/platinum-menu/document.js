// Read the layout document from the owning Herdr Core, over `hc connect`.
// The request travels on stdin as one JSON-RPC line. Idea from
// stefanoginella/herdr-powertools (pane-menu).
import { appHome, readTextFile, exec } from "herdr";

// Try a configured core path, then herdr-core, then hc: the first that
// reports "hc " from --version gets the request.
const CONNECT = `case "$2" in "~/"*) set -- "$1" "$HOME/\${2#??}";; esac
for core in "$2" herdr-core hc; do
  [ -n "$core" ] || continue
  case "$("$core" --version 2>/dev/null)" in
    "hc "*) printf '%s\\n' "$1" | "$core" connect; exit $?;;
  esac
done
exit 1`;

export async function readLayoutDocument(machine) {
  const request = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "doc.get",
    params: { name: "herdr-app", ...(machine ? { on: machine } : {}) },
  });
  const text = await readTextFile(`${appHome()}/settings.json`);
  const core = JSON.parse(text || "{}")?.core;
  const r = await exec("sh", ["-c", CONNECT, "equalize", request, typeof core === "string" ? core : ""], { timeout: 5000 });
  if (r.code !== 0) throw new Error("Cannot connect to Herdr Core");
  const reply = JSON.parse(r.stdout);
  if (reply.id !== 1 || reply.error || !reply.result?.value) throw new Error("Cannot read the layout");
  return reply.result.value;
}
