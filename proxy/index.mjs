// Open Door's default-inference proxy (AWS Lambda, response streaming, Node 22).
//
// Why it exists: a static site cannot hold a secret, and browsers cannot sign requests to
// Amazon Bedrock. This function sits between the visitor's browser and Bedrock. It speaks
// the OpenAI "chat completions" streaming format the organizers' runtime already uses, and
// translates it to Bedrock's Converse API.
//
// Safety rules, all enforced here and not in the browser:
//  - only our own site origins may call it (CORS allow-list),
//  - one fixed model, a hard cap on output tokens per call,
//  - per-visitor, per-day and whole-event limits, counted in DynamoDB. Tokens are set aside
//    before the model is called, so many calls at once cannot run past a limit,
//  - part of the whole-event allowance is kept back until judging starts,
//  - one visitor can use only a slice of a day. The origin list alone does not stop scripts,
//    because a script can send any Origin header it likes,
//  - a cap on the size of one request,
//  - a kill switch (environment variable DISABLED=1),
//  - it never logs or stores what visitors write or what the model answers.
// The AWS SDK is built into Lambda's Node runtime. It is loaded on first use so the
// translation helpers below can be unit-tested on a laptop without installing it.
let sdkPromise = null;
function sdk() {
  sdkPromise ??= (async () => {
    const bedrockModule = await import("@aws-sdk/client-bedrock-runtime");
    const dynamoModule = await import("@aws-sdk/client-dynamodb");
    return {
      ConverseStreamCommand: bedrockModule.ConverseStreamCommand,
      UpdateItemCommand: dynamoModule.UpdateItemCommand,
      bedrock: new bedrockModule.BedrockRuntimeClient({}),
      dynamo: new dynamoModule.DynamoDBClient({}),
    };
  })();
  return sdkPromise;
}

const MODEL_ID = process.env.MODEL_ID;
const TABLE = process.env.TABLE;
const ALLOWED = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
const MAX_OUT = Number(process.env.MAX_OUTPUT_TOKENS || 1500);
const HOURLY_REQUESTS_PER_VISITOR = Number(process.env.HOURLY_REQUESTS_PER_VISITOR || 200);
const DAILY_REQUESTS = Number(process.env.DAILY_REQUESTS || 3000);
const DAILY_TOKENS = Number(process.env.DAILY_TOKENS || 1500000);
const TOTAL_TOKENS = Number(process.env.TOTAL_TOKENS || 6000000);
const VISITOR_DAILY_TOKENS = Number(process.env.VISITOR_DAILY_TOKENS || 500000);
const JUDGING_RESERVE_TOKENS = Number(process.env.JUDGING_RESERVE_TOKENS || 4000000);
const JUDGING_STARTS = process.env.JUDGING_STARTS || "2027-01-11T16:00:00Z";
const MAX_BODY_CHARS = Number(process.env.MAX_BODY_CHARS || 160000);
const DISABLED = process.env.DISABLED === "1";

/** Add to a counter and return its new value. Counters expire on their own. */
async function bump(key, amount, ttlSeconds) {
  const { dynamo, UpdateItemCommand } = await sdk();
  const out = await dynamo.send(new UpdateItemCommand({
    TableName: TABLE,
    Key: { pk: { S: key } },
    UpdateExpression: "ADD n :a SET expires = if_not_exists(expires, :e)",
    ExpressionAttributeValues: {
      ":a": { N: String(amount) },
      ":e": { N: String(Math.floor(Date.now() / 1000) + ttlSeconds) },
    },
    ReturnValues: "UPDATED_NEW",
  }));
  return Number(out.Attributes.n.N);
}

const LIMITS = {
  hourlyRequests: HOURLY_REQUESTS_PER_VISITOR,
  dailyRequests: DAILY_REQUESTS,
  visitorDailyTokens: VISITOR_DAILY_TOKENS,
  dailyTokens: DAILY_TOKENS,
  totalTokens: TOTAL_TOKENS,
  judgingReserve: JUDGING_RESERVE_TOKENS,
  judgingStarts: JUDGING_STARTS,
};

/** One home or office usually holds a whole IPv6 /64, so count that as one visitor. */
export function visitorKey(ip) {
  const text = String(ip || "unknown");
  if (!text.includes(":")) {
    return text;
  }
  const [head, tail] = text.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = text.includes("::") ? Array(Math.max(0, 8 - left.length - right.length)).fill("0") : [];
  return [...left, ...zeros, ...right].slice(0, 4).map((part) => (parseInt(part, 16) || 0).toString(16)).join(":") + "::/64";
}

/** A high guess at what a call will use. Real use replaces it when the call ends. */
export function estimateTokens(bodyChars, maxOut) {
  return Math.ceil(bodyChars / 3) + maxOut;
}

/**
 * Set tokens aside for one call, or refuse it.
 *
 * :param add: Adds to a counter and returns its new value: add(key, amount, ttlSeconds).
 * :return: {ok: true, settle} or {ok: false, reason: "visitor"|"site"}. Call settle(used)
 *   once with the real token count, or 0 when the model never ran.
 */
export async function reserveTokens(limits, add, { ip, estimate, now = new Date() }) {
  const day = now.toISOString().slice(0, 10);
  const hour = now.toISOString().slice(0, 13);
  const visitor = visitorKey(ip);
  const DAY_TTL = 172800;
  const TOTAL_TTL = 60 * 24 * 3600;
  if (await add(`ip#${visitor}#${hour}`, 1, 7200) > limits.hourlyRequests) {
    return { ok: false, reason: "visitor" };
  }
  const counters = [
    [`ip#${visitor}#${day}#tok`, DAY_TTL],
    [`day#${day}#tok`, DAY_TTL],
    ["total#tok", TOTAL_TTL],
  ];
  const change = (amount) => Promise.all(counters.map(([key, ttl]) => add(key, amount, ttl)));
  const requests = await add(`day#${day}#req`, 1, DAY_TTL);
  const [mine, today, total] = await change(estimate);
  const open = now.getTime() >= Date.parse(limits.judgingStarts);
  const ceiling = open ? limits.totalTokens : limits.totalTokens - limits.judgingReserve;
  const siteFull = requests > limits.dailyRequests || today > limits.dailyTokens || total > ceiling;
  if (mine > limits.visitorDailyTokens || siteFull) {
    await change(-estimate);
    return { ok: false, reason: siteFull ? "site" : "visitor" };
  }
  return { ok: true, settle: (used) => change(used - estimate) };
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function reply(responseStream, status, headers, text) {
  const stream = awslambda.HttpResponseStream.from(responseStream, { statusCode: status, headers });
  stream.write(text);
  stream.end();
}

function plain(responseStream, origin, status, message) {
  reply(responseStream, status, { ...corsHeaders(origin), "Content-Type": "text/plain; charset=utf-8" }, message);
}

/** Text of an OpenAI message content, which is a string or a list of parts. */
function textOf(content) {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content.map((p) => (p && typeof p.text === "string" ? p.text : "")).join("");
  }
  return "";
}

function safeId(id) {
  return String(id || "call").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "call";
}

function parseArgs(text) {
  try {
    const value = JSON.parse(text || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

/** OpenAI-style messages into Bedrock Converse messages. */
export function toConverse(messages) {
  const system = [];
  const out = [];
  const push = (role, blocks) => {
    if (!blocks.length) {
      return;
    }
    const last = out[out.length - 1];
    if (last && last.role === role) {
      last.content.push(...blocks);
    } else {
      out.push({ role, content: blocks });
    }
  };
  for (const m of messages || []) {
    if (m.role === "system" || m.role === "developer") {
      const t = textOf(m.content);
      if (t) {
        system.push({ text: t });
      }
    } else if (m.role === "user") {
      push("user", [{ text: textOf(m.content) || "(empty)" }]);
    } else if (m.role === "assistant") {
      const blocks = [];
      const t = textOf(m.content);
      if (t) {
        blocks.push({ text: t });
      }
      for (const call of m.tool_calls || []) {
        blocks.push({ toolUse: { toolUseId: safeId(call.id), name: call.function.name, input: parseArgs(call.function.arguments) } });
      }
      push("assistant", blocks.length ? blocks : [{ text: "(no reply)" }]);
    } else if (m.role === "tool") {
      push("user", [{ toolResult: { toolUseId: safeId(m.tool_call_id), content: [{ text: textOf(m.content) || "(empty)" }] } }]);
    }
  }
  if (!out.length || out[0].role !== "user") {
    out.unshift({ role: "user", content: [{ text: "Hello" }] });
  }
  return { system, messages: out };
}

/** OpenAI tool list into a Bedrock toolConfig, or undefined when there are no tools. */
export function toToolConfig(tools) {
  if (!Array.isArray(tools) || !tools.length) {
    return undefined;
  }
  return {
    tools: tools.map((t) => ({
      toolSpec: {
        name: t.function.name,
        description: t.function.description || t.function.name,
        inputSchema: { json: t.function.parameters || { type: "object", properties: {} } },
      },
    })),
  };
}

const FINISH = { end_turn: "stop", tool_use: "tool_calls", max_tokens: "length", stop_sequence: "stop" };

// awslambda exists only inside Lambda. Tests import this file for toConverse().
const streamify = globalThis.awslambda?.streamifyResponse ?? ((fn) => fn);

export const handler = streamify(async (event, responseStream) => {
  const method = event.requestContext?.http?.method;
  const origin = event.headers?.origin || "";
  if (!ALLOWED.includes(origin)) {
    reply(responseStream, 403, { "Content-Type": "text/plain" }, "This site is not allowed to use the free AI service. Add your own key in AI model settings.");
    return;
  }
  if (method === "OPTIONS") {
    reply(responseStream, 204, corsHeaders(origin), "");
    return;
  }
  if (method !== "POST" || !String(event.rawPath || "").endsWith("/chat/completions")) {
    plain(responseStream, origin, 404, "Not found.");
    return;
  }
  if (DISABLED) {
    plain(responseStream, origin, 503, "The free AI service is switched off right now. Add your own key in AI model settings to keep chatting.");
    return;
  }

  let body;
  let size = 0;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : event.body || "";
    size = raw.length;
    body = size > MAX_BODY_CHARS ? null : JSON.parse(raw);
  } catch {
    plain(responseStream, origin, 400, "The request was not valid.");
    return;
  }
  if (size > MAX_BODY_CHARS) {
    plain(responseStream, origin, 413, "This chat is too long for the free AI service. Start a new chat, or add your own key in AI model settings.");
    return;
  }

  // Limits first, so nothing is sent to Bedrock once a cap is reached.
  const maxOut = Math.max(1, Math.min(Number(body?.max_tokens) || MAX_OUT, MAX_OUT));
  let budget;
  try {
    budget = await reserveTokens(LIMITS, bump, { ip: event.requestContext?.http?.sourceIp, estimate: estimateTokens(size, maxOut) });
  } catch {
    plain(responseStream, origin, 503, "The free AI service could not check its limits, so it stopped to be safe. Add your own key in AI model settings.");
    return;
  }
  if (!budget.ok) {
    plain(responseStream, origin, 429, budget.reason === "visitor"
      ? "You have used your share of the free AI allowance for now. You can still build an offline plan on Front Door, or add your own key in AI model settings."
      : "The free AI allowance for this demo is used up for now. You can still build an offline plan on Front Door, or add your own key in AI model settings.");
    return;
  }
  // A failure to correct the count must never break the visitor's reply.
  const settle = (used) => budget.settle(used).catch(() => {});

  let response;
  try {
    const { system, messages } = toConverse(body.messages);
    const { bedrock, ConverseStreamCommand } = await sdk();
    response = await bedrock.send(new ConverseStreamCommand({
      modelId: MODEL_ID,
      system: system.length ? system : undefined,
      messages,
      toolConfig: toToolConfig(body.tools),
      inferenceConfig: { maxTokens: maxOut, temperature: 0.3 },
    }));
  } catch (error) {
    await settle(0);
    const busy = error?.name === "ThrottlingException";
    plain(responseStream, origin, busy ? 429 : 502, busy
      ? "The free AI service is busy. Please try again in a moment."
      : "The free AI service had a problem. Please try again, or add your own key in AI model settings.");
    return;
  }

  const stream = awslambda.HttpResponseStream.from(responseStream, {
    statusCode: 200,
    headers: { ...corsHeaders(origin), "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Nsdeploy-LLM-Route": "real" },
  });
  const id = `chatcmpl-${Date.now().toString(36)}`;
  const send = (delta, finish = null, extra = {}) => stream.write(`data: ${JSON.stringify({
    id, object: "chat.completion.chunk", model: MODEL_ID,
    choices: [{ index: 0, delta, finish_reason: finish }], ...extra,
  })}\n\n`);

  const toolSlots = new Map();
  let usage = null;
  let finish = "stop";
  try {
    send({ role: "assistant", content: "" });
    for await (const event of response.stream) {
      if (event.contentBlockStart?.start?.toolUse) {
        const slot = toolSlots.size;
        toolSlots.set(event.contentBlockStart.contentBlockIndex, slot);
        const t = event.contentBlockStart.start.toolUse;
        send({ tool_calls: [{ index: slot, id: t.toolUseId, type: "function", function: { name: t.name, arguments: "" } }] });
      } else if (event.contentBlockDelta) {
        const d = event.contentBlockDelta.delta || {};
        if (typeof d.text === "string" && d.text) {
          send({ content: d.text });
        } else if (d.toolUse && typeof d.toolUse.input === "string") {
          send({ tool_calls: [{ index: toolSlots.get(event.contentBlockDelta.contentBlockIndex) ?? 0, function: { arguments: d.toolUse.input } }] });
        }
      } else if (event.messageStop) {
        finish = FINISH[event.messageStop.stopReason] || "stop";
      } else if (event.metadata?.usage) {
        usage = event.metadata.usage;
      }
    }
    send({}, finish, usage ? { usage: { prompt_tokens: usage.inputTokens, completion_tokens: usage.outputTokens, total_tokens: usage.totalTokens } } : {});
    stream.write("data: [DONE]\n\n");
  } catch {
    stream.write(`data: ${JSON.stringify({ error: { message: "The free AI service stopped part-way. Please try again." } })}\n\n`);
  }
  // Without a usage report, the amount set aside stays counted.
  if (usage?.totalTokens) {
    await settle(usage.totalTokens);
  }
  stream.end();
});
