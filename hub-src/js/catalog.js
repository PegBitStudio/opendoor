// The services Front Door can contact. Local addresses work only on this machine. Before
// hosting, replace the origins with the https addresses of the deployed sites and rebuild
// (node tools/build-all.mjs). Each service's network URL is its site folder plus its name.
export class Catalog {
  static SERVICES = [
    {
      id: "alder_bay_food_bank",
      name: "Alder Bay Food Bank",
      tagline: "Free weekly groceries & baby supplies",
      color: "#2f6b3a",
      origin: "https://opendoor-alderbayfoodbank.vercel.app",
      fields: ["area", "household_size"],
    },
    {
      id: "alder_bay_clinic",
      name: "Harbor Walk-In Clinic",
      tagline: "Walk-in care, vaccines & sliding-scale fees",
      color: "#8a2b4a",
      origin: "https://opendoor-alderbayclinic.vercel.app",
      fields: ["need", "insurance", "age_group"],
    },
    {
      id: "alder_bay_legal_aid",
      name: "Alder Bay Legal Aid",
      tagline: "Free housing, work, benefits & family legal help",
      color: "#2a4d8f",
      origin: "https://opendoor-alderbaylegalaid.vercel.app",
      fields: ["issue_type", "income_band"],
    },
    {
      id: "alder_bay_rides",
      name: "Alder Bay Community Rides",
      tagline: "Volunteer rides to medical, food & legal visits",
      color: "#9a4f12",
      origin: "https://opendoor-alderbayrides.vercel.app",
      fields: ["trip_type", "mobility", "age_group"],
    },
  ];

  static CUSTOM_KEY = "opendoor.custom_services";

  /** Dynamically connected services added by the visitor in this tab session. */
  static custom() {
    try {
      const list = JSON.parse(globalThis.sessionStorage?.getItem(Catalog.CUSTOM_KEY) || "[]");
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  /** All active services: the 4 core Alder Bay sites plus any session-added sites. */
  static all() {
    return [...Catalog.SERVICES, ...Catalog.custom()];
  }

  static addCustom(service) {
    if (!service?.id || !service?.name || !service?.origin) {
      return { ok: false, reason: "Service requires id, name, and origin." };
    }
    if (Catalog.SERVICES.some((s) => s.id === service.id)) {
      return { ok: false, reason: `${service.name} is already a core Alder Bay service.` };
    }
    const clean = {
      id: String(service.id),
      name: String(service.name),
      tagline: String(service.tagline || "Connected Open Agentic Web service"),
      color: String(service.color || "#26547c"),
      origin: String(service.origin).replace(/\/+$/, ""),
      fields: Array.isArray(service.fields) ? service.fields : [],
      custom: true,
    };
    const next = Catalog.custom().filter((s) => s.id !== clean.id);
    next.push(clean);
    globalThis.sessionStorage?.setItem(Catalog.CUSTOM_KEY, JSON.stringify(next));
    globalThis.dispatchEvent?.(new Event("opendoor-catalog"));
    return { ok: true, service: clean };
  }

  static removeCustom(id) {
    const next = Catalog.custom().filter((s) => s.id !== id);
    globalThis.sessionStorage?.setItem(Catalog.CUSTOM_KEY, JSON.stringify(next));
    globalThis.dispatchEvent?.(new Event("opendoor-catalog"));
  }

  static clearCustom() {
    globalThis.sessionStorage?.removeItem?.(Catalog.CUSTOM_KEY);
    globalThis.sessionStorage?.setItem(Catalog.CUSTOM_KEY, "[]");
    globalThis.dispatchEvent?.(new Event("opendoor-catalog"));
  }

  static networkUrl(service) {
    return `${service.origin}/${service.id}`;
  }

  /**
   * Find a service by the address the runtime reports. The runtime's consent info gives
   * the host without its scheme (for example 127.0.0.1:8091), so accept either form.
   */
  static byOrigin(origin) {
    const wanted = String(origin || "").replace(/^https?:\/\//, "").replace(/\/+$/, "");
    return Catalog.all().find((s) => s.origin.replace(/^https?:\/\//, "").replace(/\/+$/, "") === wanted) || null;
  }

  static byId(id) {
    return Catalog.all().find((s) => s.id === id) || null;
  }
}
