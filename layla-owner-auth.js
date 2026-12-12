/* Layla owner-only authentication add-on.
   Load Supabase JS v2 before this file, then include this file after the app's main script. */
(function () {
  "use strict";
  const OWNER_EMAIL = "mmhh45059@gmail.com";
  const SUPABASE_URL = "https://zavsejgppdokthxmrann.supabase.co";
  const SUPABASE_KEY = "sb_publishable_x46TKCfXqsgq0wqbeRkiKQ_Apwalx5Z";
  const TOKEN_URL = SUPABASE_URL + "/functions/v1/gemini-live-token";
  const status = (s) => {
    const el = document.getElementById("status");
    if (el) el.textContent = s;
  };

  if (!window.supabase || !window.supabase.createClient) {
    status("تعذر تحميل نظام تسجيل الدخول. تحقق من اتصال الإنترنت ثم أعد التحميل.");
    return;
  }
  const authClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  window.laylaAuth = authClient;

  const style = document.createElement("style");
  style.textContent = `
    #laylaAuthGate{position:fixed;inset:0;z-index:99999;background:rgba(12,10,20,.97);display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto}
    #laylaAuthCard{width:100%;max-width:420px;background:#211c30;border:1px solid #66517b;border-radius:22px;padding:22px;color:#fff;box-shadow:0 20px 70px #0009}
    #laylaAuthCard h2{margin:0 0 8px;font-size:22px}#laylaAuthCard p{color:#c9bfd1;font-size:13px;line-height:1.7}
    #laylaAuthCard input{display:block;width:100%;margin:10px 0;padding:13px;border-radius:12px;border:1px solid #594b6b;background:#12101b;color:#fff;font-size:16px}
    #laylaAuthCard button{width:100%;padding:13px;margin-top:9px;border:0;border-radius:12px;background:linear-gradient(135deg,#a66d9a,#735fc0);color:#fff;font-weight:700;font-size:14px}
    #laylaAuthCard button.alt{background:#342c43;border:1px solid #594b6b}#laylaAuthMsg{min-height:24px;color:#f1cce2;font-size:13px;margin-top:10px}
    #laylaOwnerTools{position:fixed;left:10px;top:10px;z-index:9998;display:none;gap:6px}
    #laylaOwnerTools button{border:1px solid #66517b;background:#282238;color:white;border-radius:10px;padding:8px 10px;font-size:12px}
  `;
  document.head.appendChild(style);

  const gate = document.createElement("div");
  gate.id = "laylaAuthGate";
  gate.innerHTML = `
    <div id="laylaAuthCard" dir="rtl">
      <h2>ليلى — دخول المالك</h2>
      <p>هذه النسخة مخصصة لصاحب الحساب المعتمد فقط.</p>
      <input id="laylaAuthEmail" type="email" autocomplete="username" placeholder="البريد الإلكتروني" value="${OWNER_EMAIL}">
      <input id="laylaAuthPassword" type="password" autocomplete="current-password" placeholder="كلمة المرور">
      <button id="laylaSignIn">تسجيل الدخول</button>
      <button id="laylaForgot" class="alt">نسيت كلمة المرور؟</button>
      <div id="laylaAuthMsg" role="status"></div>
    </div>`;
  document.body.appendChild(gate);

  const tools = document.createElement("div");
  tools.id = "laylaOwnerTools";
  tools.innerHTML = `<button id="laylaChangePassword">تغيير كلمة المرور مباشرة</button><button id="laylaSignOut">تسجيل الخروج</button>`;
  document.body.appendChild(tools);

  const msg = (s) => { document.getElementById("laylaAuthMsg").textContent = s; };
  const emailInput = document.getElementById("laylaAuthEmail");
  const passwordInput = document.getElementById("laylaAuthPassword");

  async function validateSession(session) {
    const email = session && session.user && (session.user.email || "").toLowerCase();
    if (!session || email !== OWNER_EMAIL) {
      if (session) await authClient.auth.signOut();
      gate.style.display = "flex";
      tools.style.display = "none";
      window.laylaOwnerAuthenticated = false;
      return false;
    }
    gate.style.display = "none";
    tools.style.display = "flex";
    window.laylaOwnerAuthenticated = true;
    return true;
  }

  document.getElementById("laylaSignIn").addEventListener("click", async () => {
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;
    if (email !== OWNER_EMAIL) return msg("هذا البريد غير مخوّل للدخول.");
    if (!password) return msg("أدخل كلمة المرور.");
    msg("جارٍ التحقق من بيانات الدخول...");
    const { data, error } = await authClient.auth.signInWithPassword({ email, password });
    if (error) return msg("تعذر تسجيل الدخول: " + error.message);
    if (!(await validateSession(data.session))) return msg("هذا الحساب غير مخوّل.");
    passwordInput.value = "";
    msg("");
    status("مرحباً بك. ليلى جاهزة لك.");
  });

  document.getElementById("laylaForgot").addEventListener("click", async () => {
    const email = emailInput.value.trim().toLowerCase();
    if (email !== OWNER_EMAIL) return msg("اكتب بريد المالك المعتمد أولاً.");
    msg("جارٍ إرسال رابط استعادة كلمة المرور...");
    const redirectTo = location.origin + location.pathname;
    const { error } = await authClient.auth.resetPasswordForEmail(email, { redirectTo });
    msg(error ? "تعذر إرسال الرابط: " + error.message : "إذا كان البريد مسجلاً، سيصلك رابط استعادة كلمة المرور.");
  });

  document.getElementById("laylaChangePassword").addEventListener("click", async () => {
    const { data: sessionData, error: sessionError } = await authClient.auth.getSession();
    const session = sessionData && sessionData.session;
    if (sessionError || !session || !session.access_token) {
      gate.style.display = "flex";
      tools.style.display = "none";
      window.laylaOwnerAuthenticated = false;
      applyOwnerLock(false);
      return alert("انتهت جلسة الدخول. سجّل الدخول بحساب المالك أولاً، ثم غيّر كلمة المرور مباشرة دون رمز بريد.");
    }
    const { data: userData, error: userError } = await authClient.auth.getUser(session.access_token);
    const verifiedEmail = userData && userData.user && (userData.user.email || "").toLowerCase();
    if (userError || verifiedEmail !== OWNER_EMAIL) {
      await authClient.auth.signOut();
      gate.style.display = "flex";
      tools.style.display = "none";
      window.laylaOwnerAuthenticated = false;
      applyOwnerLock(false);
      return alert("تعذر التحقق من حساب المالك. سجّل الدخول مجدداً.");
    }
    const next = prompt("أدخل كلمة المرور الجديدة مباشرة (8 أحرف على الأقل):");
    if (next === null) return;
    if (next.length < 8) return alert("كلمة المرور يجب ألا تقل عن 8 أحرف.");
    const { error } = await authClient.auth.updateUser({ password: next });
    alert(error ? "تعذر تغيير كلمة المرور: " + error.message : "تم تغيير كلمة المرور بنجاح دون إرسال رمز إلى البريد.");
  });

  document.getElementById("laylaSignOut").addEventListener("click", async () => {
    await authClient.auth.signOut();
    location.reload();
  });

  // Ensure the edge function receives the real Supabase access token, never the public key as bearer.
  const originalFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || "";
    if (url.startsWith(TOKEN_URL)) {
      const { data } = await authClient.auth.getSession();
      const session = data && data.session;
      if (!session || !window.laylaOwnerAuthenticated) {
        throw new Error("سجل الدخول بحساب المالك أولاً.");
      }
      const headers = new Headers((init && init.headers) || (input instanceof Request ? input.headers : undefined));
      headers.set("Authorization", "Bearer " + session.access_token);
      headers.set("apikey", SUPABASE_KEY);
      init = Object.assign({}, init || {}, { headers });
    }
    return originalFetch(input, init);
  };

  // Block typing and microphone actions until the owner is authenticated.
  ["send", "mic", "allowMic"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", (event) => {
      if (!window.laylaOwnerAuthenticated) {
        event.preventDefault(); event.stopImmediatePropagation();
        gate.style.display = "flex";
        msg("سجّل الدخول بحساب المالك للمتابعة.");
      }
    }, true);
  });
  const message = document.getElementById("message");
  function applyOwnerLock(allowed) {
    if (message) {
      message.disabled = !allowed;
      message.placeholder = allowed ? "أو اكتب رسالتك هنا..." : "سجّل الدخول أولاً لاستخدام ليلى";
    }
    ["send", "mic", "allowMic"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = !allowed;
    });
  }
  if (message) message.addEventListener("keydown", (event) => {
    if (!window.laylaOwnerAuthenticated && event.key === "Enter") {
      event.preventDefault(); gate.style.display = "flex"; msg("سجّل الدخول بحساب المالك للمتابعة.");
    }
  }, true);

  // Supabase redirects here after a password-recovery email link.
  authClient.auth.onAuthStateChange(async (event, session) => {
    await validateSession(session);
    if (event === "PASSWORD_RECOVERY" && session && window.laylaOwnerAuthenticated) {
      const next = prompt("أدخل كلمة المرور الجديدة (8 أحرف على الأقل):");
      if (next === null) return;
      if (next.length < 8) { alert("كلمة المرور يجب ألا تقل عن 8 أحرف."); return; }
      const { error } = await authClient.auth.updateUser({ password: next });
      alert(error ? "تعذر تغيير كلمة المرور: " + error.message : "تم تحديث كلمة المرور بنجاح.");
    }
  });

  const originalValidateSession = validateSession;
  validateSession = async function (session) {
    const allowed = await originalValidateSession(session);
    applyOwnerLock(allowed);
    return allowed;
  };
  applyOwnerLock(false);
  authClient.auth.getSession().then(({ data }) => validateSession(data.session));
  authClient.auth.onAuthStateChange((_event, session) => { validateSession(session); });
})();