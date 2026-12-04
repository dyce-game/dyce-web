import Link from 'next/link';

const appStoreUrl = process.env['APP_STORE_URL'];
const playStoreUrl = process.env['PLAY_STORE_URL'];

export default function HomePage() {
  return (
    <main
      style={{
        minHeight: '100vh',
        background: '#0d0d1a',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 20px',
        gap: 24,
        textAlign: 'center',
      }}
    >
      <div style={{ fontSize: 72 }}>🎲</div>

      <div>
        <h1 style={{ color: '#fff', fontSize: 36, fontWeight: 900, margin: '0 0 8px' }}>
          Dyce AR
        </h1>
        <p style={{ color: 'rgba(255,255,255,0.55)', fontSize: 16, margin: 0, lineHeight: 1.5 }}>
          AR games on any table.
          <br />
          No app download needed.
        </p>
      </div>

      {/* How it works */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          maxWidth: 320,
          width: '100%',
        }}
      >
        {[
          { icon: '📷', text: 'Scan a QR code at your venue' },
          { icon: '👆', text: 'Tap the table to place the game' },
          { icon: '🏆', text: 'Play solo or with friends nearby' },
        ].map((step) => (
          <div
            key={step.icon}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: '14px 18px',
              background: 'rgba(255,255,255,0.05)',
              borderRadius: 14,
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <span style={{ fontSize: 24 }}>{step.icon}</span>
            <span style={{ color: 'rgba(255,255,255,0.75)', fontSize: 14 }}>{step.text}</span>
          </div>
        ))}
      </div>

      {/* Download buttons */}
      {(appStoreUrl || playStoreUrl) && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
          {appStoreUrl && (
            <a
              href={appStoreUrl}
              style={badgeStyle}
              onClick={() => {
                /* track('download_tapped', {platform:'ios'}) — handled client-side */
              }}
            >
              <span style={{ fontSize: 20 }}>🍎</span>
              <div style={{ textAlign: 'left', lineHeight: 1.2 }}>
                <div style={{ fontSize: 10, opacity: 0.6 }}>Download on the</div>
                <div style={{ fontSize: 15, fontWeight: 700 }}>App Store</div>
              </div>
            </a>
          )}
          {playStoreUrl && (
            <a href={playStoreUrl} style={badgeStyle}>
              <span style={{ fontSize: 20 }}>▶</span>
              <div style={{ textAlign: 'left', lineHeight: 1.2 }}>
                <div style={{ fontSize: 10, opacity: 0.6 }}>Get it on</div>
                <div style={{ fontSize: 15, fontWeight: 700 }}>Google Play</div>
              </div>
            </a>
          )}
        </div>
      )}

      {/* Waitlist fallback */}
      {!appStoreUrl && !playStoreUrl && (
        <Link href="/waitlist" style={primaryBtnStyle}>
          Join the waitlist →
        </Link>
      )}

      <p style={{ color: 'rgba(255,255,255,0.2)', fontSize: 12, marginTop: 8 }}>
        Wave 1: Cup Pong · Block Game · Whot
      </p>
    </main>
  );
}

const badgeStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '12px 20px',
  background: 'rgba(255,255,255,0.08)',
  border: '1.5px solid rgba(255,255,255,0.15)',
  borderRadius: 14,
  color: '#fff',
  textDecoration: 'none',
  minWidth: 150,
};

const primaryBtnStyle: React.CSSProperties = {
  display: 'inline-block',
  padding: '14px 36px',
  background: '#6c63ff',
  color: '#fff',
  borderRadius: 28,
  fontSize: 16,
  fontWeight: 700,
  textDecoration: 'none',
};
