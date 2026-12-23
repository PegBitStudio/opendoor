// Assembles the Front Door hub: hub-src/ + the organizers' runtime and mount script,
// with the disclosure guard wired into the consent card. Output: sites/frontdoor/.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKILL = path.resolve(ROOT, "..", "starter", "skills", "agentify-website");
const SRC = path.join(ROOT, "hub-src");
const OUT = path.join(ROOT, "sites", "frontdoor");

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true });
fs.cpSync(path.join(SKILL, "runtime"), path.join(OUT, "runtime"), { recursive: true });
const tpl = path.join(SKILL, "templates");

// Page: put the assistant section in.
const section = fs.readFileSync(path.join(tpl, "assistant-section.html"), "utf8")
  .replace(/<!--[\s\S]*?-->\s*/, "")
  .replace("Ask <Site name>", "Ask Front Door")
  .replace("TODO: one sentence on what the assistant can do here.", "Describe your situation. Front Door asks the services for you and writes a short plan. It asks your OK before it contacts each one.");
const indexFile = path.join(OUT, "index.html");
fs.writeFileSync(indexFile, fs.readFileSync(indexFile, "utf8").replace("__ASSISTANT__", section));

// Styles: add the assistant's stylesheet.
const cssFile = path.join(OUT, "styles.css");
fs.writeFileSync(cssFile, fs.readFileSync(cssFile, "utf8") + "\n" + fs.readFileSync(path.join(tpl, "assistant.css"), "utf8"));

// Mount script: the starter's template, plus the guard on the consent card.
let site = fs.readFileSync(path.join(tpl, "site.js"), "utf8").replaceAll("\r\n", "\n");
const patches = [
  [/import \{ App \} from "\.\/script\.js";\n/, 'import { Guard } from "./js/guard.js";\n'],
  [/static GREETING = ".*?";/, 'static GREETING = "Hi. Tell me what is going on and I will ask the right Alder Bay services for you. I only share the facts you have allowed for each one, and I ask your OK before contacting any of them. An AI service reads this chat to answer you, so leave out anything you do not want it to see.";'],
  [/static DIALOGS = \{[\s\S]*?\n  \};/, "static DIALOGS = {};"],
  [
    /static async consent\(info\) \{\n/,
    `static async consent(info) {
    // The disclosure guard: if the request mentions a fact the visitor has not allowed for
    // this service, decline before the card is even shown, record it, and say so.
    const inspection = Guard.inspect(info);
    if (inspection.decision === "decline") {
      Guard.record(info, inspection, "decline");
      AssistantMount.guardNote(Guard.blockedMessage(inspection));
      return "decline";
    }
`,
  ],
  [
    /AssistantMount\.focusConsentCard\(\);\n    const decision/,
    `AssistantMount.explainCard(info, inspection);
    AssistantMount.focusConsentCard();
    const decision`,
  ],
  [
    /  \/\*\*\n   \* Name the newest consent card/,
    `  /**
   * Show the whole request on the newest card (the runtime cuts it at 140 characters),
   * and warn when it mentions a private fact that is switched off for this service.
   */
  static explainCard(info, inspection) {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const request = card ? card.querySelector(".ns-consent-req") : null;
    if (!request) {
      return;
    }
    request.textContent = "\u201c" + info.requestText + "\u201d";
    // Every contact is asked about again, so do not offer a button that says otherwise.
    card.querySelector('[data-d="always"]')?.remove();
    const warning = Guard.reviewMessage(inspection);
    if (warning) {
      const note = document.createElement("div");
      note.className = "guard-warning";
      note.textContent = warning;
      request.after(note);
    }
  }

  /**
   * Tell the visitor in the chat that the guard stopped a request.
   */
  static guardNote(text) {
    const list = document.querySelector("#ns-msgs");
    if (list) {
      const note = document.createElement("div");
      note.className = "ns-msg bot guard-warning";
      note.setAttribute("role", "status");
      note.textContent = text;
      list.append(note);
      list.scrollTop = list.scrollHeight;
    }
  }

  /**
   * Name the newest consent card`,
  ],
  [
    /AssistantMount\.keepFocusInChat\(\);\n    return decision;/,
    `AssistantMount.keepFocusInChat();
    Guard.record(info, inspection, decision);
    // Never remember "always": every contact must pass the guard and show its card.
    return decision === "always" ? "allow" : decision;`,
  ],
];
for (const [pattern, replacement] of patches) {
  if (!pattern.test(site)) {
    throw new Error(`Template changed: could not patch ${pattern}`);
  }
  site = site.replace(pattern, replacement);
}
fs.writeFileSync(path.join(OUT, "site.js"), site);

// Default AI: the capped proxy. Visitors who add their own key use byok_router instead.
const config = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8"));
const manifestFile = path.join(OUT, "agent-manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
manifest.llm_router = { base_url: config.llmProxy, publisher_funded: true, mock: false, byok_router: config.byokRouter };
fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");

fs.writeFileSync(path.join(OUT, "links.json"), JSON.stringify({ version: 1, networks: { front_door: {} } }, null, 2) + "\n");

// Stamp sw.js CACHE_NAME with a content digest of the generated Front Door assets so
// repeat visitors never receive a stale HTML/CSS/JS shell after a UI or logic update.
const swPath = path.join(OUT, "sw.js");
const swRaw = fs.readFileSync(swPath, "utf8");
const assetMatch = /CORE_ASSETS\s*=\s*\[([\s\S]*?)\];/.exec(swRaw);
if (assetMatch) {
  const hash = crypto.createHash("sha256");
  const assets = [...assetMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  for (const rel of assets) {
    if (rel.endsWith(".network.json")) continue; // compiled right after generate-hub.mjs
    const clean = rel === "./" ? "index.html" : rel.replace(/^\.\//, "");
    const full = path.join(OUT, ...clean.split("/"));
    if (fs.existsSync(full)) {
      hash.update(rel + "\0");
      hash.update(fs.readFileSync(full));
    }
  }
  const digest = hash.digest("hex").slice(0, 8);
  const stamped = swRaw.replace(
    /const CACHE_NAME = "[^"]+";/,
    `const CACHE_NAME = "opendoor-frontdoor-v3-${digest}";`
  );
  fs.writeFileSync(swPath, stamped);

  // Also stamp ?v=<digest> onto styles.css and script.js in generated index.html so any
  // visitor with an older Service Worker immediately fetches fresh CSS/JS without waiting.
  const stampedIndex = fs.readFileSync(indexFile, "utf8")
    .replace('href="styles.css"', `href="styles.css?v=${digest}"`)
    .replace('src="script.js"', `src="script.js?v=${digest}"`);
  fs.writeFileSync(indexFile, stampedIndex);
}
console.log("generated frontdoor");
