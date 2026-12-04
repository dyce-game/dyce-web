import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@vercel/postgres';
import { z } from 'zod';

const SubmitScoreSchema = z.object({
  venueId: z.string().uuid(),
  game: z.string().min(1).max(64),
  score: z.number().int().min(0),
  playerName: z.string().min(1).max(64).optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = SubmitScoreSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  }

  const { venueId, game, score, playerName } = parsed.data;

  try {
    const result = await sql`
      INSERT INTO scores (venue_id, game, score, player_name)
      VALUES (${venueId}, ${game}, ${score}, ${playerName ?? null})
      RETURNING id, created_at
    `;
    return NextResponse.json({ id: result.rows[0].id }, { status: 201 });
  } catch (err) {
    console.error('[scores POST]', err);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const venueId = searchParams.get('venueId');
  const game = searchParams.get('game');
  const limit = Math.min(parseInt(searchParams.get('limit') ?? '10', 10), 50);

  if (!venueId || !game) {
    return NextResponse.json({ error: 'venueId and game are required' }, { status: 400 });
  }

  try {
    const result = await sql`
      SELECT id, score, player_name, created_at
      FROM scores
      WHERE venue_id = ${venueId}
        AND game = ${game}
      ORDER BY score DESC, created_at ASC
      LIMIT ${limit}
    `;
    return NextResponse.json({ scores: result.rows });
  } catch (err) {
    console.error('[scores GET]', err);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }
}
