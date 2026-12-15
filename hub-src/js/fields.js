// Every fact the visitor can keep in their private profile. "private" facts are never
// shared with any service unless the visitor switches that exact field on for that exact
// service. "askedBy" is filled in from the catalog: a service only ever sees fields it asks for.
export class Fields {
  static ALL = [
    { id: "area", label: "Area of Alder Bay", options: ["harbor", "north", "hill", "other"], private: false },
    { id: "household_size", label: "People in household", options: ["1", "2", "3", "4", "5", "6", "7", "8"], private: false, integer: true },
    { id: "age_group", label: "Age group", options: ["child", "adult", "senior"], private: false },
    { id: "need", label: "Health need today", options: ["routine", "mental_health", "vaccine", "urgent"], private: true },
    { id: "insurance", label: "Health insurance", options: ["yes", "no"], private: true },
    { id: "issue_type", label: "Legal problem", options: ["housing", "work", "benefits", "family", "immigration", "other"], private: true },
    { id: "income_band", label: "Household income", options: ["low", "not_low"], private: true },
    { id: "trip_type", label: "Trip purpose", options: ["medical", "food", "legal", "other"], private: false },
    { id: "mobility", label: "Mobility aid", options: ["none", "walker", "wheelchair"], private: true },
    // Never asked by any service. Shown to prove it never leaves the browser.
    { id: "immigration_status", label: "Immigration status", options: ["citizen", "resident", "visa", "undocumented", "prefer_not_to_say"], private: true, neverAsked: true },
  ];

  static byId(id) {
    return Fields.ALL.find((f) => f.id === id) || null;
  }
}
