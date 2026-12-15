// Front Door's actions. All three change nothing outside this browser. The agent gets
// only the facts the visitor allowed for one named service, never the whole profile.
import { App } from "./script.js";
import { Catalog } from "./js/catalog.js";
import { Fields } from "./js/fields.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.listAction());
    actions.register(SiteActions.factsAction());
    actions.register(SiteActions.saveAction());
  }

  static listAction() {
    return {
      name: "list_services",
      description: "List the Alder Bay services Front Door can ask, with the fields each one asks for. Changes nothing. Call it first.",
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
        properties: { service_id: { type: "string", enum: Catalog.SERVICES.map((s) => s.id), description: "The service id from list_services." } },
      },
      execute: (args) => App.page.shareableFacts(args.service_id),
    };
  }

  static saveAction() {
    return {
      name: "save_fact",
      description: "Save one fact the visitor just told you into their private profile on this device. Only call it when the visitor stated the fact. The visitor can change or clear it on the page. Sharing with any service is a separate choice they make.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["field", "value"],
        properties: {
          field: { type: "string", enum: Fields.ALL.map((f) => f.id), description: "Which fact." },
          value: { type: "string", description: "One of the field's allowed values." },
        },
      },
      execute: (args) => App.page.saveFact(args.field, args.value),
    };
  }
}

export const registerActions = SiteActions.registerActions;
