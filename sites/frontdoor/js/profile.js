// The visitor's private profile and sharing choices. Both live only in this browser's
// localStorage. They are never put in a manifest, a network file or a request to a service,
// except for the exact fields the visitor switched on for that exact service.
import { Fields } from "./fields.js";
import { Catalog } from "./catalog.js";

const PROFILE_KEY = "opendoor.profile";
const ALLOW_KEY = "opendoor.allow";

function read(key) {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(key) || "{}");
  } catch {
    return {};
  }
}

function write(key, value) {
  globalThis.localStorage?.setItem(key, JSON.stringify(value));
}

export class Profile {
  /** All stored facts, by field id. */
  static all() {
    return read(PROFILE_KEY);
  }

  /** Save or clear one fact. Returns {ok, reason}. */
  static set(id, value) {
    const field = Fields.byId(id);
    if (!field) {
      return { ok: false, reason: `Unknown field ${id}.` };
    }
    const data = Profile.all();
    if (value === "" || value === null || value === undefined) {
      delete data[id];
    } else if (field.options.includes(String(value))) {
      data[id] = String(value);
    } else {
      return { ok: false, reason: `${value} is not one of: ${field.options.join(", ")}.` };
    }
    write(PROFILE_KEY, data);
    return { ok: true };
  }

  /** Erase the whole profile, sharing choices and nothing else. */
  static clear() {
    write(PROFILE_KEY, {});
    write(ALLOW_KEY, {});
  }

  /**
   * Whether a field may go to a service. A field must be asked by that service, and a
   * private field also needs the visitor's explicit switch for that service.
   */
  static isAllowed(serviceId, fieldId) {
    const service = Catalog.byId(serviceId);
    const field = Fields.byId(fieldId);
    if (!service || !field || !service.fields.includes(fieldId)) {
      return false;
    }
    const choice = read(ALLOW_KEY)[serviceId]?.[fieldId];
    if (choice === true || choice === false) {
      return choice;
    }
    return !field.private;
  }

  /** Switch one field on or off for one service. */
  static setAllowed(serviceId, fieldId, on) {
    const rules = read(ALLOW_KEY);
    rules[serviceId] = rules[serviceId] || {};
    rules[serviceId][fieldId] = Boolean(on);
    write(ALLOW_KEY, rules);
  }

  /** The facts one service may receive right now: set, asked for and allowed. */
  static shareable(serviceId) {
    const data = Profile.all();
    const out = {};
    for (const id of Catalog.byId(serviceId)?.fields || []) {
      if (data[id] !== undefined && Profile.isAllowed(serviceId, id)) {
        out[id] = data[id];
      }
    }
    return out;
  }

  /** The fields that are set but must not go to this service. */
  static withheld(serviceId) {
    const data = Profile.all();
    return Object.keys(data).filter((id) => !Profile.isAllowed(serviceId, id));
  }
}
