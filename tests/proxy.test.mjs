// Tests the part of the proxy that can go wrong without a network: turning OpenAI-style
// messages and tools into Bedrock's Converse format.
import test from "node:test";
import assert from "node:assert/strict";
import { toConverse, toToolConfig } from "../proxy/index.mjs";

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
