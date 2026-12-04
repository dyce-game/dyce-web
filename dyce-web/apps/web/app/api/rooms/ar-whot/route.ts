import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const CreateRoomBody = z.object({
  venueSlug: z.string().min(1),
  spotSlug: z.string().min(1),
  maxSeats: z.number().int().min(2).max(4).default(4),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = CreateRoomBody.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  }

  const gameServerUrl = process.env['NEXT_PUBLIC_GAME_SERVER_URL'];
  const adminSecret = process.env['GAME_SERVER_ADMIN_SECRET'];

  if (!gameServerUrl || !adminSecret) {
    return NextResponse.json({ error: 'Game server not configured' }, { status: 503 });
  }

  const upstream = await fetch(`${gameServerUrl}/rooms/ar-whot`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminSecret}`,
    },
    body: JSON.stringify(parsed.data),
  }).catch(() => null);

  if (!upstream) {
    return NextResponse.json({ error: 'Game server unreachable' }, { status: 502 });
  }

  if (!upstream.ok) {
    const text = await upstream.text().catch(() => '');
    return NextResponse.json(
      { error: `Game server error: ${upstream.status}`, detail: text },
      { status: upstream.status },
    );
  }

  const data = await upstream.json();
  return NextResponse.json(data, { status: 201 });
}
