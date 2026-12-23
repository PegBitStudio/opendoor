// Tests the part of the proxy that can go wrong without a network: turning OpenAI-style
// messages and tools into Bedrock's Converse format.
import test from "node:test";
import assert from "node:assert/strict";
import { estimateTokens, reserveTokens, toConverse, toToolConfig, visitorKey } from "../proxy/index.mjs";

test("system text is separated, and the first message is always from the user", () => {
  const { system, messages } = toConverse([
    { role: "system", content: "Be kind." },
    { role: "assistant", content: "Hi" },
  ]);
  assert.deepEqual(system, [{ text: "Be kind." }]);
  assert.equal(messages[0].role, "user");
});

test("a tool call and its result become toolUse and toolResult in the right order", () => {
  const { messages } = toConverse([
    { role: "user", content: "Is the food bank open?" },
    { role: "assistant", content: "", tool_calls: [{ id: "call_1", type: "function", function: { name: "website_get_service_state", arguments: "{}" } }] },
    { role: "tool", tool_call_id: "call_1", name: "website_get_service_state", content: "{\"state\":\"open\"}" },
  ]);
  assert.equal(messages.length, 3);
  assert.equal(messages[1].content[0].toolUse.name, "website_get_service_state");
  assert.equal(messages[2].role, "user");
  assert.equal(messages[2].content[0].toolResult.toolUseId, "call_1");
});

test("several tool results merge into one user message", () => {
  const { messages } = toConverse([
    { role: "user", content: "Ask both." },
    { role: "assistant", content: "", tool_calls: [
      { id: "a", type: "function", function: { name: "x", arguments: "{}" } },
      { id: "b", type: "function", function: { name: "y", arguments: "{}" } },
    ] },
    { role: "tool", tool_call_id: "a", content: "one" },
    { role: "tool", tool_call_id: "b", content: "two" },
  ]);
  assert.equal(messages.length, 3);
  assert.equal(messages[2].content.length, 2);
});

test("bad tool arguments become an empty object, ids are made safe", () => {
  const { messages } = toConverse([
    { role: "user", content: "go" },
    { role: "assistant", tool_calls: [{ id: "weird id!", function: { name: "x", arguments: "not json" } }] },
  ]);
  assert.deepEqual(messages[1].content[0].toolUse.input, {});
  assert.match(messages[1].content[0].toolUse.toolUseId, /^[a-zA-Z0-9_-]+$/);
});

test("tools become a Bedrock tool config, and no tools means none", () => {
  assert.equal(toToolConfig([]), undefined);
  const config = toToolConfig([{ type: "function", function: { name: "f", description: "d", parameters: { type: "object", properties: {} } } }]);
  assert.equal(config.tools[0].toolSpec.name, "f");
  assert.deepEqual(config.tools[0].toolSpec.inputSchema.json, { type: "object", properties: {} });
});

// The limits, with a counter table held in memory.
const LIMITS = {
  hourlyRequests: 200, dailyRequests: 3000, visitorDailyTokens: 500, dailyTokens: 1500,
  totalTokens: 6000, judgingReserve: 4000, judgingStarts: "2027-01-11T16:00:00Z",
};
function counters(start = {}) {
  const table = { ...start };
  return { table, add: async (key, amount) => (table[key] = (table[key] || 0) + amount) };
}
const BEFORE = new Date("2027-01-05T10:00:00Z");
const DURING = new Date("2027-01-12T10:00:00Z");

test("limits: tokens are set aside first and corrected to real use", async () => {
  const { table, add } = counters();
  const call = await reserveTokens(LIMITS, add, { ip: "1.2.3.4", estimate: 300, now: BEFORE });
  assert.equal(call.ok, true);
  assert.equal(table["total#tok"], 300);
  await call.settle(120);
  assert.equal(table["total#tok"], 120);
  assert.equal(table["ip#1.2.3.4#2027-01-05#tok"], 120);
});

test("limits: many calls at once cannot run past one visitor's share", async () => {
  const { table, add } = counters();
  const calls = await Promise.all(Array.from({ length: 20 }, () => reserveTokens(LIMITS, add, { ip: "1.2.3.4", estimate: 100, now: BEFORE })));
  assert.ok(calls.filter((c) => c.ok).length <= 5);
  assert.ok(table["total#tok"] <= 500, "refused calls give their tokens back");
  const other = await reserveTokens(LIMITS, add, { ip: "5.6.7.8", estimate: 100, now: BEFORE });
  assert.equal(other.ok, true, "another visitor is not affected");
});

test("limits: the judging reserve is locked before judging and open during it", async () => {
  const early = counters({ "total#tok": 1950 });
  const refused = await reserveTokens(LIMITS, early.add, { ip: "1.2.3.4", estimate: 100, now: BEFORE });
  assert.deepEqual([refused.ok, refused.reason], [false, "site"]);
  assert.equal(early.table["total#tok"], 1950);
  const late = counters({ "total#tok": 1950 });
  assert.equal((await reserveTokens(LIMITS, late.add, { ip: "1.2.3.4", estimate: 100, now: DURING })).ok, true);
  const spent = counters({ "total#tok": 5950 });
  assert.equal((await reserveTokens(LIMITS, spent.add, { ip: "1.2.3.4", estimate: 100, now: DURING })).ok, false);
});

test("limits: addresses in one IPv6 block count as one visitor", () => {
  assert.equal(visitorKey("2001:db8:1:2:aaaa::1"), visitorKey("2001:db8:1:2:bbbb:1:2:3"));
  assert.notEqual(visitorKey("2001:db8:1:2::1"), visitorKey("2001:db8:1:3::1"));
  assert.equal(visitorKey("1.2.3.4"), "1.2.3.4");
  assert.ok(estimateTokens(3000, 1500) >= 2500);
});
