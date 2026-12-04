import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { z } from 'zod';

const SubmitScoreSchema = z.object({
  venueId: z.string().min(1),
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

  const { data, error } = await supabase
    .from('scores')
    .insert({ venue_id: venueId, game, score, player_name: playerName ?? null })
    .select('id, created_at')
    .single();

  if (error) {
    console.error('[scores POST]', error);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }

  return NextResponse.json({ id: data.id }, { status: 201 });
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const venueId = searchParams.get('venueId');
  const game = searchParams.get('game');
  const limit = Math.min(parseInt(searchParams.get('limit') ?? '10', 10), 50);

  if (!venueId || !game) {
    return NextResponse.json({ error: 'venueId and game are required' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('scores')
    .select('id, score, player_name, created_at')
    .eq('venue_id', venueId)
    .eq('game', game)
    .order('score', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) {
    console.error('[scores GET]', error);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }

  return NextResponse.json({ scores: data });
}
