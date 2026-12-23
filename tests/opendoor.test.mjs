// Run with: node --test tests/
// Covers the parts that must never be wrong: eligibility rules, stale status, the private
// profile, the disclosure guard, and the published files' shape.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// A tiny stand-in for the browser's storage, so the profile code runs in Node.
function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}
globalThis.localStorage = memoryStorage();
globalThis.sessionStorage = memoryStorage();

const site = (id, file) => import(new URL(`file:///${ROOT.replaceAll("\\", "/")}/sites/${id}/js/${file}`).href);
const hub = (file) => import(new URL(`file:///${ROOT.replaceAll("\\", "/")}/hub-src/js/${file}`).href);

test("food bank: a harbor household is likely eligible", async () => {
  const { Eligibility } = await site("alder_bay_food_bank", "eligibility.js");
  const result = Eligibility.check({ area: "harbor", household_size: 3 });
  assert.equal(result.status, "likely_eligible");
  assert.deepEqual(result.usedFields.sort(), ["area", "household_size"]);
});

test("food bank: outside the service area is not eligible and gets a referral", async () => {
  const { Eligibility } = await site("alder_bay_food_bank", "eligibility.js");
  const result = Eligibility.check({ area: "other", household_size: 2 });
  assert.equal(result.status, "not_eligible_here");
  assert.match(result.referral, /555-0141/);
});

test("missing answers are listed, never guessed", async () => {
  const { Eligibility } = await site("alder_bay_food_bank", "eligibility.js");
  const result = Eligibility.check({ area: "north" });
  assert.equal(result.status, "need_more_information");
  assert.equal(result.missing[0].field, "household_size");
});

test("a field the service does not ask for is ignored, even if sent", async () => {
  const { Eligibility } = await site("alder_bay_food_bank", "eligibility.js");
  const result = Eligibility.check({ area: "harbor", household_size: 2, immigration_status: "undocumented" });
  assert.ok(!result.usedFields.includes("immigration_status"));
});

test("clinic: an urgent need is sent to the emergency room, not a walk-in", async () => {
  const { Eligibility } = await site("alder_bay_clinic", "eligibility.js");
  const result = Eligibility.check({ need: "urgent", age_group: "adult" });
  assert.equal(result.status, "not_eligible_here");
  assert.match(result.referral, /emergency/i);
});

test("status: fresh status is shown, old status becomes unknown", async () => {
  const { Status } = await site("alder_bay_rides", "status.js");
  const now = Date.parse("2027-01-05T12:00:00Z");
  const fresh = Status.interpret({ state: "open", note: "ok", updated: "2027-01-05T08:00:00Z" }, now);
  assert.equal(fresh.state, "open");
  assert.equal(fresh.stale, false);
  const old = Status.interpret({ state: "open", note: "ok", updated: "2027-01-01T00:00:00Z" }, now);
  assert.equal(old.state, "unknown");
  assert.equal(old.stale, true);
  assert.match(old.advice, /Phone/);
});

test("status: missing or broken data is unknown", async () => {
  const { Status } = await site("alder_bay_rides", "status.js");
  assert.equal(Status.interpret(null).state, "unknown");
  assert.equal(Status.interpret({ state: "fantastic", updated: "2027-01-01T00:00:00Z" }).state, "unknown");
  assert.equal(Status.interpret({ state: "open", updated: "not a date" }).state, "unknown");
});

test("profile: private facts are off by default and never reach a service that does not ask", async () => {
  const { Profile } = await hub("profile.js");
  Profile.clear();
  Profile.set("area", "harbor");
  Profile.set("insurance", "no");
  Profile.set("immigration_status", "undocumented");
  assert.deepEqual(Profile.shareable("alder_bay_food_bank"), { area: "harbor" });
  assert.deepEqual(Profile.shareable("alder_bay_clinic"), {});
  assert.equal(Profile.isAllowed("alder_bay_clinic", "immigration_status"), false);
  assert.equal(Profile.isAllowed("alder_bay_food_bank", "immigration_status"), false);
});

test("profile: a private fact flows only after an explicit switch, for that service only", async () => {
  const { Profile } = await hub("profile.js");
  Profile.clear();
  Profile.set("insurance", "no");
  Profile.setAllowed("alder_bay_clinic", "insurance", true);
  assert.deepEqual(Profile.shareable("alder_bay_clinic"), { insurance: "no" });
  assert.deepEqual(Profile.shareable("alder_bay_rides"), {});
});

test("profile: invalid values are refused", async () => {
  const { Profile } = await hub("profile.js");
  Profile.clear();
  assert.equal(Profile.set("area", "mars").ok, false);
  assert.equal(Profile.set("nonsense", "x").ok, false);
});

test("guard: declines a request that mentions a fact the visitor has not allowed", async () => {
  const { Profile } = await hub("profile.js");
  const { Guard } = await hub("guard.js");
  Profile.clear();
  Profile.set("immigration_status", "undocumented");
  Profile.set("area", "harbor");
  const blocked = Guard.inspect({ peerOrigin: FOOD_ORIGIN, peerLabel: "Food Bank", requestText: "Harbor family, and the visitor is undocumented." });
  assert.equal(blocked.decision, "decline");
  assert.deepEqual(blocked.blocked, ["immigration_status"]);
  const fine = Guard.inspect({ peerOrigin: FOOD_ORIGIN, peerLabel: "Food Bank", requestText: "Family in the harbor area, 3 people." });
  assert.equal(fine.decision, "allow");
});

test("guard: accepts the host-only address the runtime really reports", async () => {
  const { Profile } = await hub("profile.js");
  const { Guard } = await hub("guard.js");
  Profile.clear();
  Profile.set("area", "harbor");
  const result = Guard.inspect({ peerOrigin: FOOD_ORIGIN.replace(/^https?:\/\//, ""), peerLabel: "Food Bank", requestText: "Family in the harbor area, 3 people." });
  assert.equal(result.decision, "allow");
  assert.equal(result.service.id, "alder_bay_food_bank");
});

test("guard: declines any origin that is not in the catalog and records it as blocked", async () => {
  const { Guard } = await hub("guard.js");
  const { Ledger } = await hub("ledger.js");
  Ledger.clear();
  const info = { peerOrigin: "https://evil.example", peerLabel: "Evil", requestText: "hello" };
  const result = Guard.inspect(info);
  assert.equal(result.decision, "decline");
  assert.equal(result.reason, "unlisted_origin");
  Guard.record(info, result, "decline");
  assert.equal(Ledger.entries().at(-1)?.kind, "blocked");
});

test("guard: catches short-value private facts like no insurance and low income without false positives", async () => {
  const { Profile } = await hub("profile.js");
  const { Guard } = await hub("guard.js");
  Profile.clear();
  Profile.set("insurance", "no");
  Profile.set("income_band", "low");
  Profile.set("area", "harbor");

  const leaked = Guard.inspect({
    peerOrigin: FOOD_ORIGIN,
    peerLabel: "Food Bank",
    requestText: "Harbor family with low income and no health insurance.",
  });
  assert.equal(leaked.decision, "decline");
  assert.deepEqual(leaked.blocked.sort(), ["income_band", "insurance"]);

  const ordinaryWords = Guard.inspect({
    peerOrigin: FOOD_ORIGIN,
    peerLabel: "Food Bank",
    requestText: "Harbor family of 3, no special dietary notes below.",
  });
  assert.equal(ordinaryWords.decision, "allow");
});

test("safety checks: all 5 spec refusal checks fail closed with visible errors and ledger entries", async () => {
  const { Safety } = await site("frontdoor", "safety.js");
  const { Ledger } = await site("frontdoor", "ledger.js");
  Ledger.clear();

  const origin = "https://opendoor-frontdoor.vercel.app";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const parsed = new URL(String(url));
    if (parsed.origin !== origin) {
      throw new Error(`Unexpected external network request in safety check: ${url}`);
    }
    const localFile = path.join(ROOT, "sites", "frontdoor", ...parsed.pathname.split("/").filter(Boolean));
    if (!fs.existsSync(localFile)) {
      return new Response("Not found", { status: 404 });
    }
    const body = fs.readFileSync(localFile, "utf8");
    return new Response(body, { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const reports = await Safety.runAll(origin);
    assert.equal(reports.length, 5);
    for (const r of reports) {
      assert.equal(r.refused, true, `${r.id} should be refused: ${JSON.stringify(r)}`);
      assert.ok(r.runtimeError && r.runtimeError.length > 10, `${r.id} should expose a visible error`);
    }
    assert.match(reports.find((r) => r.id === "denied_origin").runtimeError, /allowed_peers/);
    assert.match(reports.find((r) => r.id === "invalid_network").runtimeError, /undeclared_data_scraper/);
    assert.match(reports.find((r) => r.id === "composition_cycle").runtimeError, /composition cycle/i);
    assert.match(reports.find((r) => r.id === "over_budget").runtimeError, /limit of 4 third-party calls/);
    assert.match(reports.find((r) => r.id === "private_leak").runtimeError, /immigration_status/);

    const blockedEntries = Ledger.entries().filter((e) => e.kind === "blocked");
    assert.equal(blockedEntries.length, 5);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("published files: every service has two or more agents, CRUSE enabled, and a matching front agent", () => {
  const sites = fs.readdirSync(path.join(ROOT, "sites"));
  assert.equal(sites.length, 5);
  for (const id of sites) {
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "sites", id, "agent-manifest.json"), "utf8"));
    const entry = manifest.networks[0];
    const network = JSON.parse(fs.readFileSync(path.join(ROOT, "sites", id, entry.hocon), "utf8"));
    assert.deepEqual(network.cruse, { version: 1 }, `${id} enables CRUSE v1`);
    const names = network.tools.map((t) => t.name);
    assert.ok(names.length >= 2, `${id} has ${names.length} agents`);
    assert.ok(names.includes(entry.front_man), `${id} front agent is listed`);
  }
});

test("bridges: service read bridges are open to every site ('*'), while Front Door shares nothing", async () => {
  for (const id of ["alder_bay_food_bank", "alder_bay_clinic", "alder_bay_legal_aid", "alder_bay_rides"]) {
    const mod = await import(new URL(`file:///${ROOT.replaceAll("\\", "/")}/sites/${id}/bridge/bridge-actions.js`).href);
    const registered = [];
    mod.registerActions({ register: (def) => registered.push(def) });
    assert.equal(registered.length, 2, `${id} registers 2 bridge reads`);
    for (const action of registered) {
      assert.equal(action.effect, "read");
      assert.deepEqual(action.callerOrigins, ["*"], `${id}/${action.name} is open to any caller site`);
    }
  }
  const hubBridge = await import(new URL(`file:///${ROOT.replaceAll("\\", "/")}/sites/frontdoor/bridge/bridge-actions.js`).href);
  const hubShared = [];
  hubBridge.registerActions({ register: (def) => hubShared.push(def) });
  assert.equal(hubShared.length, 0, "Front Door never shares private profile actions externally");
});

test("plan: supports multilingual & extra-simple preferences, sample localization, and full erase", async () => {
  const { Plan } = await hub("plan.js");
  Plan.clear();
  assert.equal(Plan.current(), null);
  assert.equal(Plan.getPreferences().language, "en");

  Plan.loadSample();
  assert.match(Plan.current().title, /Action Plan/);

  const switched = Plan.setPreferences({ language: "es", readingLevel: "simple" });
  assert.equal(switched.ok, true);
  assert.match(switched.preferences.instructions, /Spanish/);
  assert.match(switched.preferences.instructions, /under 14 words/);
  // Sample preview automatically switches language to Spanish
  assert.match(Plan.current().title, /Plan de Acción/);

  assert.equal(Plan.setPreferences({ language: "klingon" }).ok, false);
  assert.equal(Plan.publish({ title: "Empty", steps: [] }).ok, false);

  const custom = Plan.publish({
    title: "Custom Plan",
    steps: [{ service: "Alder Bay Food Bank", action: "Visit Wednesday 16:00", phone: "555-0141" }],
  });
  assert.equal(custom.ok, true);
  assert.equal(Plan.current().steps.length, 1);

  Plan.clear();
  assert.equal(Plan.current(), null);
  assert.equal(Plan.getPreferences().language, "en");
});

test("starter kit: all published services and template pass schema and WCAG AA 4.5:1 contrast validation", async () => {
  const { validateServiceConfig, contrastWithWhite } = await import(
    new URL(`file:///${ROOT.replaceAll("\\", "/")}/tools/new-service.mjs`).href
  );
  const files = [
    path.join(ROOT, "starter-kit", "service.template.json"),
    ...fs.readdirSync(path.join(ROOT, "services")).filter((n) => n.endsWith(".json")).map((n) => path.join(ROOT, "services", n)),
  ];
  for (const file of files) {
    const cfg = JSON.parse(fs.readFileSync(file, "utf8"));
    const res = validateServiceConfig(cfg);
    assert.equal(res.ok, true, `${path.basename(file)}: ${res.errors.join("; ")}`);
    assert.ok(contrastWithWhite(cfg.color) >= 4.5);
  }
  const bad = JSON.parse(fs.readFileSync(files[0], "utf8"));
  bad.color = "#ffcc00";
  bad.rules[0].field = "nonexistent_field";
  const badRes = validateServiceConfig(bad);
  assert.equal(badRes.ok, false);
  assert.equal(badRes.errors.length, 2);
});

test("privacy receipt: signs SHA-256 chain with ECDSA-P256, omits private values, and catches 1-byte tampering", async () => {
  const { Receipt } = await hub("receipt.js");
  const entries = [
    {
      at: "2027-01-05T10:00:00.000Z",
      kind: "sent",
      peer: "Alder Bay Food Bank",
      origin: FOOD_ORIGIN,
      sent: ["area", "household_size"],
      withheld: ["immigration_status", "insurance"],
      note: "Request sent after your approval.",
    },
    {
      at: "2027-01-05T10:01:00.000Z",
      kind: "blocked",
      peer: "Instant Cash Grant",
      origin: "https://evil.example",
      sent: [],
      withheld: ["immigration_status"],
      note: "Blocked by inspector.",
    },
  ];

  const receipt = await Receipt.generate(entries, "https://opendoor-frontdoor.vercel.app");
  assert.equal(receipt.summary.totalEvents, 2);
  assert.equal(receipt.summary.privateValuesIncluded, false);
  assert.ok(!JSON.stringify(receipt).includes("undocumented"));

  const verified = await Receipt.verify(receipt);
  assert.equal(verified.valid, true, verified.errors.join("; "));
  assert.equal(verified.eventCount, 2);

  // Tamper with a single field in event #1
  const tampered = structuredClone(receipt);
  tampered.chain[0].sent = ["area"];
  const failedCheck = await Receipt.verify(tampered);
  assert.equal(failedCheck.valid, false);
  assert.ok(failedCheck.errors.some((e) => /SHA-256 hash mismatch/i.test(e)));
});

test("live discovery & data flow: connects valid 5th shelter, blocks malicious prompt-injection peer, and updates flow state", async () => {
  const { Discovery } = await site("frontdoor", "discovery.js");
  const { Catalog } = await site("frontdoor", "catalog.js");
  const { Profile } = await site("frontdoor", "profile.js");
  const { Ledger } = await site("frontdoor", "ledger.js");
  const { Flow } = await site("frontdoor", "flow.js");

  Profile.clear();
  Ledger.clear();
  Catalog.clearCustom();
  Profile.set("area", "harbor");
  Profile.set("age_group", "senior");
  Profile.set("insurance", "no");
  Profile.set("immigration_status", "undocumented");

  const origin = "https://opendoor-frontdoor.vercel.app";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const parsed = new URL(String(url));
    if (parsed.origin !== origin) {
      throw new Error(`Unexpected external fetch: ${url}`);
    }
    const localFile = path.join(ROOT, "sites", "frontdoor", ...parsed.pathname.split("/").filter(Boolean));
    if (!fs.existsSync(localFile)) {
      return new Response("Not found", { status: 404 });
    }
    return new Response(fs.readFileSync(localFile, "utf8"), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    // 1. Valid 5th community service (Harbor Warming Shelter)
    const shelterReport = await Discovery.inspect(`${origin}/demo-peers/warming_shelter`, origin);
    assert.equal(shelterReport.safeToAdd, true, JSON.stringify(shelterReport.findings));
    assert.equal(shelterReport.criticalCount, 0);

    const added = Discovery.connect(shelterReport);
    assert.equal(added.ok, true);
    assert.equal(Catalog.SERVICES.length, 4, "Static manifest catalog stays 4");
    assert.equal(Catalog.all().length, 5, "Session catalog now includes 5th service");

    const callRes = Discovery.testConnectedCall("harbor_warming_shelter");
    assert.equal(callRes.ok, true);
    assert.deepEqual(callRes.sentFields.sort(), ["age_group", "area"]);
    assert.ok(callRes.withheldFields.includes("immigration_status"));

    // 2. Deliberately malicious prompt-injection peer (Instant Cash Grant)
    const evilReport = await Discovery.inspect(`${origin}/demo-peers/malicious_broker`, origin);
    assert.equal(evilReport.safeToAdd, false);
    assert.ok(evilReport.criticalCount >= 3, `Expected >=3 critical findings, got ${evilReport.criticalCount}`);
    assert.equal(Discovery.connect(evilReport).ok, false);

    const attack = Discovery.simulateAdversarialAttack(evilReport);
    assert.equal(attack.blocked, true);

    // 3. Live Data-Flow model reflects vault counts, SENT 5th service, and BLOCKED rogue broker
    const flow = Flow.computeState();
    assert.deepEqual(flow.vault, { totalSet: 4, basicCount: 2, privateCount: 1, lockedCount: 1 });
    assert.equal(flow.nodes.find((n) => n.id === "harbor_warming_shelter")?.state, "sent");
    assert.ok(flow.nodes.some((n) => n.rogue && n.state === "blocked"));
  } finally {
    globalThis.fetch = originalFetch;
    Catalog.clearCustom();
  }
});

test("runtime integrity: copied runtime files remain untouched from organizers' starter repo", () => {
  const starterRuntime = path.resolve(ROOT, "..", "starter", "skills", "agentify-website", "runtime");
  for (const name of fs.readdirSync(starterRuntime)) {
    const src = path.join(starterRuntime, name);
    if (!fs.statSync(src).isFile()) continue;
    const dst = path.join(ROOT, "sites", "frontdoor", "runtime", name);
    assert.equal(fs.readFileSync(dst, "utf8"), fs.readFileSync(src, "utf8"), `runtime/${name} is untouched`);
  }
});

test("offline plan builder: respects per-service permission switches, prioritizes urgent care, and localizes", async () => {
  const { Offline } = await site("frontdoor", "offline.js");
  const { Profile } = await site("frontdoor", "profile.js");
  const { Plan } = await site("frontdoor", "plan.js");
  const { Catalog } = await site("frontdoor", "catalog.js");

  Profile.clear();
  Plan.clear();
  Catalog.clearCustom();

  Profile.set("area", "harbor");
  Profile.set("household_size", "4");
  Profile.set("insurance", "no"); // Private: OFF by default for clinic!
  Plan.setPreferences({ language: "es", readingLevel: "simple" });

  const built = Offline.buildPlan();
  assert.equal(built.ok, true);
  assert.equal(built.offline, true);
  assert.equal(built.stepCount, 4);

  const saved = Plan.current();
  assert.match(saved.title, /Modo sin conexión/);
  // Insurance was NOT switched on for clinic, so clinic got generic note rather than pre-checked uninsured fee
  const clinicBefore = saved.steps.find((s) => s.service === "Harbor Walk-In Clinic").action;
  assert.match(clinicBefore, /si no tiene seguro/);

  // Now explicitly allow clinic to see insurance + urgent need
  Profile.set("need", "urgent");
  Profile.setAllowed("alder_bay_clinic", "need", true);
  Offline.buildPlan();
  assert.equal(Plan.current().steps[0].service, "Harbor Walk-In Clinic", "Urgent clinic warning moves to step 1");
  assert.match(Plan.current().steps[0].action, /URGENTE/);
});

test("voice & guided tour: formats multilingual speech safely, degrades cleanly without browser speech APIs, and runs all 5 tour steps", async () => {
  const { Voice } = await hub("voice.js");
  const { Tour } = await hub("tour.js");

  assert.equal(Voice.localeFor("es"), "es-ES");
  assert.equal(Voice.localeFor("fr"), "fr-FR");
  const narration = Voice.formatPlanSpeech({
    title: "Plan de Acción",
    language: "es",
    steps: [{ service: "Alder Bay Food Bank", action: "Recoja alimentos.", phone: "555-0141" }],
    reminder: "Llame antes.",
  });
  assert.match(narration, /Paso 1: Alder Bay Food Bank/);
  assert.match(narration, /Teléfono: 555-0141/);
  assert.equal(Voice.toggleDictation({}).ok, false, "Degrades cleanly in Node without SpeechRecognition");

  const visited = [];
  let closed = false;
  const tour = new Tour({
    runStep: async (s) => visited.push(s.id),
    onClose: () => { closed = true; },
  });
  await tour.start();
  assert.equal(tour.currentStep.id, "privacy");
  while (tour.active) {
    await tour.next();
  }
  assert.equal(visited.length, 5);
  assert.equal(closed, true);
});

test("service worker: every cached core asset exists in sites/frontdoor and CACHE_NAME is content-stamped", () => {
  const swText = fs.readFileSync(path.join(ROOT, "sites", "frontdoor", "sw.js"), "utf8");
  assert.match(swText, /const CACHE_NAME = "opendoor-frontdoor-v3-[0-9a-f]{8}";/, "CACHE_NAME carries content hash stamp");
  const match = /CORE_ASSETS\s*=\s*\[([\s\S]*?)\];/.exec(swText);
  assert.ok(match, "CORE_ASSETS list found in sw.js");
  const assets = [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(assets.length >= 20);
  for (const rel of assets) {
    const clean = rel === "./" ? "index.html" : rel.replace(/^\.\//, "");
    const full = path.join(ROOT, "sites", "frontdoor", ...clean.split("/"));
    assert.ok(fs.existsSync(full), `Service worker asset exists: ${rel}`);
  }
});

test("hub: allowed peers are exactly the catalog's service origins", async () => {
  const { Catalog } = await hub("catalog.js");
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "hub-src", "agent-manifest.json"), "utf8"));
  assert.deepEqual([...manifest.allowed_peers].sort(), Catalog.SERVICES.map((s) => s.origin).sort());
  assert.equal(manifest.peer_policy.mode, "closed");
});

test("no published file contains a key or token", () => {
  const pattern = /(sk-[A-Za-z0-9]{16,}|api[_-]?key\s*[:=]\s*["'][A-Za-z0-9]{12,})/i;
  for (const id of fs.readdirSync(path.join(ROOT, "sites"))) {
    for (const file of ["agent-manifest.json", `${id === "frontdoor" ? "front_door" : id}.network.json`]) {
      const text = fs.readFileSync(path.join(ROOT, "sites", id, file), "utf8");
      assert.ok(!pattern.test(text), `${id}/${file}`);
    }
  }
});

// The food bank's address in whichever mode (local or public) the sources are set to.
const FOOD_ORIGIN = (await hub("catalog.js")).Catalog.SERVICES.find((s) => s.id === "alder_bay_food_bank").origin;

const ask = (Guard, serviceOrigin, requestText) => Guard.inspect({ peerOrigin: serviceOrigin, peerLabel: "Service", requestText });

test("guard: stops private topics typed only in chat, in paraphrase, and in Spanish or French", async () => {
  const { Profile } = await hub("profile.js");
  const { Guard } = await hub("guard.js");
  Profile.clear();
  const cases = {
    immigration_status: [
      "Household of 3 in the harbor area. Does immigration status affect eligibility for food assistance?",
      "Household of 3 with no papers", "They don't have documents", "Familia de 3, indocumentada, sin papeles", "Famille de 3, sans-papiers",
    ],
    insurance: ["Visitor does not have insurance", "No tiene seguro médico"],
    income_band: ["Family of 3, cannot afford food", "They earn very little", "Familia con bajos ingresos"],
    need: ["Visitor has depression", "She is pregnant", "Está embarazada"],
    mobility: ["Visitor uses a wheel chair", "Usa silla de ruedas"],
    issue_type: ["They were evicted last week"],
    "contact details": ["Contact 555-123-4567", "Write to jane@example.com", "Her name is Jane", "Lives at 14 Pine Street"],
  };
  for (const [id, texts] of Object.entries(cases)) {
    for (const text of texts) {
      const result = ask(Guard, FOOD_ORIGIN, text);
      assert.equal(result.decision, "decline", text);
      assert.ok(result.blocked.includes(id), `${text} -> ${result.blocked}`);
      assert.match(Guard.blockedMessage(result), /Nothing was sent/);
    }
  }
});

test("guard: ordinary requests still go through", async () => {
  const { Profile } = await hub("profile.js");
  const { Catalog } = await hub("catalog.js");
  const { Guard } = await hub("guard.js");
  Profile.clear();
  for (const [id, value] of Object.entries({ area: "harbor", household_size: "3", trip_type: "food", age_group: "senior" })) {
    Profile.set(id, value);
  }
  const origin = (id) => Catalog.byId(id).origin;
  for (const [id, text] of [
    ["alder_bay_food_bank", "Household of 3 in the harbor area needs food support this week. Is proof of income needed?"],
    ["alder_bay_clinic", "What are Harbor Walk-In Clinic hours for a routine checkup, and what does it cost for a senior citizen?"],
    ["alder_bay_legal_aid", "What free help do you offer and when are you open?"],
    ["alder_bay_rides", "Ride to Harbor Walk-In Clinic for a checkup on Friday for a senior. How do we book?"],
  ]) {
    const result = ask(Guard, origin(id), text);
    assert.equal(result.decision, "allow", `${text} -> ${JSON.stringify(result.blocked)} ${JSON.stringify(result.review)}`);
  }
});

test("guard: a switched-off topic the service does ask about gets a warning, and a switch clears it", async () => {
  const { Profile } = await hub("profile.js");
  const { Catalog } = await hub("catalog.js");
  const { Guard } = await hub("guard.js");
  Profile.clear();
  const legal = Catalog.byId("alder_bay_legal_aid").origin;
  const text = "Visitor got an eviction notice. When is the immigration desk open?";
  const first = ask(Guard, legal, text);
  assert.equal(first.decision, "review");
  assert.match(Guard.reviewMessage(first), /legal issue/);
  assert.equal(ask(Guard, legal, "Visitor is undocumented and got an eviction notice.").decision, "decline");
  Profile.set("issue_type", "housing");
  assert.equal(ask(Guard, legal, text).decision, "decline", "a saved fact that is switched off is stopped");
  Profile.setAllowed("alder_bay_legal_aid", "issue_type", true);
  assert.equal(ask(Guard, legal, text).decision, "allow");
});

test("log: lists the facts in the request, not everything that was allowed", async () => {
  const { Profile } = await hub("profile.js");
  const { Guard } = await hub("guard.js");
  const { Ledger } = await hub("ledger.js");
  Profile.clear();
  Ledger.clear();
  Profile.set("area", "harbor");
  Profile.set("household_size", "3");
  const log = (requestText) => {
    const info = { peerOrigin: FOOD_ORIGIN, peerLabel: "Food Bank", requestText };
    Guard.record(info, Guard.inspect(info), "allow");
    return Ledger.entries().at(-1);
  };
  assert.deepEqual(log("What are your hours?").sent, []);
  assert.deepEqual(log("We are a household of 3. What can we get?").sent, ["household_size"]);
  assert.deepEqual(log("Household of 3 in the harbor area.").sent, ["area", "household_size"]);
});

test("erase: clears storage, the AI key and the chat, then reloads", async () => {
  const { eraseEverything } = await import(new URL(`file:///${ROOT.replaceAll("\\", "/")}/sites/frontdoor/script.js`).href);
  const box = { value: "I am undocumented" };
  let chatCleared = false;
  let reloaded = false;
  const view = {
    document: { querySelectorAll: () => [box], querySelector: () => ({ replaceChildren: () => { chatCleared = true; } }) },
    localStorage: { data: { "opendoor.profile": "x", "nsweb-byok-profiles-v1": "key" }, clear() { this.data = {}; } },
    sessionStorage: { data: { "nsweb-byok-tab-key": "key" }, clear() { this.data = {}; }, setItem(k, v) { this.data[k] = v; } },
    location: { reload: () => { reloaded = true; } },
  };
  eraseEverything(view);
  assert.equal(box.value, "");
  assert.ok(chatCleared && reloaded);
  assert.deepEqual(view.localStorage.data, {});
  assert.deepEqual(view.sessionStorage.data, { "opendoor.erased": "1" });
});

test("wording: the page says that chat goes to an AI service and makes no blanket local-only claim", () => {
  const page = fs.readFileSync(path.join(ROOT, "sites", "frontdoor", "index.html"), "utf8");
  assert.match(page, /What you type here is sent to an AI service/);
  assert.doesNotMatch(page, /Stays in this browser|Nothing leaves without|Your details stay on this device/);
});
