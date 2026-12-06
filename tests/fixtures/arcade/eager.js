// The mistake the canary exists to catch: a game imported up front.
import { games } from 'arcade:games';
import alpha from './games/alpha/index.js';

globalThis.__fixture = { games, alpha };
