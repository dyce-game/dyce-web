'use client';

import Colyseus from 'colyseus.js';
import type { Room } from 'colyseus.js';

let _client: Colyseus.Client | null = null;

function getClient(): Colyseus.Client {
  if (!_client) {
    const url = process.env['NEXT_PUBLIC_GAME_SERVER_URL'] ?? 'ws://localhost:2567';
    // Colyseus expects ws:// or wss://
    const wsUrl = url.replace(/^http/, 'ws');
    _client = new Colyseus.Client(wsUrl);
  }
  return _client;
}

export type WhotRoomState = {
  phase: 'lobby' | 'playing' | 'finished';
  seats: Array<{ seat: number; connected: boolean; isBot: boolean }>;
  hostSeat: number;
  hand: Array<{ suit: string; value: number }>;
  topCard: { suit: string; value: number } | null;
  marketCount: number;
  turn: number; // seat whose turn it is
  requested: string | null; // requested suit when top card is General Market (20)
  winner: number | null;
  myScore: number;
};

export type WhotAction =
  | { type: 'play'; cardIndex: number; requestSuit?: string }
  | { type: 'draw' }
  | { type: 'start' }; // host only

/**
 * Create a new ar-whot room (host).
 * Returns a Colyseus Room already joined as seat 0.
 */
export async function createWhotRoom(
  roomId: string,
  hostToken: string,
): Promise<Room<WhotRoomState>> {
  const client = getClient();
  return client.joinById<WhotRoomState>(roomId, { token: hostToken, seat: 0 });
}

/**
 * Join an existing ar-whot room as a player (seats 1-3).
 */
export async function joinWhotRoom(
  roomId: string,
  joinToken: string,
  seat: number,
): Promise<Room<WhotRoomState>> {
  const client = getClient();
  return client.joinById<WhotRoomState>(roomId, { token: joinToken, seat });
}

/**
 * Send an action to the room.
 */
export function sendAction(room: Room<WhotRoomState>, action: WhotAction) {
  room.send(action.type, action);
}
