// "What left my browser": one line for every contact decision. Stored in sessionStorage so
// it clears when the tab closes. It records field names and decisions, never field values.
// It covers contacts with community services. Chat text also goes to the AI service, which
// the page says next to the chat and next to this log.
const KEY = "opendoor.ledger";

export class Ledger {
  static entries() {
    try {
      return JSON.parse(globalThis.sessionStorage?.getItem(KEY) || "[]");
    } catch {
      return [];
    }
  }

  /**
   * Add one line.
   *
   * :param entry: {kind: "sent"|"blocked"|"declined", peer, origin, sent: [field ids], withheld: [field ids], note}
   */
  static add(entry) {
    const list = Ledger.entries();
    list.push({ at: new Date().toISOString(), ...entry });
    globalThis.sessionStorage?.setItem(KEY, JSON.stringify(list));
    globalThis.dispatchEvent?.(new Event("opendoor-ledger"));
  }

  static clear() {
    globalThis.sessionStorage?.setItem(KEY, "[]");
    globalThis.dispatchEvent?.(new Event("opendoor-ledger"));
  }
}
