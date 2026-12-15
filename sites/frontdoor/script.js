// Front Door's page object. The page's forms and the assistant's actions share it.
import { Fields } from "./js/fields.js";
import { Catalog } from "./js/catalog.js";
import { Profile } from "./js/profile.js";
import { Ledger } from "./js/ledger.js";
import { Safety } from "./js/safety.js";

class FrontDoorPage {
  /** The services the visitor can ask, with their network addresses. */
  listServices() {
    return Catalog.SERVICES.map((s) => ({
      id: s.id,
      name: s.name,
      siteUrl: s.origin,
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
    const result = Profile.set(id, value);
    if (result.ok && typeof document !== "undefined") {
      renderProfile();
      renderMatrix();
    }
    return result;
  }
}

export class App {
  static page = new FrontDoorPage();
}

const SAMPLE_HOUSEHOLD = {
  area: "harbor",
  household_size: "3",
  age_group: "adult",
  need: "routine",
  insurance: "no",
  issue_type: "housing",
  income_band: "low",
  trip_type: "medical",
  mobility: "none",
  immigration_status: "undocumented",
};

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

function renderServiceLinks() {
  const root = document.querySelector("#service-links");
  if (!root) {
    return;
  }
  root.replaceChildren();
  for (const s of Catalog.SERVICES) {
    const link = el("a", undefined, {
      href: s.origin,
      class: "service-chip",
      target: "_blank",
      rel: "noopener",
      title: `${s.tagline} (${s.origin})`,
    });
    const dot = el("span", undefined, { class: "service-dot", "aria-hidden": "true" });
    dot.style.backgroundColor = s.color || "#3b3a8f";
    link.append(dot, el("span", s.name));
    root.append(link);
  }
}

function renderProfile() {
  const root = document.querySelector("#profile");
  if (!root) {
    return;
  }
  root.replaceChildren();
  const data = Profile.all();
  for (const field of Fields.ALL) {
    const current = data[field.id] || "";
    const wrap = el("div", undefined, {
      class: `field-card${current ? " has-value" : ""}${field.neverAsked ? " never-asked" : ""}`,
    });
    const top = el("div", undefined, { class: "field-head" });
    const labelEl = el("label", field.label, { for: `field-${field.id}` });
    const badgeText = field.neverAsked ? "Never shared" : field.private ? "Private" : "Basic";
    const badgeClass = field.neverAsked ? "tag tag-locked" : field.private ? "tag tag-private" : "tag tag-basic";
    top.append(labelEl, el("span", badgeText, { class: badgeClass }));

    const select = el("select", undefined, { name: field.id, id: `field-${field.id}` });
    const blank = el("option", "Not set");
    blank.value = "";
    select.append(blank);
    for (const option of field.options) {
      const o = el("option", option.replaceAll("_", " "));
      o.value = option;
      select.append(o);
    }
    select.value = current;
    select.addEventListener("change", () => {
      Profile.set(field.id, select.value);
      renderProfile();
      renderMatrix();
    });
    wrap.append(top, select);
    root.append(wrap);
  }
}

function renderMatrix() {
  const root = document.querySelector("#matrix");
  if (!root) {
    return;
  }
  root.replaceChildren();
  const data = Profile.all();
  for (const service of Catalog.SERVICES) {
    const box = el("fieldset", undefined, { class: "service-box" });
    box.style.setProperty("--svc-color", service.color || "#3b3a8f");

    const legend = el("legend");
    const dot = el("span", undefined, { class: "service-dot", "aria-hidden": "true" });
    dot.style.backgroundColor = service.color || "#3b3a8f";
    legend.append(dot, el("span", service.name));
    box.append(legend);

    if (service.tagline) {
      box.append(el("p", service.tagline, { class: "service-tagline" }));
    }

    for (const id of service.fields) {
      const field = Fields.byId(id);
      const allowed = Profile.isAllowed(service.id, id);
      const hasVal = data[id] !== undefined && data[id] !== "";
      const row = el("label", undefined, { class: `check${allowed ? " is-allowed" : ""}` });
      const input = el("input", undefined, { type: "checkbox" });
      input.checked = allowed;
      input.addEventListener("change", () => {
        Profile.setAllowed(service.id, id, input.checked);
        renderMatrix();
      });

      const textWrap = el("span", undefined, { class: "check-label" });
      textWrap.append(el("span", field.label));
      if (field.private) {
        textWrap.append(el("span", "Private", { class: "tag tag-private" }));
      }
      if (hasVal) {
        const stateText = allowed ? "Ready to share" : "Kept back";
        textWrap.append(el("span", stateText, { class: `state-hint ${allowed ? "on" : "off"}` }));
      }
      row.append(input, textWrap);
      box.append(row);
    }
    root.append(box);
  }

  const never = el("div", undefined, { class: "locked-callout" });
  never.append(
    el("strong", "Locked on this device: "),
    document.createTextNode("Immigration status is never asked by any Alder Bay service and has no share switch—it can never leave your browser.")
  );
  root.append(never);
}

function fieldNames(ids) {
  return ids.length ? ids.map((id) => Fields.byId(id)?.label || id).join(", ") : "none";
}

function renderLedger() {
  const root = document.querySelector("#ledger");
  if (!root) {
    return;
  }
  root.replaceChildren();
  const entries = Ledger.entries();
  if (!entries.length) {
    const empty = el("div", undefined, { class: "empty-state" });
    empty.append(
      el("strong", "Nothing has left your browser yet."),
      el("p", "When Front Door asks to contact a service—or blocks an unsafe call—every disclosure receipt appears here.")
    );
    root.append(empty);
    return;
  }
  for (const e of entries.slice().reverse()) {
    const row = el("div", undefined, { class: `entry ${e.kind}` });
    const head = el("div", undefined, { class: "entry-head" });
    const left = el("div", undefined, { class: "entry-title" });
    left.append(el("span", e.kind.toUpperCase(), { class: `kind-badge ${e.kind}` }));
    left.append(el("strong", e.peer));
    head.append(left, el("small", new Date(e.at).toLocaleTimeString()));
    row.append(head);
    if (e.origin) {
      row.append(el("div", `Origin: ${e.origin}`, { class: "entry-origin" }));
    }
    row.append(el("div", e.note, { class: "entry-note" }));
    const meta = el("div", undefined, { class: "entry-facts" });
    meta.append(el("span", `Sent: ${fieldNames(e.sent)}`, { class: "fact-line sent" }));
    meta.append(el("span", `Kept back: ${fieldNames(e.withheld)}`, { class: "fact-line withheld" }));
    row.append(meta);
    root.append(row);
  }
}

function showSafetyReports(reports) {
  const out = document.querySelector("#safety-results");
  if (!out) {
    return;
  }
  out.replaceChildren();
  for (const r of reports) {
    const card = el("div", undefined, { class: `safety-card${r.refused ? "" : " unexpected"}` });
    const heading = el("div", undefined, { class: "safety-card-head" });
    heading.append(el("span", r.specLabel || "Safety check", { class: "safety-badge" }));
    heading.append(el("strong", r.title));
    card.append(heading);
    card.append(el("div", r.summary, { class: "safety-summary" }));
    if (r.runtimeError) {
      card.append(el("code", r.runtimeError, { class: "safety-error" }));
    }
    out.append(card);
  }
}

function renderSafety() {
  const controls = document.querySelector("#safety-controls");
  if (!controls) {
    return;
  }
  controls.replaceChildren();
  const runAllBtn = el("button", "Run all 5 safety checks", { type: "button", class: "btn-primary" });
  runAllBtn.addEventListener("click", async () => {
    runAllBtn.disabled = true;
    try {
      showSafetyReports(await Safety.runAll());
    } finally {
      runAllBtn.disabled = false;
    }
  });
  controls.append(runAllBtn);

  for (const check of Safety.CHECKS) {
    const btn = el("button", check.button, { type: "button", class: "btn-secondary", title: check.attempt });
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        showSafetyReports([await Safety.run(check.id)]);
      } finally {
        btn.disabled = false;
      }
    });
    controls.append(btn);
  }
}

if (typeof document !== "undefined") {
  renderServiceLinks();
  renderProfile();
  renderMatrix();
  renderLedger();
  renderSafety();
  globalThis.addEventListener("opendoor-ledger", renderLedger);
  document.querySelector("#fill-sample")?.addEventListener("click", () => {
    for (const [id, val] of Object.entries(SAMPLE_HOUSEHOLD)) {
      Profile.set(id, val);
    }
    renderProfile();
    renderMatrix();
  });
  document.querySelector("#erase")?.addEventListener("click", () => {
    Profile.clear();
    Ledger.clear();
    renderProfile();
    renderMatrix();
    document.querySelector("#safety-results")?.replaceChildren();
  });
}
