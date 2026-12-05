import { type Metadata } from 'next';
import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';

type Params = { venueSlug: string; spotSlug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { venueSlug } = await params;
  return {
    title: `Dyce AR — ${venueSlug}`,
    description: 'Tap to launch AR games on your table. No app needed.',
    openGraph: {
      title: `Play AR games at ${venueSlug}`,
      description: 'No download required — tap and play.',
    },
  };
}

type VenueRow = { id: string; name: string; type: string };
type SpotRow = { id: string; name: string; game: string };

function getSupabase() {
  return createClient(
    process.env['NEXT_PUBLIC_SUPABASE_URL'] ?? '',
    process.env['SUPABASE_SERVICE_ROLE_KEY'] ?? '',
    { auth: { persistSession: false } },
  );
}

async function getVenueAndSpot(venueSlug: string, spotSlug: string) {
  try {
    const sb = getSupabase();

    const { data: venue } = await sb
      .from('venues')
      .select('id, name, type')
      .eq('slug', venueSlug)
      .single<VenueRow>();

    if (!venue) return { venue: null, spot: null };

    const { data: spot } = await sb
      .from('spots')
      .select('id, name, game')
      .eq('venue_id', venue.id)
      .eq('slug', spotSlug)
      .single<SpotRow>();

    return { venue, spot };
  } catch {
    // DB not configured — return mock for local dev
    return {
      venue: { id: venueSlug, name: venueSlug, type: 'bar' },
      spot: { id: spotSlug, name: `Table ${spotSlug}`, game: 'all' },
    };
  }
}

const GAMES = [
  {
    slug: 'cup-pong',
    name: 'Cup Pong',
    emoji: '🏓',
    desc: 'Swipe to toss · 10 throws · solo',
    color: '#e74c3c',
  },
  {
    slug: 'block-game',
    name: 'Block Game',
    emoji: '🟥',
    desc: 'Match-3 on the table · 60 seconds',
    color: '#3498db',
  },
  {
    slug: 'whot',
    name: 'Whot',
    emoji: '🃏',
    desc: '2–4 players · multiplayer',
    color: '#9b59b6',
  },
  {
    slug: 'mini-golf',
    name: 'Mini Golf',
    emoji: '⛳',
    desc: '9 holes · beat par · solo',
    color: '#2ecc71',
  },
  {
    slug: 'ludo',
    name: 'Ludo',
    emoji: '🎲',
    desc: '2–4 players · pass-and-play · bots',
    color: '#e67e22',
  },
  {
    slug: 'eight-ball',
    name: '8-Ball',
    emoji: '🎱',
    desc: '2 players · pass-and-play · classic pool',
    color: '#1a7a40',
  },
  {
    slug: 'darts',
    name: 'Darts',
    emoji: '🎯',
    desc: '501 double-out · 2 players · pass-and-play',
    color: '#c0392b',
  },
  {
    slug: 'basketball',
    name: 'Basketball',
    emoji: '🏀',
    desc: '60 seconds · swipe to shoot · beat your score',
    color: '#e67e22',
  },
  {
    slug: 'archery',
    name: 'Archery',
    emoji: '🏹',
    desc: '10 arrows · aim for gold · mind the wind',
    color: '#27ae60',
  },
];

const waitlistMode = process.env['WAITLIST_MODE'] === 'true';
const launchMode = process.env['LAUNCH_MODE'] ?? 'ar';

export default async function VenueSpotPage({ params }: { params: Promise<Params> }) {
  const { venueSlug, spotSlug } = await params;
  const { venue, spot } = await getVenueAndSpot(venueSlug, spotSlug);

  if (!venue) {
    return (
      <main style={pageStyle}>
        <div style={cardStyle}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>🔍</div>
          <h1 style={headingStyle}>Venue not found</h1>
          <p style={subStyle}>This QR code may be outdated.</p>
        </div>
      </main>
    );
  }

  if (waitlistMode || launchMode === 'waitlist') {
    return (
      <main style={pageStyle}>
        <div style={cardStyle}>
          <div style={{ fontSize: 56, marginBottom: 8 }}>🎲</div>
          <h1 style={headingStyle}>Dyce AR is coming to</h1>
          <div style={{ color: '#6c63ff', fontSize: 22, fontWeight: 800, marginBottom: 8 }}>
            {venue.name}
          </div>
          <p style={subStyle}>
            Be first to play AR games right on your table — no app needed.
          </p>
          <Link href={`/waitlist?venue=${venueSlug}&spot=${spotSlug}`} style={primaryBtnStyle}>
            Join the waitlist →
          </Link>
        </div>
      </main>
    );
  }

  const availableGames =
    spot?.game === 'all' ? GAMES : GAMES.filter((g) => g.slug === spot?.game);

  return (
    <main style={pageStyle}>
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <div style={{ fontSize: 48, marginBottom: 4 }}>🎲</div>
        <h1 style={{ ...headingStyle, marginBottom: 4 }}>Dyce AR</h1>
        <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 14 }}>
          {venue.name} · {spot?.name ?? spotSlug}
        </div>
      </div>

      {/* Game picker */}
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', maxWidth: 360 }}
      >
        {availableGames.map((game) => (
          <Link
            key={game.slug}
            href={`/play/${venueSlug}/${spotSlug}/${game.slug}`}
            style={{ textDecoration: 'none' }}
          >
            <div style={gameCardStyle(game.color)}>
              <span style={{ fontSize: 36 }}>{game.emoji}</span>
              <div style={{ flex: 1 }}>
                <div style={{ color: '#fff', fontSize: 18, fontWeight: 700 }}>{game.name}</div>
                <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13 }}>{game.desc}</div>
              </div>
              <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 20 }}>›</span>
            </div>
          </Link>
        ))}
      </div>

      {/* Download banner */}
      <div style={downloadBannerStyle}>
        <div>
          <div style={{ color: '#fff', fontSize: 14, fontWeight: 600 }}>Want more games?</div>
          <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12 }}>
            Download Dyce for the full experience
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {process.env['APP_STORE_URL'] && (
            <a href={process.env['APP_STORE_URL']} style={storeBadgeStyle}>
              App Store
            </a>
          )}
          {process.env['PLAY_STORE_URL'] && (
            <a href={process.env['PLAY_STORE_URL']} style={storeBadgeStyle}>
              Play Store
            </a>
          )}
        </div>
      </div>
    </main>
  );
}

// --- Styles ---
const pageStyle: React.CSSProperties = {
  minHeight: '100vh',
  background: '#0d0d1a',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '32px 20px 100px',
};

const cardStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center',
  gap: 12,
  maxWidth: 340,
  width: '100%',
};

const headingStyle: React.CSSProperties = {
  color: '#fff',
  fontSize: 26,
  fontWeight: 800,
  margin: 0,
};

const subStyle: React.CSSProperties = {
  color: 'rgba(255,255,255,0.55)',
  fontSize: 15,
  lineHeight: 1.5,
  margin: 0,
};

const primaryBtnStyle: React.CSSProperties = {
  display: 'inline-block',
  marginTop: 8,
  padding: '14px 36px',
  background: '#6c63ff',
  color: '#fff',
  borderRadius: 28,
  fontSize: 16,
  fontWeight: 700,
  textDecoration: 'none',
};

function gameCardStyle(accent: string): React.CSSProperties {
  return {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    padding: '16px 20px',
    background: `linear-gradient(135deg, ${accent}22 0%, rgba(255,255,255,0.04) 100%)`,
    border: `1.5px solid ${accent}44`,
    borderRadius: 16,
    cursor: 'pointer',
  };
}

const downloadBannerStyle: React.CSSProperties = {
  position: 'fixed',
  bottom: 0,
  left: 0,
  right: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '14px 20px',
  background: 'rgba(13,13,26,0.95)',
  borderTop: '1px solid rgba(255,255,255,0.08)',
  backdropFilter: 'blur(12px)',
  gap: 12,
};

const storeBadgeStyle: React.CSSProperties = {
  padding: '8px 14px',
  background: 'rgba(255,255,255,0.1)',
  color: '#fff',
  borderRadius: 10,
  fontSize: 12,
  fontWeight: 600,
  textDecoration: 'none',
  border: '1px solid rgba(255,255,255,0.15)',
};
