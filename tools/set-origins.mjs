// Switch every site address between local testing and the public Vercel sites.
// Usage: node tools/set-origins.mjs public|local   then: node tools/build-all.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAP = {
  alder_bay_food_bank: ["http://127.0.0.1:8091", "https://opendoor-alderbayfoodbank.vercel.app"],
  alder_bay_clinic: ["http://127.0.0.1:8092", "https://opendoor-alderbayclinic.vercel.app"],
  alder_bay_legal_aid: ["http://127.0.0.1:8093", "https://opendoor-alderbaylegalaid.vercel.app"],
  alder_bay_rides: ["http://127.0.0.1:8094", "https://opendoor-alderbayrides.vercel.app"],
};
const HUB = ["http://localhost:8090", "https://opendoor-frontdoor.vercel.app"];
const FILES = ["hub-src/agent-manifest.json", "hub-src/front_door.hocon", "hub-src/js/catalog.js"];

const mode = process.argv[2];
if (!["public", "local"].includes(mode)) {
  console.error("Usage: node tools/set-origins.mjs public|local");
  process.exit(1);
}
const [from, to] = mode === "public" ? [0, 1] : [1, 0];
for (const file of FILES) {
  const full = path.join(ROOT, file);
  let text = fs.readFileSync(full, "utf8");
  for (const pair of Object.values(MAP)) {
    text = text.split(pair[from]).join(pair[to]);
  }
  fs.writeFileSync(full, text);
}
// The services only share their two read actions with the Front Door origin.
fs.writeFileSync(path.join(ROOT, "hub-origin.txt"), HUB[to] + "\n");
console.log(`Origins set to ${mode}. Front Door is ${HUB[to]}`);
