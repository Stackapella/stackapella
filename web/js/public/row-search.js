// The site's row lists (site/r/_rows) and the search over them (site/r/_search; Hillel's 2026-12 redesigns, C14 and
// C26). A list may show only its first rows (`data-search-first`, What's new's newest 12) with "Show all" under it
// (`[data-rows-more="<name>"]`); a search always looks through every row, and a link to a row further down (its #id)
// shows them all. The search shows only the rows whose words hold every word typed, says how many show, and says so when
// none do. Nothing reloads and nothing is kept. Without this script every row shows. Each list is
// `[data-search-list="<name>"]` with its rows `[data-search-row]` (words in `data-text`, lower case); its search is
// `[data-row-search="<name>"]`. A screen reader hears the count after the visitor types, never on load. Everything
// follows the visitor's input: no timers.

/** "3 updates": the words carry their own plural forms ({0} ...|{1} ...|[2,*] ...), as the courses page's do. */
function countWords(words, n) {
    const forms = words.split('|');
    const pick = forms.find((f) => f.startsWith(`{${n}}`)) ?? forms.find((f) => f.startsWith('[2,*]')) ?? '';
    return pick.replace(/^(\{\d+\}|\[\d+,\*\])\s*/, '').replace(':count', String(n));
}

for (const list of document.querySelectorAll('[data-search-list]')) {
    const name = list.dataset.searchList;
    const rows = [...list.querySelectorAll('[data-search-row]')];
    const first = Number(list.dataset.searchFirst) || rows.length;
    const more = document.querySelector(`[data-rows-more="${name}"]`);
    const bar = document.querySelector(`[data-row-search="${name}"]`);
    const input = bar?.querySelector('[data-row-search-input]');
    const count = bar?.querySelector('[data-row-search-count]');
    const empty = document.querySelector(`[data-row-search-empty="${name}"]`);
    let all = first >= rows.length;

    const apply = () => {
        const words = (input?.value ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
        let shown = 0;
        rows.forEach((row, i) => {
            const text = row.dataset.text ?? '';
            // Searching looks through every row; otherwise the first ones, until Show all.
            row.hidden = !(words.every((w) => text.includes(w)) && (all || words.length > 0 || i < first));
            if (!row.hidden) shown += 1;
        });
        if (more) more.hidden = all || words.length > 0;
        if (count) {
            count.hidden = words.length === 0;
            count.textContent = words.length === 0 ? '' : countWords(count.dataset.words ?? '', shown);
        }
        if (empty) empty.hidden = shown > 0;
    };

    // A link to a row past the first ones shows them all, so it lands.
    const opened = () => {
        const at = rows.findIndex((row) => row.id && `#${row.id}` === location.hash);
        if (at >= first && !all) {
            all = true;
            apply();
            rows[at].scrollIntoView();
        }
    };

    more?.addEventListener('click', () => {
        all = true;
        apply();
        rows[first]?.querySelector('a')?.focus();
    });
    input?.addEventListener('input', apply);
    window.addEventListener('hashchange', opened);
    apply();
    opened();
}
