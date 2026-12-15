// Registers this service's operations with the agent runtime. Both actions only read.
// The check_eligibility schema lists exactly the fields this service asks for, so the
// runtime rejects anything else before it runs. That is the privacy boundary.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.checkAction());
  }

  static readStateAction() {
    return {
      name: "get_service_state",
      description: "Read this service's public facts: what it offers, hours, address, phone, what to bring, what it cannot do, and which fields it asks for when checking eligibility. Changes nothing. Call it before answering about the service.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static checkAction() {
    return {
      name: "check_eligibility",
      description: "Check whether the visitor is likely eligible for this service using only the optional fields listed. Leave out any field the visitor did not share. Changes nothing and stores nothing. The result names which rules passed or failed and which fields are still needed.",
      effect: "read",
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
      execute: (args) => App.page.checkEligibility(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
