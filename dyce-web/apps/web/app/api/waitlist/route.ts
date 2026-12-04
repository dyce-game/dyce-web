import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { z } from 'zod';

const WaitlistBody = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100).optional(),
  venueSlug: z.string().min(1).optional(),
  spotSlug: z.string().min(1).optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = WaitlistBody.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  }

  const { email, name, venueSlug, spotSlug } = parsed.data;

  const { error } = await supabase
    .from('waitlist')
    .upsert(
      {
        email,
        name: name ?? null,
        venue_slug: venueSlug ?? null,
        spot_slug: spotSlug ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'email', ignoreDuplicates: false },
    );

  if (error) {
    console.error('[waitlist POST]', error);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
