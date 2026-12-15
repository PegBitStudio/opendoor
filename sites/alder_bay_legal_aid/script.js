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

/** Build the page's eligibility form from the fields this service asks for. */
function buildForm() {
  const form = document.querySelector("#check-form");
  const out = document.querySelector("#check-result");
  if (!form || !out) {
    return;
  }
  for (const field of SiteData.SERVICE.fields) {
    const label = document.createElement("label");
    label.textContent = field.label;
    const select = document.createElement("select");
    select.name = field.id;
    const blank = document.createElement("option");
    blank.value = "";
    blank.textContent = "Prefer not to say";
    select.append(blank);
    for (const option of field.options) {
      const el = document.createElement("option");
      el.value = String(option);
      el.textContent = String(option).replaceAll("_", " ");
      select.append(el);
    }
    label.append(select);
    form.append(label);
  }
  const button = document.createElement("button");
  button.type = "submit";
  button.textContent = "Check likely fit";
  form.append(button);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const answers = {};
    for (const field of SiteData.SERVICE.fields) {
      const raw = form.elements[field.id].value;
      answers[field.id] = field.type === "integer" && raw !== "" ? Number(raw) : raw;
    }
    const result = App.page.checkEligibility(answers);
    out.replaceChildren();
    out.className = "result-box " + result.status;
    const title = document.createElement("p");
    title.className = "status";
    title.textContent = result.status.replaceAll("_", " ");
    out.append(title);
    for (const line of [...result.passed, ...result.failed, ...result.missing.map((m) => "Needed: " + m.why)]) {
      const p = document.createElement("p");
      p.textContent = line;
      out.append(p);
    }
    if (result.referral) {
      const p = document.createElement("p");
      p.className = "referral";
      p.textContent = result.referral;
      out.append(p);
    }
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
  badge.textContent = status.state.toUpperCase();
  const text = document.createElement("span");
  text.textContent = (status.note ? status.note + " " : "") + "(" + status.advice + ")";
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
    const day = document.createElement("strong");
    day.textContent = h.day + ": ";
    li.append(day, document.createTextNode(h.open));
    hours.append(li);
  }
  for (const o of s.offerings) {
    const li = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = o.name;
    const detail = document.createElement("span");
    detail.textContent = " — " + o.detail;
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

if (typeof document !== "undefined") {
  buildFacts();
  buildForm();
  buildStatus();
}
