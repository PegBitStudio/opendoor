// Front Door's page object. The page's forms and the assistant's actions share it.
import { Fields } from "./js/fields.js";
import { Catalog } from "./js/catalog.js";
import { Profile } from "./js/profile.js";
import { Ledger } from "./js/ledger.js";
import { Safety } from "./js/safety.js";
import { Plan } from "./js/plan.js";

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
      updateBadges();
    }
    return result;
  }

  /** Language and reading-level preferences chosen by the visitor. */
  planPreferences() {
    return Plan.getPreferences();
  }

  /** Render the final takeaway plan onto the page's printable card. */
  publishPlan(plan) {
    const res = Plan.publish(plan);
    if (res.ok && typeof document !== "undefined") {
      switchTab("plan");
    }
    return res;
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

const LOCAL_PORTS = {
  alder_bay_food_bank: "http://127.0.0.1:8091",
  alder_bay_clinic: "http://127.0.0.1:8092",
  alder_bay_legal_aid: "http://127.0.0.1:8093",
  alder_bay_rides: "http://127.0.0.1:8094",
};

const SAMPLE_PROMPTS = [
  {
    tag: "Food & Groceries",
    title: "Harbor family short on food",
    preview: "3 people in Harbor District — what can we pick up this week?",
    full: "I live in the harbor area with 3 people and we are short on food. What can I do this week?",
  },
  {
    tag: "Health + Transit",
    title: "Checkup without insurance or a car",
    preview: "Sliding-scale clinic visit plus a free volunteer ride.",
    full: "I have no insurance and need a checkup. Where can I go, and how do I get there without a car?",
  },
  {
    tag: "Housing Legal Help",
    title: "Received an eviction notice",
    preview: "Who offers free housing legal advice in Alder Bay?",
    full: "I got an eviction notice. Who can help for free?",
  },
];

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

function displayHref(service) {
  const host = globalThis.location?.hostname || "";
  if ((host === "localhost" || host === "127.0.0.1") && LOCAL_PORTS[service.id]) {
    return LOCAL_PORTS[service.id];
  }
  return service.origin;
}

function switchTab(name) {
  const names = ["privacy", "trust", "plan"];
  for (const id of names) {
    const btn = document.querySelector(`#tab-${id}`);
    const panel = document.querySelector(`#panel-${id}`);
    const active = id === name;
    if (btn) {
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    }
    if (panel) {
      panel.classList.toggle("is-active", active);
      if (active) {
        panel.removeAttribute("hidden");
      } else {
        panel.setAttribute("hidden", "");
      }
    }
  }
}

function updateBadges() {
  const privacyBadge = document.querySelector("#badge-privacy");
  const trustBadge = document.querySelector("#badge-trust");
  const planBadge = document.querySelector("#badge-plan");

  if (privacyBadge) {
    const count = Object.keys(Profile.all()).length;
    privacyBadge.textContent = `${count} set`;
    privacyBadge.classList.toggle("has-items", count > 0);
  }
  if (trustBadge) {
    const count = Ledger.entries().length;
    trustBadge.textContent = String(count);
    trustBadge.classList.toggle("has-items", count > 0);
  }
  if (planBadge) {
    const plan = Plan.current();
    const count = plan?.steps?.length || 0;
    planBadge.textContent = count ? `${count} ${count === 1 ? "step" : "steps"}` : "Empty";
    planBadge.classList.toggle("has-items", count > 0);
  }
}

function renderServiceLinks() {
  const root = document.querySelector("#service-links");
  if (!root) {
    return;
  }
  root.replaceChildren();
  for (const s of Catalog.SERVICES) {
    const shortName = s.name.replace(/^Alder Bay\s+|^Harbor\s+/, "");
    const link = el("a", undefined, {
      href: displayHref(s),
      class: "service-chip",
      target: "_blank",
      rel: "noopener",
      title: `${s.name} — ${s.tagline}`,
    });
    const dot = el("span", undefined, { class: "service-dot", "aria-hidden": "true" });
    dot.style.backgroundColor = s.color || "#1e3a5f";
    link.append(dot, el("span", shortName));
    root.append(link);
  }
}

function fillChatPrompt(text) {
  const input = document.querySelector("#agent-app .ns-input");
  if (!input) {
    return;
  }
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.focus();
  input.classList.remove("pulse-focus");
  void input.offsetWidth;
  input.classList.add("pulse-focus");
}

function renderPrompts() {
  const root = document.querySelector("#sample-prompts");
  if (!root) {
    return;
  }
  root.replaceChildren();
  for (const item of SAMPLE_PROMPTS) {
    const card = el("button", undefined, {
      type: "button",
      class: "scenario-card",
      title: `Fill chat: "${item.full}"`,
    });
    card.append(
      el("span", item.tag, { class: "scenario-tag" }),
      el("strong", item.title, { class: "scenario-title" }),
      el("span", item.preview, { class: "scenario-preview" })
    );
    card.addEventListener("click", () => {
      fillChatPrompt(item.full);
      // One click starts the whole demo; the visitor still approves every contact.
      globalThis.setTimeout(() => document.querySelector("#agent-app .ns-send")?.click(), 150);
    });
    root.append(card);
  }
}

function renderProfile() {
  const root = document.querySelector("#profile");
  if (!root) {
    return;
  }
  root.replaceChildren();
  const data = Profile.all();

  const groups = [
    {
      title: "Basic situation",
      note: "Shared only with services that ask for them (unless you switch them off above).",
      fields: Fields.ALL.filter((f) => !f.private),
    },
    {
      title: "Sensitive & private details",
      note: "Always start switched OFF. Never sent unless you flip a service's switch on.",
      fields: Fields.ALL.filter((f) => f.private),
    },
  ];

  for (const group of groups) {
    const block = el("div", undefined, { class: "profile-group" });
    const head = el("div", undefined, { class: "profile-group-head" });
    head.append(el("h3", group.title), el("p", group.note));
    block.append(head);

    const grid = el("div", undefined, { class: "profile-grid" });
    for (const field of group.fields) {
      const current = data[field.id] || "";
      const wrap = el("div", undefined, {
        class: `field-card${current ? " has-value" : ""}${field.neverAsked ? " never-asked" : ""}`,
      });
      const top = el("div", undefined, { class: "field-head" });
      const labelEl = el("label", field.label, { for: `field-${field.id}` });
      const badgeText = field.neverAsked ? "Device-only" : field.private ? "Private" : "Basic";
      const badgeClass = field.neverAsked ? "tag tag-locked" : field.private ? "tag tag-private" : "tag tag-basic";
      top.append(labelEl, el("span", badgeText, { class: badgeClass }));

      const select = el("select", undefined, { name: field.id, id: `field-${field.id}` });
      const blank = el("option", "Not specified");
      blank.value = "";
      select.append(blank);
      for (const option of field.options) {
        const o = el("option", Fields.optionLabel(field, option));
        o.value = option;
        select.append(o);
      }
      select.value = current;
      select.addEventListener("change", () => {
        Profile.set(field.id, select.value);
        renderProfile();
        renderMatrix();
        updateBadges();
      });
      wrap.append(top, select);
      grid.append(wrap);
    }
    block.append(grid);
    root.append(block);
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
    box.style.setProperty("--svc-color", service.color || "#1e3a5f");

    const allowedCount = service.fields.filter((id) => Profile.isAllowed(service.id, id)).length;
    const head = el("div", undefined, { class: "service-box-head" });
    const titleWrap = el("legend", undefined, { class: "service-legend" });
    const dot = el("span", undefined, { class: "service-dot", "aria-hidden": "true" });
    dot.style.backgroundColor = service.color || "#1e3a5f";
    titleWrap.append(dot, el("span", service.name));

    const summary = el("span", `${allowedCount}/${service.fields.length} allowed`, {
      class: `allow-summary${allowedCount ? " some" : ""}`,
    });
    head.append(titleWrap, summary);
    box.append(head);

    const rows = el("div", undefined, { class: "toggle-list" });
    for (const id of service.fields) {
      const field = Fields.byId(id);
      const allowed = Profile.isAllowed(service.id, id);
      const val = data[id];
      const hasVal = val !== undefined && val !== "";

      const row = el("label", undefined, { class: `toggle-row${allowed ? " is-on" : ""}` });
      const left = el("div", undefined, { class: "toggle-info" });
      const titleLine = el("div", undefined, { class: "toggle-title-line" });
      titleLine.append(el("span", field.label, { class: "toggle-field-name" }));
      if (field.private) {
        titleLine.append(el("span", "Private", { class: "tag tag-private" }));
      }
      left.append(titleLine);

      if (hasVal) {
        const valText = Fields.optionLabel(field, val);
        left.append(
          el("span", `${valText} — ${allowed ? "Ready to share" : "Kept back"}`, {
            class: `toggle-val ${allowed ? "shared" : "withheld"}`,
          })
        );
      }

      const control = el("span", undefined, { class: "switch" });
      const input = el("input", undefined, { type: "checkbox", class: "switch-input" });
      input.checked = allowed;
      input.addEventListener("change", () => {
        Profile.setAllowed(service.id, id, input.checked);
        renderMatrix();
      });
      control.append(input, el("span", undefined, { class: "switch-slider", "aria-hidden": "true" }));

      row.append(left, control);
      rows.append(row);
    }
    box.append(rows);
    root.append(box);
  }

  const immVal = data.immigration_status;
  const never = el("div", undefined, { class: "locked-callout" });
  never.append(
    el("strong", "Device-only lock: "),
    document.createTextNode(
      immVal
        ? `Immigration status (${Fields.optionLabel("immigration_status", immVal)}) has no share switch and is blocked from every service.`
        : "Immigration status is never asked by any Alder Bay service and has no share switch—it never leaves this browser."
    )
  );
  root.append(never);
}

function renderPreferences() {
  const langSelect = document.querySelector("#pref-language");
  const levelSelect = document.querySelector("#pref-level");
  if (!langSelect || !levelSelect) {
    return;
  }
  const prefs = Plan.getPreferences();
  if (!langSelect.options.length) {
    for (const l of Plan.LANGUAGES) {
      const opt = el("option", l.label);
      opt.value = l.id;
      langSelect.append(opt);
    }
    langSelect.addEventListener("change", () => Plan.setPreferences({ language: langSelect.value }));
  }
  if (!levelSelect.options.length) {
    for (const lv of Plan.LEVELS) {
      const opt = el("option", lv.label);
      opt.value = lv.id;
      levelSelect.append(opt);
    }
    levelSelect.addEventListener("change", () => Plan.setPreferences({ readingLevel: levelSelect.value }));
  }
  langSelect.value = prefs.language;
  levelSelect.value = prefs.readingLevel;
}

function renderPlan() {
  const root = document.querySelector("#plan-output");
  if (!root) {
    return;
  }
  root.replaceChildren();
  const plan = Plan.current();
  const printBtn = document.querySelector("#print-plan");
  if (printBtn) {
    printBtn.disabled = !plan;
  }
  updateBadges();

  if (!plan) {
    const empty = el("div", undefined, { class: "empty-state no-print" });
    empty.append(
      el("strong", "Your takeaway plan will appear here."),
      el("p", "Ask Front Door in the chat—or click 'Load sample plan' above—to build a printable sheet in English, Español, or Français.")
    );
    root.append(empty);
    return;
  }

  const sheet = el("div", undefined, { class: "plan-sheet" });
  const header = el("div", undefined, { class: "plan-sheet-head" });
  header.append(el("h3", plan.title));
  const langName = Plan.LANGUAGES.find((l) => l.id === plan.language)?.label || plan.language;
  header.append(el("span", `${langName} · ${new Date(plan.updatedAt).toLocaleDateString()}`, { class: "plan-meta" }));
  sheet.append(header);

  const labels = {
    en: { when: "Hours", where: "Where", phone: "Phone", bring: "Bring", status: "Status" },
    es: { when: "Horario", where: "Lugar", phone: "Tel", bring: "Llevar", status: "Estado" },
    fr: { when: "Horaires", where: "Lieu", phone: "Tél", bring: "Apporter", status: "Statut" },
  }[plan.language] || { when: "Hours", where: "Where", phone: "Phone", bring: "Bring", status: "Status" };

  const list = el("ol", undefined, { class: "plan-steps" });
  for (const s of plan.steps) {
    const item = el("li", undefined, { class: "plan-step" });
    item.append(el("strong", s.service, { class: "plan-step-service" }));
    item.append(el("p", s.action, { class: "plan-step-action" }));
    const details = el("div", undefined, { class: "plan-step-details" });
    if (s.when) details.append(el("span", `${labels.when}: ${s.when}`));
    if (s.where) details.append(el("span", `${labels.where}: ${s.where}`));
    if (s.phone) details.append(el("span", `${labels.phone}: ${s.phone}`));
    if (s.bring) details.append(el("span", `${labels.bring}: ${s.bring}`));
    if (s.status) details.append(el("span", `${labels.status}: ${s.status}`));
    item.append(details);
    list.append(item);
  }
  sheet.append(list);
  if (plan.reminder) {
    sheet.append(el("p", plan.reminder, { class: "plan-reminder" }));
  }
  root.append(sheet);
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
  updateBadges();

  if (!entries.length) {
    const empty = el("div", undefined, { class: "empty-state" });
    empty.append(
      el("strong", "Nothing has left your browser yet."),
      el("p", "Every approved peer request—and every blocked attempt—appears here in real time.")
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
      row.append(el("div", e.origin, { class: "entry-origin" }));
    }
    row.append(el("div", e.note, { class: "entry-note" }));
    const meta = el("div", undefined, { class: "entry-facts" });
    meta.append(el("span", `Shared: ${fieldNames(e.sent)}`, { class: "fact-pill sent" }));
    meta.append(el("span", `Withheld: ${fieldNames(e.withheld)}`, { class: "fact-pill withheld" }));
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
  const runAllBtn = el("button", "Run all 5 safety checks", { type: "button", class: "btn-primary-sm" });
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
    const btn = el("button", check.button, { type: "button", class: "chip-btn", title: check.attempt });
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

function setupTabs() {
  const ids = ["privacy", "trust", "plan"];
  ids.forEach((id, idx) => {
    const btn = document.querySelector(`#tab-${id}`);
    if (!btn) {
      return;
    }
    btn.addEventListener("click", () => switchTab(id));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const next = ids[(idx + (e.key === "ArrowRight" ? 1 : ids.length - 1)) % ids.length];
        switchTab(next);
        document.querySelector(`#tab-${next}`)?.focus();
      }
    });
  });
}

/**
 * Safety net for the printable plan. The guide is told to publish a structured plan, but a
 * model can skip that call. When a turn finishes with an answer and no new plan was
 * published, build the printable card from the answer so Print always has something real.
 */
function planFromReply(text) {
  const clean = text.replace(/[*_`#>|]/g, "").replace(/\r/g, "");
  const lines = clean.split("\n").map((l) => l.trim()).filter(Boolean);
  const steps = [];
  for (const s of Catalog.SERVICES) {
    const key = s.name.replace(/^Alder Bay\s+|^Harbor\s+/, "").toLowerCase();
    const hits = lines.filter((l) => l.toLowerCase().includes(key) || l.toLowerCase().includes(s.name.toLowerCase()));
    if (!hits.length) {
      continue;
    }
    const near = lines.slice(lines.indexOf(hits[0]), lines.indexOf(hits[0]) + 8).join(" ");
    const phone = (near.match(/555-\d{4}/) || [])[0] || "";
    const hours = (near.match(/(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*[^.]{0,80}\d{1,2}:\d{2}[^.]{0,40}/) || [])[0] || "";
    steps.push({
      service: s.name,
      action: hits[0].replace(/^[-•\d.\s]+/, "").slice(0, 220),
      when: hours.trim(),
      phone,
    });
  }
  if (!steps.length) {
    steps.push({ service: "Your plan", action: lines.slice(0, 6).join(" ").slice(0, 500) });
  }
  return {
    title: "Your Alder Bay Action Plan",
    steps,
    reminder: "Please phone each service to confirm before you travel. These are demo services in fictional Alder Bay.",
  };
}

function watchForFinishedTurns(tries = 0) {
  const status = document.querySelector("#ns-status-text");
  const msgs = document.querySelector("#ns-msgs");
  if (!status || !msgs) {
    // The assistant mounts a moment after this script; look again for up to 30 seconds.
    if (tries < 120) {
      globalThis.setTimeout(() => watchForFinishedTurns(tries + 1), 250);
    }
    return;
  }
  let turnStartedAt = 0;
  new MutationObserver(() => {
    const text = status.textContent || "";
    if (/working/i.test(text)) {
      turnStartedAt = turnStartedAt || Date.now();
      return;
    }
    if (!/^Done/i.test(text) || !turnStartedAt) {
      return;
    }
    const startedAt = turnStartedAt;
    turnStartedAt = 0;
    globalThis.setTimeout(() => {
      const plan = Plan.current();
      const publishedThisTurn = plan && !plan.isSample && Date.parse(plan.updatedAt) >= startedAt;
      const replies = msgs.querySelectorAll(".ns-msg.bot.ns-rich");
      const last = replies[replies.length - 1];
      if (publishedThisTurn || !last || last.innerText.trim().length < 40) {
        return;
      }
      App.page.publishPlan(planFromReply(last.innerText));
    }, 600);
  }).observe(status, { childList: true, characterData: true, subtree: true });
}

/** Say "Free AI ready" in plain words until the first answer proves the route. */
function relabelAiPill() {
  const fix = () => {
    for (const pill of document.querySelectorAll(".ns-llmbadge.pending")) {
      if (/awaiting verification/i.test(pill.textContent)) {
        pill.textContent = "Free AI ready · no key needed";
      }
    }
  };
  fix();
  new MutationObserver(fix).observe(document.body, { childList: true, subtree: true });
}

if (typeof document !== "undefined") {
  watchForFinishedTurns();
  relabelAiPill();
  setupTabs();
  renderServiceLinks();
  renderPrompts();
  renderPreferences();
  renderPlan();
  renderProfile();
  renderMatrix();
  renderLedger();
  renderSafety();
  updateBadges();

  globalThis.addEventListener("opendoor-ledger", renderLedger);
  globalThis.addEventListener("opendoor-plan", () => {
    renderPreferences();
    renderPlan();
  });

  document.querySelector("#preview-plan")?.addEventListener("click", () => {
    Plan.loadSample();
    switchTab("plan");
  });
  document.querySelector("#print-plan")?.addEventListener("click", () => {
    if (!Plan.current()) {
      Plan.loadSample();
    }
    globalThis.print?.();
  });
  document.querySelector("#fill-sample")?.addEventListener("click", () => {
    for (const [id, val] of Object.entries(SAMPLE_HOUSEHOLD)) {
      Profile.set(id, val);
    }
    renderProfile();
    renderMatrix();
    updateBadges();
  });
  document.querySelector("#clear-profile")?.addEventListener("click", () => {
    Profile.clear();
    renderProfile();
    renderMatrix();
    updateBadges();
  });
  document.querySelector("#erase")?.addEventListener("click", () => {
    Profile.clear();
    Ledger.clear();
    Plan.clear();
    renderProfile();
    renderMatrix();
    renderPreferences();
    renderPlan();
    updateBadges();
    document.querySelector("#safety-results")?.replaceChildren();
  });
}
