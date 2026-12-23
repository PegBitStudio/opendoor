# Open Door — Privacy-First Community Help on the Open Agentic Web

> **Demo notice:** All services in this repository belong to the fictional town of **Alder Bay**. None of the charities, addresses, or phone numbers are real, and nothing here is medical, legal, or immigration advice.

**Open Door** lets a person describe a difficult life situation once—in their own browser—and have their browser agent consult multiple independent local community service websites (food pantry, walk-in clinic, legal aid, volunteer rides) to assemble a plain-language, kiosk-safe printable action plan.

Private details (health insurance, health needs, income, mobility aids, immigration status) are saved only in the visitor's browser and are **switched off for every service by default**. What the visitor types in the chat does go to the AI service that writes the replies (Amazon Bedrock through our capped proxy, or the provider they choose), and the page says so next to the chat box. Each peer service runs client-side in the visitor's tab, receives only what the visitor approved for that specific service on a consent card that shows the full request, and every contact or blocked attempt is recorded in **"What left my browser"**.

---

## Live Public Deployments (5 Independent Origins)

| Site | Role | Live URL | Public Manifest |
| :--- | :--- | :--- | :--- |
| **Front Door** | Visitor's private guide, permission matrix, disclosure log, printable plan & safety checks | https://opendoor-frontdoor.vercel.app | [`agent-manifest.json`](https://opendoor-frontdoor.vercel.app/agent-manifest.json) |
| **Alder Bay Food Bank** | Independent food pantry (`area`, `household_size`) | https://opendoor-alderbayfoodbank.vercel.app | [`agent-manifest.json`](https://opendoor-alderbayfoodbank.vercel.app/agent-manifest.json) |
| **Harbor Walk-In Clinic** | Independent sliding-scale clinic (`need`, `insurance`, `age_group`) | https://opendoor-alderbayclinic.vercel.app | [`agent-manifest.json`](https://opendoor-alderbayclinic.vercel.app/agent-manifest.json) |
| **Alder Bay Legal Aid** | Independent legal desk (`issue_type`, `income_band`) | https://opendoor-alderbaylegalaid.vercel.app | [`agent-manifest.json`](https://opendoor-alderbaylegalaid.vercel.app/agent-manifest.json) |
| **Alder Bay Community Rides** | Independent volunteer transit (`trip_type`, `mobility`, `age_group`) | https://opendoor-alderbayrides.vercel.app | [`agent-manifest.json`](https://opendoor-alderbayrides.vercel.app/agent-manifest.json) |

All five sites are **100% static HTML/CSS/JS bundles**. No service runs an application server or stores visitor inquiries.

---

## Why This Needs the Open Agentic Web

1. **Zero AI or server bills for small charities:** Local food banks and volunteer ride lines can host static files for free. Their `agent-manifest.json`, `.network.json`, `status.json`, and deterministic `eligibility.js` rules run inside the visitor's browser on the caller's router.
2. **No central honeymoon pot of vulnerable residents' data:** Unlike centralized intake portals, no third-party server collects a resident's combined housing, medical, financial, and immigration story.
3. **True cross-platform interoperability:** Every Alder Bay service exposes its stateless, read-only `get_service_state` and `check_eligibility` actions via `callerOrigins: ["*"]` (`BridgeActions.EVERY_SITE`), so **any** conforming Open Agentic Web site or test harness can call them—while Front Door itself exposes **zero** external bridge actions so the visitor's private profile can never be read from outside.
4. **Public-library / shelter-kiosk safe:** Visitors can generate a localized takeaway plan (`English`, `Español`, `Français` + `Extra-simple` reading mode), listen via on-device **Read Aloud**, click **Print / Save PDF** (`@media print` prints *only* the plan—never private facts, chat history, or logs), download a **Web Crypto ECDSA-signed Privacy Receipt**, and click **Erase local data** before walking away.
5. **Live Data-Flow View, In-Browser Peer Discovery & Offline Resilience:** Includes an interactive **SVG Live Data-Flow Map**, an in-browser **Open Agentic Web Service Inspector** (tested against both a live 5th `Harbor Warming Shelter` service and an adversarial `Instant Cash Grant` prompt-injection trap), a **5-step Guided Tour**, browser **Voice Mode** (`SpeechRecognition` + `speechSynthesis`), and a **Service Worker + Zero-AI Offline Plan Builder** so residents on spotty data never hit a dead end.

---

## Worldwide Agentic Web MVP Spec (Section 6) Conformance Map

| Spec §6 Interoperability Requirement | How Open Door Implements & Proves It |
| :--- | :--- |
| **Two-agent HOCON network + manifest on HTTPS** | Every site publishes `agent-manifest.json` + a 2-agent compiled `.network.json` (`front_door_guide` + `plan_writer` on Front Door; `<service>_assistant` + `<service>_eligibility` on each service) with `"cruse": { "version": 1 }` enabled. |
| **Default router (no key needed) + optional BYOK** | Default zero-key inference uses a spend-capped, origin-allowlisted AWS Lambda → Bedrock streaming proxy (`publisher_funded: true`, zero prompt logging). Entering a key in **⚙ AI model settings** upgrades cleanly to `byok_router` (`https://api.otari.ai/api/v1` or visitor-chosen router); visitor keys never touch our proxy. |
| **Internal agent + grounded local site action** | Front Door calls internal `plan_writer` + 5 local actions (`list_services`, `get_shareable_facts`, `save_fact`, `get_plan_preferences`, `publish_action_plan`). Each service calls its internal `*_eligibility` specialist + deterministic `get_service_state` (`status.json` with 72h staleness protection) and `check_eligibility`. |
| **Consent before loading exact named network from 2nd origin** | Front Door operates with `peer_policy.mode: "closed"`, enforces `Guard.inspect` before the runtime consent card, never caches `"Always allow"`, and loads exact peer networks (`<origin>/<service_id>`) only after approval. |
| **User BYOK key never reaches peer; peer cannot override router** | Enforced by the unmodified reference browser runtime (`Engine._compile` / `selectPeerRouter`). |
| **Private context absent at peer unless explicitly allowed** | Private fields start switched **off** per service (`Profile.isAllowed`), `Immigration status` is locked on-device (`neverAsked: true`), `Guard.inspect` scans outgoing request drafts in English, Spanish and French, including facts typed only in chat. It stops contact details and topics a service never asks about, and the consent card warns about a switched-off fact. It matches words, so it cannot catch every paraphrase; the card shows the full request. `"What left my browser"` logs the field names found in each request. |
| **Stop invalid network, cycle, over-budget, and denied origin with visible errors** | Demonstrated live with 1 click in **4 · Safety & refusal checks** on Front Door (`hub-src/js/safety.js` + `/bad-peers/broken/broken_peer.network.json`), exercising `Engine.resolveRemote`, `validateNetwork`, `RemoteRegistry.checkCycle`, `consumeRemoteBudget`, and `Guard.inspect`. |

---

## Publish a Community Service in 10 Minutes (Starter Kit)

Any community group can publish a conforming Open Agentic Website from a single JSON file—no AI prompt engineering or backend coding required:

```bash
# 1. Scaffold a new service from starter-kit/service.template.json
node tools/new-service.mjs --init harbor_warming_shelter

# 2. Edit services/harbor_warming_shelter.json (hours, offerings, deterministic eligibility rules)
#    Then validate schema, rule references, and WCAG AA 4.5:1 white-text color contrast:
node tools/new-service.mjs --validate services/harbor_warming_shelter.json

# 3. Generate the full static site + multi-agent network + CORS headers and run organizer checks:
node tools/build-all.mjs
```

`tools/generate.mjs` automatically produces `sites/<service_id>/` with a responsive accessible civic page, local deterministic eligibility form, 72-hour staleness-checked `status.json`, 2-agent network with CRUSE enabled, cross-origin read bridge, and `vercel.json` CORS headers.

To update live open/limited/closed status without rebuilding networks:

```bash
node tools/refresh-status.mjs
```

*(In production, [`.github/workflows/refresh-status.yml`](.github/workflows/refresh-status.yml) refreshes `sites/*/status.json` every 48 hours so live status never silently goes stale.)*

---

## Local Development & Verification

This workspace expects the organizers' `agentic-web` repo cloned as `../starter` alongside `opendoor/` for `build_network.mjs`, `check_partner.mjs`, and `serve_site.mjs`.

```bash
# Run all unit tests (eligibility, staleness, profile isolation, guard, all 5 safety checks, schema validator, proxy adapter)
node --test tests/opendoor.test.mjs tests/proxy.test.mjs

# Validate all service JSON definitions + starter template (including WCAG contrast)
node tools/new-service.mjs --validate-all

# Verify all 5 sites pass the organizers' network & manifest build checks with zero warnings
node tools/build-all.mjs --check

# Switch between local ports (localhost:8090 + 127.0.0.1:8091..8094) and public Vercel origins
node tools/set-origins.mjs local && node tools/build-all.mjs
node tools/serve-all.mjs

# Switch back to public Vercel origins before committing
node tools/set-origins.mjs public && node tools/build-all.mjs
```

---

## License

Licensed under the **Apache License, Version 2.0** ([`LICENSE`](LICENSE)). Includes the reference browser runtime from [`cognizant-ai-labs/agentic-web`](https://github.com/cognizant-ai-labs/agentic-web) (Apache-2.0) unmodified in `sites/*/runtime/`.
