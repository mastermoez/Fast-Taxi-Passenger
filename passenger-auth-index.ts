
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  if (req.method !== "POST") {
    return json({ error: "POST method required" }, 405);
  }

  try {
    const { phone, password } = await req.json();

    if (typeof phone !== "string" || typeof password !== "string") {
      return json({ error: "ဖုန်းနံပါတ်နှင့် Password ထည့်ပါ။" }, 400);
    }

    let digits = phone.replace(/\D/g, "");
    if (digits.startsWith("95")) digits = digits.slice(2);
    if (digits.startsWith("0")) digits = digits.slice(1);

    if (!/^9\d{7,9}$/.test(digits)) {
      return json({ error: "မြန်မာဖုန်းနံပါတ် မှန်ကန်စွာ ထည့်ပါ။" }, 400);
    }

    if (password.length < 8) {
      return json({ error: "Password အနည်းဆုံး ၈ လုံး ထည့်ပါ။" }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceKey) {
      return json({ error: "Server configuration missing" }, 500);
    }

    const rateResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/passenger_auth_rate_limit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": serviceKey,
        "Authorization": `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({ p_phone: digits }),
    });

    if (!rateResponse.ok) {
      console.error("Passenger rate limit check failed:", await rateResponse.text());
      return json({ error: "လုံခြုံရေးစစ်ဆေးမှု မအောင်မြင်ပါ။ ထပ်ကြိုးစားပါ။" }, 500);
    }

    const allowed = await rateResponse.json();
    if (allowed !== true) {
      return json({ error: "ဖုန်းနံပါတ်တစ်ခုလျှင် ၁၅ မိနစ်အတွင်း အများဆုံး ၅ ကြိမ်သာ အကောင့်ဖွင့်နိုင်ပါသည်။" }, 429);
    }

    const email = `mm${digits}@passenger.fasttaxi.app`;

    const response = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": serviceKey,
        "Authorization": `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          phone: `+95${digits}`,
          role: "passenger",
        },
      }),
    });

    if (!response.ok) {
      const result = await response.json();
      console.error("Passenger account creation failed:", result);
      return json({ error: "အကောင့်ဖွင့်မရပါ။ ဖုန်းနံပါတ်ကို စစ်ဆေးပါ။" }, 400);
    }

    const result = await response.json();

    return json({
      success: true,
      message: "Passenger account created",
      user_id: result.id,
    });
  } catch (error) {
    console.error(error);
    return json({ error: "Server error" }, 500);
  }
});
