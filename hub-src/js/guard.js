// The disclosure guard. It runs on the consent card, before anything is sent to a service.
// It reads the request the model wrote and decides:
//  - decline: it carries contact details, a private topic this service never asks about
//    (immigration status always is one), or a saved fact that is switched off.
//  - review: it touches a private topic this service does ask about, which the visitor
//    typed in the chat but has not switched on. The card then says so in plain words.
//  - allow: nothing private beyond what the visitor switched on.
// It matches words and phrases (topics.js), so it cannot catch every paraphrase. The model
// is also given only the allowed facts, and the card shows the visitor the full request.
import { Catalog } from "./catalog.js";
import { Fields } from "./fields.js";
import { Profile } from "./profile.js";
import { Ledger } from "./ledger.js";
import { Topics } from "./topics.js";

export class Guard {
  /** The facts a request mentions, for one service. */
  static mentioned(info, service, data) {
    const names = Catalog.all().map((s) => s.name);
    const found = Topics.find(Topics.withoutNames(info.requestText, names), data);
    const text = Topics.normalize(info.requestText);
    // For a service that handles legal issues, "immigration desk" is a legal topic. The
    // visitor's own status is still a different thing, and still never goes out.
    if (service?.fields.includes("issue_type") && found.includes("immigration_status")) {
      const rest = text.replace(/\bimmigration\b(?! status)/g, " ");
      if (!Topics.hit(Topics.PRIVATE.immigration_status, rest)) {
        found.splice(found.indexOf("immigration_status"), 1);
        if (!found.includes("issue_type")) {
          found.push("issue_type");
        }
      }
    }
    return found;
  }

  /**
   * Decide what to do with a contact about to happen.
   *
   * :param info: The runtime's consent info: peerOrigin, peerLabel, requestText.
   * :param data: Optional profile facts map (defaults to the visitor's stored profile).
   * :return: {decision: "allow"|"review"|"decline", blocked, review, mentioned: [field ids], service, reason}.
   */
  static inspect(info, data = Profile.all()) {
    const service = Catalog.byOrigin(info.peerOrigin);
    if (!service) {
      return { decision: "decline", blocked: [], review: [], mentioned: [], service: null, reason: "unlisted_origin" };
    }
    const names = Catalog.all().map((s) => s.name);
    const mentioned = Guard.mentioned(info, service, data);
    const blocked = [];
    const review = [];
    for (const id of mentioned) {
      const field = Fields.byId(id);
      if (field && Profile.isAllowed(service.id, id)) {
        continue;
      }
      const asked = Boolean(field) && service.fields.includes(id);
      const saved = data[id] !== undefined;
      if (!field || (field.private && (saved || !asked))) {
        blocked.push(id);
      } else if (field.private) {
        review.push(id);
      } else if (saved && (asked || Topics.mentionsValue(data[id], Topics.withoutNames(info.requestText, names)))) {
        // An everyday fact: stopped when switched off, or when its value goes to a
        // service that does not ask for it.
        blocked.push(id);
      }
    }
    return {
      decision: blocked.length ? "decline" : review.length ? "review" : "allow",
      blocked,
      review,
      mentioned,
      service,
      reason: blocked.length ? "unallowed_facts" : review.length ? "needs_review" : "ok",
    };
  }

  /**
   * Write the log line for an inspection result and the visitor's answer. "sent" lists the
   * facts found in the request itself, not everything the service was allowed to have.
   */
  static record(info, result, answer, { simulated = false } = {}) {
    const service = result.service;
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
      const sent = result.mentioned;
      Ledger.add({
        kind: "sent",
        peer: info.peerLabel,
        origin: info.peerOrigin,
        sent,
        withheld: Profile.withheld(service.id).filter((id) => !sent.includes(id)),
        note: simulated
          ? "Practice check: the request passed the guard, but no message was really sent."
          : result.review.length
            ? "Request sent after you approved a card that named the switched-off facts in it."
            : "Request sent after your approval.",
      });
    }
  }

  /** The sentence the chat shows when the guard stops a request. */
  static blockedMessage(result) {
    if (!result.service) {
      return "Front Door stopped a request to a site that is not on its list. Nothing was sent to it.";
    }
    const names = result.blocked.map(Guard.label).join(", ");
    const canSwitchOn = result.blocked.filter((id) => result.service.fields.includes(id));
    return `Front Door stopped a request to ${result.service.name} because it mentioned: ${names}. Nothing was sent to that service.`
      + (canSwitchOn.length ? ` To share ${canSwitchOn.map(Guard.label).join(", ")} with it, switch it on under "See privacy controls" and ask again.` : "");
  }

  /** The warning on the consent card, or "" when there is nothing to warn about. */
  static reviewMessage(result) {
    return result.review.length
      ? `Check this first: the request mentions your ${result.review.map(Guard.label).join(", ").toLowerCase()}, which is switched off for this service. Allow sends it this one time.`
      : "";
  }

  static label(id) {
    return Fields.byId(id)?.label || id;
  }
}
