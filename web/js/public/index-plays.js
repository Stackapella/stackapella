// An index page's play buttons (the reference indexes /intervals and /chords, site/reference-index.blade.php; the warm-ups,
// site/warmups.blade.php): each row or card has a small play button that swaps the player at the top to that item and
// plays it, in place, while the item's name still opens its page. page.js mounts the featured item on the stage; a
// button stops whichever is there, mounts the item's own (the page's words with the item's own, such as a chord's symbol
// and tones), sets the player's heading to the item, and presses the player's first play. No import map
// (public_imports_check.py).

function json(el) {
    try {
        return el ? JSON.parse(el.textContent) ?? {} : {};
    } catch (error) {
        console.error('The index items could not be read', error);
        return {};
    }
}

/**
 * The player's heading as the item's: its name and its link (the item's own, as the page wrote it: /es/... in Spanish),
 * and its cells when the heading has them (the second hidden when it has none).
 */
function heading(head, item, href) {
    if (!head) return;
    const link = head.querySelector('[data-ref-link]');
    if (link) {
        link.href = href;
        link.firstChild.nodeValue = `${item.name} `;
    }
    const first = head.querySelector('[data-ref-cell="0"]');
    if (first) first.textContent = item.cells?.[0] ?? '';
    const line = head.querySelector('[data-ref-cell="1"]');
    if (line) {
        const cell = item.cells?.[1] ?? '';
        line.textContent = cell;
        line.parentElement.hidden = cell === '' || cell === '-';
    }
}

/** Wires the page's [data-ref-play] buttons to `mount` (the player's own mount function). */
export async function indexPlays(mount) {
    const stage = document.querySelector('.sx-ref-player [data-tool]');
    const head = document.querySelector('[data-ref-head]');
    const buttons = [...document.querySelectorAll('[data-ref-play]')];
    if (!stage || buttons.length === 0) return;
    const items = json(document.querySelector('[data-ref-plays]'));
    const featured = head?.querySelector('[data-ref-link]')?.getAttribute('href')?.split('/').pop() ?? null;
    // The player's key control in the brand row (the warm-ups' tempo), when the stage uses it: emptied before a swap.
    const keySlot = 'keyed' in stage.dataset ? document.querySelector('[data-tool-key]') : null;
    const mark = (slug) => {
        for (const b of buttons) b.toggleAttribute('data-on', b.dataset.refPlay === slug);
    };
    if (stage.dataset.state !== 'ready') await new Promise((resolve) => stage.addEventListener('tool-ready', resolve, { once: true }));
    const words = stage.toolWords ?? {};
    let handle = stage.toolHandle ?? null;
    let current = featured;
    mark(current);
    for (const b of buttons) {
        b.hidden = false;
        b.addEventListener('click', () => {
            const slug = b.dataset.refPlay;
            const item = items[slug];
            if (!item) return;
            if (slug !== current) {
                handle?.stop?.();
                keySlot?.replaceChildren();
                handle = mount(stage, { words: { ...words, ...(item.card ?? {}) }, keySlot, ...item.data });
                stage.toolHandle = handle;
                heading(head, item, b.nextElementSibling?.getAttribute('href') ?? '');
                current = slug;
                mark(slug);
            }
            stage.querySelector('[data-ui="ref-play"], [data-ui="tool-primary"]')?.click();
        });
    }
}
