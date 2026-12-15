// "Publish a Service in 10 Minutes" CLI validator & scaffolder.
// Usage:
//   node tools/new-service.mjs --validate services/foodbank.json
//   node tools/new-service.mjs --validate-all
//   node tools/new-service.mjs --init my_service_id
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATE = path.join(ROOT, "starter-kit", "service.template.json");

/** Relative luminance of a #rrggbb hex color (WCAG 2.1). */
export function hexLuminance(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(String(hex || ""))) {
    return null;
  }
  const channels = [1, 3, 5].map((i) => {
    const srgb = parseInt(hex.slice(i, i + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** Contrast ratio against white (#ffffff), used by runtime buttons and user chat bubbles. */
export function contrastWithWhite(hex) {
  const lum = hexLuminance(hex);
  return lum === null ? 0 : 1.05 / (lum + 0.05);
}

/** Validate a service JSON object and return { ok, errors }. */
export function validateServiceConfig(svc) {
  const errors = [];
  if (!svc || typeof svc !== "object") {
    return { ok: false, errors: ["Service definition must be a JSON object."] };
  }
  if (!/^[a-z][a-z0-9_]{2,48}$/.test(String(svc.id || ""))) {
    errors.push("id must be lowercase snake_case (3–49 chars), e.g. 'harbor_food_pantry'.");
  }
  for (const key of ["name", "tagline", "description", "about", "address", "phone", "referral", "notes"]) {
    if (typeof svc[key] !== "string" || !svc[key].trim()) {
      errors.push(`Missing non-empty string '${key}'.`);
    }
  }
  const ratio = contrastWithWhite(svc.color);
  if (ratio < 4.5) {
    errors.push(`color '${svc.color}' has ${ratio.toFixed(2)}:1 contrast with white text; need at least 4.5:1 (WCAG AA).`);
  }
  for (const listKey of ["hours", "offerings", "bring", "fields", "rules", "cannot", "sampleQueries"]) {
    if (!Array.isArray(svc[listKey]) || !svc[listKey].length) {
      errors.push(`'${listKey}' must be a non-empty array.`);
    }
  }
  const fieldIds = new Set((svc.fields || []).map((f) => f.id));
  for (const f of svc.fields || []) {
    if (!f.id || !f.label || !["enum", "integer"].includes(f.type) || !Array.isArray(f.options) || !f.options.length) {
      errors.push(`Invalid field entry '${f?.id || "(unnamed)"}': needs id, label, type ('enum'|'integer'), and options[].`);
    }
  }
  for (const r of svc.rules || []) {
    if (!fieldIds.has(r.field)) {
      errors.push(`Rule references unknown field '${r.field}'.`);
    }
    if (!r.needs || !r.pass || !r.fail) {
      errors.push(`Rule for '${r.field}' must define 'needs', 'pass', and 'fail' explanations.`);
    }
  }
  if (svc.status && !["open", "limited", "closed", "unknown"].includes(svc.status.state)) {
    errors.push(`status.state '${svc.status.state}' must be open, limited, closed, or unknown.`);
  }
  return { ok: errors.length === 0, errors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [flag, arg] = process.argv.slice(2);
  if (flag === "--init" && arg) {
    const cleanId = arg.toLowerCase().replace(/[^a-z0-9_]/g, "_");
    const target = path.join(ROOT, "services", `${cleanId}.json`);
    if (fs.existsSync(target)) {
      console.error(`Refusing to overwrite existing ${target}`);
      process.exit(1);
    }
    const tpl = JSON.parse(fs.readFileSync(TEMPLATE, "utf8"));
    tpl.id = cleanId;
    fs.writeFileSync(target, JSON.stringify(tpl, null, 2) + "\n");
    console.log(`Created ${target}\nNext: edit the facts/rules, then run: node tools/build-all.mjs`);
    process.exit(0);
  }

  const files = flag === "--validate-all"
    ? [TEMPLATE, ...fs.readdirSync(path.join(ROOT, "services")).filter((n) => n.endsWith(".json")).map((n) => path.join(ROOT, "services", n))]
    : flag === "--validate" && arg
      ? [path.resolve(arg)]
      : [];

  if (!files.length) {
    console.error("Usage:\n  node tools/new-service.mjs --validate <file.json>\n  node tools/new-service.mjs --validate-all\n  node tools/new-service.mjs --init <new_service_id>");
    process.exit(1);
  }

  let failed = false;
  for (const file of files) {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    const res = validateServiceConfig(data);
    console.log(`${res.ok ? "ok  " : "FAIL"} ${path.relative(ROOT, file)} (white contrast ${contrastWithWhite(data.color).toFixed(2)}:1)`);
    for (const err of res.errors) {
      console.log(`     ERROR: ${err}`);
    }
    failed ||= !res.ok;
  }
  process.exit(failed ? 1 : 0);
}
