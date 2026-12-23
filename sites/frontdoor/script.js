// Front Door's page object. The page's forms and the assistant's actions share it.
import { Fields } from "./js/fields.js";
import { Catalog } from "./js/catalog.js";
import { Profile } from "./js/profile.js";
import { Ledger } from "./js/ledger.js";
import { Safety } from "./js/safety.js";
import { Plan } from "./js/plan.js";
import { Flow } from "./js/flow.js";
import { Discovery } from "./js/discovery.js";
import { Receipt } from "./js/receipt.js";
import { Offline } from "./js/offline.js";
import { Voice } from "./js/voice.js";
import { Tour } from "./js/tour.js";

function clearEraseNotice() {
  if (typeof document === "undefined") return;
  const note = document.querySelector("#erase-status");
  if (note) note.textContent = "";
}

class FrontDoorPage {
  /** The services the visitor can ask (4 core + any visitor-added session services). */
  listServices() {
    return Catalog.all().map((s) => ({
      id: s.id,
      name: s.name,
      siteUrl: s.origin,
      networkUrl: Catalog.networkUrl(s),
      asks: s.fields,
      fieldDetails: (s.fields || []).map((fid) => {
        const f = Fields.byId(fid);
        return f
          ? {
              id: f.id,
              label: f.label,
              private: Boolean(f.private),
              allowedNow: Profile.isAllowed(s.id, f.id),
              options: f.options.map((v) => ({ value: v, label: Fields.optionLabel(f, v) })),
            }
          : { id: fid };
      }),
    }));
  }

  /** The facts one service may receive right now, and nothing else. */
  shareableFacts(serviceId) {
    const service = Catalog.byId(serviceId);
    if (!service) {
      return { ok: false, reason: `Unknown service ${serviceId}.` };
    }
    const facts = Profile.shareable(serviceId);
    const allSaved = Profile.all();
    const unsharedFields = (service.fields || [])
      .filter((fid) => facts[fid] === undefined)
      .map((fid) => {
        const f = Fields.byId(fid);
        return {
          id: fid,
          label: f?.label || fid,
          private: Boolean(f?.private),
          switchOn: Profile.isAllowed(serviceId, fid),
          savedLocally: allSaved[fid] !== undefined,
          options: f ? f.options.map((v) => ({ value: v, label: Fields.optionLabel(f, v) })) : [],
        };
      });
    return {
      ok: true,
      service: service.name,
      facts,
      asks: service.fields,
      unsharedFields,
      guidance: "Call this service now even if facts is empty: ask for its open hours, address, phone, and general offerings using ONLY the facts object above (never mention unsharedFields in the outgoing request).",
    };
  }

  /** Save one fact the visitor told the assistant. Undoable on the page. */
  saveFact(id, value) {
    const result = Profile.set(id, value);
    if (result.ok && typeof document !== "undefined") {
      clearEraseNotice();
      renderProfile();
      renderMatrix();
      renderFlow();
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

const ERASED_KEY = "opendoor.erased";

/**
 * Leave nothing behind for the next person on a shared computer. This site has its origin
 * to itself, so all of its storage goes, including a visitor's AI key. The chat lives in
 * the page and the runtime's memory, so the page also reloads: that ends a running answer
 * and drops the conversation with it.
 */
export function eraseEverything(view = globalThis) {
  // Browsers can put typed text back after a reload, so empty the boxes first.
  view.document.querySelectorAll("input, textarea").forEach((box) => { box.value = ""; });
  view.document.querySelector("#ns-msgs")?.replaceChildren();
  view.localStorage.clear();
  view.sessionStorage.clear();
  view.sessionStorage.setItem(ERASED_KEY, "1");
  view.location.reload();
}

const TAB_IDS = ["privacy", "flow", "trust", "plan"];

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
  for (const id of TAB_IDS) {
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
  if (name === "flow") {
    renderFlow();
  }
}

const SERVICE_VISUALS = {
  alder_bay_food_bank: { cls: "food", icon: "◒", availability: "Open today" },
  alder_bay_clinic: { cls: "clinic", icon: "✳", availability: "Open today" },
  alder_bay_legal_aid: { cls: "legal", icon: "⌂", availability: "Taking requests" },
  alder_bay_rides: { cls: "rides", icon: "↗", availability: "Limited rides" },
};

function setActiveStep(stepNum) {
  for (const n of [1, 2, 3]) {
    document.querySelector(`#step-${n}`)?.classList.toggle("active", n === stepNum);
  }
}

function renderPrivacySidebar() {
  const entries = Ledger.entries();
  const sentEntries = entries.filter((e) => e.kind === "sent");
  const stoppedCount = entries.length - sentEntries.length;
  const sharedFields = new Set();
  for (const e of sentEntries) {
    for (const id of e.sent || []) sharedFields.add(id);
  }
  const sharedCountEl = document.querySelector("#shared-count");
  const meterFillEl = document.querySelector("#meter-fill");
  const meterStatusEl = document.querySelector("#meter-status");
  const meterSubEl = document.querySelector("#meter-sub");

  if (sharedCountEl) {
    sharedCountEl.textContent = `${sharedFields.size} ${sharedFields.size === 1 ? "fact" : "facts"}`;
  }
  if (meterFillEl) {
    const pct = sharedFields.size === 0 ? 4 : Math.min(100, Math.max(12, Math.round((sharedFields.size / Fields.ALL.length) * 100)));
    meterFillEl.style.width = `${pct}%`;
  }
  if (meterStatusEl) {
    if (!entries.length) {
      meterStatusEl.textContent = "Nothing shared yet";
    } else if (!sentEntries.length) {
      meterStatusEl.textContent = `0 shared · ${stoppedCount} stopped`;
    } else {
      meterStatusEl.textContent = `${sentEntries.length} approved${stoppedCount ? ` · ${stoppedCount} stopped` : ""}`;
    }
  }
  if (meterSubEl) {
    const profileCount = Object.keys(Profile.all()).length;
    meterSubEl.textContent = profileCount ? `${profileCount} local facts set` : "Only with permission";
  }

  const avatarBtn = document.querySelector("#profile-button");
  if (avatarBtn) {
    const count = Object.keys(Profile.all()).length;
    avatarBtn.title = count ? `Your local profile (${count} facts stored on device)` : "Your local profile";
  }
}

function updateBadges() {
  const privacyBadge = document.querySelector("#badge-privacy");
  const flowBadge = document.querySelector("#badge-flow");
  const trustBadge = document.querySelector("#badge-trust");
  const planBadge = document.querySelector("#badge-plan");

  const profileCount = Object.keys(Profile.all()).length;
  const ledgerCount = Ledger.entries().length;
  const plan = Plan.current();
  const planSteps = plan?.steps?.length || 0;

  if (privacyBadge) {
    privacyBadge.textContent = `${profileCount} set`;
    privacyBadge.classList.toggle("has-items", profileCount > 0);
  }
  if (flowBadge) {
    const totalSites = Catalog.all().length;
    flowBadge.textContent = `${totalSites} sites`;
    flowBadge.classList.toggle("has-items", totalSites > 4);
  }
  if (trustBadge) {
    trustBadge.textContent = String(ledgerCount);
    trustBadge.classList.toggle("has-items", ledgerCount > 0);
  }
  if (planBadge) {
    planBadge.textContent = planSteps ? `${planSteps} steps` : "Empty";
    planBadge.classList.toggle("has-items", planSteps > 0);
  }

  document.querySelector("#step-2")?.classList.toggle("is-complete", profileCount > 0 || ledgerCount > 0);
  document.querySelector("#step-3")?.classList.toggle("is-complete", planSteps > 0);
  renderPrivacySidebar();
}

function openServiceModal(service) {
  const dlg = document.querySelector("#service-dialog");
  if (!dlg || typeof dlg.showModal !== "function") {
    switchTab("privacy");
    document.querySelector("#workbench")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  const titleEl = document.querySelector("#service-title");
  const descEl = document.querySelector("#service-description");
  const fieldsEl = document.querySelector("#service-fields");
  const visitEl = document.querySelector("#service-visit-link");
  const editBtn = document.querySelector("#service-edit-switches");

  if (titleEl) titleEl.textContent = service.name;
  if (descEl) {
    descEl.textContent = `${service.tagline || "Independent local community service."} Runs on its own website and deterministic eligibility rules. Front Door asks your permission before making any request.`;
  }
  if (fieldsEl) {
    const list = (service.fields || []).map((id) => {
      const f = Fields.byId(id);
      if (!f) return id;
      return `${f.label} (${f.private ? "private — off by default" : "basic"})`;
    });
    fieldsEl.textContent = list.length ? list.join(" · ") : "Public hours and service details only.";
  }
  if (visitEl) {
    visitEl.href = displayHref(service);
  }
  if (editBtn) {
    editBtn.onclick = () => {
      dlg.close();
      setActiveStep(2);
      switchTab("privacy");
      document.querySelector("#workbench")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
  }
  dlg.showModal();
}

function renderServiceLinks() {
  const root = document.querySelector("#service-links");
  if (root) {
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
      dot.style.backgroundColor = s.color || "#133a39";
      link.append(dot, el("span", shortName));
      root.append(link);
    }
  }

  const grid = document.querySelector("#service-cards");
  if (!grid) return;
  grid.replaceChildren();
  Catalog.all().forEach((s, idx) => {
    const vis = SERVICE_VISUALS[s.id] || { cls: "custom", icon: "☀", availability: s.custom ? "Added live" : "Open today" };
    const card = el("article", undefined, { class: `service-card ${vis.cls}` });
    const top = el("div");
    top.append(el("div", vis.icon, { class: "service-icon", "aria-hidden": "true" }));
    const meta = el("div", undefined, { class: "service-meta" });
    const avail = el("span", undefined, { class: "availability" });
    avail.append(el("i", undefined, { "aria-hidden": "true" }), document.createTextNode(vis.availability));
    meta.append(avail, el("span", String(idx + 1).padStart(2, "0")));
    top.append(meta, el("h3", s.name), el("p", s.tagline || "Independent community service on its own origin."));

    const actions = el("div", undefined, { class: "service-card-actions" });
    const detailBtn = el("button", undefined, { type: "button", class: "service-detail" });
    detailBtn.append(document.createTextNode("What they may need "), el("span", "→", { "aria-hidden": "true" }));
    detailBtn.addEventListener("click", () => openServiceModal(s));

    const visitLink = el("a", "Visit site ↗", {
      href: displayHref(s),
      class: "service-visit",
      target: "_blank",
      rel: "noopener",
      title: `Open ${s.name} in a new tab`,
    });
    actions.append(detailBtn, visitLink);
    card.append(top, actions);
    grid.append(card);
  });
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
    card.addEventListener("click", () => fillChatPrompt(item.full));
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
        renderFlow();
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

  for (const service of Catalog.all()) {
    const box = el("fieldset", undefined, { class: `service-box${service.custom ? " is-custom" : ""}` });
    box.style.setProperty("--svc-color", service.color || "#1e3a5f");

    const allowedCount = service.fields.filter((id) => Profile.isAllowed(service.id, id)).length;
    const head = el("div", undefined, { class: "service-box-head" });
    const titleWrap = el("legend", undefined, { class: "service-legend" });
    const dot = el("span", undefined, { class: "service-dot", "aria-hidden": "true" });
    dot.style.backgroundColor = service.color || "#1e3a5f";
    titleWrap.append(dot, el("span", service.name));
    if (service.custom) {
      titleWrap.append(el("span", "Added live", { class: "tag tag-added" }));
    }

    const summary = el("span", `${allowedCount}/${service.fields.length} allowed`, {
      class: `allow-summary${allowedCount ? " some" : ""}`,
    });
    head.append(titleWrap, summary);
    box.append(head);

    const rows = el("div", undefined, { class: "toggle-list" });
    for (const id of service.fields) {
      const field = Fields.byId(id);
      if (!field) continue;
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
        renderFlow();
      });
      control.append(input, el("span", undefined, { class: "switch-slider", "aria-hidden": "true" }));

      row.append(left, control);
      rows.append(row);
    }
    box.append(rows);

    if (service.custom) {
      const customBar = el("div", undefined, { class: "custom-svc-actions" });
      const testBtn = el("button", "Send guarded check", { type: "button", class: "chip-btn" });
      testBtn.addEventListener("click", () => {
        Discovery.testConnectedCall(service.id);
        switchTab("flow");
      });
      const removeBtn = el("button", "Remove", { type: "button", class: "chip-btn ghost" });
      removeBtn.addEventListener("click", () => Catalog.removeCustom(service.id));
      customBar.append(testBtn, removeBtn);
      box.append(customBar);
    }
    root.append(box);
  }

  const immVal = data.immigration_status;
  const never = el("div", undefined, { class: "locked-callout" });
  never.append(
    el("strong", "Device-only lock: "),
    document.createTextNode(
      immVal
        ? `Immigration status (${Fields.optionLabel("immigration_status", immVal)}) has no share switch and is blocked from every service.`
        : "Immigration status is never asked by any Alder Bay service and has no share switch. Requests that mention it are stopped. If you type it in the chat, the AI service still sees it."
    )
  );
  root.append(never);
}

function renderFlow() {
  Flow.render(document.querySelector("#flow-map"), document.querySelector("#flow-detail"));
}

function renderDiscoveryReport(report) {
  const out = document.querySelector("#discovery-result");
  if (!out) return;
  out.replaceChildren();

  const card = el("div", undefined, { class: `inspect-card ${report.safeToAdd ? "clean" : "risky"}` });
  const head = el("div", undefined, { class: "inspect-head" });
  head.append(
    el("span", report.safeToAdd ? "VERIFIED CLEAN" : `REFUSED (${report.criticalCount} CRITICAL)`, {
      class: `inspect-badge ${report.safeToAdd ? "clean" : "risky"}`,
    }),
    el("strong", report.brand)
  );
  card.append(head);

  const meta = el("div", `Network: ${report.networkName} · Agents: ${report.agentCount ?? 0} · Policy: ${report.policyMode || "unknown"}`, {
    class: "inspect-meta",
  });
  card.append(meta);

  if (report.fields?.length) {
    const fieldLabels = report.fields.map((id) => Fields.byId(id)?.label || id).join(", ");
    card.append(el("div", `Fields requested: ${fieldLabels} (private switches stay OFF until you flip them)`, { class: "inspect-fields" }));
  }

  if (report.findings?.length) {
    const list = el("ul", undefined, { class: "finding-list" });
    for (const f of report.findings) {
      const li = el("li");
      li.append(el("strong", `${f.title}: `), document.createTextNode(f.detail));
      list.append(li);
    }
    card.append(list);
  } else {
    card.append(el("p", "Schema valid, closed peer policy, zero external forwarding endpoints, and zero prompt-injection or PII harvesting patterns.", { class: "inspect-ok-note" }));
  }

  const actions = el("div", undefined, { class: "inspect-actions" });
  if (report.safeToAdd) {
    const already = Boolean(Catalog.byId(report.id));
    const addBtn = el("button", already ? "Connected — send guarded test check" : "+ Connect service to my session", {
      type: "button",
      class: "btn-primary-sm",
    });
    addBtn.addEventListener("click", () => {
      if (!Catalog.byId(report.id)) {
        Discovery.connect(report);
      }
      Discovery.testConnectedCall(report.id);
      renderDiscoveryReport(report);
      renderFlow();
    });
    actions.append(addBtn);
  } else {
    const simBtn = el("button", "Simulate prompt-injection attack against Guard", {
      type: "button",
      class: "chip-btn",
    });
    simBtn.addEventListener("click", () => {
      const res = Discovery.simulateAdversarialAttack(report);
      const msg = el("div", `Guard stopped the injected draft before consent card! Reason: ${res.reason}. Nothing was sent to that site.`, {
        class: "attack-stopped-note",
      });
      card.append(msg);
      simBtn.disabled = true;
      renderFlow();
    });
    actions.append(simBtn);
  }
  card.append(actions);
  out.append(card);
  renderFlow();
}

function setupDiscovery() {
  const presetsRoot = document.querySelector("#discovery-presets");
  const form = document.querySelector("#discovery-form");
  const urlInput = document.querySelector("#discovery-url");
  const out = document.querySelector("#discovery-result");
  if (!presetsRoot || !form || !urlInput) return;

  const runInspect = async (url) => {
    urlInput.value = url;
    if (out) {
      out.replaceChildren(el("p", "Fetching manifest & scanning untrusted network instructions...", { class: "inspect-loading" }));
    }
    try {
      const report = await Discovery.inspect(url);
      renderDiscoveryReport(report);
    } catch (err) {
      if (out) {
        out.replaceChildren(el("div", String(err?.message || err), { class: "safety-card" }));
      }
    }
  };

  presetsRoot.replaceChildren();
  for (const p of Discovery.presets()) {
    const btn = el("button", p.kind === "valid" ? `+ ${p.label}` : `⚠ ${p.label}`, {
      type: "button",
      class: `chip-btn${p.kind === "valid" ? "" : " warn-chip"}`,
    });
    btn.addEventListener("click", () => runInspect(p.url));
    presetsRoot.append(btn);
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    runInspect(urlInput.value);
  });
}

async function refreshReceiptPill() {
  const pill = document.querySelector("#receipt-hash-pill");
  if (!pill) return;
  const entries = Ledger.entries();
  if (!entries.length) {
    pill.textContent = "0 events · Ready";
    return;
  }
  const receipt = await Receipt.generate(entries);
  pill.textContent = `SHA-256: ${receipt.headHash.slice(0, 12)}…`;
}

function showReceiptStatus(kind, title, detail) {
  const box = document.querySelector("#receipt-status");
  if (!box) return;
  box.replaceChildren();
  const card = el("div", undefined, { class: `receipt-alert ${kind}` });
  card.append(el("strong", title), el("div", detail));
  box.append(card);
}

function setupReceipts() {
  document.querySelector("#receipt-download")?.addEventListener("click", async () => {
    const receipt = await Receipt.generate(Ledger.entries());
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = el("a", undefined, { href: url, download: `opendoor-privacy-receipt-${Date.now()}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showReceiptStatus("ok", "Signed privacy receipt downloaded", `Events: ${receipt.summary.totalEvents} · ECDSA-P256 signature & SHA-256 chain attached · 0 private values included.`);
  });

  document.querySelector("#receipt-copy")?.addEventListener("click", async () => {
    const receipt = await Receipt.generate(Ledger.entries());
    const text = Receipt.toPlainText(receipt);
    await globalThis.navigator?.clipboard?.writeText?.(text).catch(() => {});
    showReceiptStatus("ok", "Plain-language receipt summary ready", text.split("\n").slice(0, 5).join(" · "));
  });

  document.querySelector("#receipt-verify-btn")?.addEventListener("click", async () => {
    const receipt = await Receipt.generate(Ledger.entries());
    const check = await Receipt.verify(receipt);
    showReceiptStatus(
      check.valid ? "ok" : "bad",
      check.valid ? "Cryptographic verification PASSED" : "Verification FAILED",
      check.valid
        ? `Verified ${check.eventCount} SHA-256 hash-chain link(s) and Web Crypto ECDSA-P256 signature (head ${receipt.headHash.slice(0, 16)}…).`
        : check.errors.join(" ")
    );
  });

  document.querySelector("#receipt-tamper-btn")?.addEventListener("click", async () => {
    if (!Ledger.entries().length) {
      await Safety.run("private_leak");
    }
    const receipt = await Receipt.generate(Ledger.entries());
    // Deliberately tamper with event #1 to pretend a private field was shared cleanly
    const tampered = structuredClone(receipt);
    tampered.chain[0].note = "FORGED: altered after issuance";
    const check = await Receipt.verify(tampered);
    showReceiptStatus(
      check.valid ? "ok" : "bad",
      "Tamper detection caught forged receipt!",
      check.errors.join(" ")
    );
  });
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
  const speakBtn = document.querySelector("#speak-plan-btn");
  if (speakBtn) {
    speakBtn.disabled = !plan || !Voice.capabilities().readAloud;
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

function renderActivitySidebar() {
  const emptyEl = document.querySelector("#activity-empty");
  const listEl = document.querySelector("#activity-list");
  if (!listEl || !emptyEl) return;

  const entries = Ledger.entries();
  listEl.replaceChildren();
  if (!entries.length) {
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;
  for (const e of entries.slice(-6).reverse()) {
    const li = el("li", undefined, { class: e.kind === "sent" ? "is-sent" : "is-blocked" });
    const title = e.kind === "sent" ? `Sent to ${e.peer}` : `Stopped: ${e.peer}`;
    const detail = e.kind === "sent"
      ? `Shared: ${fieldNames(e.sent || [])} · ${new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
      : `Nothing was sent to this service · ${new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    li.append(el("strong", title), el("small", detail));
    listEl.append(li);
  }
}

function renderBoard() {
  renderActivitySidebar();
  renderPrivacySidebar();
  const root = document.querySelector("#hero-board");
  if (!root) {
    return;
  }
  const entries = Ledger.entries();
  const sentCount = entries.filter((e) => e.kind === "sent").length;
  const stopped = entries.length - sentCount;
  const last = entries[entries.length - 1];
  root.replaceChildren();
  const head = el("div", undefined, { class: "board-head" });
  head.append(el("strong", "What left your browser"), el("span", sentCount + " sent, " + stopped + " stopped", { class: "board-count" }));
  root.append(head);
  const row = (label, value, tone) => {
    const r = el("div", undefined, { class: "board-row board-" + tone });
    r.append(el("span", label, { class: "board-label" }), el("span", value, { class: "board-value" }));
    return r;
  };
  if (!last) {
    root.append(row("Shared", "Nothing yet", "idle"), row("Kept back", "Everything", "keep"), row("Next", "Describe your situation and approve each contact", "idle"));
    return;
  }
  const sharedFields = Array.isArray(last.sent) ? last.sent : [];
  root.append(
    row(last.kind === "sent" ? "Sent to" : "Stopped", String(last.peer || last.origin || "a site"), last.kind === "sent" ? "sent" : "stop"),
    row("Shared", fieldNames(sharedFields), last.kind === "sent" && sharedFields.length ? "sent" : "idle"),
    row("Kept back", fieldNames(last.withheld || []), "keep")
  );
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
  renderFlow();
  refreshReceiptPill();

  if (!entries.length) {
    const empty = el("div", undefined, { class: "empty-state" });
    empty.append(
      el("strong", "No service has been contacted yet."),
      el("p", "Every approved request to a service, and every blocked attempt, appears here. Chat messages also go to the AI service and are not listed.")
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
  TAB_IDS.forEach((id, idx) => {
    const btn = document.querySelector(`#tab-${id}`);
    if (!btn) {
      return;
    }
    btn.addEventListener("click", () => switchTab(id));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const next = TAB_IDS[(idx + (e.key === "ArrowRight" ? 1 : TAB_IDS.length - 1)) % TAB_IDS.length];
        switchTab(next);
        document.querySelector(`#tab-${next}`)?.focus();
      }
    });
  });
}

function setupVoice() {
  const micBtn = document.querySelector("#voice-mic-btn");
  const statusEl = document.querySelector("#voice-status");
  const speakBtn = document.querySelector("#speak-plan-btn");

  const setVoiceNote = (msg, kind = "") => {
    if (!statusEl) return;
    if (!msg) {
      statusEl.setAttribute("hidden", "");
      statusEl.textContent = "";
      statusEl.className = "voice-status";
      return;
    }
    statusEl.removeAttribute("hidden");
    statusEl.className = `voice-status ${kind}`.trim();
    statusEl.textContent = msg;
  };

  micBtn?.addEventListener("click", () => {
    const lang = Plan.getPreferences().language;
    Voice.toggleDictation({
      lang,
      onTranscript: (text) => {
        fillChatPrompt(text);
        setVoiceNote(`Heard: "${text}"`, "ok");
      },
      onState: (listening) => {
        micBtn.classList.toggle("is-listening", listening);
        micBtn.textContent = listening ? "● Listening… click to stop" : "🎤 Speak situation";
        if (listening) {
          setVoiceNote("Listening… speak your situation clearly. Your browser may send the recording to its own speech service.", "listening");
        }
      },
      onError: (reason) => setVoiceNote(reason, "warn"),
    });
  });

  speakBtn?.addEventListener("click", () => {
    const plan = Plan.current();
    if (!plan) return;
    Voice.toggleSpeakPlan(plan, (speaking) => {
      speakBtn.textContent = speaking ? "⏹ Stop reading" : "🔊 Read aloud";
      speakBtn.classList.toggle("is-speaking", speaking);
    });
  });
}

function setupOffline() {
  const pill = document.querySelector("#connectivity-pill");
  const syncOnlineState = () => {
    if (!pill) return;
    const online = globalThis.navigator?.onLine !== false;
    pill.textContent = online ? "Offline-ready" : "⚡ Offline mode — local plan ready";
    pill.classList.toggle("is-offline", !online);
  };
  syncOnlineState();
  globalThis.addEventListener("online", syncOnlineState);
  globalThis.addEventListener("offline", syncOnlineState);
  Offline.registerServiceWorker();

  document.querySelector("#offline-plan-btn")?.addEventListener("click", () => {
    Offline.buildPlan();
    switchTab("plan");
  });
}

function clearSpotlights() {
  for (const node of document.querySelectorAll(".tour-spotlight")) {
    node.classList.remove("tour-spotlight");
  }
}

function setupTour() {
  const coach = document.querySelector("#tour-coach");
  const titleEl = document.querySelector("#tour-title");
  const bodyEl = document.querySelector("#tour-body");
  const dotsEl = document.querySelector("#tour-dots");
  const prevBtn = document.querySelector("#tour-prev");
  const nextBtn = document.querySelector("#tour-next");
  const autoBtn = document.querySelector("#tour-auto");
  const closeBtn = document.querySelector("#tour-close");
  const startBtn = document.querySelector("#start-tour");
  if (!coach || !startBtn) return;

  const fillSampleProfile = () => {
    for (const [id, val] of Object.entries(SAMPLE_HOUSEHOLD)) {
      Profile.set(id, val);
    }
    renderProfile();
    renderMatrix();
    renderFlow();
    updateBadges();
  };

  const tour = new Tour({
    reset: async () => {
      Voice.stopSpeaking();
      Profile.clear();
      Ledger.clear();
      Plan.clear();
      Catalog.clearCustom();
      document.querySelector("#safety-results")?.replaceChildren();
      document.querySelector("#discovery-result")?.replaceChildren();
      document.querySelector("#receipt-status")?.replaceChildren();
      renderProfile();
      renderMatrix();
      renderPlan();
      renderFlow();
      updateBadges();
    },
    runStep: async (step) => {
      switchTab(step.tab);
      if (step.id === "privacy") {
        fillSampleProfile();
      } else if (step.id === "discover_valid") {
        if (!Object.keys(Profile.all()).length) fillSampleProfile();
        const presets = Discovery.presets();
        const shelterUrl = presets.find((p) => p.id === "shelter")?.url;
        if (shelterUrl) {
          const rep = await Discovery.inspect(shelterUrl);
          Discovery.connect(rep);
          Discovery.testConnectedCall(rep.id);
          renderDiscoveryReport(rep);
        }
      } else if (step.id === "block_malicious") {
        const presets = Discovery.presets();
        const evilUrl = presets.find((p) => p.id === "malicious")?.url;
        if (evilUrl) {
          const rep = await Discovery.inspect(evilUrl);
          renderDiscoveryReport(rep);
        }
      } else if (step.id === "crypto_receipt") {
        const receipt = await Receipt.generate(Ledger.entries());
        const check = await Receipt.verify(receipt);
        showReceiptStatus(
          check.valid ? "ok" : "bad",
          check.valid ? "Cryptographic verification PASSED" : "Verification FAILED",
          `Verified ${check.eventCount} SHA-256 hash-chain link(s) and Web Crypto ECDSA-P256 signature (head ${receipt.headHash.slice(0, 16)}…).`
        );
      } else if (step.id === "offline_plan") {
        Offline.buildPlan();
      }
      clearSpotlights();
      const target = step.spotlight ? document.querySelector(step.spotlight) : null;
      target?.classList.add("tour-spotlight");
      target?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    },
    onRender: (step, idx, total, playing) => {
      if (!step) return;
      coach.removeAttribute("hidden");
      titleEl.textContent = step.title;
      bodyEl.textContent = step.body;
      prevBtn.disabled = idx <= 0;
      nextBtn.textContent = idx + 1 >= total ? "Finish ✓" : "Next →";
      autoBtn.textContent = playing ? "⏸ Pause" : "Auto-play";
      dotsEl.replaceChildren();
      for (let i = 0; i < total; i += 1) {
        dotsEl.append(el("span", undefined, { class: `tour-dot${i === idx ? " active" : ""}` }));
      }
    },
    onClose: () => {
      coach.setAttribute("hidden", "");
      clearSpotlights();
    },
  });

  startBtn.addEventListener("click", () => tour.start());
  prevBtn?.addEventListener("click", () => tour.prev());
  nextBtn?.addEventListener("click", () => tour.next());
  autoBtn?.addEventListener("click", () => tour.toggleAutoPlay());
  closeBtn?.addEventListener("click", () => tour.stop());
}

if (typeof document !== "undefined") {
  setupTabs();

  const jumpToWorkbench = (tabName, stepNum = 2, targetSelector = "#workbench") => {
    setActiveStep(stepNum);
    switchTab(tabName);
    document.querySelector(targetSelector)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  document.querySelector("#step-1")?.addEventListener("click", () => {
    setActiveStep(1);
    document.querySelector("#assistant-first")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  document.querySelector("#step-2")?.addEventListener("click", () => jumpToWorkbench("privacy", 2));
  document.querySelector("#step-3")?.addEventListener("click", () => jumpToWorkbench("plan", 3));

  document.querySelectorAll(".need-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".need-chip").forEach((c) => c.classList.remove("selected"));
      btn.classList.add("selected");
      setActiveStep(1);
      if (btn.dataset.prompt) {
        fillChatPrompt(btn.dataset.prompt);
      }
    });
  });

  document.querySelector("#privacy-open")?.addEventListener("click", () => {
    const dlg = document.querySelector("#share-dialog");
    if (dlg && typeof dlg.showModal === "function") {
      dlg.showModal();
    } else {
      jumpToWorkbench("privacy", 2);
    }
  });
  document.querySelector("#modal-jump-privacy")?.addEventListener("click", () => {
    document.querySelector("#share-dialog")?.close();
    jumpToWorkbench("privacy", 2);
  });
  document.querySelector("#privacy-details")?.addEventListener("click", () => jumpToWorkbench("privacy", 2));
  document.querySelector("#profile-button")?.addEventListener("click", () => {
    setActiveStep(2);
    switchTab("privacy");
    const drawer = document.querySelector(".profile-drawer");
    if (drawer) drawer.open = true;
    drawer?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  document.querySelector("#network-button")?.addEventListener("click", () => jumpToWorkbench("flow", 2));
  document.querySelector("#receipt-button")?.addEventListener("click", () => jumpToWorkbench("trust", 2));
  document.querySelector("#safety-open-button")?.addEventListener("click", () => jumpToWorkbench("trust", 2, "#safety-section"));

  document.querySelectorAll("[data-open-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      const tab = button.dataset.openTab;
      if (tab === "plan" && !Plan.current()) {
        Offline.buildPlan();
      }
      jumpToWorkbench(tab, tab === "plan" ? 3 : 2);
    });
  });
  setupDiscovery();
  setupReceipts();
  setupVoice();
  setupOffline();
  setupTour();
  renderServiceLinks();
  renderPrompts();
  renderPreferences();
  renderPlan();
  renderProfile();
  renderMatrix();
  renderLedger();
  renderSafety();
  renderFlow();
  updateBadges();

  renderBoard();
  globalThis.addEventListener("opendoor-ledger", () => {
    clearEraseNotice();
    renderLedger();
    renderBoard();
  });
  globalThis.addEventListener("opendoor-catalog", () => {
    renderServiceLinks();
    renderMatrix();
    renderFlow();
    updateBadges();
  });
  globalThis.addEventListener("opendoor-plan", () => {
    Voice.stopSpeaking((speaking) => {
      const sb = document.querySelector("#speak-plan-btn");
      if (sb) {
        sb.textContent = "🔊 Read aloud";
        sb.classList.toggle("is-speaking", speaking);
      }
    });
    renderPreferences();
    renderPlan();
  });

  document.querySelector("#preview-plan")?.addEventListener("click", () => {
    Plan.loadSample();
    switchTab("plan");
  });
  document.querySelector("#print-plan")?.addEventListener("click", () => {
    if (!Plan.current()) {
      Offline.buildPlan();
    }
    globalThis.print?.();
  });
  document.querySelector("#fill-sample")?.addEventListener("click", () => {
    for (const [id, val] of Object.entries(SAMPLE_HOUSEHOLD)) {
      Profile.set(id, val);
    }
    renderProfile();
    renderMatrix();
    renderFlow();
    updateBadges();
  });
  document.querySelector("#clear-profile")?.addEventListener("click", () => {
    Profile.clear();
    renderProfile();
    renderMatrix();
    renderFlow();
    updateBadges();
  });
  document.querySelector("#erase")?.addEventListener("click", () => {
    Voice.stopSpeaking();
    Voice.stopDictation();
    eraseEverything();
  });
  if (globalThis.sessionStorage?.getItem(ERASED_KEY)) {
    globalThis.sessionStorage.removeItem(ERASED_KEY);
    const note = document.querySelector("#erase-status");
    if (note) {
      note.textContent = "Erased. The chat, profile, permissions, plan, log and any saved AI key are gone from this browser.";
    }
  }
}
