// Regenerates every site and runs the organizers' build and check on each one.
// Usage: node tools/build-all.mjs [--check]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILD = path.resolve(ROOT, "..", "starter", "skills", "agentify-website", "scripts", "build_network.mjs");
const checkOnly = process.argv.includes("--check");

function run(args) {
  const result = spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8" });
  return { code: result.status, out: (result.stdout || "") + (result.stderr || "") };
}

if (!checkOnly) {
  run([path.join("tools", "generate.mjs")]);
  run([path.join("tools", "generate-hub.mjs")]);
}

// Vercel reads this file. Public agent files must be readable from other sites' pages
// (that is how Front Door loads a service's network).
for (const id of fs.readdirSync(path.join(ROOT, "sites"))) {
  fs.rmSync(path.join(ROOT, "sites", id, "_headers"), { force: true });
  fs.writeFileSync(path.join(ROOT, "sites", id, "vercel.json"), JSON.stringify({
    headers: [{
      source: "/(.*)",
      headers: [
        { key: "Access-Control-Allow-Origin", value: "*" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    }],
  }, null, 2) + "\n");
}

let failed = false;
for (const id of fs.readdirSync(path.join(ROOT, "sites"))) {
  const dir = path.join("sites", id);
  const network = id === "frontdoor" ? "front_door" : id;
  const args = [BUILD, path.join(dir, `${network}.hocon`), "--manifest", path.join(dir, "agent-manifest.json")];
  if (checkOnly) {
    args.push("--check");
  }
  const { code, out } = run(args);
  const lines = out.split("\n").filter((l) => /^(ERROR|WARNING|OK):/.test(l));
  console.log(`${code === 0 ? "ok  " : "FAIL"} ${id}`);
  for (const line of lines.filter((l) => !l.includes('No "cruse" block'))) {
    console.log("     " + line);
  }
  failed ||= code !== 0;
}
process.exit(failed ? 1 : 0);
