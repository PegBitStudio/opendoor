// The page object. The page's form and the assistant's actions call the same methods.
import { SiteData } from "./js/site-data.js";
import { Eligibility } from "./js/eligibility.js";
import { Status } from "./js/status.js";

class ServicePage {
  /** Read the service's public facts and its live status. */
  async getState() {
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

  /** Check eligibility with the answers given. */
  checkEligibility(answers) {
    return Eligibility.check(answers);
  }
}

export class App {
  static page = new ServicePage();
}

const OPTION_LABELS = {
  harbor: "Harbor District",
  north: "North Alder Bay",
  hill: "Hillside",
  other: "Other / Outside area",
  child: "Child / Youth",
  adult: "Adult (18–64)",
  senior: "Senior (65+)",
  routine: "Routine checkup",
  mental_health: "Mental health",
  vaccine: "Vaccines",
  urgent: "Urgent symptoms",
  yes: "Yes",
  no: "No (uninsured)",
  housing: "Housing / eviction",
  work: "Work / wages",
  benefits: "Benefits",
  family: "Family",
  immigration: "Immigration referral",
  low: "Low income",
  not_low: "Above low-income limit",
  medical: "Clinic / pharmacy",
  food: "Food bank",
  legal: "Legal aid",
  none: "No mobility aid",
  walker: "Walker / cane",
  wheelchair: "Wheelchair van",
};

const PEER_SITES = [
  { id: "alder_bay_food_bank", short: "Food Bank", local: "http://127.0.0.1:8091", pub: "https://opendoor-alderbayfoodbank.vercel.app" },
  { id: "alder_bay_clinic", short: "Walk-In Clinic", local: "http://127.0.0.1:8092", pub: "https://opendoor-alderbayclinic.vercel.app" },
  { id: "alder_bay_legal_aid", short: "Legal Aid", local: "http://127.0.0.1:8093", pub: "https://opendoor-alderbaylegalaid.vercel.app" },
  { id: "alder_bay_rides", short: "Community Rides", local: "http://127.0.0.1:8094", pub: "https://opendoor-alderbayrides.vercel.app" },
];

function prettyOption(field, option) {
  const raw = String(option);
  if (field.id === "household_size") {
    return raw === "1" ? "1 person" : raw + " people";
  }
  if (OPTION_LABELS[raw]) {
    return OPTION_LABELS[raw];
  }
  return raw.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase());
}

const STATUS_TITLES = {
  likely_eligible: "Likely a good fit for you",
  need_more_information: "Select the options above to check fit",
  not_eligible_here: "Outside this service's rules — see referral below",
};

function setupEcosystemNav() {
  const host = globalThis.location?.hostname || "";
  const isLocal = host === "localhost" || host === "127.0.0.1";
  const hubLink = document.querySelector("#hub-back-link");
  if (hubLink && isLocal) {
    hubLink.href = "http://localhost:8090";
  }
  const nav = document.querySelector("#sibling-links");
  if (!nav) {
    return;
  }
  for (const peer of PEER_SITES) {
    const a = document.createElement("a");
    a.href = isLocal ? peer.local : peer.pub;
    a.className = "peer-pill" + (peer.id === SiteData.SERVICE.id ? " is-current" : "");
    a.textContent = peer.short;
    if (peer.id === SiteData.SERVICE.id) {
      a.setAttribute("aria-current", "page");
    }
    nav.append(a);
  }
}

/** Build the page's eligibility form from the fields this service asks for. */
function buildForm() {
  const form = document.querySelector("#check-form");
  const out = document.querySelector("#check-result");
  if (!form || !out) {
    return;
  }

  const runCheck = () => {
    const answers = {};
    let anySelected = false;
    for (const field of SiteData.SERVICE.fields) {
      const raw = form.elements[field.id].value;
      if (raw !== "") {
        anySelected = true;
      }
      answers[field.id] = field.type === "integer" && raw !== "" ? Number(raw) : raw;
    }
    if (!anySelected) {
      out.replaceChildren();
      out.className = "";
      return;
    }
    const result = App.page.checkEligibility(answers);
    out.replaceChildren();
    out.className = "result-box " + result.status;
    const title = document.createElement("p");
    title.className = "status";
    title.textContent = STATUS_TITLES[result.status] || result.status.replaceAll("_", " ");
    out.append(title);
    for (const line of result.passed) {
      const p = document.createElement("p");
      p.textContent = "✓ " + line;
      out.append(p);
    }
    for (const line of result.failed) {
      const p = document.createElement("p");
      p.textContent = "✕ " + line;
      out.append(p);
    }
    for (const m of result.missing) {
      const p = document.createElement("p");
      p.textContent = "• Still needed: " + m.why;
      out.append(p);
    }
    if (result.referral) {
      const p = document.createElement("p");
      p.className = "referral";
      p.textContent = "→ " + result.referral;
      out.append(p);
    }
  };

  for (const field of SiteData.SERVICE.fields) {
    const group = document.createElement("div");
    group.className = "field-block";
    const label = document.createElement("label");
    label.className = "field-question";
    label.setAttribute("for", "ctrl-" + field.id);
    label.textContent = field.label;
    group.append(label);

    const select = document.createElement("select");
    select.name = field.id;
    select.id = "ctrl-" + field.id;
    const blank = document.createElement("option");
    blank.value = "";
    blank.textContent = "Prefer not to say / not selected";
    select.append(blank);
    for (const option of field.options) {
      const opt = document.createElement("option");
      opt.value = String(option);
      opt.textContent = prettyOption(field, option);
      select.append(opt);
    }

    if (field.options.length <= 6) {
      select.className = "sr-select";
      const pills = document.createElement("div");
      pills.className = "choice-pills";
      const syncPills = () => {
        for (const btn of pills.querySelectorAll("button")) {
          const active = btn.dataset.val === select.value;
          btn.classList.toggle("is-selected", active);
          btn.setAttribute("aria-pressed", String(active));
        }
      };
      for (const option of field.options) {
        const val = String(option);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "choice-pill";
        btn.dataset.val = val;
        btn.setAttribute("aria-pressed", "false");
        btn.textContent = prettyOption(field, option);
        btn.addEventListener("click", () => {
          select.value = select.value === val ? "" : val;
          syncPills();
          runCheck();
        });
        pills.append(btn);
      }
      select.addEventListener("change", () => {
        syncPills();
        runCheck();
      });
      group.append(pills, select);
    } else {
      select.addEventListener("change", runCheck);
      group.append(select);
    }
    form.append(group);
  }

  const actions = document.createElement("div");
  actions.className = "form-actions";
  const button = document.createElement("button");
  button.type = "submit";
  button.className = "submit-btn";
  button.textContent = "Check likely fit";
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "reset-btn";
  reset.textContent = "Clear answers";
  reset.addEventListener("click", () => {
    form.reset();
    for (const btn of form.querySelectorAll(".choice-pill")) {
      btn.classList.remove("is-selected");
      btn.setAttribute("aria-pressed", "false");
    }
    out.replaceChildren();
    out.className = "";
  });
  actions.append(button, reset);
  form.append(actions);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    runCheck();
  });
}

async function buildStatus() {
  const box = document.querySelector("#live-status");
  if (!box) {
    return;
  }
  const status = await Status.load();
  box.replaceChildren();
  const badge = document.createElement("span");
  badge.className = "live-pill " + status.state;
  const dot = document.createElement("span");
  dot.className = "pulse-dot";
  badge.append(dot, document.createTextNode(status.state.toUpperCase()));
  const text = document.createElement("span");
  text.className = "live-note";
  text.textContent = (status.note ? status.note + " " : "") + "· " + status.advice;
  box.append(badge, text);
  box.className = "live " + status.state;
}

function buildFacts() {
  const s = SiteData.SERVICE;
  const hours = document.querySelector("#hours");
  const offers = document.querySelector("#offerings");
  const bring = document.querySelector("#bring");
  const cannot = document.querySelector("#cannot");
  if (!hours) {
    return;
  }
  for (const h of s.hours) {
    const li = document.createElement("li");
    li.className = "schedule-row";
    const day = document.createElement("span");
    day.className = "schedule-day";
    day.textContent = h.day;
    const open = document.createElement("span");
    open.className = "schedule-hours";
    open.textContent = h.open;
    li.append(day, open);
    hours.append(li);
  }
  for (const o of s.offerings) {
    const li = document.createElement("li");
    li.className = "offer-tile";
    const name = document.createElement("strong");
    name.textContent = o.name;
    const detail = document.createElement("p");
    detail.textContent = o.detail;
    li.append(name, detail);
    offers.append(li);
  }
  for (const b of s.bring) {
    const li = document.createElement("li");
    li.textContent = b;
    bring.append(li);
  }
  if (cannot) {
    for (const c of s.cannot) {
      const li = document.createElement("li");
      li.textContent = c;
      cannot.append(li);
    }
  }
}

function buildPrompts() {
  const root = document.querySelector("#sample-prompts");
  if (!root) {
    return;
  }
  for (const query of SiteData.SERVICE.sampleQueries || []) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "prompt-chip";
    btn.textContent = query;
    btn.addEventListener("click", () => {
      const input = document.querySelector("#agent-app .ns-input");
      if (!input) {
        return;
      }
      input.value = query;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    });
    root.append(btn);
  }
}

if (typeof document !== "undefined") {
  setupEcosystemNav();
  buildFacts();
  buildForm();
  buildStatus();
  buildPrompts();
}
