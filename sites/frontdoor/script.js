// Front Door's page object. The page's forms and the assistant's actions share it.
import { Fields } from "./js/fields.js";
import { Catalog } from "./js/catalog.js";
import { Profile } from "./js/profile.js";
import { Ledger } from "./js/ledger.js";

class FrontDoorPage {
  /** The services the visitor can ask, with their network addresses. */
  listServices() {
    return Catalog.SERVICES.map((s) => ({
      id: s.id,
      name: s.name,
      networkUrl: Catalog.networkUrl(s),
      asks: s.fields,
    }));
  }

  /** The facts one service may receive right now, and nothing else. */
  shareableFacts(serviceId) {
    const service = Catalog.byId(serviceId);
    if (!service) {
      return { ok: false, reason: `Unknown service ${serviceId}.` };
    }
    return { ok: true, service: service.name, facts: Profile.shareable(serviceId), asks: service.fields };
  }

  /** Save one fact the visitor told the assistant. Undoable on the page. */
  saveFact(id, value) {
    return Profile.set(id, value);
  }
}

export class App {
  static page = new FrontDoorPage();
}

function el(tag, text, attrs = {}) {
  const node = document.createElement(tag);
  if (text !== undefined) {
    node.textContent = text;
  }
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, v);
  }
  return node;
}

function renderProfile() {
  const root = document.querySelector("#profile");
  if (!root) {
    return;
  }
  root.replaceChildren();
  const data = Profile.all();
  for (const field of Fields.ALL) {
    const label = el("label", field.label + (field.private ? " (private)" : ""));
    const select = el("select", undefined, { name: field.id });
    select.append(el("option", "Not shared"));
    select.firstChild.value = "";
    for (const option of field.options) {
      const o = el("option", option.replaceAll("_", " "));
      o.value = option;
      select.append(o);
    }
    select.value = data[field.id] || "";
    select.addEventListener("change", () => {
      Profile.set(field.id, select.value);
      renderMatrix();
    });
    label.append(select);
    root.append(label);
  }
}

function renderMatrix() {
  const root = document.querySelector("#matrix");
  if (!root) {
    return;
  }
  root.replaceChildren();
  for (const service of Catalog.SERVICES) {
    const box = el("fieldset");
    box.append(el("legend", service.name));
    for (const id of service.fields) {
      const field = Fields.byId(id);
      const row = el("label", undefined, { class: "check" });
      const input = el("input", undefined, { type: "checkbox" });
      input.checked = Profile.isAllowed(service.id, id);
      input.addEventListener("change", () => Profile.setAllowed(service.id, id, input.checked));
      row.append(input, document.createTextNode(` May receive: ${field.label}${field.private ? " (private)" : ""}`));
      box.append(row);
    }
    root.append(box);
  }
  const never = el("p", "Immigration status is never asked by any service. It stays on this device.");
  never.className = "note";
  root.append(never);
}

function renderLedger() {
  const root = document.querySelector("#ledger");
  if (!root) {
    return;
  }
  root.replaceChildren();
  const entries = Ledger.entries();
  if (!entries.length) {
    root.append(el("p", "Nothing has left your browser yet."));
    return;
  }
  for (const e of entries.slice().reverse()) {
    const row = el("div", undefined, { class: `entry ${e.kind}` });
    row.append(el("strong", `${e.kind.toUpperCase()}: ${e.peer}`));
    row.append(el("div", e.note));
    row.append(el("div", `Facts sent: ${e.sent.length ? e.sent.join(", ") : "none"}`));
    row.append(el("div", `Facts kept back: ${e.withheld.length ? e.withheld.join(", ") : "none"}`));
    row.append(el("small", new Date(e.at).toLocaleTimeString()));
    root.append(row);
  }
}

if (typeof document !== "undefined") {
  renderProfile();
  renderMatrix();
  renderLedger();
  globalThis.addEventListener("opendoor-ledger", renderLedger);
  document.querySelector("#erase")?.addEventListener("click", () => {
    Profile.clear();
    Ledger.clear();
    renderProfile();
    renderMatrix();
  });
}
