/**
 * send-otp — generates a 6-digit code, stores it, sends via our own SMTP.
 * Zero Supabase Auth involvement.
 *
 * Body: { email: string }
 * Returns: { ok: true } | { error: string }
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } }
);

function generateCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

async function getSmtpConfig() {
  const { data, error } = await supabase
    .from('smtp_config')
    .select('*')
    .eq('active', true)
    .single();
  if (error) throw new Error(`SMTP config error: ${error.message}`);
  return data;
}

Deno.serve(async (req) => {
  try {
    const { email } = await req.json() as { email: string };

    if (!email || !email.includes('@')) {
      return new Response(
        JSON.stringify({ error: 'Valid email required' }),
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Rate limit: block if a code was sent in the last 60 seconds
    const { data: recent } = await supabase
      .from('otp_codes')
      .select('created_at')
      .eq('email', normalizedEmail)
      .eq('used', false)
      .gte('created_at', new Date(Date.now() - 60_000).toISOString())
      .limit(1)
      .single();

    if (recent) {
      const waitSec = Math.ceil(
        60 - (Date.now() - new Date(recent.created_at).getTime()) / 1000
      );
      return new Response(
        JSON.stringify({ error: `Please wait ${waitSec} seconds before requesting a new code.` }),
        { status: 429 }
      );
    }

    // Delete all previous codes for this email
    await supabase
      .from('otp_codes')
      .delete()
      .eq('email', normalizedEmail);

    // Generate and store new code (expires in 10 minutes)
    const code = generateCode();
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();

    const { error: insertError } = await supabase
      .from('otp_codes')
      .insert({ email: normalizedEmail, code, expires_at: expiresAt });

    if (insertError) throw insertError;

    // Send via our own SMTP
    const cfg = await getSmtpConfig();

    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.username, pass: cfg.password },
    });

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;">
        <div style="background:#C44C28;padding:20px 24px;border-radius:12px 12px 0 0;">
          <h1 style="color:#fff;margin:0;font-size:22px;">🎵 Audio Liberia</h1>
        </div>
        <div style="background:#fff;padding:32px 24px;border-radius:0 0 12px 12px;border:1px solid #eee;border-top:none;">
          <h2 style="color:#1A0F0A;margin:0 0 8px;">Your sign-in code</h2>
          <p style="color:#666;margin:0 0 24px;">Enter this code in the app to sign in:</p>
          <div style="background:#f5f5f5;border-radius:8px;padding:20px;text-align:center;margin:24px 0;">
            <span style="font-size:42px;font-weight:bold;letter-spacing:12px;color:#1A0F0A;">${code}</span>
          </div>
          <p style="color:#666;font-size:14px;">This code expires in 10 minutes. Do not share it with anyone.</p>
          <hr style="border:none;border-top:1px solid #eee;margin:24px 0;">
          <p style="color:#999;font-size:12px;margin:0;">
            If you did not request this, you can safely ignore this email.
          </p>
        </div>
      </div>
    `;

    await transporter.sendMail({
      from: `${cfg.from_name} <${cfg.from_email}>`,
      to: normalizedEmail,
      subject: 'Your Audio Liberia sign-in code',
      html,
      text: `Your Audio Liberia sign-in code is: ${code}\n\nThis code expires in 10 minutes.`,
    });

    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  } catch (err) {
    console.error('send-otp error:', err);
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500 }
    );
  }
});
