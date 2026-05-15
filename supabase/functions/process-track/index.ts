/**
 * process-track — Supabase Edge Function
 *
 * Triggered after a track is inserted with status='processing'.
 * Uses the service-role key (bypasses RLS) to update:
 *   - waveform_peaks (200 floats 0..1)
 *   - duration_seconds
 *   - status → 'published' | 'removed'
 *
 * TODO: wire to a Database Webhook on tracks INSERT where status='processing'
 *
 * Setup:
 *   supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } }
);

Deno.serve(async (req) => {
  try {
    const body = await req.json();
    const trackId: string = body.record?.id ?? body.trackId;

    if (!trackId) {
      return new Response(JSON.stringify({ error: 'trackId required' }), { status: 400 });
    }

    // --- Placeholder processing ---
    // In production: fetch audio from Storage, decode header, extract duration,
    // generate 200 waveform peaks via WebAssembly audio decoder.
    const mockPeaks = Array.from({ length: 200 }, () => Math.random() * 0.8 + 0.1);
    const mockDuration = Math.floor(Math.random() * 240 + 60); // 60–300 s

    const { error } = await supabaseAdmin
      .from('tracks')
      .update({
        waveform_peaks: mockPeaks,
        duration_seconds: mockDuration,
        status: 'published',
      })
      .eq('id', trackId);

    if (error) throw error;

    return new Response(JSON.stringify({ ok: true, trackId }), { status: 200 });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
