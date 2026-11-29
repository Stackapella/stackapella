// A director's set link, the picker (/set; server/resources/views/site/set-picker.blade.php, behind set_links): find a song,
// tick the whole song or its parts (up to 20, in the order ticked: the set keeps the director's order), then Make the
// link posts sets.create to our own API (cross-host on the hosted service, no cookies) and shows the link with Copy,
// Open the page and Print the handout. Nothing about the choir is asked for or sent: only songs and parts.

const MOST = 20;
const form = document.querySelector('[data-set-picker]');

if (form) {
    const boxes = [...form.querySelectorAll('[data-set-item]')];
    const count = form.querySelector('[data-set-count]');
    const make = form.querySelector('[data-set-make]');
    const error = form.querySelector('[data-set-error]');
    const result = document.querySelector('[data-set-result]');
    const chosen = []; // the boxes ticked, in order
    const label = make.textContent;

    const say = (words) => {
        error.textContent = words ?? '';
        error.hidden = !words;
    };
    const paint = () => {
        const n = chosen.length;
        const words = (n === 1 ? count.dataset.one : count.dataset.many).replace(':count', String(n));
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
                body: JSON.stringify({ items: chosen.map((box) => ({ song: box.dataset.song, part: box.dataset.part || null })), locale: form.dataset.locale === 'es' ? 'es' : 'en' }),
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
    selectOnFocus(result.querySelector('[data-set-url]'));
    paint();
}

function selectOnFocus(field) {
    field?.addEventListener('focus', () => field.select());
}
