// What a request to a service talks about. Two users: the guard (is a private topic
// mentioned that this service may not hear?) and the log (what did this request share?).
// It reads the words of the request itself, so it also works for facts the visitor only
// typed in the chat and never saved. It covers English, Spanish and French wording. It is
// a word list, not a mind reader: the visitor still reads the full request on the card.
import { Fields } from "./fields.js";

export class Topics {
  /** Shown when a request carries a phone number, email, name or home address. */
  static CONTACT = "contact details";

  /**
   * Words that give away each private topic. Accents are removed before matching.
   * "checkup", "doctor" and "clinic" are left out on purpose: they say where somebody is
   * going, and a ride cannot be asked for without them.
   */
  static PRIVATE = {
    immigration_status: [
      /\bimmigration\b/, /\bimmigrants?\b/, /\bundocumented\b/, /\b(?:no|without|lacks?|lacking|missing|do(?:es)? ?n[o']t have)\s+(?:any\s+|legal\s+|immigration\s+|residency\s+)*(?:papers|documents|documentation|legal status)\b/,
      /\bvisas?\b/, /\bgreen card\b/, /\basylum\b/, /\brefugees?\b/, /\bdeport\w*/, /(?<!senior )\bcitizens?(?:hip)?\b/,
      /\b(?:permanent|legal|lawful) residen\w+/, /\billegal(?:ly)? (?:alien|immigrant|in the country|here)\b/,
      /\bindocumentad\w*/, /\bsin papeles\b/, /\binmigra\w*/, /\bmigratori\w*/, /\bciudadan\w*/, /\basilo\b/, /\brefugiad\w*/, /\bresidencia (?:legal|permanente)\b/,
      /\bsans[- ]papiers\b/, /\bimmigre\w*/, /\btitre de sejour\b/, /\basile\b/, /\brefugie\w*/, /\bcitoyen\w*/,
    ],
    insurance: [
      /\b(?:un|under)?insured\b/, /\binsurance\b/, /\bmedicaid\b/, /\bmedicare\b/, /\bhealth (?:plan|coverage)\b/,
      /\bseguro (?:medico|de salud)\b/, /\b(?:sin|tiene|tengo|con) seguro\b/, /\baseguranza\b/, /\basegurad\w*/, /\bassurance\b/, /\bassuree?s?\b/, /\bmutuelle\b/,
    ],
    income_band: [
      /\b(?:low|lower|no|high|higher|little|small|limited|fixed)[- ]+(?:household )?(?:income|wages?|pay|salary)\b/, /\b(?:my|our|their|household|family|monthly|annual|yearly) income\b/, /\bincome (?:band|is|of)\b/, /\bincome\s*[:=]/,
      /\bearn(?:s|ing|ed)?\b/, /\b(?:can ?not|can'?t|could ?n[o']t|unable to) (?:afford|pay)\b/, /\bunemployed\b/, /\bjobless\b/, /\b(?:lost|no) (?:my |his |her |their |a )?job\b/, /\bpoor\b/, /\bpoverty\b/, /\bbroke\b/, /\bno money\b/, /\bon welfare\b/,
      /\b(?:bajos?|pocos?|sin) (?:ingresos?|recursos?|dinero)\b/, /\bingresos bajos\b/, /\bdesemplead\w*/, /\bno (?:puede|puedo|podemos|pueden) pagar\b/,
      /\b(?:faibles?|bas|petits?|sans) (?:revenus?|ressources|argent)\b/, /\brevenus? (?:faibles?|bas|modestes?)\b/, /\bau chomage\b/,
    ],
    mobility: [
      /\bwheel[ -]?chairs?\b/, /\b(?:uses?|using|with|needs?) (?:a |his |her |their )?(?:walker|cane|crutches|walking frame|mobility aid)\b/, /\bmobility\b/, /\bdisab(?:led|ility|ilities)\b/, /\b(?:can ?not|can'?t|unable to|trouble|difficulty) walk(?:ing)?\b/,
      /\bsilla de ruedas\b/, /\bandador\b/, /\bbaston\b/, /\bmuletas\b/, /\bdiscapaci\w*/, /\bfauteuil roulant\b/, /\bdeambulateur\b/, /\bbequilles\b/, /\bhandicap\w*/, /\bmobilite\b/, /\bmovilidad\b/,
    ],
    need: [
      /\bmental[- ]health\b/, /\bdepress\w+/, /\banxi(?:ety|ous)\b/, /\bsuicid\w*/, /\btherap(?:y|ist)\b/, /\bcounsel(?:l?ing|l?or)\b/, /\bpanic attacks?\b/, /\baddict\w*/, /\bpregnan\w*/, /\bdiabet\w*/, /\bhiv\b/, /\bcancer\b/, /\basthma\w*/,
      /\bvaccin\w*/, /\bimmuni[sz]ation\w*/, /\bchest pains?\b/, /\burgent (?:symptoms?|medical|care)\b/, /\b(?:is|am|feels?|feeling|very) (?:sick|ill)\b/, /\bhealth (?:need|condition|problem|issue)s?\b/, /\bdiagnos\w+/, /\bmedications?\b/, /\bprescriptions?\b/,
      /\bsalud mental\b/, /\bdepresion\b/, /\bansiedad\b/, /\bembaraz\w*/, /\bvacun\w*/, /\benferm[oa]s?\b/, /\bsante mentale\b/, /\bdepression\b/, /\banxiete\b/, /\benceinte\b/, /\bmalade\b/,
    ],
    issue_type: [
      /\bevict\w*/, /\blandlords?\b/, /\b(?:behind on|owes?|unpaid) (?:the |my |their )?rent\b/, /\b(?:unpaid|stolen) wages?\b/, /\bwage theft\b/, /\b(?:got|was|were|been) fired\b/, /\bbenefits? (?:were |was |have been |has been |got )?(?:stopped|refused|denied|cut)\b/,
      /\bcustody\b/, /\bdivorc\w*/, /\bdomestic (?:violence|abuse)\b/, /\bimmigration (?:issue|case|help|desk|referral|matter|question|lawyer|advice)s?\b/, /\b(?:housing|family|work|employment|benefits) (?:issue|dispute|case|matter|problem)s?\b/, /\blegal (?:issue|problem|trouble|case)s?\b/,
      /\bdesaloj\w*/, /\bdesahuci\w*/, /\bcustodia\b/, /\bviolencia domestica\b/, /\bexpulse\w*/, /\bexpulsion\b/, /\bgarde des enfants\b/, /\bviolences? conjugales?\b/,
    ],
  };

  /** Everyday facts. These never block anything; the log uses them to say what was shared. */
  static BASIC = {
    area: [/\b(?:harbor|harbour) (?:area|district|neighbou?rhood|household|family|resident)\b/, /\bin (?:the )?(?:harbou?r|hillside|north alder bay)\b/, /\bnorth alder bay\b/, /\bhillside\b/, /\boutside alder bay\b/, /\bdistrito (?:del )?(?:harbor|puerto)\b/],
    household_size: [
      /\b(?:household|family|group|home)(?: size)?(?: of| is|:|=)?\s*(?:\d+|one|two|three|four|five|six|seven|eight)\b/, /\b(?:\d+|one|two|three|four|five|six|seven|eight)[- ]+(?:people|persons?|family members|members|kids|children|of us)\b/,
      /\b(?:familia|hogar|foyer|famille)(?: de)?\s*(?:\d+|dos|tres|cuatro|cinco|seis|deux|trois|quatre|cinq|six)\b/, /\b\d+ (?:personas?|personnes?)\b/,
    ],
    age_group: [/\b(?:adults?|seniors?|elderly|teen(?:ager)?s?|minors?|infants?|toddlers?)\b/, /\b\d{1,3}[- ]years?[- ]old\b/, /\baged? \d{1,3}\b/, /\b(?:my|a|the|young|for) (?:child|kid|baby)\b/, /\b(?:adulto|anciano|adulte)s?\b/],
    trip_type: [/\b(?:rides?|trips?|transport\w*|lift|pick ?up|travel|viaje|trajet)\b.{0,80}\b(?:clinic|clinica|clinique|doctor|hospital|medical|pharmacy|appointment|checkup|food bank|legal aid|legal desk)\b/],
  };

  /** Saved values that are also everyday words. The patterns above cover their real meaning. */
  static ORDINARY = new Set(["other", "none", "food", "legal", "medical", "family", "work"]);

  static CONTACT_PATTERNS = [
    /[\w.+-]+@[\w-]+\.[a-z]{2,}/,
    /(?<![\w-])(?:\+?\d{1,3}[ .-]?)?(?:\(?\d{3}\)?[ .-]?)\d{3}[ .-]\d{4}(?!\w)/,
    /(?<!\w)\+?\d{9,15}(?!\w)/,
    /\b\d{3}-\d{2}-\d{4}\b/,
    /\b(?:my|his|her|their|visitor'?s?|client'?s?) (?:full )?name(?: is|:)\s*[a-z]/,
    /\bname\s*[:=]\s*[a-z]/,
    /\b(?:lives?|living|resides?|home|home address|address)\b(?: is| at|:| on)*\s*\d{1,5}\s+[a-z]/,
  ];

  /** Lower-case, without accents or underscores, so one pattern covers every spelling. */
  static normalize(text) {
    return String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u200b-\u200d\ufeff]/g, "").toLowerCase().replaceAll("_", " ").replace(/\s+/g, " ");
  }

  /** The names of services say nothing about the visitor ("Harbor Walk-In Clinic"). */
  static withoutNames(text, names) {
    return names.reduce((out, name) => out.replaceAll(Topics.normalize(name), " "), Topics.normalize(text));
  }

  static hit(patterns, text) {
    return (patterns || []).some((re) => re.test(text));
  }

  /** True when the text spells the stored value itself, such as "wheelchair" or "harbor". */
  static mentionsValue(rawValue, text) {
    const value = Topics.normalize(rawValue);
    if (value.length < 4 || Topics.ORDINARY.has(value)) {
      return false;
    }
    return new RegExp(`\\b${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text);
  }

  /**
   * Which facts a request talks about.
   *
   * :param text: Text from withoutNames().
   * :param data: The visitor's saved facts, whose exact values also count.
   * :return: Field ids, plus Topics.CONTACT when it carries contact details.
   */
  static find(text, data = {}) {
    const found = Fields.ALL.map((f) => f.id).filter((id) =>
      Topics.hit(Topics.PRIVATE[id] || Topics.BASIC[id], text)
      || new RegExp(`\\b${id.replaceAll("_", " ")}\\s*[:=]`).test(text)
      || (data[id] !== undefined && Topics.mentionsValue(data[id], text)));
    if (Topics.hit(Topics.CONTACT_PATTERNS, text)) {
      found.push(Topics.CONTACT);
    }
    return found;
  }
}
