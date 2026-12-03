// Relais Cloudflare Worker : formulaire de contact -> webhook Discord.
// L'URL du webhook n'est jamais dans le site : elle est stockée dans le secret
// DISCORD_WEBHOOK du Worker (Settings -> Variables and Secrets).

const ALLOWED_ORIGINS = [
  "https://martinlacroix.be",
  "https://www.martinlacroix.be",
  "http://localhost:8000",
];
const MAX_FILE = 10 * 1024 * 1024; // 10 Mo (limite Discord)
const MAX_MSG = 1000;
const MAX_NAME = 32;

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function reply(status, text, origin) {
  return new Response(JSON.stringify({ ok: status < 400, message: text }), {
    status,
    headers: { "Content-Type": "application/json", ...cors(origin) },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") return new Response(null, { headers: cors(origin) });
    if (request.method !== "POST") return reply(405, "Méthode non autorisée", origin);
    if (!ALLOWED_ORIGINS.includes(origin)) return reply(403, "Origine non autorisée", origin);
    if (!env.DISCORD_WEBHOOK) return reply(500, "Webhook non configuré", origin);

    let form;
    try {
      form = await request.formData();
    } catch {
      return reply(400, "Formulaire invalide", origin);
    }

    // Champ piège anti-robots : invisible pour les humains
    if (form.get("website")) return reply(200, "Envoyé", origin);

    const name = String(form.get("name") || "").trim().slice(0, MAX_NAME) || "Anonyme";
    const message = String(form.get("message") || "").trim().slice(0, MAX_MSG);
    const file = form.get("file");
    const hasFile = file && typeof file === "object" && file.size > 0;

    if (!message && !hasFile) return reply(400, "Message ou image requis", origin);
    if (hasFile) {
      if (file.size > MAX_FILE) return reply(413, "Image trop lourde (max 10 Mo)", origin);
      if (!String(file.type).startsWith("image/")) return reply(415, "Seules les images sont acceptées", origin);
    }

    const out = new FormData();
    out.append("payload_json", JSON.stringify({
      username: `${name} (site CV)`,
      content: message,
      allowed_mentions: { parse: [] }, // pas de @everyone / @here
    }));
    if (hasFile) out.append("files[0]", file, file.name || "image");

    const res = await fetch(env.DISCORD_WEBHOOK, { method: "POST", body: out });
    return res.ok ? reply(200, "Envoyé", origin) : reply(502, `Erreur Discord (${res.status})`, origin);
  },
};
