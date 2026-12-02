import assert from "node:assert/strict";
import test from "node:test";
import contactWorker from "./contact-worker.mjs";

const origin = "https://uendelhenrique.github.io";
const env = {
  TELEGRAM_BOT_TOKEN: "test-token",
  TELEGRAM_CHAT_ID: "test-chat",
  CONTACT_LIMITER: { limit: async () => ({ success: true }) },
};

function makeRequest(body, options = {}) {
  return new Request("https://worker.example/contact", {
    method: options.method || "POST",
    headers: {
      Origin: options.origin || origin,
      "Content-Type": options.contentType || "application/json",
      "CF-Connecting-IP": "192.0.2.1",
    },
    body: options.method === "OPTIONS" ? undefined : JSON.stringify(body),
  });
}

test("validates consent and forwards only name and phone", async () => {
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  globalThis.fetch = async (url, options) => {
    sentMessages.push({ url: String(url), body: JSON.parse(options.body) });
    return Response.json({ ok: true });
  };

  try {
    const invalidOrigin = await contactWorker.fetch(
      makeRequest({ name: "Ana Silva", phone: "11999999999", consent: true, website: "" }, { origin: "https://example.com" }),
      env,
    );
    assert.equal(invalidOrigin.status, 403);

    const invalidConsent = await contactWorker.fetch(
      makeRequest({ name: "Ana Silva", phone: "11999999999", consent: false, website: "" }),
      env,
    );
    assert.equal(invalidConsent.status, 400);
    assert.equal(sentMessages.length, 0);

    const validResponse = await contactWorker.fetch(
      makeRequest({ name: "  Ana   Silva ", phone: "(11) 99999-9999", consent: true, website: "" }),
      env,
    );
    assert.equal(validResponse.status, 200);
    assert.equal(sentMessages.length, 1);
    assert.equal(sentMessages[0].body.chat_id, "test-chat");
    assert.equal(sentMessages[0].body.text, "Novo pedido de contato — YesCred\nNome: Ana Silva\nTelefone: 11999999999");
    assert.deepEqual(Object.keys(sentMessages[0].body).sort(), ["chat_id", "text"]);
    assert.equal(sentMessages[0].body.text.includes("CPF"), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects invalid phones and unavailable configuration without sending", async () => {
  let sendCount = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    sendCount += 1;
    return Response.json({ ok: true });
  };

  try {
    const invalidPhone = await contactWorker.fetch(
      makeRequest({ name: "Ana Silva", phone: "123", consent: true, website: "" }),
      env,
    );
    assert.equal(invalidPhone.status, 400);

    const invalidBody = await contactWorker.fetch(makeRequest(null), env);
    assert.equal(invalidBody.status, 400);

    const unavailable = await contactWorker.fetch(
      makeRequest({ name: "Ana Silva", phone: "11999999999", consent: true, website: "" }),
      { TELEGRAM_BOT_TOKEN: "test-token", TELEGRAM_CHAT_ID: "test-chat" },
    );
    assert.equal(unavailable.status, 503);
    assert.equal(sendCount, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("enforces the configured per-IP limit", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Telegram must not be called for a rate-limited request");
  };
  const limitedEnv = {
    ...env,
    CONTACT_LIMITER: { limit: async () => ({ success: false }) },
  };
  try {
    const response = await contactWorker.fetch(
      makeRequest({ name: "Ana Silva", phone: "11999999999", consent: true, website: "" }),
      limitedEnv,
    );
    assert.equal(response.status, 429);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
