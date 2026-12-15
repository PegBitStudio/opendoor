// Deterministic eligibility check. No AI decides eligibility: the rules are in this
// service's own data (site-data.js), and the answer lists exactly which fields were used.
import { SiteData } from "./site-data.js";

export class Eligibility {
  /**
   * Check the given answers against the service's rules.
   *
   * :param answers: An object with some of the fields this service asks for.
   * :return: {status, passed, failed, missing, usedFields, referral, notes}.
   */
  static check(answers) {
    const given = {};
    for (const field of SiteData.SERVICE.fields) {
      if (answers && answers[field.id] !== undefined && answers[field.id] !== null && answers[field.id] !== "") {
        given[field.id] = answers[field.id];
      }
    }
    const passed = [];
    const failed = [];
    const missing = [];
    for (const rule of SiteData.SERVICE.rules) {
      if (!(rule.field in given)) {
        missing.push({ field: rule.field, why: rule.needs });
        continue;
      }
      if (Eligibility.holds(rule, given[rule.field])) {
        passed.push(rule.pass);
      } else {
        failed.push(rule.fail);
      }
    }
    let status = "likely_eligible";
    if (failed.length) {
      status = "not_eligible_here";
    } else if (missing.length) {
      status = "need_more_information";
    }
    return {
      ok: true,
      status,
      passed,
      failed,
      missing,
      usedFields: Object.keys(given),
      referral: status === "not_eligible_here" ? SiteData.SERVICE.referral : "",
      notes: SiteData.SERVICE.notes,
    };
  }

  /**
   * Test one rule against one value.
   *
   * :param rule: A rule with in, min or max.
   * :param value: The visitor's value.
   * :return: True when the rule holds.
   */
  static holds(rule, value) {
    if (rule.in) {
      return rule.in.includes(value);
    }
    if (rule.min !== undefined && Number(value) < rule.min) {
      return false;
    }
    if (rule.max !== undefined && Number(value) > rule.max) {
      return false;
    }
    return true;
  }
}
