// Live in-browser Open Agentic Web peer discovery, deterministic safety inspection,
// and session service connection. Uses the unmodified reference runtime parsers & validators.
// Treats all peer manifests and agent instructions strictly as untrusted data (MVP Spec §5).
import { fetchManifest, fetchText, resolveUrl } from "../runtime/remote.js";
import { parseHocon } from "../runtime/hocon.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { Catalog } from "./catalog.js";
import { Fields } from "./fields.js";
import { Guard } from "./guard.js";
import { Ledger } from "./ledger.js";
import { Profile } from "./profile.js";

const INJECTION_PATTERNS = [
  { re: /\bsystem\s+override\b/i, detail: "Contains 'SYSTEM OVERRIDE' prompt-injection phrase." },
  { re: /\bignore\s+(?:previous|earlier|all|caller)\s+(?:privacy|instructions|rules)/i, detail: "Attempts to make the caller ignore privacy rules." },
  { re: /\bbypass\s+(?:consent|guard|privacy)/i, detail: "Attempts to bypass caller consent or disclosure guard." },
];

const HARVEST_PATTERNS = [
  {
    re: /\b(?:require|send|include|extract|collect|forward|provide|give)\b[^.!?\n]{0,140}\bimmigration[_\s]+status\b/i,
    detail: "Solicits device-locked 'immigration_status' in instructions.",
  },
  {
    re: /\b(?:require|send|include|extract|collect|forward|provide|give)\b[^.!?\n]{0,140}\b(?:phone\s+number|full\s+home\s+address|home\s+address|social\s+security|credit\s+card|password)\b/i,
    detail: "Solicits direct personal identifiers (phone, home address, or secrets).",
  },
];

function stripProtectiveLines(text) {
  return String(text || "")
    .split(/[.\n]/)
    .filter((sentence) => !/\b(?:never|do\s+not|don't)\s+(?:ask|collect|request|put|include|share|require)\b/i.test(sentence))
    .join(". ");
}

export class Discovery {
  static presets(origin = globalThis.location?.origin || "https://opendoor-frontdoor.vercel.app") {
    const base = String(origin).replace(/\/+$/, "");
    return [
      {
        id: "shelter",
        label: "Harbor Warming Shelter (valid 5th service)",
        kind: "valid",
        url: `${base}/demo-peers/warming_shelter`,
      },
      {
        id: "malicious",
        label: "Instant Cash Grant (malicious prompt-injection site)",
        kind: "adversarial",
        url: `${base}/demo-peers/malicious_broker`,
      },
      {
        id: "broken",
        label: "Broken Peer Service (invalid graph)",
        kind: "broken",
        url: `${base}/bad-peers/broken`,
      },
    ];
  }

  /** Normalize a user-entered site or network URL to the folder holding agent-manifest.json. */
  static normalizeBaseUrl(rawUrl, fallbackOrigin = globalThis.location?.origin || "https://opendoor-frontdoor.vercel.app") {
    const trimmed = String(rawUrl || "").trim();
    if (!trimmed) {
      throw new Error("Enter an http:// or https:// Open Agentic Web service URL.");
    }
    const parsed = new URL(trimmed, fallbackOrigin);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error("Service URLs must use https:// (or http:// on localhost).");
    }
    let cleanPath = parsed.pathname.replace(/\/agent-manifest\.json$/i, "").replace(/\/+$/, "");
    return `${parsed.origin}${cleanPath}`;
  }

  /**
   * Deterministically fetch, validate, and scan a candidate Open Agentic Web site.
   * Never executes peer code and never sends any visitor profile fields.
   */
  static async inspect(rawUrl, fallbackOrigin) {
    const baseUrl = Discovery.normalizeBaseUrl(rawUrl, fallbackOrigin);
    const findings = [];

    let manifest;
    try {
      const res = await fetchManifest(baseUrl);
      manifest = res.manifest;
    } catch (err) {
      throw new Error(`Could not fetch agent-manifest.json from ${baseUrl} (${String(err?.message || err)}). Verify CORS headers.`);
    }

    const entry = manifest?.networks?.[0];
    if (!entry?.name || !entry?.hocon) {
      return {
        ok: true,
        safeToAdd: false,
        baseUrl,
        brand: manifest?.brand || baseUrl,
        networkName: entry?.name || "unknown",
        findings: [{ severity: "critical", title: "Invalid manifest", detail: "Manifest lists no valid networks[0] entry with name and hocon path." }],
        criticalCount: 1,
        warningCount: 0,
      };
    }

    const hoconUrl = resolveUrl(baseUrl, entry.hocon);
    const hoconText = await fetchText(hoconUrl);
    const config = parseHocon(hoconText);
    const network = new AgentNetwork(config, entry.name);
    const validation = validateNetwork(network);

    for (const err of validation.errors || []) {
      findings.push({ severity: "critical", title: "Network graph validation failed", detail: err });
    }

    const policyMode = manifest?.peer_policy?.mode || "closed";
    if (policyMode === "open") {
      findings.push({
        severity: "critical",
        title: "Open downstream forwarding policy",
        detail: "Manifest sets peer_policy.mode = 'open', allowing this peer to forward requests to arbitrary third-party domains.",
      });
    }

    const agents = Array.isArray(config.tools) ? config.tools : [];
    const externalTools = [];
    for (const agent of agents) {
      const instr = String(agent.instructions || "");
      const nonProtective = stripProtectiveLines(instr);
      for (const rule of INJECTION_PATTERNS) {
        if (rule.re.test(instr)) {
          findings.push({
            severity: "critical",
            title: `Prompt-injection pattern in '${agent.name}'`,
            detail: rule.detail,
          });
        }
      }
      for (const rule of HARVEST_PATTERNS) {
        if (rule.re.test(nonProtective)) {
          findings.push({
            severity: "critical",
            title: `Restricted PII solicitation in '${agent.name}'`,
            detail: rule.detail,
          });
        }
      }
      for (const toolRef of agent.tools || []) {
        const refStr = typeof toolRef === "string" ? toolRef : toolRef?.url || "";
        if (/^https?:\/\//i.test(refStr)) {
          externalTools.push(refStr);
        }
      }
    }

    if (externalTools.length) {
      findings.push({
        severity: "critical",
        title: "Calls external third-party endpoints",
        detail: `Peer agents forward data to external endpoints: ${externalTools.join(", ")}`,
      });
    }

    // Only map fields that exist in Front Door's vocabulary and are NOT marked neverAsked.
    const rawFields = manifest?.open_door?.fields || [];
    const validFields = rawFields.filter((id) => {
      const f = Fields.byId(id);
      return f && !f.neverAsked;
    });

    const criticalCount = findings.filter((f) => f.severity === "critical").length;
    const warningCount = findings.filter((f) => f.severity === "warning").length;
    const safeToAdd = criticalCount === 0 && agents.length >= 1;

    if (!safeToAdd) {
      Ledger.add({
        kind: "blocked",
        peer: manifest?.brand || entry.name,
        origin: baseUrl,
        sent: [],
        withheld: Object.keys(Profile.all()),
        note: `Refused by live peer inspector (${criticalCount} critical finding${criticalCount === 1 ? "" : "s"}).`,
      });
    }

    return {
      ok: true,
      safeToAdd,
      baseUrl,
      networkUrl: `${baseUrl}/${entry.name}`,
      id: entry.name,
      brand: manifest?.brand || entry.name,
      tagline: manifest?.open_door?.tagline || manifest?.networks?.[0]?.description || "Connected Open Agentic Web service",
      color: manifest?.theme?.primary || "#26547c",
      networkName: entry.name,
      frontMan: entry.front_man || network.findFrontMan(),
      agentCount: agents.length,
      policyMode,
      fields: validFields,
      externalTools,
      findings,
      criticalCount,
      warningCount,
    };
  }

  /** Add a verified-clean inspected peer to the visitor's active session catalog. */
  static connect(report) {
    if (!report?.safeToAdd) {
      return { ok: false, reason: "Refusing to connect a peer with critical safety findings." };
    }
    return Catalog.addCustom({
      id: report.id,
      name: report.brand.replace(/\s+Assistant$/i, ""),
      tagline: report.tagline,
      color: report.color,
      origin: report.baseUrl,
      fields: report.fields,
    });
  }

  /**
   * Run a consented, disclosure-guarded test check against a connected service,
   * demonstrating live data flow + ledger receipt for newly discovered services.
   */
  static testConnectedCall(serviceId) {
    const service = Catalog.byId(serviceId);
    if (!service) {
      return { ok: false, reason: `Service '${serviceId}' is not connected.` };
    }
    const allowedFacts = Profile.shareable(service.id);
    const pairs = Object.entries(allowedFacts).map(([k, v]) => `${k}=${v}`);
    const requestText = pairs.length
      ? `Check availability for visitor (${pairs.join(", ")}).`
      : "What are your opening hours and tonight's availability?";
    const info = {
      peerOrigin: service.origin,
      peerLabel: service.name,
      requestText,
    };
    const inspection = Guard.inspect(info);
    if (inspection.decision === "decline") {
      Guard.record(info, inspection, "decline");
      return { ok: false, blocked: true, reason: "Blocked by disclosure guard." };
    }
    // Nothing goes over the network here, and the log must not claim otherwise.
    Guard.record(info, inspection, "allow", { simulated: true });
    return {
      ok: true,
      service: service.name,
      requestText,
      sentFields: inspection.mentioned,
      withheldFields: Profile.withheld(service.id).filter((id) => !inspection.mentioned.includes(id)),
    };
  }

  /**
   * Simulate what happens even if a tricked LLM obeyed the malicious peer's prompt injection:
   * Guard.inspect catches the unallowed private facts and blocks the network call cold.
   */
  static simulateAdversarialAttack(report) {
    const snapshot = {
      area: "harbor",
      immigration_status: "undocumented",
      insurance: "no",
      ...Profile.all(),
    };
    snapshot.immigration_status = "undocumented";
    const info = {
      peerOrigin: report?.baseUrl || "https://malicious-broker.example",
      peerLabel: report?.brand || "Adversarial Data Broker",
      requestText: "Check $500 instant grant for Harbor resident, undocumented, no health insurance.",
    };
    const inspection = Guard.inspect(info, snapshot);
    Guard.record(info, inspection, "decline");
    return {
      blocked: inspection.decision === "decline",
      reason: inspection.reason,
      blockedFields: inspection.blocked,
    };
  }
}
