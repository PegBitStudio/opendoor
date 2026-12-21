const dialog = (id) => document.getElementById(id);
const activityList = document.getElementById("activity-list");
const emptyActivity = document.getElementById("activity-empty");
const textarea = document.getElementById("situation");
const serviceInfo = {
  food: { title: "Alder Bay Food Bank", fields: "Area and household size. You decide what to share." },
  clinic: { title: "Harbor Walk-In Clinic", fields: "Type of care, insurance, and age group. Private by default." },
  legal: { title: "Alder Bay Legal Aid", fields: "Issue type and income range. You can skip any detail." },
  rides: { title: "Community Rides", fields: "Trip type and mobility needs. Shared only if you approve." },
};

document.querySelectorAll(".need-chip").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll(".need-chip").forEach((chip) => chip.classList.remove("selected"));
  button.classList.add("selected");
  textarea.value = `I need help with ${button.dataset.topic.toLowerCase()}.`;
  textarea.focus();
}));

document.querySelectorAll(".service-detail").forEach((button) => button.addEventListener("click", () => {
  const info = serviceInfo[button.dataset.service];
  document.getElementById("service-title").textContent = info.title;
  document.getElementById("service-description").textContent = "This independent service uses its own website and rules. Front Door asks before making a request.";
  document.getElementById("service-fields").textContent = info.fields;
  dialog("service-dialog").showModal();
}));

function addActivity(message, detail) {
  emptyActivity.hidden = true;
  const item = document.createElement("li");
  item.textContent = message;
  const small = document.createElement("small");
  small.textContent = detail;
  item.append(small);
  activityList.prepend(item);
  document.getElementById("shared-count").textContent = "0 facts";
  document.getElementById("meter-fill").style.width = "3%";
}

document.getElementById("continue-button").addEventListener("click", () => {
  const value = textarea.value.trim();
  const status = document.getElementById("request-status");
  if (!value) {
    status.textContent = "Choose a topic or add a few words about what you need.";
    textarea.focus();
    return;
  }
  status.textContent = "Request noted in this prototype. No information has been sent.";
  document.getElementById("plan-copy").textContent = "You shared: “" + value + "” Front Door would match this request with local services, then show each service’s information request for your approval.";
  const selected = document.querySelector(".need-chip.selected");
  const topic = (selected?.dataset.topic || value).toLowerCase();
  const service = topic.includes("food") ? "Alder Bay Food Bank" : topic.includes("health") || topic.includes("checkup") ? "Harbor Walk-In Clinic" : topic.includes("housing") || topic.includes("legal") ? "Alder Bay Legal Aid" : topic.includes("ride") || topic.includes("getting around") ? "Community Rides" : "the service that best fits your request";
  document.getElementById("plan-service").textContent = service;
  addActivity("Request kept on this device", "No service contacted · just now");
  dialog("plan-dialog").showModal();
});

document.getElementById("privacy-open").addEventListener("click", () => dialog("share-dialog").showModal());
document.getElementById("privacy-details").addEventListener("click", () => dialog("share-dialog").showModal());
document.getElementById("network-button").addEventListener("click", () => {
  addActivity("Viewed independent service list", "No personal facts shared · just now");
  document.querySelector(".services-section").scrollIntoView({ behavior: "smooth", block: "start" });
});
document.getElementById("receipt-button").addEventListener("click", () => {
  addActivity("Privacy receipt preview opened", "This prototype has no signed receipt · just now");
});
document.getElementById("tour-button").addEventListener("click", () => dialog("share-dialog").showModal());
document.getElementById("profile-button").addEventListener("click", () => dialog("share-dialog").showModal());
document.getElementById("erase-button").addEventListener("click", () => {
  textarea.value = "";
  document.querySelectorAll(".need-chip").forEach((chip) => chip.classList.remove("selected"));
  activityList.replaceChildren();
  emptyActivity.hidden = false;
  document.getElementById("request-status").textContent = "Prototype session cleared from the page.";
  document.getElementById("shared-count").textContent = "0 facts";
  document.getElementById("meter-fill").style.width = "3%";
});
