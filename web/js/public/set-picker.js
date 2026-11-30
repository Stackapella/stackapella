// A director's set link, the picker (/set; server/resources/views/site/set-picker.blade.php, behind set_links): find a song,
// tick the whole song or its parts (up to 20, in the order ticked: the set keeps the director's order), then Make the
// link posts sets.create to our own API (cross-host on the hosted service, no cookies) and shows the link with Copy,
// Open the page and Print the handout, and Share with a message a singer sends their director. Opened from a part page's
// set line (?song=), that song's parts come ticked. Nothing about the choir is asked for or sent: only songs and parts,
// and the page's own ?ref= tag (part-page-set), so a set made from there can be counted as theirs.
import { countAnon } from './count.js';

const MOST = 20;
const form = document.querySelector('[data-set-picker]');

if (form) {
    const boxes = [...form.querySelectorAll('[data-set-item]')];
    const count = form.querySelector('[data-set-count]');
    const make = form.querySelector('[data-set-make]');
    const error = form.querySelector('[data-set-error]');
    const result = document.querySelector('[data-set-result]');
    const chosen = boxes.filter((box) => box.checked); // the boxes ticked, in order (a part page's song comes ticked)
    const ref = new URLSearchParams(location.search).get('ref');
    const label = make.textContent;

    const say = (words) => {
        error.textContent = words ?? '';
        error.hidden = !words;
    };
    const paint = () => {
        const n = chosen.length;
        // Only parts ticked: "4 parts chosen"; a whole song among them, as many things chosen.
        const parts = n > 0 && chosen.every((box) => box.dataset.part);
        const words = (parts ? (n === 1 ? count.dataset.partsOne : count.dataset.partsMany) : n === 1 ? count.dataset.one : count.dataset.many).replace(':count', String(n));
        count.firstChild.textContent = `${words} `;
        for (const box of boxes) box.disabled = !box.checked && n >= MOST;
    };

    for (const box of boxes) {
        box.addEventListener('change', () => {
            const at = chosen.indexOf(box);
            if (box.checked && at < 0) chosen.push(box);
            if (!box.checked && at >= 0) chosen.splice(at, 1);
            say('');
            paint();
        });
    }

    // Find a song: the songs whose title has what's typed (accents and case aside).
    const plain = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    form.querySelector('[data-set-search]')?.addEventListener('input', (event) => {
        const wanted = plain(event.target.value);
        for (const song of form.querySelectorAll('[data-set-song]')) song.hidden = wanted !== '' && !plain(song.dataset.title ?? '').includes(wanted);
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!chosen.length) {
            say(error.dataset.empty);
            return;
        }
        say('');
        make.disabled = true;
        make.setAttribute('aria-busy', 'true');
        make.textContent = make.dataset.making;
        try {
            const response = await fetch(`${form.dataset.api ?? ''}/api/sets`, {
                method: 'POST',
                credentials: 'omit',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ items: chosen.map((box) => ({ song: box.dataset.song, part: box.dataset.part || null })), locale: form.dataset.locale === 'es' ? 'es' : 'en', ...(/^[a-z0-9-]{1,40}$/.test(ref ?? '') ? { ref } : {}) }),
            });
            if (response.status === 429) {
                say(error.dataset.limit);
                return;
            }
            const url = response.ok ? (await response.json())?.data?.url : null;
            if (typeof url !== 'string' || !url.startsWith('http')) {
                console.warn('The set was not made', response.status); // i18n-ignore
                say(error.dataset.generic);
                return;
            }
            show(url);
        } catch (failure) {
            console.warn('The set was not made', failure); // i18n-ignore
            say(error.dataset.generic);
        } finally {
            make.disabled = false;
            make.removeAttribute('aria-busy');
            make.textContent = label;
        }
    });

    function show(url) {
        result.querySelector('[data-set-url]').value = url;
        result.querySelector('[data-set-open]').href = url;
        result.querySelector('[data-set-print]').href = `${url}/print`;
        result.hidden = false;
        result.focus();
        result.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }

    const copy = result.querySelector('[data-set-copy]');
    const copyLabel = copy.textContent;
    copy.addEventListener('click', async () => {
        const field = result.querySelector('[data-set-url]');
        try {
            await navigator.clipboard.writeText(field.value);
            copy.textContent = copy.dataset.copied;
            setTimeout(() => (copy.textContent = copyLabel), 2000);
        } catch (failure) {
            console.info('Copy fell back to selecting the link', failure?.name); // i18n-ignore
            field.select();
        }
    });
    // Share: the device's share sheet with the singer's message to their director (the songs in the set, then the link),
    // else that message copied. Counted as sh:page-set.<sheet|copy>, nothing else.
    const share = result.querySelector('[data-set-share]');
    const shareLabel = share?.textContent;
    share?.addEventListener('click', async () => {
        const url = result.querySelector('[data-set-url]').value;
        const titles = [...new Set(chosen.map((box) => box.closest('fieldset')?.querySelector('legend')?.textContent.trim()).filter(Boolean))];
        // One song by name, two as "Silent Night and Abide with Me", three or more as the first and how many more.
        const text = (titles.length > 2
            ? share.dataset.more.replace(':song', titles[0]).replace(':count', String(titles.length - 1))
            : titles.length === 2
                ? share.dataset.many.replace(':songs', share.dataset.and.replace(':rest', titles[0]).replace(':last', titles[1]))
                : share.dataset.one.replace(':song', titles[0] ?? '')).replace(':link', url);
        if (navigator.share) {
            try {
                await navigator.share({ title: share.dataset.title, text });
                countAnon('sh:page-set.sheet');
                return;
            } catch (failure) {
                if (failure?.name === 'AbortError') return; // closed without sharing
            }
        }
        try {
            await navigator.clipboard.writeText(text);
            countAnon('sh:page-set.copy');
            share.textContent = share.dataset.copied;
            setTimeout(() => (share.textContent = shareLabel), 2000);
        } catch (failure) {
            console.info('Share fell back to the link alone', failure?.name); // i18n-ignore
        }
    });
    selectOnFocus(result.querySelector('[data-set-url]'));
    paint();
}

function selectOnFocus(field) {
    field?.addEventListener('focus', () => field.select());
}
