/**
 * verify-otp — validates OTP, creates/confirms user, returns a real Supabase session.
 *
 * Body:    { email: string, code: string }
 * Success: { ok: true, access_token: string, refresh_token: string }
 * Failure: { ok: false, error_type: 'OTP_INVALID'|'SESSION_ERROR'|'USER_ERROR', error: string }
 *
 * Always returns HTTP 200 so the client can read the structured body.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } }
);

function ok(body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  try {
    const { email, code } = await req.json() as { email: string; code: string };

    if (!email || !code) {
      return ok({ ok: false, error_type: 'OTP_INVALID', error: 'email and code are required' });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // ── 1. Validate OTP ───────────────────────────────────────────────────
    const { data: record, error: findError } = await supabase
      .from('otp_codes')
      .select('id, code, expires_at, used')
      .eq('email', normalizedEmail)
      .eq('code', code.trim())
      .eq('used', false)
      .gte('expires_at', new Date().toISOString())
      .maybeSingle();

    if (findError) {
      console.error('OTP lookup error:', findError);
      return ok({ ok: false, error_type: 'SESSION_ERROR', error: 'Database error during code lookup.' });
    }

    if (!record) {
      return ok({ ok: false, error_type: 'OTP_INVALID', error: 'Invalid or expired code. Request a new one.' });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    // ── 2. Ensure Supabase Auth user exists ───────────────────────────────
    const { data: createdData, error: createError } = await supabase.auth.admin.createUser({
      email: normalizedEmail,
      email_confirm: true,
    });

    // "already registered / already exists / email_exists / already been registered" — all OK
    const alreadyExists = createError && (
      createError.message.toLowerCase().includes('already') ||
      createError.status === 422 ||
      (createError as any).code === 'email_exists'
    );

    if (createError && !alreadyExists) {
      console.error('createUser error:', createError.message, createError.status);
      return ok({ ok: false, error_type: 'USER_ERROR', error: `Could not create account: ${createError.message}` });
    }

    // ── 3. Generate a GoTrue magic link — gives us a short email_otp ─────
    const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
      type: 'magiclink',
      email: normalizedEmail,
    });

    if (linkError) {
      console.error('generateLink error:', linkError.message);
      return ok({ ok: false, error_type: 'SESSION_ERROR', error: `generateLink failed: ${linkError.message}` });
    }

    console.log('linkData.properties keys:', Object.keys(linkData.properties));
    console.log('email_otp length:', linkData.properties.email_otp?.length);
    console.log('hashed_token length:', linkData.properties.hashed_token?.length);
    console.log('verification_type:', linkData.properties.verification_type);

    const tokenType = linkData.properties.verification_type ?? 'magiclink';

    // GoTrue's POST /auth/v1/verify accepts either:
    //   { token_hash, type }          — the SHA256 of the full magic link token
    //   { token, type, email }        — the short 6-digit OTP GoTrue embedded in the link
    // We try token_hash first, then fall back to email_otp with email.
    const verifyAttempts = [
      { token_hash: linkData.properties.hashed_token, type: tokenType },
      { token: linkData.properties.email_otp, type: tokenType, email: normalizedEmail },
    ];

    let sessionData: any = null;
    let verifyStatus = 0;

    for (const body of verifyAttempts) {
      const verifyRes = await fetch(`${supabaseUrl}/auth/v1/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': anonKey,
          'Authorization': `Bearer ${anonKey}`,
        },
        body: JSON.stringify(body),
      });
      verifyStatus = verifyRes.status;
      sessionData = await verifyRes.json();
      console.log('verify attempt', JSON.stringify(body).slice(0, 80), '→ status', verifyStatus, '→', JSON.stringify(sessionData).slice(0, 120));
      if (verifyRes.ok && sessionData.access_token) break;
    }

    if (!sessionData?.access_token) {
      const errMsg = sessionData?.error_description ?? sessionData?.msg ?? sessionData?.error ?? JSON.stringify(sessionData);
      return ok({ ok: false, error_type: 'SESSION_ERROR', error: `Sign-in failed (${verifyStatus}): ${errMsg}` });
    }

    // ── 5. Mark code as used only after session is confirmed ──────────────
    await supabase.from('otp_codes').update({ used: true }).eq('id', record.id);

    return ok({
      ok: true,
      access_token: sessionData.access_token,
      refresh_token: sessionData.refresh_token,
    });

  } catch (err) {
    console.error('verify-otp unhandled error:', err);
    return ok({ ok: false, error_type: 'SESSION_ERROR', error: String(err) });
  }
});
