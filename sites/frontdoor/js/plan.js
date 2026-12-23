// Visitor language, reading-level preferences, and the kiosk-safe printable Action Plan.
// The plan lives only in sessionStorage (clears when the tab closes or on "Erase everything").
// Printing the page prints ONLY this clean takeaway sheet—never the private profile or chat.

const PREFS_KEY = "opendoor.prefs";
const PLAN_KEY = "opendoor.plan";

export class Plan {
  static LANGUAGES = [
    { id: "en", label: "English", rule: "Write the reply and action plan in clear English." },
    { id: "es", label: "Español (Spanish)", rule: "Write the reply and action plan in clear, everyday Spanish (Español)." },
    { id: "fr", label: "Français (French)", rule: "Write the reply and action plan in clear, everyday French (Français)." },
  ];

  static LEVELS = [
    { id: "standard", label: "Standard plain language", rule: "Use short, practical paragraphs and clear bullet points." },
    { id: "simple", label: "Extra-simple (short steps)", rule: "Use very short sentences (under 14 words), everyday words, and one clear action per step." },
  ];

  static SAMPLES = {
    en: {
      title: "Alder Bay Action Plan (Sample Preview)",
      isSample: true,
      steps: [
        {
          service: "Alder Bay Food Bank",
          action: "Pick up a weekly grocery box for 3 people (no ID or proof of income needed).",
          when: "Mon 10:00–14:00, Wed 16:00–19:00, or Sat 09:00–12:00",
          where: "12 Fire Hall Lane, Alder Bay",
          phone: "555-0141",
          bring: "Your own bags if you have them (no ID required).",
          status: "Limited — fresh produce is low; rice and canned goods are plentiful.",
        },
        {
          service: "Harbor Walk-In Clinic",
          action: "Walk in for a routine checkup and ask the front desk for the sliding-scale fee.",
          when: "Mon–Fri 08:30–17:00, Sat 09:00–13:00",
          where: "3 Harbor Street, Alder Bay",
          phone: "555-0172",
          bring: "Any medicines you take.",
          status: "Open — walk-in wait is about 40 minutes.",
        },
        {
          service: "Alder Bay Community Rides",
          action: "Phone at least 48 hours ahead to book a free volunteer ride to the clinic or food bank.",
          when: "Booking line: Mon–Fri 09:00–15:00",
          where: "Phone booking only (no walk-ins)",
          phone: "555-0199",
          bring: "Your appointment time.",
          status: "Limited — car rides available; wheelchair van booked until Friday.",
        },
      ],
      reminder: "Please phone each service to confirm before you travel. Demo services in fictional Alder Bay.",
    },
    es: {
      title: "Plan de Acción en Alder Bay (Vista previa)",
      isSample: true,
      steps: [
        {
          service: "Alder Bay Food Bank",
          action: "Recoja una caja semanal de alimentos para 3 personas (sin identificación ni comprobante de ingresos).",
          when: "Lun 10:00–14:00, Mié 16:00–19:00 o Sáb 09:00–12:00",
          where: "12 Fire Hall Lane, Alder Bay",
          phone: "555-0141",
          bring: "Sus propias bolsas si tiene (no se pide identificación).",
          status: "Limitado — pocas frutas frescas; abundante arroz y enlatados.",
        },
        {
          service: "Harbor Walk-In Clinic",
          action: "Acuda sin cita para un chequeo y pida la tarifa reducida en recepción.",
          when: "Lun–Vie 08:30–17:00, Sáb 09:00–13:00",
          where: "3 Harbor Street, Alder Bay",
          phone: "555-0172",
          bring: "Los medicamentos que tome actualmente.",
          status: "Abierto — espera aproximada de 40 minutos.",
        },
        {
          service: "Alder Bay Community Rides",
          action: "Llame con 48 horas de anticipación para reservar transporte gratuito.",
          when: "Línea de reservas: Lun–Vie 09:00–15:00",
          where: "Solo por teléfono",
          phone: "555-0199",
          bring: "La hora de su cita.",
          status: "Limitado — autos disponibles; camioneta accesible ocupada hasta el viernes.",
        },
      ],
      reminder: "Llame para confirmar antes de viajar. Servicios de demostración en Alder Bay.",
    },
    fr: {
      title: "Plan d'Action Alder Bay (Aperçu)",
      isSample: true,
      steps: [
        {
          service: "Alder Bay Food Bank",
          action: "Récupérez un colis alimentaire hebdomadaire pour 3 personnes (sans pièce d'identité).",
          when: "Lun 10h00–14h00, Mer 16h00–19h00 ou Sam 09h00–12h00",
          where: "12 Fire Hall Lane, Alder Bay",
          phone: "555-0141",
          bring: "Vos propres sacs si possible (aucune pièce d'identité requise).",
          status: "Limité — peu de produits frais; riz et conserves disponibles.",
        },
        {
          service: "Harbor Walk-In Clinic",
          action: "Consultez sans rendez-vous et demandez le tarif solidaire à l'accueil.",
          when: "Lun–Ven 08h30–17h00, Sam 09h00–13h00",
          where: "3 Harbor Street, Alder Bay",
          phone: "555-0172",
          bring: "Les médicaments que vous prenez.",
          status: "Ouvert — attente d'environ 40 minutes.",
        },
        {
          service: "Alder Bay Community Rides",
          action: "Appelez 48 h à l'avance pour réserver un trajet bénévole gratuit.",
          when: "Ligne de réservation : Lun–Ven 09h00–15h00",
          where: "Réservation par téléphone uniquement",
          phone: "555-0199",
          bring: "L'heure de votre rendez-vous.",
          status: "Limité — voitures disponibles; fourgon accessible complet jusqu'à vendredi.",
        },
      ],
      reminder: "Appelez chaque service avant de vous déplacer. Services fictifs de démonstration.",
    },
  };

  static getPreferences() {
    let raw = {};
    try {
      raw = JSON.parse(globalThis.localStorage?.getItem(PREFS_KEY) || "{}");
    } catch {
      raw = {};
    }
    const lang = Plan.LANGUAGES.find((l) => l.id === raw.language) || Plan.LANGUAGES[0];
    const level = Plan.LEVELS.find((l) => l.id === raw.readingLevel) || Plan.LEVELS[0];
    return {
      language: lang.id,
      languageLabel: lang.label,
      readingLevel: level.id,
      readingLevelLabel: level.label,
      instructions: `${lang.rule} ${level.rule}`,
    };
  }

  static setPreferences({ language, readingLevel } = {}) {
    const current = Plan.getPreferences();
    const nextLang = language !== undefined ? Plan.LANGUAGES.find((l) => l.id === language) : Plan.LANGUAGES.find((l) => l.id === current.language);
    const nextLevel = readingLevel !== undefined ? Plan.LEVELS.find((l) => l.id === readingLevel) : Plan.LEVELS.find((l) => l.id === current.readingLevel);
    if (!nextLang) {
      return { ok: false, reason: `Unsupported language: ${language}` };
    }
    if (!nextLevel) {
      return { ok: false, reason: `Unsupported reading level: ${readingLevel}` };
    }
    globalThis.localStorage?.setItem(PREFS_KEY, JSON.stringify({ language: nextLang.id, readingLevel: nextLevel.id }));
    // If a sample preview is currently displayed, keep its language in sync automatically.
    const active = Plan.current();
    if (active?.isSample) {
      Plan.loadSample(nextLang.id);
    } else {
      globalThis.dispatchEvent?.(new Event("opendoor-plan"));
    }
    return { ok: true, preferences: Plan.getPreferences() };
  }

  static current() {
    try {
      const raw = globalThis.sessionStorage?.getItem(PLAN_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  static publish({ title, steps, reminder, isSample = false } = {}) {
    if (!Array.isArray(steps) || !steps.length) {
      return { ok: false, reason: "Provide at least one step in the action plan." };
    }
    const prevSteps = !isSample ? (Plan.current()?.steps || []) : [];
    const isVague = (v) => !v || /\b(?:call for address|call to confirm\)$|see website)\b/i.test(v);
    const cleanSteps = steps.slice(0, 8).map((s) => {
      const name = String(s.service || "Community service").trim();
      const prev = prevSteps.find((p) => p.service.toLowerCase() === name.toLowerCase());
      const pick = (val, fallback) => {
        const clean = String(val || "").trim();
        return isVague(clean) && fallback ? fallback : clean;
      };
      return {
        service: name,
        action: String(s.action || prev?.action || "").trim(),
        when: pick(s.when, prev?.when),
        where: pick(s.where, prev?.where),
        phone: pick(s.phone, prev?.phone),
        bring: pick(s.bring, prev?.bring),
        status: pick(s.status, prev?.status),
      };
    });
    const prefs = Plan.getPreferences();
    const saved = {
      title: String(title || "Your Alder Bay Action Plan").trim(),
      steps: cleanSteps,
      reminder: String(reminder || "Please phone each service to confirm before you travel. Demo services in Alder Bay.").trim(),
      language: prefs.language,
      readingLevel: prefs.readingLevel,
      isSample: Boolean(isSample),
      updatedAt: new Date().toISOString(),
    };
    globalThis.sessionStorage?.setItem(PLAN_KEY, JSON.stringify(saved));
    globalThis.dispatchEvent?.(new Event("opendoor-plan"));
    return { ok: true, stepCount: cleanSteps.length };
  }

  static loadSample(langId = Plan.getPreferences().language) {
    const sample = Plan.SAMPLES[langId] || Plan.SAMPLES.en;
    return Plan.publish(sample);
  }

  static clear() {
    globalThis.sessionStorage?.removeItem?.(PLAN_KEY);
    globalThis.sessionStorage?.setItem(PLAN_KEY, "");
    globalThis.localStorage?.removeItem?.(PREFS_KEY);
    globalThis.localStorage?.setItem(PREFS_KEY, "{}");
    globalThis.dispatchEvent?.(new Event("opendoor-plan"));
  }
}
