import { GoogleGenAI } from "npm:@google/genai@1.30.0";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    // The browser must send the signed-in owner's real Supabase access token.
    const authorization = req.headers.get("Authorization") || "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) return json({ error: "يجب تسجيل الدخول أولاً." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseKey =
      Deno.env.get("SUPABASE_ANON_KEY") ||
      Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    if (!supabaseUrl || !supabaseKey) {
      throw new Error("Supabase URL or publishable/anon key is missing in function secrets");
    }

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.auth.getUser(match[1]);
    if (error || !data.user) {
      return json({ error: "جلسة الدخول غير صالحة. سجل الدخول مجدداً." }, 401);
    }

    // Add OWNER_EMAIL to the Edge Function secrets using the exact owner login email.
    const ownerEmail = (Deno.env.get("OWNER_EMAIL") || "").trim().toLowerCase();
    if (!ownerEmail) throw new Error("OWNER_EMAIL is missing in Supabase Edge Function secrets");

    const signedInEmail = (data.user.email || "").trim().toLowerCase();
    if (signedInEmail !== ownerEmail) {
      return json({ error: "هذا التطبيق مخصص لحساب المالك فقط." }, 403);
    }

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
        expireTime: new Date(now + 30 * 60 * 1000).toISOString(),
        newSessionExpireTime: new Date(now + 5 * 60 * 1000).toISOString(),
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