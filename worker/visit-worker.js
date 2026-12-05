// Relais Cloudflare Worker : visites du site -> second webhook Discord.
// L'URL du webhook n'est jamais dans le site : elle est stockée dans le secret
// DISCORD_WEBHOOK de CE Worker (Settings -> Variables and Secrets).
//
// Aucune donnée personnelle n'est envoyée ni stockée : pas d'adresse IP, pas de cookie.
// On transmet seulement la page, la provenance, le pays / la ville approximative,
// l'opérateur réseau (fournis par Cloudflare) et le type d'appareil.

const ALLOWED_ORIGINS = [
  "https://martinlacroix.be",
  "https://www.martinlacroix.be",
];

// Robots, aperçus de liens et outils automatiques : on les ignore
const BOT_UA = /bot|crawl|spider|slurp|headless|preview|lighthouse|pingdom|uptime|facebookexternalhit|embedly|whatsapp|telegram|discord|skype|slack|python|curl|wget|httpclient|java\//i;

// Hébergeurs / clouds : les visites qui en viennent sont presque toujours des robots.
// (Les réseaux d'entreprise type Zscaler ne sont volontairement PAS dans la liste.)
const DATACENTER_ORG = /amazon|aws|google|microsoft|azure|digitalocean|ovh|hetzner|linode|akamai|vultr|choopa|oracle|alibaba|tencent|huawei cloud|contabo|scaleway|online s\.a\.s|leaseweb|m247|datacamp|cdn77|ionos|hostinger|godaddy|colocrossing|hostwinds|psychz|quadranet|servers\.com|hivelocity|cogent|zenlayer|g-core|gcore|fastly|cloudflare|packethub|tzulo|censys|shodan|internet measurement|stark industries|aeza|pfcloud/i;

const SOURCES = [
  [/linkedin\./i, "LinkedIn"],
  [/google\./i, "Google"],
  [/bing\./i, "Bing"],
  [/duckduckgo\./i, "DuckDuckGo"],
  [/github\./i, "GitHub"],
  [/mail\.|outlook\.|gmail/i, "un e-mail"],
];

function flag(cc) {
  return /^[A-Z]{2}$/.test(cc || "")
    ? String.fromCodePoint(...[...cc].map(c => 0x1f1e6 + c.charCodeAt(0) - 65))
    : "🌍";
}

function countryName(cc) {
  try { return new Intl.DisplayNames(["fr"], { type: "region" }).of(cc); } catch { return cc; }
}

function clean(v, max) {
  return String(v || "").replace(/[`*_~|<>@]/g, "").slice(0, max);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method !== "POST" || !ALLOWED_ORIGINS.includes(origin)) return new Response(null, { status: 204 });
    if (!env.DISCORD_WEBHOOK) return new Response(null, { status: 204 });

    const ua = request.headers.get("User-Agent") || "";
    if (!ua || BOT_UA.test(ua)) return new Response(null, { status: 204 });

    let data = {};
    try { data = JSON.parse(await request.text()); } catch { return new Response(null, { status: 204 }); }

    const page = clean(data.page, 80) || "/";
    const from = data.from === "cv" ? "FR" : data.from === "cv-en" ? "EN" : "";
    let ref = "";
    try { ref = data.ref ? new URL(data.ref).hostname : ""; } catch {}
    const source = ref && !/martinlacroix\.be$/i.test(ref)
      ? (SOURCES.find(([re]) => re.test(ref)) || [, ref])[1]
      : "";

    const cf = request.cf || {};
    const org = String(cf.asOrganization || "");
    if (DATACENTER_ORG.test(org)) return new Response(null, { status: 204 });
    const cc = cf.country || "";
    const place = [countryName(cc), cf.city].filter(Boolean).join(", ") || "Lieu inconnu";
    const device = /Mobi|Android|iPhone|iPad/i.test(ua) ? "📱 Mobile" : "💻 Ordinateur";

    const title = from
      ? `📄 **Clic depuis ton CV (${from})** · \`${page}\``
      : `👀 **Visite** · \`${page}\`${source ? ` · via ${clean(source, 40)}` : ""}`;

    await fetch(env.DISCORD_WEBHOOK, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "Visites (site)",
        content: `${title}\n${flag(cc)} ${place} · ${device}${org ? ` · ${clean(org, 60)}` : ""}`,
        allowed_mentions: { parse: [] },
      }),
    });

    return new Response(null, { status: 204 });
  },
};
