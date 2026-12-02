import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

async function deliverEmail(to: string, subject: string, text: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM_EMAIL");
  if (!key || !from) throw new Error("Email provider is not configured.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}.`);
}

async function deliverSms(to: string, text: string) {
  const sid = Deno.env.get("TWILIO_ACCOUNT_SID");
  const token = Deno.env.get("TWILIO_AUTH_TOKEN");
  const from = Deno.env.get("TWILIO_PHONE_NUMBER");
  if (!sid || !token || !from) throw new Error("SMS provider is not configured.");
  const body = new URLSearchParams({ To: to, From: from, Body: text });
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { "Authorization": "Basic " + btoa(`${sid}:${token}`), "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) throw new Error(`SMS provider returned ${response.status}.`);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  const secret = Deno.env.get("SCHEDULER_SECRET");
  if (!secret || req.headers.get("x-scheduler-secret") !== secret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: due, error } = await supabase.from("wish_messages")
    .select("*").eq("status", "pending").lte("scheduled_at", new Date().toISOString())
    .order("scheduled_at").limit(50);
  if (error) return Response.json({ error: "Could not load due greetings." }, { status: 500 });

  let sent = 0, failed = 0;
  for (const wish of due ?? []) {
    // Conditional claim prevents two scheduler runs from sending the same row.
    const { data: claimed, error: claimError } = await supabase.from("wish_messages")
      .update({ status: "processing" }).eq("id", wish.id).eq("status", "pending").select("id").maybeSingle();
    if (claimError || !claimed) continue;

    const text = wish.message;
    const subject = `A ${wish.occasion} wish from WishWillow`;
    try {
      if (wish.channel === "email") await deliverEmail(wish.destination, subject, text);
      else await deliverSms(wish.destination, text);
      await supabase.from("wish_messages").update({ status: "sent", sent_at: new Date().toISOString(), failure_reason: null }).eq("id", wish.id);
      sent++;
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Delivery failed";
      await supabase.from("wish_messages").update({ status: "failed", failure_reason: reason.slice(0, 250) }).eq("id", wish.id);
      failed++;
    }
  }
  return Response.json({ processed: sent + failed, sent, failed });
});
