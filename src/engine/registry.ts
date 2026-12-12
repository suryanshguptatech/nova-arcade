/** Central game registry — add a game here and it appears across the arcade. */
import type { GameDefinition } from '../types/game';
import { NeonDashGame } from '../games/neonDash';
import { MergeBlocksGame } from '../games/mergeBlocks';
import { OrbitJumpGame } from '../games/orbitJump';
import { NeonBreakerGame } from '../games/neonBreaker';
import { CometLaunchGame } from '../games/cometLaunch';
import { FruitSlashGame } from '../games/fruitSlash';
import { NeonSnakeGame } from '../games/neonSnake';
import { BubblePopGame } from '../games/bubblePop';
import { WaterSortGame } from '../games/waterSort';
import { StarSiegeGame } from '../games/starSiege';
import { AirHockeyGame } from '../games/airHockey';
import { CricketSmashGame } from '../games/cricketSmash';

export const GAMES: GameDefinition[] = [
  { ...NeonDashGame.meta, create: () => new NeonDashGame() },
  { ...MergeBlocksGame.meta, create: () => new MergeBlocksGame() },
  { ...OrbitJumpGame.meta, create: () => new OrbitJumpGame() },
  { ...NeonBreakerGame.meta, create: () => new NeonBreakerGame() },
  { ...CometLaunchGame.meta, create: () => new CometLaunchGame() },
  { ...FruitSlashGame.meta, create: () => new FruitSlashGame() },
  { ...NeonSnakeGame.meta, create: () => new NeonSnakeGame() },
  { ...BubblePopGame.meta, create: () => new BubblePopGame() },
  { ...WaterSortGame.meta, create: () => new WaterSortGame() },
  { ...StarSiegeGame.meta, create: () => new StarSiegeGame() },
  { ...AirHockeyGame.meta, create: () => new AirHockeyGame() },
  { ...CricketSmashGame.meta, create: () => new CricketSmashGame() },
];

export const getGame = (id: string) => GAMES.find((g) => g.id === id);
export const trendingGames = () => GAMES.filter((g) => g.trending);
export const gamesByCategory = (cat?: string) =>
  cat && cat !== 'all' ? GAMES.filter((g) => g.category === cat) : GAMES;
