/**
 * send-email — sends transactional emails via nodemailer.
 * Reads SMTP config from the smtp_config table (service role only).
 *
 * Body: { to, subject, html?, text? }
 */

import nodemailer from 'npm:nodemailer';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } }
);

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
    const { to, subject, html, text } = await req.json() as {
      to: string;
      subject: string;
      html?: string;
      text?: string;
    };

    if (!to || !subject || (!html && !text)) {
      return new Response(
        JSON.stringify({ error: 'to, subject, and html or text are required' }),
        { status: 400 }
      );
    }

    const cfg = await getSmtpConfig();

    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.username, pass: cfg.password },
    });

    await transporter.sendMail({
      from: `${cfg.from_name} <${cfg.from_email}>`,
      to,
      subject,
      html: html ?? text ?? '',
      text: text ?? (html ?? '').replace(/<[^>]*>/g, ''),
    });

    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  } catch (err) {
    console.error('send-email error:', err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
