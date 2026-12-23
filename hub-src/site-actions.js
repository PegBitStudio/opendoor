// Front Door's actions. All five stay inside this browser. The agent gets only the facts
// the visitor allowed for one named service, never the whole profile, and can write a
// kiosk-safe printable action plan onto the page in the visitor's chosen language.
import { App } from "./script.js";
import { Catalog } from "./js/catalog.js";
import { Fields } from "./js/fields.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.listAction());
    actions.register(SiteActions.factsAction());
    actions.register(SiteActions.saveAction());
    actions.register(SiteActions.preferencesAction());
    actions.register(SiteActions.publishPlanAction());
  }

  static listAction() {
    return {
      name: "list_services",
      description: "List the Alder Bay services Front Door can ask, with their links and the fields each one asks for. Changes nothing. Call it first.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.listServices(),
    };
  }

  static factsAction() {
    return {
      name: "get_shareable_facts",
      description: "Get the facts the visitor has allowed this one service to receive. Use only these facts in a request to that service. Anything not returned must not be mentioned to it. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["service_id"],
        properties: { service_id: { type: "string", description: "The service id from list_services." } },
      },
      execute: (args) => App.page.shareableFacts(args.service_id),
    };
  }

  static saveAction() {
    const valueGuide = Fields.ALL
      .map((f) => `${f.id}: ${f.options.map((v) => `${v} (${Fields.optionLabel(f, v)})`).join(" | ")}`)
      .join("; ");
    return {
      name: "save_fact",
      description: "Save one fact the visitor stated or clearly implied (e.g. ride to a clinic -> trip_type='medical'; checkup -> need='routine'; landlord/late-rent/eviction -> issue_type='housing'; walker/cane -> mobility='walker') into their private profile on this device. Saving does not share it; private switches stay off until the visitor turns them on.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["field", "value"],
        properties: {
          field: { type: "string", enum: Fields.ALL.map((f) => f.id), description: "Which fact." },
          value: { type: "string", description: `Exact allowed enum value for the chosen field. Valid options -> ${valueGuide}` },
        },
      },
      execute: (args) => App.page.saveFact(args.field, args.value),
    };
  }

  static preferencesAction() {
    return {
      name: "get_plan_preferences",
      description: "Read the visitor's chosen output language (English, Español, Français) and reading level (standard or extra-simple) for your reply and action plan. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.planPreferences(),
    };
  }

  static publishPlanAction() {
    return {
      name: "publish_action_plan",
      description: "Place the visitor's final plain-language action plan into the page's printable 'My Action Plan' card so they can print or save it safely without printing any private profile fields.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["title", "steps"],
        properties: {
          title: { type: "string", description: "Short heading for the plan in the visitor's chosen language." },
          reminder: { type: "string", description: "Closing reminder to phone before travelling and note that services are demo services." },
          steps: {
            type: "array",
            minItems: 1,
            description: "Ordered next steps using only facts returned by the services.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["service", "action"],
              properties: {
                service: { type: "string", description: "Service name." },
                action: { type: "string", description: "What to do, in plain language." },
                when: { type: "string", description: "Hours or booking notice." },
                where: { type: "string", description: "Address or booking method." },
                phone: { type: "string", description: "Phone number." },
                bring: { type: "string", description: "What to bring." },
                status: { type: "string", description: "Live status and freshness." },
              },
            },
          },
        },
      },
      execute: (args) => App.page.publishPlan(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
