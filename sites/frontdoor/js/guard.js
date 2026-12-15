// The disclosure guard. It runs on the consent card, before anything is sent to a service.
// It looks at the request text the model wrote. If the text contains a fact the visitor
// has not allowed for that service, the call is declined and recorded. It cannot catch
// every paraphrase, so the model is also given only the allowed facts to begin with.
import { Catalog } from "./catalog.js";
import { Fields } from "./fields.js";
import { Profile } from "./profile.js";
import { Ledger } from "./ledger.js";

export class Guard {
  /**
   * Decide what to do with a contact about to happen.
   *
   * :param info: The runtime's consent info: peerOrigin, peerLabel, requestText.
   * :return: {decision: "allow"|"decline", blocked: [field ids]}.
   */
  static inspect(info) {
    const service = Catalog.byOrigin(info.peerOrigin);
    if (!service) {
      return { decision: "decline", blocked: [], service: null };
    }
    const data = Profile.all();
    const text = String(info.requestText || "").toLowerCase();
    const blocked = [];
    for (const id of Object.keys(data)) {
      if (Profile.isAllowed(service.id, id)) {
        continue;
      }
      const value = String(data[id]).replaceAll("_", " ").toLowerCase();
      // Very short values such as "no" would match ordinary words, so skip them.
      if (value.length >= 4 && new RegExp(`\\b${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text)) {
        blocked.push(id);
      }
    }
    return { decision: blocked.length ? "decline" : "allow", blocked, service };
  }

  /** Write the ledger line for an inspection result and the visitor's answer. */
  static record(info, result, answer) {
    const service = result.service;
    const sentFields = service ? Object.keys(Profile.shareable(service.id)) : [];
    if (result.blocked.length) {
      Ledger.add({ kind: "blocked", peer: info.peerLabel, origin: info.peerOrigin, sent: [], withheld: result.blocked, note: "Request mentioned facts you have not allowed. Nothing was sent." });
    } else if (answer === "decline") {
      Ledger.add({ kind: "declined", peer: info.peerLabel, origin: info.peerOrigin, sent: [], withheld: service ? Profile.withheld(service.id) : [], note: "You declined. Nothing was sent." });
    } else {
      Ledger.add({ kind: "sent", peer: info.peerLabel, origin: info.peerOrigin, sent: sentFields, withheld: service ? Profile.withheld(service.id) : [], note: "Request sent after your approval." });
    }
  }

  static label(id) {
    return Fields.byId(id)?.label || id;
  }
}
