const ALLOWED_ORIGIN = "https://uendelhenrique.github.io";
const MAX_BODY_BYTES = 2048;

function jsonResponse(body, status, origin) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });

  if (origin === ALLOWED_ORIGIN) {
    headers.set("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Vary", "Origin");
  }

  return new Response(JSON.stringify(body), { status, headers });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (origin !== ALLOWED_ORIGIN) {
      return new Response("Forbidden", { status: 403 });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          Vary: "Origin",
        },
      });
    }

    if (request.method !== "POST") {
      return jsonResponse({ message: "Método não permitido." }, 405, origin);
    }

    if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
      return jsonResponse({ message: "Formato de solicitação inválido." }, 415, origin);
    }

    let rawBody;
    try {
      rawBody = await request.text();
    } catch {
      return jsonResponse({ message: "Não foi possível ler a solicitação." }, 400, origin);
    }

    if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
      return jsonResponse({ message: "Solicitação muito grande." }, 413, origin);
    }

    let body;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ message: "Dados inválidos." }, 400, origin);
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      typeof body.name !== "string" ||
      body.name.trim().length < 2 ||
      body.name.trim().length > 100 ||
      typeof body.phone !== "string" ||
      typeof body.website !== "string" ||
      body.website.trim() !== "" ||
      body.consent !== true
    ) {
      return jsonResponse({ message: "Confira seus dados e autorize o contato." }, 400, origin);
    }

    const name = body.name.trim().replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ");
    const phone = body.phone.replace(/\D/g, "");
    if (phone.length < 10 || phone.length > 13) {
      return jsonResponse({ message: "Informe um telefone válido com DDD." }, 400, origin);
    }

    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID || !env.CONTACT_LIMITER) {
      return jsonResponse({ message: "Canal de contato temporariamente indisponível." }, 503, origin);
    }

    const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
    let limit;
    try {
      limit = await env.CONTACT_LIMITER.limit({ key: clientIp });
    } catch {
      return jsonResponse({ message: "Canal de contato temporariamente indisponível." }, 503, origin);
    }

    if (!limit.success) {
      return jsonResponse({ message: "Muitas tentativas. Tente novamente mais tarde." }, 429, origin);
    }

    let telegramResponse;
    try {
      const response = await fetch(
        `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: env.TELEGRAM_CHAT_ID,
            text: `Novo pedido de contato — YesCred\nNome: ${name}\nTelefone: ${phone}`,
          }),
        },
      );
      telegramResponse = await response.json();
      if (!response.ok || telegramResponse.ok !== true) {
        return jsonResponse({ message: "Não foi possível enviar sua solicitação." }, 502, origin);
      }
    } catch {
      return jsonResponse({ message: "Não foi possível enviar sua solicitação." }, 502, origin);
    }

    return jsonResponse({ message: "Solicitação enviada." }, 200, origin);
  },
};
