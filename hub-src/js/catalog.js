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

  static networkUrl(service) {
    return `${service.origin}/${service.id}`;
  }

  /**
   * Find a service by the address the runtime reports. The runtime's consent info gives
   * the host without its scheme (for example 127.0.0.1:8091), so accept either form.
   */
  static byOrigin(origin) {
    const wanted = String(origin || "").replace(/^https?:\/\//, "").replace(/\/+$/, "");
    return Catalog.SERVICES.find((s) => s.origin.replace(/^https?:\/\//, "") === wanted) || null;
  }

  static byId(id) {
    return Catalog.SERVICES.find((s) => s.id === id) || null;
  }
}
