// Live status published by the service itself in status.json. Old status is never shown
// as current: after STALE_HOURS it becomes "unknown" and people are told to phone.
export class Status {
  static STALE_HOURS = 72;
  static STATES = ["open", "limited", "closed", "unknown"];

  /** Fetch status.json from the site root and interpret it. Never throws. */
  static async load(now = Date.now()) {
    try {
      const response = await fetch(new URL("../status.json", import.meta.url));
      if (!response.ok) {
        return Status.interpret(null, now);
      }
      return Status.interpret(await response.json(), now);
    } catch {
      return Status.interpret(null, now);
    }
  }

  /**
   * Turn the raw file into what visitors and agents see.
   *
   * :param raw: {state, note, updated} or null.
   * :param now: Milliseconds since the epoch, so tests can fix the time.
   * :return: {state, note, updated, ageHours, stale, advice}.
   */
  static interpret(raw, now = Date.now()) {
    const updated = raw && raw.updated ? Date.parse(raw.updated) : NaN;
    if (!raw || !Status.STATES.includes(raw.state) || Number.isNaN(updated)) {
      return { state: "unknown", note: "", updated: null, ageHours: null, stale: true, advice: "Status is not available. Phone to confirm before you travel." };
    }
    const ageHours = Math.max(0, Math.round((now - updated) / 3600000));
    if (ageHours > Status.STALE_HOURS) {
      return { state: "unknown", note: "", updated: raw.updated, ageHours, stale: true, advice: "The last status update is " + ageHours + " hours old. Phone to confirm before you travel." };
    }
    return { state: raw.state, note: String(raw.note || ""), updated: raw.updated, ageHours, stale: false, advice: ageHours < 1 ? "Status was updated within the last hour." : "Status was updated " + ageHours + (ageHours === 1 ? " hour ago." : " hours ago.") };
  }
}
