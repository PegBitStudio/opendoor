// Browser-native Voice Mode (Web Speech API: SpeechRecognition + speechSynthesis).
// No third-party voice server is contacted by Open Door. Gracefully degrades when a
// browser lacks SpeechRecognition or speechSynthesis.

const LOCALES = {
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
};

let activeRecognition = null;
let speakingNow = false;

export class Voice {
  static localeFor(langId) {
    return LOCALES[langId] || "en-US";
  }

  static recognitionConstructor() {
    return globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
  }

  static capabilities() {
    return {
      dictation: Boolean(Voice.recognitionConstructor()),
      readAloud: Boolean(globalThis.speechSynthesis && globalThis.SpeechSynthesisUtterance),
    };
  }

  /** Build natural spoken narration from a saved Action Plan in its chosen language. */
  static formatPlanSpeech(plan) {
    if (!plan || !Array.isArray(plan.steps) || !plan.steps.length) {
      return "";
    }
    const lang = plan.language || "en";
    const stepWord = lang === "es" ? "Paso" : lang === "fr" ? "Étape" : "Step";
    const phoneWord = lang === "es" ? "Teléfono" : lang === "fr" ? "Téléphone" : "Phone";
    const lines = [plan.title + "."];
    plan.steps.forEach((s, idx) => {
      const parts = [`${stepWord} ${idx + 1}: ${s.service}.`, s.action];
      if (s.when) parts.push(s.when + ".");
      if (s.where) parts.push(s.where + ".");
      if (s.phone) parts.push(`${phoneWord}: ${s.phone}.`);
      lines.push(parts.filter(Boolean).join(" "));
    });
    if (plan.reminder) {
      lines.push(plan.reminder);
    }
    return lines.join(" ");
  }

  /** Toggle speaking an Action Plan aloud via browser speechSynthesis. */
  static toggleSpeakPlan(plan, onState) {
    if (!Voice.capabilities().readAloud) {
      return { ok: false, speaking: false, reason: "Read-aloud is not available in this browser." };
    }
    if (speakingNow || globalThis.speechSynthesis.speaking) {
      Voice.stopSpeaking(onState);
      return { ok: true, speaking: false };
    }
    const script = Voice.formatPlanSpeech(plan);
    if (!script) {
      return { ok: false, speaking: false, reason: "Generate or load an action plan first." };
    }
    globalThis.speechSynthesis.cancel();
    const utterance = new globalThis.SpeechSynthesisUtterance(script);
    utterance.lang = Voice.localeFor(plan.language);
    utterance.rate = 0.96;
    speakingNow = true;
    onState?.(true);
    const done = () => {
      speakingNow = false;
      onState?.(false);
    };
    utterance.onend = done;
    utterance.onerror = done;
    globalThis.speechSynthesis.speak(utterance);
    return { ok: true, speaking: true, textLength: script.length };
  }

  static stopSpeaking(onState) {
    speakingNow = false;
    try {
      globalThis.speechSynthesis?.cancel?.();
    } catch {
      // Ignore synthesis teardown errors.
    }
    onState?.(false);
  }

  /** Toggle microphone dictation into the chat input. */
  static toggleDictation({ lang = "en", onTranscript, onState, onError } = {}) {
    const Ctor = Voice.recognitionConstructor();
    if (!Ctor) {
      const reason = "Voice dictation requires a browser with Web Speech recognition (such as Chrome or Edge).";
      onError?.(reason);
      return { ok: false, listening: false, reason };
    }
    if (activeRecognition) {
      Voice.stopDictation(onState);
      return { ok: true, listening: false };
    }

    const rec = new Ctor();
    rec.lang = Voice.localeFor(lang);
    rec.interimResults = true;
    rec.continuous = false;
    activeRecognition = rec;
    onState?.(true);

    rec.onresult = (event) => {
      let text = "";
      for (let i = 0; i < event.results.length; i += 1) {
        text += event.results[i][0]?.transcript || "";
      }
      if (text.trim()) {
        onTranscript?.(text.trim());
      }
    };
    rec.onerror = (event) => {
      activeRecognition = null;
      onState?.(false);
      if (event?.error && event.error !== "aborted") {
        onError?.(`Microphone error (${event.error}). Check browser mic permission.`);
      }
    };
    rec.onend = () => {
      activeRecognition = null;
      onState?.(false);
    };

    try {
      rec.start();
      return { ok: true, listening: true };
    } catch (err) {
      activeRecognition = null;
      onState?.(false);
      const reason = String(err?.message || err);
      onError?.(reason);
      return { ok: false, listening: false, reason };
    }
  }

  static stopDictation(onState) {
    const rec = activeRecognition;
    activeRecognition = null;
    try {
      rec?.stop?.();
    } catch {
      // Ignore stop errors.
    }
    onState?.(false);
  }
}
