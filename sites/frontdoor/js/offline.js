// Zero-Bandwidth / Offline Local Plan Builder.
// Evaluates cached deterministic community-service rules locally inside the browser
// using ONLY the fields the visitor has explicitly allowed for each service.
// Ensures a resident on spotty data, offline Wi-Fi, or without an AI allowance
// never hits a dead end and still receives an accurate, printable action plan.

import { Catalog } from "./catalog.js";
import { Plan } from "./plan.js";
import { Profile } from "./profile.js";

const LOCAL_DIRECTORY = {
  alder_bay_food_bank: {
    name: "Alder Bay Food Bank",
    when: "Mon 10:00–14:00, Wed 16:00–19:00, Sat 09:00–12:00",
    where: "12 Fire Hall Lane, Alder Bay",
    phone: "555-0141",
    bring: "Your own bags if you have them (no ID or proof of income needed).",
    status: "Cached schedule · Phone 555-0141 to confirm fresh stock.",
    evaluate(facts) {
      if (facts.area && !["harbor", "north", "hill"].includes(facts.area)) {
        return {
          fit: "referral",
          action: {
            en: "Outside the Harbor/North/Hill catchment — phone 555-0141 for a referral to the nearest pantry.",
            es: "Fuera del área Harbor/North/Hill — llame al 555-0141 para encontrar la despensa más cercana.",
            fr: "Hors zone Harbor/North/Hill — appelez le 555-0141 pour être orienté vers une autre banque alimentaire.",
          },
        };
      }
      const sizeNote = facts.household_size ? ` (${facts.household_size} in household)` : "";
      return {
        fit: "match",
        action: {
          en: `Walk in during open hours for a free weekly grocery box${sizeNote}. No appointment or ID needed.`,
          es: `Acuda en horario de atención por una caja semanal gratuita de alimentos${sizeNote}. Sin cita ni identificación.`,
          fr: `Présentez-vous aux heures d'ouverture pour un colis alimentaire gratuit${sizeNote}. Sans rendez-vous ni pièce d'identité.`,
        },
      };
    },
  },
  alder_bay_clinic: {
    name: "Harbor Walk-In Clinic",
    when: "Mon–Fri 08:30–17:00, Sat 09:00–13:00",
    where: "3 Harbor Street, Alder Bay",
    phone: "555-0172",
    bring: "Any medicines you take (insurance card optional, not required).",
    status: "Cached schedule · Sliding-scale fees if uninsured.",
    evaluate(facts) {
      if (facts.need === "urgent") {
        return {
          fit: "urgent",
          action: {
            en: "URGENT: Go to the nearest emergency room or call your local emergency number immediately instead of a walk-in clinic.",
            es: "URGENTE: Acuda a urgencias o llame al número de emergencias local de inmediato.",
            fr: "URGENT : Rendez-vous aux urgences ou appelez le numéro d'urgence local immédiatement.",
          },
        };
      }
      const feeNote = facts.insurance === "no"
        ? {
            en: " Ask the front desk for the sliding-scale fee.",
            es: " Pida la tarifa reducida en recepción.",
            fr: " Demandez le tarif solidaire à l'accueil.",
          }
        : {
            en: " Sliding-scale fees are available if you have no insurance (enable 'Health insurance' switch if you want this pre-checked).",
            es: " Hay tarifas reducidas disponibles si no tiene seguro.",
            fr: " Tarifs solidaires disponibles sans assurance.",
          };
      return {
        fit: "match",
        action: {
          en: "Walk in for checkups, routine care, vaccines, or short-term mental health support." + feeNote.en,
          es: "Acuda sin cita para chequeos, vacunas o apoyo de salud mental." + feeNote.es,
          fr: "Consultez sans rendez-vous pour soins courants, vaccins ou soutien en santé mentale." + feeNote.fr,
        },
      };
    },
  },
  alder_bay_legal_aid: {
    name: "Alder Bay Legal Aid",
    when: "Thu 10:00–16:00 (housing/work/benefits/family) · Tue 10:00–16:00 (immigration referrals)",
    where: "7 Court Row, Alder Bay",
    phone: "555-0188",
    bring: "Any letters, notices, or key dates.",
    status: "Cached schedule · Free legal desk for low-income households.",
    evaluate(facts) {
      if (facts.income_band === "not_low") {
        return {
          fit: "referral",
          action: {
            en: "Free walk-in representation is reserved for low-income households — phone 555-0188 for lawyer referral options.",
            es: "La ayuda gratuita es para hogares de bajos ingresos — llame al 555-0188 para otras opciones.",
            fr: "L'aide gratuite est réservée aux faibles revenus — appelez le 555-0188 pour d'autres orientations.",
          },
        };
      }
      const desk = facts.issue_type === "immigration" ? "Tuesday referral desk" : "Thursday advice desk";
      return {
        fit: "match",
        action: {
          en: `Visit the ${desk} or phone 555-0188 for free help on housing, work, benefits, or family issues (enable private Legal switches to tailor).`,
          es: "Visite la mesa de ayuda gratuita los jueves (o martes para orientación migratoria) o llame al 555-0188.",
          fr: "Rendez-vous à la permanence gratuite du jeudi (ou mardi pour orientation) ou appelez le 555-0188.",
        },
      };
    },
  },
  alder_bay_rides: {
    name: "Alder Bay Community Rides",
    when: "Booking line: Mon–Fri 09:00–15:00 (48h notice; 72h for wheelchair van)",
    where: "Phone booking only (no walk-ins)",
    phone: "555-0199",
    bring: "Your appointment time and mobility aid details.",
    status: "Cached schedule · Book 48–72 hours ahead.",
    evaluate(facts) {
      if (facts.trip_type === "other") {
        return {
          fit: "referral",
          action: {
            en: "Volunteer drivers cover medical, food bank, and legal trips only — phone 555-0199 for local transit options.",
            es: "Solo cubrimos viajes médicos, de alimentos o legales — llame al 555-0199 para otras opciones.",
            fr: "Trajets médicaux, alimentaires et juridiques uniquement — appelez le 555-0199 pour d'autres transports.",
          },
        };
      }
      const notice = facts.mobility === "wheelchair" ? "72 hours" : "48 hours";
      return {
        fit: "match",
        action: {
          en: `Call at least ${notice} ahead to book a free volunteer ride to medical, food bank, or legal visits.`,
          es: `Llame con al menos ${notice === "72 hours" ? "72 horas" : "48 horas"} de anticipación para reservar transporte gratuito.`,
          fr: `Appelez au moins ${notice === "72 hours" ? "72 h" : "48 h"} à l'avance pour réserver un trajet bénévole gratuit.`,
        },
      };
    },
  },
  harbor_warming_shelter: {
    name: "Harbor Warming Shelter",
    when: "Every evening 19:00 check-in to 08:00 departure",
    where: "19 Dockside Road, Alder Bay",
    phone: "555-0164",
    bring: "Any overnight medicines (no ID required).",
    status: "Connected session service · Doors open 19:00.",
    evaluate() {
      return {
        fit: "match",
        action: {
          en: "Check in at 19:00 for a warm cot and hot supper (families with children: call 555-0164 for Family Inn vouchers).",
          es: "Regístrese a las 19:00 para cama caliente y cena (familias con niños: llamen al 555-0164).",
          fr: "Accueil dès 19h00 pour un lit chaud et un repas (familles avec enfants : appelez le 555-0164).",
        },
      };
    },
  },
};

const TITLES = {
  en: "Alder Bay Action Plan (Zero-AI / Offline Mode)",
  es: "Plan de Acción en Alder Bay (Modo sin conexión / sin IA)",
  fr: "Plan d'Action Alder Bay (Mode hors-ligne / sans IA)",
};

const REMINDERS = {
  en: "Built locally on your device with 0 bytes sent over the network. Phone each service to confirm live hours before travelling. Fictional Alder Bay demo.",
  es: "Creado localmente en su dispositivo sin enviar datos por la red. Llame para confirmar antes de viajar. Demostración ficticia.",
  fr: "Généré localement sur votre appareil sans aucun envoi réseau. Appelez chaque service avant de vous déplacer. Démonstration fictive.",
};

export class Offline {
  /**
   * Build and publish a deterministic multi-service action plan locally with zero network requests.
   * Honors Profile.shareable(service.id) so even local rule evaluation respects permission toggles.
   */
  static buildPlan() {
    const prefs = Plan.getPreferences();
    const lang = ["en", "es", "fr"].includes(prefs.language) ? prefs.language : "en";
    const steps = [];

    for (const svc of Catalog.all()) {
      const facts = Profile.shareable(svc.id);
      const entry = LOCAL_DIRECTORY[svc.id];
      if (entry) {
        const res = entry.evaluate(facts);
        const step = {
          service: entry.name,
          action: res.action[lang] || res.action.en,
          when: entry.when,
          where: entry.where,
          phone: entry.phone,
          bring: entry.bring,
          status: entry.status,
        };
        if (res.fit === "urgent") {
          steps.unshift(step);
        } else {
          steps.push(step);
        }
      } else {
        steps.push({
          service: svc.name,
          action: svc.tagline || "Contact this connected community service directly.",
          when: "Check service page",
          where: svc.origin,
          phone: "See service page",
          bring: "No private facts shared offline",
          status: "Connected custom service (offline mode)",
        });
      }
    }

    const published = Plan.publish({
      title: TITLES[lang],
      steps,
      reminder: REMINDERS[lang],
      isSample: false,
    });
    return { ...published, offline: true, language: lang, stepCount: steps.length };
  }

  /** Register the offline Service Worker in supporting browsers. */
  static async registerServiceWorker() {
    const sw = globalThis.navigator?.serviceWorker;
    if (!sw) {
      return { supported: false, registered: false };
    }
    try {
      const hadController = Boolean(sw.controller);
      let reloading = false;
      sw.addEventListener?.("controllerchange", () => {
        if (hadController && !reloading) {
          reloading = true;
          globalThis.location?.reload?.();
        }
      });
      const reg = await sw.register("./sw.js", { scope: "./", updateViaCache: "none" });
      reg?.update?.().catch?.(() => {});
      return { supported: true, registered: true };
    } catch {
      return { supported: true, registered: false };
    }
  }
}
