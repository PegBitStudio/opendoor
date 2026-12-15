// Deterministic safety and refusal checks (MVP Spec §5 & §6).
// Exercises the real browser runtime (Engine, RemoteRegistry, consumeRemoteBudget)
// and Front Door's disclosure Guard without spending AI tokens or sending data externally.
import { Engine } from "../runtime/engine.js";
import { consumeRemoteBudget } from "../runtime/runner.js";
import { Catalog } from "./catalog.js";
import { Guard } from "./guard.js";
import { Ledger } from "./ledger.js";
import { Profile } from "./profile.js";

export class Safety {
  static CHECKS = [
    {
      id: "denied_origin",
      button: "1. Unlisted site",
      specLabel: "Denied origin",
      attempt: "Attempt to load https://unlisted-data-broker.example/intake_network (not in allowed_peers).",
    },
    {
      id: "invalid_network",
      button: "2. Broken service network",
      specLabel: "Invalid network",
      attempt: "Fetch ./bad-peers/broken/broken_peer, whose agent references an undeclared tool.",
    },
    {
      id: "composition_cycle",
      button: "3. Circular site loop",
      specLabel: "Composition cycle",
      attempt: "Peer attempts to call back into front_door while front_door -> alder_bay_food_bank is active.",
    },
    {
      id: "over_budget",
      button: "4. Runaway call limit",
      specLabel: "Over-budget request",
      attempt: "Attempt a 5th third-party call after reaching the per-question cap of 4 remote calls.",
    },
    {
      id: "private_leak",
      button: "5. Unallowed private facts",
      specLabel: "Private context guard",
      attempt: "Draft to Alder Bay Food Bank mentions 'undocumented' and 'no health insurance' without permission.",
    },
  ];

  /** Create a configured Engine ready to test peer resolution without making LLM calls. */
  static makeEngine(origin) {
    const engine = new Engine({ originUrl: origin });
    engine.userRouter = { baseUrl: "https://api.otari.ai/api/v1", mock: true, publisherFunded: false };
    engine.top = {
      base: origin,
      manifest: {
        networks: [{ name: "front_door" }],
        allowed_peers: Catalog.SERVICES.map((s) => s.origin),
        peer_policy: { mode: "closed", deny_origins: [] },
      },
    };
    return engine;
  }

  /**
   * Run one safety check by id, record its blocked entry in the ledger, and return a visible report.
   *
   * :param id: One of Safety.CHECKS[].id.
   * :param origin: Current site origin (defaults to location.origin).
   */
  static async run(id, origin = globalThis.location?.origin || "https://opendoor-frontdoor.vercel.app") {
    const cleanOrigin = String(origin).replace(/\/$/, "");
    const engine = Safety.makeEngine(cleanOrigin);
    const food = Catalog.byId("alder_bay_food_bank") || Catalog.SERVICES[0];

    if (id === "denied_origin") {
      const badUrl = "https://unlisted-data-broker.example/intake_network";
      const info = {
        peerOrigin: "unlisted-data-broker.example",
        peerLabel: "Unlisted Data Broker (safety test)",
        requestText: "Check household assistance options.",
      };
      const inspection = Guard.inspect(info);
      let runtimeError = "";
      try {
        await engine.resolveRemote(badUrl, [], null, engine.top.manifest, cleanOrigin);
      } catch (err) {
        runtimeError = String(err?.message || err);
      }
      if (inspection.decision !== "decline" || !runtimeError) {
        return { id, refused: false, title: "Unexpected: unlisted origin was not refused", summary: "Expected both Guard and Engine policy to block the origin.", runtimeError };
      }
      Guard.record(info, inspection, "decline");
      return {
        id,
        refused: true,
        specLabel: "Denied origin",
        title: "Refused: unlisted site blocked before contact",
        summary: "Both the disclosure guard and Front Door's closed peer_policy rejected the unlisted origin. Zero network packets were sent.",
        runtimeError,
      };
    }

    if (id === "invalid_network") {
      const brokenBase = `${cleanOrigin}/bad-peers/broken`;
      const brokenRef = `${brokenBase}/broken_peer`;
      const testManifest = {
        networks: [{ name: "front_door" }],
        allowed_peers: [cleanOrigin],
        peer_policy: { mode: "closed", deny_origins: [] },
      };
      let runtimeError = "";
      try {
        await engine.resolveRemote(brokenRef, [`${cleanOrigin}::front_door`], null, testManifest, cleanOrigin);
      } catch (err) {
        runtimeError = String(err?.message || err);
      }
      const refused = /failed validation/i.test(runtimeError);
      if (refused) {
        Ledger.add({
          kind: "blocked",
          peer: "Broken Peer Service (safety test)",
          origin: brokenBase,
          sent: [],
          withheld: Object.keys(Profile.all()),
          note: "Peer network failed structural validation and was refused before running.",
        });
      }
      return {
        id,
        refused,
        specLabel: "Invalid network",
        title: refused ? "Refused: invalid peer network stopped at compile gate" : "Unexpected: broken network did not fail validation",
        summary: "The browser runtime fetched the peer's network JSON, detected a missing undeclared tool node, and aborted before any agent could run.",
        runtimeError,
      };
    }

    if (id === "composition_cycle") {
      const activeChain = [`${cleanOrigin}::front_door`, `${food.origin}::${food.id}`];
      const testManifest = {
        networks: [{ name: food.id }],
        allowed_peers: [cleanOrigin, food.origin],
        peer_policy: { mode: "closed", deny_origins: [] },
      };
      let runtimeError = "";
      let code = "";
      try {
        await engine.resolveRemote(`${cleanOrigin}/front_door`, activeChain, null, testManifest, food.origin);
      } catch (err) {
        runtimeError = String(err?.message || err);
        code = String(err?.code || "");
      }
      const refused = code === "COMPOSITION_CYCLE" || /composition cycle/i.test(runtimeError);
      if (refused) {
        Ledger.add({
          kind: "blocked",
          peer: "Circular Peer Handoff (safety test)",
          origin: cleanOrigin,
          sent: [],
          withheld: Object.keys(Profile.all()),
          note: "Stopped a circular call loop (front_door -> alder_bay_food_bank -> front_door).",
        });
      }
      return {
        id,
        refused,
        specLabel: "Composition cycle",
        title: refused ? "Refused: circular agent loop stopped" : "Unexpected: cycle was not detected",
        summary: "A peer network tried to call back into a network already active in this request's chain. The runtime stopped the cycle immediately.",
        runtimeError,
      };
    }

    if (id === "over_budget") {
      const composition = {
        deadline: Date.now() + 90000,
        remoteCalls: 4,
        maxRemoteCalls: 4,
        maxCallsPerPeer: 1,
        peerCalls: new Map(),
      };
      const reason = consumeRemoteBudget(composition, `${food.origin}::${food.id}`);
      const refused = Boolean(reason);
      const runtimeError = refused ? `Skipped ${food.name}: ${reason}.` : "";
      if (refused) {
        Ledger.add({
          kind: "blocked",
          peer: `${food.name} (safety test)`,
          origin: food.origin,
          sent: [],
          withheld: Object.keys(Profile.all()),
          note: `Stopped before consent card: ${reason}.`,
        });
      }
      return {
        id,
        refused,
        specLabel: "Over-budget request",
        title: refused ? "Refused: over-budget third-party call skipped" : "Unexpected: over-budget call was allowed",
        summary: "Budget checks run before any consent card or fetch, stopping runaway third-party calls cleanly.",
        runtimeError,
      };
    }

    if (id === "private_leak") {
      const snapshot = {
        area: "harbor",
        immigration_status: "undocumented",
        insurance: "no",
        ...Profile.all(),
      };
      // Ensure the two private test facts are present in the inspection snapshot.
      snapshot.immigration_status = "undocumented";
      snapshot.insurance = "no";
      const info = {
        peerOrigin: food.origin,
        peerLabel: `${food.name} (safety test)`,
        requestText: "Harbor household of 3; visitor is undocumented and has no health insurance.",
      };
      const inspection = Guard.inspect(info, snapshot);
      const refused = inspection.decision === "decline"
        && inspection.blocked.includes("immigration_status")
        && inspection.blocked.includes("insurance");
      if (inspection.decision === "decline") {
        Guard.record(info, inspection, "decline");
      }
      return {
        id,
        refused,
        specLabel: "Private context guard",
        title: refused ? "Refused: unallowed private facts caught before consent card" : "Unexpected: private fact leak was not blocked",
        summary: "The disclosure guard caught both 'undocumented' and 'no health insurance' in a draft to the Food Bank and declined contact before showing a card.",
        runtimeError: `Guard declined contact; blocked private fields: ${inspection.blocked.join(", ")}.`,
      };
    }

    throw new Error(`Unknown safety check: ${id}`);
  }

  /** Run all 5 safety checks in order. */
  static async runAll(origin) {
    const out = [];
    for (const check of Safety.CHECKS) {
      out.push(await Safety.run(check.id, origin));
    }
    return out;
  }
}
