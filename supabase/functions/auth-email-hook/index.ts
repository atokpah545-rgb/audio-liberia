/**
 * auth-email-hook — Supabase Auth Hook (HTTPS type).
 *
 * Supabase calls this instead of its own mailer for every auth email:
 *   - OTP / sign-in codes
 *   - Password reset codes
 *   - Email change verification
 *
 * Verifies the request signature using HOOK_SECRET (whsec_... format).
 * Reads SMTP config from smtp_config table, sends via nodemailer.
 */

import nodemailer from 'npm:nodemailer';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } }
);

// ── Signature verification ─────────────────────────────────────────────
async function verifySignature(req: Request, body: string): Promise<boolean> {
  try {
    const hookSecret = Deno.env.get('HOOK_SECRET') ?? '';
    // Strip the whsec_ prefix and base64-decode to get raw key bytes
    const rawSecret = hookSecret.startsWith('whsec_')
      ? hookSecret.slice('whsec_'.length)
      : hookSecret;

    const keyBytes = Uint8Array.from(atob(rawSecret), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey(
      'raw',
      keyBytes,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const signature = req.headers.get('x-supabase-signature') ?? '';
    const sigBytes = Uint8Array.from(atob(signature), (c) => c.charCodeAt(0));
    const bodyBytes = new TextEncoder().encode(body);

    return await crypto.subtle.verify('HMAC', key, sigBytes, bodyBytes);
  } catch {
    return false;
  }
}

// ── SMTP config from table ─────────────────────────────────────────────
async function getSmtpConfig() {
  const { data, error } = await supabase
    .from('smtp_config')
    .select('*')
    .eq('active', true)
    .single();
  if (error) throw new Error(`SMTP config error: ${error.message}`);
  return data;
}

// ── Email templates ────────────────────────────────────────────────────
function buildEmail(actionType: string, token: string) {
  const codeBlock = `
    <div style="background:#f5f5f5;border-radius:8px;padding:20px;text-align:center;margin:24px 0;">
      <span style="font-size:42px;font-weight:bold;letter-spacing:12px;color:#1A0F0A;">${token}</span>
    </div>
    <p style="color:#666;font-size:14px;">This code expires in 10 minutes. Do not share it with anyone.</p>
  `;

  const wrap = (title: string, subtitle: string, content: string) => ({
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;">
        <div style="background:#C44C28;padding:20px 24px;border-radius:12px 12px 0 0;">
          <h1 style="color:#fff;margin:0;font-size:22px;">🎵 Audio Liberia</h1>
        </div>
        <div style="background:#fff;padding:32px 24px;border-radius:0 0 12px 12px;border:1px solid #eee;border-top:none;">
          <h2 style="color:#1A0F0A;margin:0 0 8px;">${title}</h2>
          <p style="color:#666;margin:0 0 4px;">${subtitle}</p>
          ${content}
          <hr style="border:none;border-top:1px solid #eee;margin:24px 0;">
          <p style="color:#999;font-size:12px;margin:0;">
            If you did not request this, you can safely ignore this email.
          </p>
        </div>
      </div>
    `,
  });

  switch (actionType) {
    case 'signup':
    case 'magiclink':
    case 'email':
      return {
        subject: 'Your Audio Liberia sign-in code',
        ...wrap('Sign in to Audio Liberia', 'Enter this code in the app to sign in:', codeBlock),
      };
    case 'recovery':
      return {
        subject: 'Reset your Audio Liberia password',
        ...wrap('Password Reset', 'Use this code to reset your password:', codeBlock),
      };
    case 'email_change_current':
    case 'email_change_new':
      return {
        subject: 'Confirm your email change – Audio Liberia',
        ...wrap('Confirm Email Change', 'Use this code to confirm your new email address:', codeBlock),
      };
    default:
      return {
        subject: 'Your Audio Liberia code',
        ...wrap('Verification Code', 'Use this code to continue:', codeBlock),
      };
  }
}

// ── Handler ────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  try {
    const body = await req.text();

    const valid = await verifySignature(req, body);
    if (!valid) {
      return new Response(JSON.stringify({ error: 'Invalid signature' }), { status: 401 });
    }

    const { user, email_data } = JSON.parse(body);
    const { token, email_action_type } = email_data;

    if (!user?.email || !token) {
      return new Response(
        JSON.stringify({ error: 'Missing user email or token' }),
        { status: 400 }
      );
    }

    const { subject, html } = buildEmail(email_action_type, token);
    const cfg = await getSmtpConfig();

    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.username, pass: cfg.password },
    });

    await transporter.sendMail({
      from: `${cfg.from_name} <${cfg.from_email}>`,
      to: user.email,
      subject,
      html,
      text: html.replace(/<[^>]*>/g, ''),
    });

    return new Response(JSON.stringify({}), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('auth-email-hook error:', err);
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500 }
    );
  }
});
