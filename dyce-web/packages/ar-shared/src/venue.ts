import { z } from 'zod';

export const GameSlug = z.enum([
  'cup-pong',
  'block-game',
  'whot',
  'mini-golf',
  'ludo',
  'eight-ball',
  'darts',
  'basketball',
  'archery',
]);
export type GameSlug = z.infer<typeof GameSlug>;

export const VenueType = z.enum(['restaurant', 'cafe', 'park', 'bar', 'other']);
export type VenueType = z.infer<typeof VenueType>;

export const VenueSchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  type: VenueType,
  games: z.array(GameSlug),
  active: z.boolean(),
  created_at: z.string(),
});
export type Venue = z.infer<typeof VenueSchema>;

export const SpotSchema = z.object({
  id: z.string().uuid(),
  venue_id: z.string().uuid(),
  slug: z.string().min(1),
  label: z.string().min(1),
});
export type Spot = z.infer<typeof SpotSchema>;

export const ScoreSchema = z.object({
  id: z.string().uuid(),
  venue_id: z.string().uuid(),
  spot_id: z.string().uuid().nullable(),
  game: GameSlug,
  score: z.number().int().min(0),
  device_id: z.string().min(1),
  created_at: z.string(),
});
export type Score = z.infer<typeof ScoreSchema>;

export const SubmitScoreSchema = z.object({
  venueId: z.string().uuid(),
  spotId: z.string().uuid().optional(),
  game: GameSlug,
  score: z.number().int().min(0),
  deviceId: z.string().min(1).optional(),
});
export type SubmitScore = z.infer<typeof SubmitScoreSchema>;

export const WaitlistSubmitSchema = z.object({
  contact: z.string().min(1).max(200),
  contactType: z.enum(['phone', 'email']),
  venueId: z.string().uuid().optional(),
  spotId: z.string().uuid().optional(),
});
export type WaitlistSubmit = z.infer<typeof WaitlistSubmitSchema>;
