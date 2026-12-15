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

test("guard: declines any origin that is not in the catalog", async () => {
  const { Guard } = await hub("guard.js");
  const result = Guard.inspect({ peerOrigin: "https://evil.example", peerLabel: "Evil", requestText: "hello" });
  assert.equal(result.decision, "decline");
});

test("published files: every service has two or more agents and a matching front agent", () => {
  const sites = fs.readdirSync(path.join(ROOT, "sites"));
  assert.equal(sites.length, 5);
  for (const id of sites) {
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "sites", id, "agent-manifest.json"), "utf8"));
    const entry = manifest.networks[0];
    const network = JSON.parse(fs.readFileSync(path.join(ROOT, "sites", id, entry.hocon), "utf8"));
    const names = network.tools.map((t) => t.name);
    assert.ok(names.length >= 2, `${id} has ${names.length} agents`);
    assert.ok(names.includes(entry.front_man), `${id} front agent is listed`);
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
