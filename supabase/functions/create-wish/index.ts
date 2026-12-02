import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: cors });

  try {
    const body = await req.json();
    const { recipient_name, sender_name, occasion, message, channel, destination, scheduled_at, consent } = body ?? {};

    if (consent !== true) return Response.json({ error: "Recipient contact permission is required." }, { status: 400, headers: cors });
    if (!["email", "sms"].includes(channel)) return Response.json({ error: "Choose email or SMS." }, { status: 400, headers: cors });
    if (typeof message !== "string" || message.trim().length < 2 || message.length > 1200) return Response.json({ error: "Message must be between 2 and 1200 characters." }, { status: 400, headers: cors });
    if (typeof destination !== "string" || destination.length > 320) return Response.json({ error: "Enter a valid recipient contact." }, { status: 400, headers: cors });
    const contactOk = channel === "email"
      ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destination)
      : /^\+[1-9]\d{7,14}$/.test(destination.replace(/[\s()-]/g, ""));
    if (!contactOk) return Response.json({ error: channel === "email" ? "Enter a valid email address." : "Enter a phone number in international format, e.g. +919876543210." }, { status: 400, headers: cors });

    const when = new Date(scheduled_at);
    if (!scheduled_at || Number.isNaN(when.getTime()) || when.getTime() < Date.now() - 60000) {
      return Response.json({ error: "Choose a valid current or future send time." }, { status: 400, headers: cors });
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = await supabase.from("wish_messages").insert({
      recipient_name: String(recipient_name || "Someone special").slice(0, 80),
      sender_name: String(sender_name || "With warm wishes").slice(0, 80),
      occasion: String(occasion || "Just because").slice(0, 40),
      message: message.trim(),
      channel,
      destination: channel === "sms" ? destination.replace(/[\\s()-]/g, "") : destination.trim(),
      scheduled_at: when.toISOString(),
      consent: true,
      status: "pending",
    }).select("id").single();

    if (error) throw error;
    return Response.json({ id: data.id, status: "queued" }, { status: 202, headers: cors });
  } catch (error) {
    console.error("create-wish error", error);
    return Response.json({ error: "WishWillow could not queue this greeting. Please try again." }, { status: 500, headers: cors });
  }
});
