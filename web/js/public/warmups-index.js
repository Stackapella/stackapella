// The warm-ups' index (site/warmups.blade.php): each warm-up's play button swaps the player to that warm-up and starts
// it (index-plays.js). No import map (public_imports_check.py).

import { indexPlays } from './index-plays.js';
import { mountWarmupPlayer } from './tools/warmup-player.js';

indexPlays(mountWarmupPlayer).catch((error) => console.error('The warm-ups could not start', error));
