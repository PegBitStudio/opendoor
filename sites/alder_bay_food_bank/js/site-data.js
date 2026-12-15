// This service's facts and eligibility rules. Edit services/foodbank.json, not this file.
export class SiteData {
  static SERVICE = {
  "id": "alder_bay_food_bank",
  "name": "Alder Bay Food Bank",
  "tagline": "Free groceries for anyone in Alder Bay. No paperwork.",
  "color": "#2f6b3a",
  "description": "Ask about free groceries, pickup hours and whether the Alder Bay Food Bank is likely a fit for you.",
  "about": "We hand out free groceries and baby supplies from the old fire hall. We do not ask for proof of income or ID. We serve the Harbor, North and Hill areas of Alder Bay.",
  "address": "12 Fire Hall Lane, Alder Bay",
  "phone": "555-0141",
  "hours": [
    {
      "day": "Monday",
      "open": "10:00 to 14:00"
    },
    {
      "day": "Wednesday",
      "open": "16:00 to 19:00"
    },
    {
      "day": "Saturday",
      "open": "09:00 to 12:00"
    }
  ],
  "offerings": [
    {
      "id": "groceries",
      "name": "Weekly groceries",
      "detail": "One box per household per week. Size depends on household size."
    },
    {
      "id": "baby",
      "name": "Baby supplies",
      "detail": "Diapers and formula while stocks last. Ask a volunteer."
    },
    {
      "id": "halal_veg",
      "name": "Halal and vegetarian boxes",
      "detail": "Ask when you arrive. Limited numbers."
    }
  ],
  "bring": [
    "Your own bags if you have them",
    "Nothing else is needed. No ID."
  ],
  "fields": [
    {
      "id": "area",
      "label": "Which part of Alder Bay do you live in?",
      "type": "enum",
      "options": [
        "harbor",
        "north",
        "hill",
        "other"
      ]
    },
    {
      "id": "household_size",
      "label": "How many people are in your household?",
      "type": "integer",
      "min": 1,
      "max": 12,
      "options": [
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11,
        12
      ]
    }
  ],
  "rules": [
    {
      "field": "area",
      "in": [
        "harbor",
        "north",
        "hill"
      ],
      "needs": "Which area you live in, because we only serve Harbor, North and Hill.",
      "pass": "You live in an area we serve.",
      "fail": "We only serve the Harbor, North and Hill areas."
    },
    {
      "field": "household_size",
      "min": 1,
      "max": 12,
      "needs": "Household size, so we can pack the right box size.",
      "pass": "Household size is fine for a box.",
      "fail": "Please call us for households larger than 12."
    }
  ],
  "referral": "If you live outside Harbor, North or Hill, call 555-0141 and we will help find the nearest food pantry.",
  "notes": "Walk in during opening hours. No appointment, no proof of income.",
  "cannot": [
    "Deliver groceries to your home.",
    "Give cash or vouchers.",
    "Give medical, legal or housing advice."
  ],
  "emergencyNote": "",
  "sampleQueries": [
    "When can I pick up groceries on a weekday evening?",
    "I live in the harbor area with 4 people. Can I get a box?",
    "Do you deliver?"
  ],
  "status": {
    "state": "limited",
    "note": "Fresh produce is low this week. Rice and canned goods are plentiful."
  }
};
}
