import { createChallenge, verifySolution } from "npm:altcha-lib@2.9.0";
import { deriveKey } from "npm:altcha-lib@2.9.0/algorithms/web/pbkdf2";
// Supabase Edge Function: submit-station-report
// Required secrets: GITHUB_TOKEN, ALTCHA_SECRET, RATE_LIMIT_PEPPER.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are supplied by Supabase.
const ORIGIN = "https://hiwadoio.github.io";
const OWNER = "hiwadoio";
const REPO = "AmericanTruckRadio";
const corsHeaders = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (status: number, payload: Record<string, unknown>) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
};
function validPublicHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
        host === "0.0.0.0" || host === "::1" || /^127\./.test(host) || /^10\./.test(host) ||
        /^192\.168\./.test(host) || /^169\.254\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) return null;
    return url;
  } catch { return null; }
}
async function verifyHCaptcha(token: string, secret: string, ip: string) {
  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set("remoteip", ip);
  const response = await fetch("https://api.hcaptcha.com/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
  });
  if (!response.ok) return false;
  const result = await response.json();
  return result.success === true;
}
async function verifyAltcha(payload: string, secret: string) {
  try {
    if (!payload || payload.length > 8000) return { verified: false, signature: "" };
    const binary = atob(payload);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const decoded = JSON.parse(new TextDecoder().decode(bytes));
    if (!decoded?.challenge || !decoded?.solution || typeof decoded.challenge.signature !== "string") {
      return { verified: false, signature: "" };
    }
    const result = await verifySolution({
      challenge: decoded.challenge,
      solution: decoded.solution,
      deriveKey,
      hmacSignatureSecret: secret,
    });
    return { verified: result.verified === true, signature: decoded.challenge.signature };
  } catch {
    return { verified: false, signature: "" };
  }
}
async function githubRequest(path: string, token: string, init: RequestInit = {}) {
  return await fetch("https://api.github.com" + path, {
    ...init,
    headers: {
      "Authorization": `Bearer ${token}`,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      "User-Agent": "AmericanTruckRadio-Feedback",
      ...(init.headers || {}),
    },
  });
}
async function ensureLabel(name: string, color: string, description: string, token: string) {
  const path = `/repos/${OWNER}/${REPO}/labels/${encodeURIComponent(name)}`;
  const existing = await githubRequest(path, token);
  if (existing.ok) return true;
  if (existing.status !== 404) {
    console.error("GitHub label lookup failed", existing.status);
    return false;
  }
  const created = await githubRequest(`/repos/${OWNER}/${REPO}/labels`, token, {
    method: "POST",
    body: JSON.stringify({ name, color, description }),
  });
  return created.ok || created.status === 422;
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const origin = req.headers.get("origin");
  if (origin && origin !== ORIGIN) return json(403, { error: "Origin not allowed" });
  const url = new URL(req.url);
  if (url.searchParams.get("action") === "challenge") {
    if (req.method !== "GET") return json(405, { error: "Method not allowed" });
    const secret = Deno.env.get("ALTCHA_SECRET");
    if (!secret) return json(503, { error: "ALTCHA is not configured" });
    try {
      const random = crypto.getRandomValues(new Uint32Array(1))[0];
      const challenge = await createChallenge({
        algorithm: "PBKDF2/SHA-256",
        cost: 5000,
        counter: 5000 + (random % 5000),
        deriveKey,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        hmacSignatureSecret: secret,
      });
      return new Response(JSON.stringify(challenge), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      });
    } catch (error) {
      console.error("ALTCHA challenge generation failed", error);
      return json(503, { error: "Could not create verification challenge" });
    }
  }
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  if (origin !== ORIGIN) return json(403, { error: "Origin not allowed" });
  try {
    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > 12_000) return json(413, { error: "Submission is too large" });
    const body = await req.json();
    if (clean(body.website, 200)) return json(200, { ok: true });
    const type = clean(body.type, 20);
    const stationName = clean(body.stationName, 100);
    const stationUrl = clean(body.stationUrl, 500);
    const country = clean(body.country, 60);
    const genre = clean(body.genre, 80);
    const bitrate = clean(body.bitrate, 20);
    const details = clean(body.details, 1200);
    const altchaPayload = clean(body.altcha, 8000);
    if (!["request", "broken"].includes(type)) return json(400, { error: "Invalid request type" });
    if (stationName.length < 2 || !stationUrl) return json(400, { error: "Station name and URL are required" });
    const parsedUrl = validPublicHttpUrl(stationUrl);
    if (!parsedUrl) return json(400, { error: "Enter a valid public HTTP or HTTPS station URL" });

    const githubToken = Deno.env.get("GITHUB_TOKEN");
    const altchaSecret = Deno.env.get("ALTCHA_SECRET");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const pepper = Deno.env.get("RATE_LIMIT_PEPPER");
    if (!githubToken || !altchaSecret || !supabaseUrl || !serviceKey || !pepper) {
      console.error("Missing required server secrets");
      return json(503, { error: "Submission service is not fully configured" });
    }
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
    const captcha = await verifyAltcha(altchaPayload, altchaSecret);
    if (!captcha.verified) {
      return json(400, { error: "ALTCHA verification failed. Please try again." });
    }
    const consumeResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/atr_consume_altcha_challenge`, {
      method: "POST",
      headers: { "apikey": serviceKey, "Authorization": `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_signature: captcha.signature }),
    });
    if (!consumeResponse.ok) {
      console.error("ALTCHA replay protection failed", consumeResponse.status, await consumeResponse.text());
      return json(503, { error: "Verification protection is temporarily unavailable" });
    }
    if (await consumeResponse.json() !== true) {
      return json(400, { error: "This verification has already been used. Please try again." });
    }

    const fingerprint = await sha256((ip || "unknown") + ":" + pepper);
    const stationKey = await sha256(type + ":" + parsedUrl.toString().toLowerCase() + ":" + stationName.toLowerCase());
    const rateResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/atr_check_station_submission`, {
      method: "POST",
      headers: { "apikey": serviceKey, "Authorization": `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_fingerprint: fingerprint, p_station_key: stationKey }),
    });
    if (!rateResponse.ok) {
      console.error("Rate-limit RPC failed", rateResponse.status, await rateResponse.text());
      return json(503, { error: "Submission protection is temporarily unavailable" });
    }
    const rate = await rateResponse.json();
    if (rate === "rate_limited") return json(429, { error: "Too many submissions. Please try again later." });
    if (rate === "duplicate") return json(409, { error: "A similar report was already submitted recently." });
    if (rate !== "allowed") return json(503, { error: "Submission protection rejected the request" });

    const isBroken = type === "broken";
    const labels = isBroken
      ? ["broken-station", "community-submission"]
      : ["station-request", "community-submission"];
    const specs: [string, string, string][] = [
      [labels[0], isBroken ? "d73a4a" : "1d76db", isBroken ? "Reports about stations that may not work." : "Suggestions for new radio stations."],
      [labels[1], "e4e669", "Submitted through the public website form."],
    ];
    for (const [name, color, description] of specs) {
      if (!(await ensureLabel(name, color, description, githubToken))) {
        return json(502, { error: "Could not prepare GitHub issue labels" });
      }
    }
    const title = (isBroken ? "Broken station: " : "Station request: ") + stationName;
    const lines = [
      isBroken ? "## Broken station report" : "## Station request", "",
      `- **Station:** ${stationName}`,
      `- **Website / stream URL:** ${parsedUrl.toString()}`,
      country ? `- **Country:** ${country}` : "",
      genre ? `- **Genre:** ${genre}` : "",
      bitrate && !isBroken ? `- **Bitrate:** ${bitrate}` : "", "",
      isBroken ? "**What happens when you try to listen?**" : "**Additional information**",
      details || "No additional details provided.", "",
      "---", "_Submitted anonymously through the American Truck Radio website._",
    ].filter(Boolean);
    const gh = await githubRequest(`/repos/${OWNER}/${REPO}/issues`, githubToken, {
      method: "POST",
      body: JSON.stringify({ title, body: lines.join("\n"), labels }),
    });
    const result = await gh.json().catch(() => ({}));
    if (!gh.ok) {
      console.error("GitHub issue creation failed", gh.status, result?.message);
      return json(502, { error: "GitHub could not create the issue" });
    }
    return json(200, { ok: true, issueUrl: result.html_url });
  } catch (error) {
    console.error("Submission error", error);
    return json(400, { error: "Invalid submission" });
  }
});
