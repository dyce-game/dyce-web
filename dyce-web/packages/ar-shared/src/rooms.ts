import { z } from 'zod';

export const CreateRoomSchema = z.object({
  game: z.enum(['whot', 'ludo']),
  venueId: z.string().uuid(),
  spotId: z.string().uuid().optional(),
});
export type CreateRoom = z.infer<typeof CreateRoomSchema>;

export const CreateRoomResponseSchema = z.object({
  roomId: z.string(),
  hostToken: z.string(),
  roomCode: z.string().length(6),
});
export type CreateRoomResponse = z.infer<typeof CreateRoomResponseSchema>;

export const JoinRoomResponseSchema = z.object({
  roomId: z.string(),
  joinToken: z.string(),
  seat: z.number().int().min(1).max(3),
});
export type JoinRoomResponse = z.infer<typeof JoinRoomResponseSchema>;

export type RoomPhase = 'lobby' | 'playing' | 'finished';

export type RoomState = {
  phase: RoomPhase;
  seats: Array<{ seat: number; connected: boolean; isBot: boolean }>;
  hostSeat: number;
};
