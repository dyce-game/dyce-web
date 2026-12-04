import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@vercel/postgres';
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

  try {
    await sql`
      INSERT INTO waitlist (email, name, venue_slug, spot_slug)
      VALUES (${email}, ${name ?? null}, ${venueSlug ?? null}, ${spotSlug ?? null})
      ON CONFLICT (email) DO UPDATE
        SET name = COALESCE(EXCLUDED.name, waitlist.name),
            updated_at = NOW()
    `;
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error('[waitlist POST]', err);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }
}
