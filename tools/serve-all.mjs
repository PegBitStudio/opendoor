// Serves all five Open Door sites locally with the headers the runtime needs.
//   Front Door  http://localhost:8090
//   Food bank   http://127.0.0.1:8091   Clinic  :8092   Legal aid  :8093   Rides  :8094
// Press Ctrl+C to stop them all.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SERVE = path.resolve(ROOT, "..", "starter", "skills", "agentify-website", "scripts", "serve_site.mjs");
const SITES = [
  ["frontdoor", 8090, "localhost"],
  ["alder_bay_food_bank", 8091, "127.0.0.1"],
  ["alder_bay_clinic", 8092, "127.0.0.1"],
  ["alder_bay_legal_aid", 8093, "127.0.0.1"],
  ["alder_bay_rides", 8094, "127.0.0.1"],
];

const children = SITES.map(([dir, port, host]) =>
  spawn(process.execPath, [SERVE, path.join(ROOT, "sites", dir), "--port", String(port), "--open-as", host], { stdio: "inherit" }));
process.on("SIGINT", () => {
  children.forEach((c) => c.kill());
  process.exit(0);
});
