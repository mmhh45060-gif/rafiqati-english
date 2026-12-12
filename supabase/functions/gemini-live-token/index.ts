import { GoogleGenAI } from "npm:@google/genai@1.30.0";

const ALLOWED_ORIGIN = "https://mmhh45060-gif.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") || "";
  if (origin !== ALLOWED_ORIGIN) return json({ error: "هذا التطبيق متاح من الموقع الرسمي فقط." }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    // Public app mode: no email/password login. The browser receives a short-lived,
    // single-use Gemini token. Keep the Gemini API key only in Supabase secrets.
    const geminiKey =
      Deno.env.get("gemini_api_key") ||
      Deno.env.get("GEMINI_API_KEY");
    if (!geminiKey) throw new Error("Gemini API key is missing in Supabase");

    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { apiVersion: "v1alpha" },
    });
    const now = Date.now();
    const token = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime: new Date(now + 10 * 60 * 1000).toISOString(),
        newSessionExpireTime: new Date(now + 3 * 60 * 1000).toISOString(),
      },
    });
    if (!token.name) throw new Error("Gemini did not return a token");

    return json({ token: token.name, model: "gemini-3.8-live" });
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});
