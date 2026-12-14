// The reference index's table (site/reference-index.blade.php, /intervals and /chords): each row's play button swaps the
// player to that row's card and plays it (index-plays.js). No import map (public_imports_check.py).

import { indexPlays } from './index-plays.js';
import * as cards from './reference-cards.js';

const stage = document.querySelector('.sx-ref-player [data-tool]');
indexPlays((el, options) => cards[stage.dataset.mount](el, options)).catch((error) => console.error('The reference rows could not start', error));
