// This service's facts and eligibility rules. Edit services/legalaid.json, not this file.
export class SiteData {
  static SERVICE = {
  "id": "alder_bay_legal_aid",
  "name": "Alder Bay Legal Aid",
  "tagline": "Free legal help for people on low incomes.",
  "color": "#2a4d8f",
  "description": "Ask which legal problems Alder Bay Legal Aid helps with, when the desk is open, and whether you are likely a fit.",
  "about": "Free legal advice and help on housing, work, benefits and family problems for people on a low income. A separate referral desk handles immigration questions on Tuesdays.",
  "address": "7 Court Row, Alder Bay",
  "phone": "555-0188",
  "hours": [
    {
      "day": "Tuesday",
      "open": "10:00 to 16:00 (immigration referral desk)"
    },
    {
      "day": "Thursday",
      "open": "10:00 to 16:00 (all other issues)"
    }
  ],
  "offerings": [
    {
      "id": "housing",
      "name": "Housing help",
      "detail": "Evictions, repairs, deposits."
    },
    {
      "id": "work",
      "name": "Work problems",
      "detail": "Unpaid wages, unfair dismissal."
    },
    {
      "id": "benefits",
      "name": "Benefits",
      "detail": "Help with refused or stopped benefits."
    },
    {
      "id": "family",
      "name": "Family matters",
      "detail": "Advice and referrals."
    },
    {
      "id": "immigration",
      "name": "Immigration referrals",
      "detail": "We refer you to a specialist adviser. We do not handle the case."
    }
  ],
  "bring": [
    "Any letters or notices you received",
    "A list of dates, if you can"
  ],
  "fields": [
    {
      "id": "issue_type",
      "label": "What kind of problem is it?",
      "type": "enum",
      "options": [
        "housing",
        "work",
        "benefits",
        "family",
        "immigration",
        "other"
      ]
    },
    {
      "id": "income_band",
      "label": "Is your household income low?",
      "type": "enum",
      "options": [
        "low",
        "not_low"
      ]
    }
  ],
  "rules": [
    {
      "field": "issue_type",
      "in": [
        "housing",
        "work",
        "benefits",
        "family",
        "immigration"
      ],
      "needs": "The kind of problem, so we can point you to the right desk.",
      "pass": "We help with this kind of problem.",
      "fail": "We do not handle this kind of problem. Call us and we will suggest where to go."
    },
    {
      "field": "income_band",
      "in": [
        "low"
      ],
      "needs": "Whether household income is low, because free help is for low incomes.",
      "pass": "Free help is available for low-income households.",
      "fail": "Free help is for low-income households. Call us about other options."
    }
  ],
  "referral": "Call 555-0188 and we will suggest another advice service.",
  "notes": "Immigration questions go to the Tuesday referral desk. You never have to say your immigration status to get help with a housing, work or benefits problem.",
  "cannot": [
    "Represent you in court on the first visit.",
    "Give advice by chat about your specific case.",
    "Guarantee any outcome."
  ],
  "emergencyNote": "",
  "sampleQueries": [
    "I got an eviction notice. Can you help for free?",
    "When is the immigration desk open?",
    "Do I have to tell you my immigration status?"
  ],
  "status": {
    "state": "open",
    "note": "Thursday desk has free slots. Tuesday immigration desk is busy."
  }
};
}
