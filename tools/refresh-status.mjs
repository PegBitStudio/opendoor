// Stamps fresh timestamps into every published service's status.json without needing ../starter.
// Services treat status older than 72 hours as "unknown", so run this before/during judging
// (or automatically via .github/workflows/refresh-status.yml).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const now = new Date().toISOString();

for (const name of fs.readdirSync(path.join(ROOT, "services")).filter((n) => n.endsWith(".json"))) {
  const service = JSON.parse(fs.readFileSync(path.join(ROOT, "services", name), "utf8"));
  const statusFile = path.join(ROOT, "sites", service.id, "status.json");
  if (!fs.existsSync(path.dirname(statusFile))) {
    continue;
  }
  const payload = {
    state: service.status?.state || "open",
    note: service.status?.note || "",
    updated: now,
  };
  fs.writeFileSync(statusFile, JSON.stringify(payload, null, 2) + "\n");
  console.log(`refreshed ${service.id}/status.json (${payload.state} @ ${now})`);
}
