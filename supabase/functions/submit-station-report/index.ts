// Supabase Edge Function: submit-station-report
// Deploy with: supabase functions deploy submit-station-report
// Required secret: GITHUB_TOKEN (fine-grained token with Issues: Read and write)
const corsHeaders = {
  "Access-Control-Allow-Origin": "https://hiwadoio.github.io",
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  const origin = req.headers.get("origin");
  if (origin !== "https://hiwadoio.github.io") {
    return json(403, { error: "Origin not allowed" });
  }

  try {
    const body = await req.json();
    // Honeypot: silently accept bot submissions without creating an issue.
    if (clean(body.website, 200)) return json(200, { ok: true });

    const type = clean(body.type, 20);
    const stationName = clean(body.stationName, 100);
    const stationUrl = clean(body.stationUrl, 500);
    const country = clean(body.country, 60);
    const genre = clean(body.genre, 80);
    const bitrate = clean(body.bitrate, 20);
    const details = clean(body.details, 1200);

    if (!["request", "broken"].includes(type)) {
      return json(400, { error: "Invalid request type" });
    }
    if (stationName.length < 2 || !stationUrl) {
      return json(400, { error: "Station name and URL are required" });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(stationUrl);
    } catch {
      return json(400, { error: "Invalid station URL" });
    }
    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      return json(400, { error: "Only HTTP and HTTPS URLs are accepted" });
    }

    const token = Deno.env.get("GITHUB_TOKEN");
    if (!token) return json(503, { error: "Submission service is not configured" });

    const isBroken = type === "broken";
    const title = (isBroken ? "Broken station: " : "Station request: ") + stationName;
    const lines = [
      isBroken ? "## Broken station report" : "## Station request",
      "",
      `- **Station:** ${stationName}`,
      `- **Website / stream URL:** ${stationUrl}`,
      country ? `- **Country:** ${country}` : "",
      genre ? `- **Genre:** ${genre}` : "",
      bitrate && !isBroken ? `- **Bitrate:** ${bitrate}` : "",
      "",
      isBroken ? "**What happens when you try to listen?**" : "**Additional information**",
      details || (isBroken ? "No additional details provided." : "No additional details provided."),
      "",
      "---",
      "_Submitted anonymously through the American Truck Radio website._",
    ].filter(Boolean);

    const gh = await fetch("https://api.github.com/repos/hiwadoio/AmericanTruckRadio/issues", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
        "User-Agent": "AmericanTruckRadio-Feedback",
      },
      body: JSON.stringify({ title, body: lines.join("\n") }),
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
