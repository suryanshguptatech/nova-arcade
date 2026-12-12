/** Cosmetic catalog — themes (canvas accents) and avatars. Prices in coins. */

export interface Cosmetic {
  id: string;
  name: string;
  price: number; // 0 = free
  currency: 'coins' | 'gems';
  /** Emoji for avatars, hex accent for themes. */
  visual: string;
}

export const THEMES: Cosmetic[] = [
  { id: 'cyan', name: 'Nova Cyan', price: 0, currency: 'coins', visual: '#00e5ff' },
  { id: 'pink', name: 'Synth Pink', price: 150, currency: 'coins', visual: '#ff2d95' },
  { id: 'lime', name: 'Toxic Lime', price: 150, currency: 'coins', visual: '#a3ff12' },
  { id: 'amber', name: 'Solar Amber', price: 300, currency: 'coins', visual: '#ffb020' },
  { id: 'purple', name: 'Void Purple', price: 300, currency: 'coins', visual: '#a855f7' },
  { id: 'gold', name: 'Champion Gold', price: 12, currency: 'gems', visual: '#ffd700' },
  { id: 'coral', name: 'Coral Reef', price: 400, currency: 'coins', visual: '#ff6b57' },
  { id: 'ice', name: 'Deep Ice', price: 400, currency: 'coins', visual: '#7dd3fc' },
];

export const AVATARS: Cosmetic[] = [
  { id: 'rocket', name: 'Rocket', price: 0, currency: 'coins', visual: '🚀' },
  { id: 'ufo', name: 'UFO', price: 100, currency: 'coins', visual: '🛸' },
  { id: 'robot', name: 'Bot', price: 100, currency: 'coins', visual: '🤖' },
  { id: 'ghost', name: 'Ghost', price: 250, currency: 'coins', visual: '👻' },
  { id: 'diamond', name: 'Diamond', price: 8, currency: 'gems', visual: '💎' },
  { id: 'ninja', name: 'Ninja', price: 200, currency: 'coins', visual: '🥷' },
  { id: 'cat', name: 'Cat', price: 350, currency: 'coins', visual: '🐱' },
  { id: 'alien', name: 'Alien', price: 350, currency: 'coins', visual: '👽' },
  { id: 'skull', name: 'Skull', price: 15, currency: 'gems', visual: '💀' },
];

export const findTheme = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0];
export const findAvatar = (id: string) => AVATARS.find((a) => a.id === id) ?? AVATARS[0];
