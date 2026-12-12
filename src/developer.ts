/**
 * Developer signature — the name behind the code.
 * Single source of truth for the console easter egg, in-game watermark,
 * footer credit and the "About the Dev" badge.
 */
export const DEVELOPER = {
  name: 'Suryansh Gupta',
  displayName: 'SURYANSH GUPTA',
  portfolio: 'https://suryanshgupta-sigma.vercel.app/',
  github: 'https://github.com/suryanshguptatech',
  linkedin: 'https://www.linkedin.com/in/suryansh-gupta-615555436',
  email: 'suryanshguptatech789@gmail.com',
  tagline: 'No bulky engines used, JUST VIBE.',
  year: '2025',
} as const;

const NEON = '#00ffcc';

/** ASCII-art signature printed to the developer console (F12) on every load. */
export function printDeveloperSignature(): void {
  if (typeof console === 'undefined' || typeof console.log !== 'function') return;

  const inner = 68;
  const rule = '═'.repeat(inner);
  const row = (label: string, value: string) => `║   ${label.padEnd(12)}${value.padEnd(inner - 15)}║`;
  const banner = [
    '',
    `╔${rule}╗`,
    `║${'  NOVA ARCADE  ·  built from scratch, one frame at a time'.padEnd(inner)}║`,
    `╟${'─'.repeat(inner)}╢`,
    row('DEVELOPER', DEVELOPER.displayName),
    row('PORTFOLIO', DEVELOPER.portfolio),
    row('GITHUB', DEVELOPER.github),
    row('LINKEDIN', 'www.linkedin.com/in/suryansh-gupta-615555436'),
    `╟${'─'.repeat(inner)}╢`,
    `║${`  ${DEVELOPER.tagline}`.padEnd(inner)}║`,
    `╚${rule}╝`,
  ].join('\n');

  const box = `color:${NEON};font-weight:700;font-family:"Cascadia Code","SFMono-Regular",Consolas,Menlo,monospace;font-size:12px;line-height:1.35;text-shadow:0 0 8px rgba(0,255,204,.35)`;
  const link = 'color:#60a5fa;font-weight:700;font-family:Consolas,Menlo,monospace;text-decoration:underline';
  const note = 'color:#ffb020;font-style:italic;font-weight:600;font-family:Consolas,Menlo,monospace';

  console.log(`%c${banner}`, box);
  console.log('%cPortfolio → %c' + DEVELOPER.portfolio, note, link);
  console.log('%cGitHub    → %c' + DEVELOPER.github, note, link);
  console.log('%cLinkedIn  → %c' + DEVELOPER.linkedin, note, link);
  console.log(
    `%cSay hi → %c${DEVELOPER.email}`,
    note,
    `color:${NEON};font-weight:700;font-family:Consolas,Menlo,monospace;text-decoration:underline`,
  );
}
