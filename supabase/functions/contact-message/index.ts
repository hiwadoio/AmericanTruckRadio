const allowedOrigin = "https://hiwadoio.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });

const recentByIp = new Map<string, number[]>();

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
  if (origin !== allowedOrigin) return json({ success: false, error: "Origin not allowed" }, 403);

  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
  const chatId = Deno.env.get("TELEGRAM_CHAT_ID");
  if (!botToken || !chatId) {
    return json({ success: false, error: "Telegram delivery is not configured yet" }, 503);
  }

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 12000) return json({ success: false, error: "Message is too large" }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ success: false, error: "Invalid request" }, 400);
  }

  // Quietly accept honeypot submissions without forwarding them.
  if (typeof body.website === "string" && body.website.trim()) return json({ success: true });

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!name || name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      !subject || subject.length > 120 || !message || message.length > 3000) {
    return json({ success: false, error: "Please check the form fields" }, 400);
  }

  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const recent = (recentByIp.get(forwarded) || []).filter((stamp) => now - stamp < 10 * 60 * 1000);
  if (recent.length >= 5) return json({ success: false, error: "Too many messages. Please try again later." }, 429);
  recent.push(now);
  recentByIp.set(forwarded, recent);

  const textBody = [
    "📨 New message — American Truck Radio",
    "",
    `Name: ${name}`,
    `Email: ${email}`,
    `Subject: ${subject}`,
    "",
    "Message:",
    message,
  ].join("\n");

  try {
    const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: textBody,
        disable_web_page_preview: true,
      }),
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok !== true) {
      console.error("Telegram API error", response.status, result);
      return json({ success: false, error: "Telegram delivery failed" }, 502);
    }
    return json({ success: true });
  } catch (error) {
    console.error("Telegram request failed", error);
    return json({ success: false, error: "Telegram delivery failed" }, 502);
  }
});