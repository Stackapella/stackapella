// The reference index's table (site/reference-index.blade.php, /intervals and /chords): each row has a small play button
// that swaps the player above to that row's card and plays it, in place, while the row's name still opens its page.
// page.js mounts the featured card on the stage; a row's button stops whichever card is there, mounts the row's own
// (the family's words with the row's own, such as a chord's symbol and tones), sets the player's heading to the row, and
// presses the card's first play. No import map (public_imports_check.py).

import * as cards from './reference-cards.js';

const stage = document.querySelector('.sx-ref-player [data-tool]');
const head = document.querySelector('[data-ref-head]');
const buttons = [...document.querySelectorAll('[data-ref-play]')];

function json(el) {
    try {
        return el ? JSON.parse(el.textContent) ?? {} : {};
    } catch (error) {
        console.error('The reference rows could not be read', error);
        return {};
    }
}

const plays = json(document.querySelector('[data-ref-plays]'));
const featured = head?.querySelector('[data-ref-link]')?.getAttribute('href')?.split('/').pop() ?? null;

/**
 * The player's heading as the row's: its name and its link (the row's own, as the page wrote it: /es/... in Spanish), and
 * its first two cells (the second hidden when it has none).
 */
function heading(row, href) {
    if (!head) return;
    const link = head.querySelector('[data-ref-link]');
    link.href = href;
    link.firstChild.nodeValue = `${row.name} `;
    head.querySelector('[data-ref-cell="0"]').textContent = row.cells[0] ?? '';
    const line = head.querySelector('[data-ref-cell="1"]');
    const cell = row.cells[1] ?? '';
    if (line) {
        line.textContent = cell;
        line.parentElement.hidden = cell === '' || cell === '-';
    }
}

function mark(slug) {
    for (const b of buttons) b.toggleAttribute('data-on', b.dataset.refPlay === slug);
}

async function start() {
    if (!stage || buttons.length === 0) return;
    if (stage.dataset.state !== 'ready') await new Promise((resolve) => stage.addEventListener('tool-ready', resolve, { once: true }));
    const words = stage.toolWords ?? {};
    let handle = stage.toolHandle ?? null;
    let current = featured;
    mark(current);
    for (const b of buttons) {
        b.hidden = false;
        b.addEventListener('click', () => {
            const slug = b.dataset.refPlay;
            const row = plays[slug];
            if (!row) return;
            if (slug !== current) {
                handle?.stop?.();
                handle = cards[stage.dataset.mount](stage, { words: { ...words, ...row.card }, ...row.data });
                stage.toolHandle = handle;
                heading(row, b.nextElementSibling?.getAttribute('href') ?? '');
                current = slug;
                mark(slug);
            }
            stage.querySelector('[data-ui="ref-play"]')?.click();
        });
    }
}

start().catch((error) => console.error('The reference rows could not start', error));
