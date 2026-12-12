import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getGame } from '../engine/registry';
import { GameShell } from '../components/GameShell';

export function GamePage() {
  const { gameId } = useParams();
  const def = getGame(gameId ?? '');

  useEffect(() => {
    if (!def) return;
    document.title = `${def.title} — NovaArcade`;
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', `${def.title}: ${def.tagline}. Play free instantly on NovaArcade.`);
    // Dynamic Schema.org VideoGame markup per title.
    let ld = document.getElementById('game-ld') as HTMLScriptElement | null;
    if (!ld) {
      ld = document.createElement('script');
      ld.id = 'game-ld';
      ld.type = 'application/ld+json';
      document.head.appendChild(ld);
    }
    ld.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'VideoGame',
      name: def.title,
      description: def.tagline,
      genre: def.category,
      gamePlatform: 'Web browser',
      applicationCategory: 'Game',
      operatingSystem: 'Any',
      playMode: 'SinglePlayer',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    });
    return () => {
      document.title = 'NovaArcade — Instant HTML5 Arcade Games';
    };
  }, [def]);

  if (!def) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="text-5xl">🕹️</div>
        <h1 className="font-display text-2xl">Game not found</h1>
        <Link to="/" className="rounded-xl bg-neon-cyan px-5 py-2.5 font-black uppercase text-void">
          Back to arcade
        </Link>
      </div>
    );
  }

  return <GameShell key={def.id} def={def} />;
}
