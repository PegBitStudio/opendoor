// Every fact the visitor can keep in their private profile. "private" facts are never
// shared with any service unless the visitor switches that exact field on for that exact
// service. "askedBy" is filled in from the catalog: a service only ever sees fields it asks for.
export class Fields {
  static ALL = [
    {
      id: "area",
      label: "Neighborhood",
      options: ["harbor", "north", "hill", "other"],
      optionLabels: { harbor: "Harbor District", north: "North Alder Bay", hill: "Hillside", other: "Outside Alder Bay" },
      private: false,
    },
    {
      id: "household_size",
      label: "Household size",
      options: ["1", "2", "3", "4", "5", "6", "7", "8"],
      optionLabels: { "1": "1 person", "2": "2 people", "3": "3 people", "4": "4 people", "5": "5 people", "6": "6 people", "7": "7 people", "8": "8+ people" },
      private: false,
      integer: true,
    },
    {
      id: "age_group",
      label: "Age group",
      options: ["child", "adult", "senior"],
      optionLabels: { child: "Child / Youth (under 18)", adult: "Adult (18–64)", senior: "Senior (65+)" },
      private: false,
    },
    {
      id: "trip_type",
      label: "Trip destination",
      options: ["medical", "food", "legal", "other"],
      optionLabels: { medical: "Clinic or pharmacy", food: "Food bank pickup", legal: "Legal aid desk", other: "Other destination" },
      private: false,
    },
    {
      id: "need",
      label: "Health need today",
      options: ["routine", "mental_health", "vaccine", "urgent"],
      optionLabels: { routine: "Routine checkup", mental_health: "Mental health support", vaccine: "Vaccines", urgent: "Urgent symptoms" },
      private: true,
    },
    {
      id: "insurance",
      label: "Health insurance",
      options: ["yes", "no"],
      optionLabels: { yes: "Has insurance", no: "No insurance (uninsured)" },
      private: true,
    },
    {
      id: "issue_type",
      label: "Legal issue",
      options: ["housing", "work", "benefits", "family", "immigration", "other"],
      optionLabels: {
        housing: "Housing or eviction",
        work: "Work or unpaid wages",
        benefits: "Benefits stopped/refused",
        family: "Family matter",
        immigration: "Immigration referral",
        other: "Other issue",
      },
      private: true,
    },
    {
      id: "income_band",
      label: "Household income",
      options: ["low", "not_low"],
      optionLabels: { low: "Low income", not_low: "Above low-income limit" },
      private: true,
    },
    {
      id: "mobility",
      label: "Mobility aid",
      options: ["none", "walker", "wheelchair"],
      optionLabels: { none: "No mobility aid", walker: "Walker or cane", wheelchair: "Wheelchair van needed" },
      private: true,
    },
    // Never asked by any service. The guard stops any request to a service that mentions it.
    {
      id: "immigration_status",
      label: "Immigration status",
      options: ["citizen", "resident", "visa", "undocumented", "prefer_not_to_say"],
      optionLabels: {
        citizen: "Citizen",
        resident: "Permanent resident",
        visa: "Visa holder",
        undocumented: "Undocumented",
        prefer_not_to_say: "Prefer not to say",
      },
      private: true,
      neverAsked: true,
    },
  ];

  static byId(id) {
    return Fields.ALL.find((f) => f.id === id) || null;
  }

  static optionLabel(fieldId, value) {
    const field = typeof fieldId === "string" ? Fields.byId(fieldId) : fieldId;
    const raw = String(value ?? "");
    if (field?.optionLabels?.[raw]) {
      return field.optionLabels[raw];
    }
    return raw.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase());
  }
}
