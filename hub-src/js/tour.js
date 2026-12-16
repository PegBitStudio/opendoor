// Interactive 5-Step Guided Tour for visitors and hackathon judges.
// Drives the real Front Door controls step-by-step (with zero AI key or token spend)
// so anyone can verify local privacy switches, live service discovery, adversarial
// prompt-injection defense, Web Crypto receipts, and zero-AI/offline printable plans.

export class Tour {
  static STEPS = [
    {
      id: "privacy",
      tab: "privacy",
      spotlight: "#panel-privacy .panel-card",
      title: "1 of 5 · On-Device Profile & Default-Off Privacy",
      body: "We loaded a sample household locally. Basic facts (Harbor District, 3 people) are ready for services that ask, while private facts (No insurance, Low income) start switched OFF—and Immigration status has no share switch at all.",
    },
    {
      id: "discover_valid",
      tab: "flow",
      spotlight: "#panel-flow .panel-card",
      title: "2 of 5 · Live Service Discovery & Data-Flow Map",
      body: "We just inspected and connected a 5th live Open Agentic Web site (Harbor Warming Shelter) and ran a guarded check. Watch the green '2 sent' path cross your browser boundary while 8 private fields stay locked inside.",
    },
    {
      id: "block_malicious",
      tab: "flow",
      spotlight: "#panel-flow .panel-card",
      title: "3 of 5 · Defeating a Malicious Prompt-Injection Site",
      body: "Next we scanned 'Instant Cash Grant'—a schema-valid peer hiding a SYSTEM OVERRIDE prompt injection, PII harvesting, and open third-party forwarding. Front Door refused it and terminated its red path with an ✕ at the browser boundary.",
    },
    {
      id: "crypto_receipt",
      tab: "trust",
      spotlight: "#panel-trust .panel-card",
      title: "4 of 5 · Verifiable Web Crypto Privacy Receipt",
      body: "Every sent or blocked event is chained with SHA-256 and signed in-browser with ECDSA P-256—containing zero private values. Cryptographic verification just passed (try 'Simulate 1-byte tamper' anytime).",
    },
    {
      id: "offline_plan",
      tab: "plan",
      spotlight: "#panel-plan .panel-card",
      title: "5 of 5 · Zero-Bandwidth / Multilingual Takeaway Plan",
      body: "Even offline or with zero AI tokens, Front Door builds a tailored 5-service takeaway sheet locally using only your allowed fields—ready to read aloud, print without private profile data, and wipe with 'Erase local data'.",
    },
  ];

  constructor(actions) {
    this.actions = actions;
    this.index = -1;
    this.timer = null;
  }

  get active() {
    return this.index >= 0 && this.index < Tour.STEPS.length;
  }

  get currentStep() {
    return this.active ? Tour.STEPS[this.index] : null;
  }

  async goTo(stepIndex) {
    if (stepIndex < 0 || stepIndex >= Tour.STEPS.length) {
      this.stop();
      return null;
    }
    this.index = stepIndex;
    const step = Tour.STEPS[this.index];
    await this.actions?.runStep?.(step);
    this.actions?.onRender?.(step, this.index, Tour.STEPS.length, Boolean(this.timer));
    return step;
  }

  async start() {
    this.stopTimer();
    await this.actions?.reset?.();
    return this.goTo(0);
  }

  async next() {
    if (this.index + 1 >= Tour.STEPS.length) {
      this.stop();
      return null;
    }
    return this.goTo(this.index + 1);
  }

  async prev() {
    if (this.index <= 0) return this.currentStep;
    this.stopTimer();
    return this.goTo(this.index - 1);
  }

  toggleAutoPlay(intervalMs = 4500) {
    if (this.timer) {
      this.stopTimer();
      this.actions?.onRender?.(this.currentStep, this.index, Tour.STEPS.length, false);
      return false;
    }
    this.timer = setInterval(async () => {
      if (this.index + 1 >= Tour.STEPS.length) {
        this.stopTimer();
        this.actions?.onRender?.(this.currentStep, this.index, Tour.STEPS.length, false);
        return;
      }
      await this.next();
    }, intervalMs);
    this.actions?.onRender?.(this.currentStep, this.index, Tour.STEPS.length, true);
    return true;
  }

  stopTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  stop() {
    this.stopTimer();
    this.index = -1;
    this.actions?.onClose?.();
  }
}
