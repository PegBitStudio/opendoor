// The disclosure guard. It runs on the consent card, before anything is sent to a service.
// It looks at the request text the model wrote. If the text contains a fact the visitor
// has not allowed for that service, the call is declined and recorded. It cannot catch
// every paraphrase, so the model is also given only the allowed facts to begin with.
import { Catalog } from "./catalog.js";
import { Fields } from "./fields.js";
import { Profile } from "./profile.js";
import { Ledger } from "./ledger.js";

export class Guard {
  /** Phrase patterns for short or natural-language private facts (such as "no" or "low"). */
  static PHRASES = {
    "insurance:no": [/\buninsured\b/, /\b(?:no|without|lacks?|lacking)\s+(?:health\s+)?insurance\b/, /\bnot\s+insured\b/, /\binsurance\s*[:=]\s*no\b/],
    "insurance:yes": [/\b(?:has|have|with)\s+(?:health\s+)?insurance\b/, /\binsured\b/, /\binsurance\s*[:=]\s*yes\b/],
    "income_band:low": [/\blow[-\s]+income\b/, /\bincome(?:\s+band)?\s*[:=]\s*low\b/],
    "income_band:not_low": [/\bnot\s+low(?:[-\s]+income)?\b/, /\bhigher\s+income\b/],
    "mobility:none": [/\b(?:no|without)\s+mobility\s+aid\b/],
  };

  /** True when lower-cased request text mentions a stored field value. */
  static mentions(id, rawValue, text) {
    const raw = String(rawValue || "").toLowerCase();
    const value = raw.replaceAll("_", " ");
    if (value.length >= 4 && new RegExp(`\\b${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text)) {
      return true;
    }
    const patterns = Guard.PHRASES[`${id}:${raw}`] || [];
    return patterns.some((re) => re.test(text));
  }

  /**
   * Decide what to do with a contact about to happen.
   *
   * :param info: The runtime's consent info: peerOrigin, peerLabel, requestText.
   * :param data: Optional profile facts map (defaults to the visitor's stored profile).
   * :return: {decision: "allow"|"decline", blocked: [field ids], service, reason}.
   */
  static inspect(info, data = Profile.all()) {
    const service = Catalog.byOrigin(info.peerOrigin);
    if (!service) {
      return { decision: "decline", blocked: [], service: null, reason: "unlisted_origin" };
    }
    const text = String(info.requestText || "").toLowerCase();
    const blocked = [];
    for (const id of Object.keys(data)) {
      if (Profile.isAllowed(service.id, id)) {
        continue;
      }
      if (Guard.mentions(id, data[id], text)) {
        blocked.push(id);
      }
    }
    return {
      decision: blocked.length ? "decline" : "allow",
      blocked,
      service,
      reason: blocked.length ? "unallowed_facts" : "ok",
    };
  }

  /** Write the ledger line for an inspection result and the visitor's answer. */
  static record(info, result, answer) {
    const service = result.service;
    const sentFields = service ? Object.keys(Profile.shareable(service.id)) : [];
    if (!service) {
      Ledger.add({
        kind: "blocked",
        peer: info.peerLabel || info.peerOrigin || "Unlisted site",
        origin: info.peerOrigin,
        sent: [],
        withheld: Object.keys(Profile.all()),
        note: "Site is not on Front Door's allowed list. Nothing was sent.",
      });
    } else if (result.blocked.length) {
      Ledger.add({ kind: "blocked", peer: info.peerLabel, origin: info.peerOrigin, sent: [], withheld: result.blocked, note: "Request mentioned facts you have not allowed. Nothing was sent." });
    } else if (answer === "decline") {
      Ledger.add({ kind: "declined", peer: info.peerLabel, origin: info.peerOrigin, sent: [], withheld: Profile.withheld(service.id), note: "You declined. Nothing was sent." });
    } else {
      Ledger.add({ kind: "sent", peer: info.peerLabel, origin: info.peerOrigin, sent: sentFields, withheld: Profile.withheld(service.id), note: "Request sent after your approval." });
    }
  }

  static label(id) {
    return Fields.byId(id)?.label || id;
  }
}
