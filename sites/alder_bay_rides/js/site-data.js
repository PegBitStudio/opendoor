// This service's facts and eligibility rules. Edit services/rides.json, not this file.
export class SiteData {
  static SERVICE = {
  "id": "alder_bay_rides",
  "name": "Alder Bay Community Rides",
  "tagline": "Volunteer drivers for medical and food trips.",
  "color": "#b8651b",
  "description": "Ask about free community rides, how far ahead to book and whether you are likely eligible.",
  "about": "Volunteer drivers give free rides to medical appointments, food pantries and legal appointments for seniors, people with disabilities and anyone with no other way to travel. Rides need 48 hours notice.",
  "address": "Booking line only, no walk-ins",
  "phone": "555-0199",
  "hours": [
    {
      "day": "Monday to Friday",
      "open": "09:00 to 15:00 (booking line)"
    }
  ],
  "offerings": [
    {
      "id": "medical",
      "name": "Medical rides",
      "detail": "To clinics, hospital and pharmacy."
    },
    {
      "id": "food",
      "name": "Food pantry rides",
      "detail": "To the food bank on its open days."
    },
    {
      "id": "legal",
      "name": "Legal appointment rides",
      "detail": "To the legal aid desk."
    },
    {
      "id": "wheelchair",
      "name": "Wheelchair-accessible van",
      "detail": "One van. Needs 72 hours notice."
    }
  ],
  "bring": [
    "Your appointment time",
    "Your mobility aid if you use one"
  ],
  "fields": [
    {
      "id": "trip_type",
      "label": "Where do you need to go?",
      "type": "enum",
      "options": [
        "medical",
        "food",
        "legal",
        "other"
      ]
    },
    {
      "id": "mobility",
      "label": "Do you use a mobility aid?",
      "type": "enum",
      "options": [
        "none",
        "walker",
        "wheelchair"
      ]
    },
    {
      "id": "age_group",
      "label": "Age group",
      "type": "enum",
      "options": [
        "adult",
        "senior"
      ]
    }
  ],
  "rules": [
    {
      "field": "trip_type",
      "in": [
        "medical",
        "food",
        "legal"
      ],
      "needs": "Where you need to go, because we only drive to medical, food and legal trips.",
      "pass": "We drive to this kind of place.",
      "fail": "We only drive to medical, food bank and legal aid trips."
    }
  ],
  "referral": "Call 555-0199 and we will suggest other transport options.",
  "notes": "Book at least 48 hours ahead, or 72 hours for the wheelchair van. A volunteer calls to confirm.",
  "cannot": [
    "Give same-day rides.",
    "Drive outside Alder Bay.",
    "Take pets other than service animals."
  ],
  "emergencyNote": "For a medical emergency, tell them to call the local emergency number. This service cannot send an ambulance.",
  "sampleQueries": [
    "I use a wheelchair and need to get to the clinic. Can you help?",
    "How far ahead do I need to book?",
    "Can you take me to the cinema?"
  ],
  "status": {
    "state": "limited",
    "note": "The wheelchair van is booked until Friday. Car rides are available."
  }
};
}
