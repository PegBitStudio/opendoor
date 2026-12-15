// The two reads this service shares with other agent sites, through its action bridge.
// The bridge runs in a hidden frame on this site's origin. Only the sites in CALLERS can
// call these reads. Nothing a visitor typed on this page is visible here.
import { SiteData } from "../js/site-data.js";
import { Eligibility } from "../js/eligibility.js";
import { Status } from "../js/status.js";

class BridgeActions {
  /** Public stateless reads (hours, offerings, status, deterministic rules) are open to every agentic site. */
  static EVERY_SITE = ["*"];
  static CALLERS = [
  "https://opendoor-frontdoor.vercel.app"
];

  static registerActions(actions) {
    actions.register({
      name: "get_service_state",
      description: "Read this service's public facts: what it offers, hours, address, phone, what to bring, what it cannot do, and which fields it asks for when checking eligibility. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: BridgeActions.readState,
    });
    actions.register({
      name: "check_eligibility",
      description: "Check whether the visitor is likely eligible using only the optional fields listed. Leave out any field the visitor did not share. Changes nothing and stores nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          "need": {
            "type": "string",
            "enum": [
              "routine",
              "mental_health",
              "vaccine",
              "urgent"
            ],
            "description": "What do you need today?"
          },
          "insurance": {
            "type": "string",
            "enum": [
              "yes",
              "no"
            ],
            "description": "Do you have health insurance?"
          },
          "age_group": {
            "type": "string",
            "enum": [
              "child",
              "adult",
              "senior"
            ],
            "description": "Age group of the patient"
          }
        },
      },
      execute: (args) => Eligibility.check(args),
    });
  }

  static async readState() {
    const s = SiteData.SERVICE;
    return {
      liveStatus: await Status.load(),
      name: s.name,
      about: s.about,
      address: s.address,
      phone: s.phone,
      hours: s.hours,
      offerings: s.offerings,
      bring: s.bring,
      fieldsAsked: s.fields.map((f) => ({ id: f.id, label: f.label, options: f.options || null })),
      cannotDo: s.cannot,
      emergencyNote: s.emergencyNote || "",
      demoNotice: "Demo site in the fictional town of Alder Bay. Not a real service.",
    };
  }
}

export const registerActions = BridgeActions.registerActions;
