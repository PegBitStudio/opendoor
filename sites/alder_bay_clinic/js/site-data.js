// This service's facts and eligibility rules. Edit services/clinic.json, not this file.
export class SiteData {
  static SERVICE = {
  "id": "alder_bay_clinic",
  "name": "Harbor Walk-In Clinic",
  "tagline": "Walk-in care, with a sliding-scale fee if you have no insurance.",
  "color": "#8a2b4a",
  "description": "Ask about walk-in hours, sliding-scale fees and what to bring to the Harbor Walk-In Clinic.",
  "about": "A community walk-in clinic for everyday health problems, checkups, vaccines and mental health support. Fees are based on what you can pay if you have no insurance.",
  "address": "3 Harbor Street, Alder Bay",
  "phone": "555-0172",
  "hours": [
    {
      "day": "Monday to Friday",
      "open": "08:30 to 17:00"
    },
    {
      "day": "Saturday",
      "open": "09:00 to 13:00"
    }
  ],
  "offerings": [
    {
      "id": "walkin",
      "name": "Walk-in visits",
      "detail": "No appointment. Wait times vary."
    },
    {
      "id": "sliding",
      "name": "Sliding-scale fees",
      "detail": "For people without insurance. Ask at the front desk."
    },
    {
      "id": "mental",
      "name": "Mental health counselling",
      "detail": "Short-term sessions. Book at the front desk."
    },
    {
      "id": "vaccines",
      "name": "Vaccines",
      "detail": "Routine vaccines for children and adults."
    }
  ],
  "bring": [
    "Any medicines you take",
    "Insurance card if you have one. Not required."
  ],
  "fields": [
    {
      "id": "need",
      "label": "What do you need today?",
      "type": "enum",
      "options": [
        "routine",
        "mental_health",
        "vaccine",
        "urgent"
      ]
    },
    {
      "id": "insurance",
      "label": "Do you have health insurance?",
      "type": "enum",
      "options": [
        "yes",
        "no"
      ]
    },
    {
      "id": "age_group",
      "label": "Age group of the patient",
      "type": "enum",
      "options": [
        "child",
        "adult",
        "senior"
      ]
    }
  ],
  "rules": [
    {
      "field": "need",
      "in": [
        "routine",
        "mental_health",
        "vaccine"
      ],
      "needs": "What you need today, so we can say if a walk-in is right.",
      "pass": "We can help with this at the clinic.",
      "fail": "Urgent problems should go to the emergency room or an emergency number, not a walk-in clinic."
    },
    {
      "field": "age_group",
      "in": [
        "child",
        "adult",
        "senior"
      ],
      "needs": "Age group, because children must come with a parent or guardian.",
      "pass": "Age group is fine. Children must come with a parent or guardian.",
      "fail": "Please call us."
    }
  ],
  "referral": "If this is urgent, go to the emergency room or call your local emergency number now.",
  "notes": "Without insurance, ask for the sliding-scale fee at the front desk. No one is turned away for inability to pay.",
  "cannot": [
    "Treat emergencies or serious injuries.",
    "Give prescriptions by phone or chat.",
    "Give a diagnosis in this chat."
  ],
  "emergencyNote": "If anyone is in danger or has a serious emergency, tell them to call the local emergency number or go to the emergency room now. Do not give medical advice.",
  "sampleQueries": [
    "I have no insurance. Can I still be seen?",
    "Do you offer mental health support for a teenager?",
    "What are your hours on Saturday?"
  ],
  "status": {
    "state": "open",
    "note": "Walk-in wait is about 40 minutes."
  }
};
}
