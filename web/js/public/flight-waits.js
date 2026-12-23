// A shared flight's page (flight-page.js) between Play and its picture: the painting the page opened on goes back to a breath of itself, and its washes are
// laid again from the sky down to the land, by the files that have really come and the picture that's really made; then the live one is washed over it. The game
// opens the same way (js/fly-paper.js, a classic script with nothing to import: the washes here are its). Never a bar, a percent or a step on a timer, and
// never back. After a moment, one quiet line; a screen reader has a progress bar from the start. Only opacity moves, which stays smooth on a busy page.

import { FILES } from './flight-files.js';

const AMOUNT = 0.62; // how much of the whole painting there is: thin paint
const BREATH = 0.3; // and of that, how much is there before anything is laid
const WASH = 900; // ms for a wash to take up what's been laid
const SLOW = 2500; // ms before the quiet line
const SHARE = 0.7; // of the painting is laid by the files, where they're waited for; the rest by the live picture as it's made
const LIBRARY = 20; // three.js's two files, as many times a module's size
// From the first to the last: left, top, width and height in hundredths of the sheet, each soft to its edge.
const WASHES = [[-30, -22, 85, 58], [38, -24, 92, 56], [2, 2, 96, 44], [-34, 20, 88, 44], [46, 24, 90, 42], [4, 36, 92, 40], [-32, 50, 90, 44], [42, 54, 92, 44], [-6, 68, 78, 56], [40, 74, 92, 52]];
const SOFT = 'radial-gradient(closest-side, #000 12%, rgba(0, 0, 0, 0.86) 32%, rgba(0, 0, 0, 0.5) 56%, rgba(0, 0, 0, 0.16) 80%, transparent)'; // i18n-ignore: styles
const WHOLE = { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', maxWidth: 'none', objectFit: 'cover' };

/** All the files the picture needs, asked for at once instead of an import at a time; `told(0 to 1)` hears how much of them is here. */
function fetchAll(told) {
    if (navigator.serviceWorker?.controller) return; // it answers the imports itself, and these would be fetched twice (js/preload.js)
    const { integrity = {} } = JSON.parse(document.querySelector('script[type="importmap"]')?.textContent ?? '{}');
    const libraries = Object.keys(integrity).filter((address) => address.includes('/three@'));
    const whole = FILES.length + libraries.length * LIBRARY;
    let here = 0;
    const ask = (href, size, extra = {}) => {
        const link = Object.assign(document.createElement('link'), { rel: 'modulepreload', href, ...extra });
        link.addEventListener('load', () => told((here += size) / whole));
        document.head.append(link);
    };
    FILES.forEach((file) => ask(file, 1));
    libraries.forEach((address) => ask(address, LIBRARY, { integrity: integrity[address], crossOrigin: 'anonymous' }));
}

/** `picture`: the painting, or null; `canvas`: the live one, over it; `says`: the quiet line; `still`: less motion asked for. */
export function flightWaits({ picture, canvas, says, still }) {
    let asked = false;
    let share = SHARE;
    let files = 0;
    let made = 0;
    let laid = 0;
    let waiting = null; // what's on the page while it's waited for: { bar, line, sheet, washes, all, stop }

    function filled() {
        laid = Math.max(laid, Math.min(1, share * files + (1 - share) * made)); // never back
        if (!waiting) return;
        waiting.bar.setAttribute('aria-valuenow', Math.floor(laid * 10) * 10);
        waiting.washes?.forEach((wash, i) => (wash.style.opacity = Math.max(0, Math.min(1, (laid * (WASHES.length + 0.6) - i) / 1.6)))); // each begins before the last is done
        if (waiting.all) waiting.all.style.opacity = Math.max(0, (laid - 0.6) / 0.4);
    }

    /** The washes, on a sheet between the painting and the live picture: the same painting in the same place, seen through each. */
    function lay(image) {
        const takes = { opacity: 0, transition: `opacity ${still ? 300 : WASH}ms ease-out` };
        const copy = (style) => {
            const el = Object.assign(image.cloneNode(), { alt: '' });
            if (image.currentSrc) el.src = image.currentSrc;
            Object.assign(el.style, WHOLE, style);
            return el;
        };
        const sheet = document.createElement('div');
        sheet.setAttribute('aria-hidden', 'true');
        Object.assign(sheet.style, { position: 'absolute', inset: 0, overflow: 'hidden', opacity: AMOUNT, transition: 'opacity 0.7s ease' });
        const washes = WASHES.map(([left, top, width, height]) => {
            const wash = document.createElement('div');
            Object.assign(wash.style, { position: 'absolute', overflow: 'hidden', left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, maskImage: SOFT, webkitMaskImage: SOFT }, takes);
            wash.append(copy({ left: `${(-left / width) * 100}%`, top: `${(-top / height) * 100}%`, width: `${1e4 / width}%`, height: `${1e4 / height}%`, opacity: 1, transition: 'opacity 1.6s ease-in-out' }));
            return wash;
        });
        const all = copy(takes); // the last of it, over their seams
        sheet.append(...washes, all);
        canvas.before(sheet);
        sheet.getBoundingClientRect(); // laid out bare first, so its washes come softly
        Object.assign(waiting, { sheet, washes, all });
        filled();
        // The wash being laid is still wet, and glistens a little: alive while a large file is on its way, and saying nothing of how far it is.
        let on = false;
        const wetting = still ? 0 : setInterval(() => { // for the picture, never audio
            on = !on;
            const wet = washes.findLast((wash) => wash.style.opacity > 0 && wash.style.opacity < 1);
            washes.forEach((wash) => (wash.firstChild.style.opacity = on && wash === wet ? 0.6 : 1));
        }, 1600);
        waiting.stop.push(() => clearInterval(wetting));
    }

    return {
        /** A picture is begun. `needed`: its files are still to come. */
        fresh(needed) {
            [made, laid] = [0, 0];
            [share, files] = needed ? [SHARE, files] : [0, 1];
            if (!needed || asked) return;
            asked = true;
            fetchAll((k) => {
                files = Math.max(files, k);
                filled();
            });
        },
        /** Its files are all here. */
        here() {
            files = 1;
            filled();
        },
        /** How much of it is made, 0 to 1 (js/kite-watercolor.js watercolorSceneSoon). */
        making(k) {
            made = k;
            filled();
        },
        /** Someone waits for it from now on. `bare`: from the paper alone, where a flight has just been. */
        begin(bare = false) {
            const bar = document.createElement('div');
            const how = { role: 'progressbar', class: 'sr-only', tabindex: -1, 'aria-label': says, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0, 'data-waits': '' }; // i18n-ignore: attributes
            Object.entries(how).forEach(([name, value]) => bar.setAttribute(name, value));
            canvas.after(bar);
            bar.focus({ preventScroll: true });
            const mine = (waiting = { bar, stop: [] });
            if (picture) {
                if (bare) Object.assign(picture.style, { transition: 'none', opacity: 0 });
                picture.getBoundingClientRect();
                Object.assign(picture.style, { transition: 'opacity 0.7s ease', opacity: AMOUNT * BREATH });
                const image = picture.querySelector('img');
                image.decode().then(() => waiting === mine && lay(image), () => console.info('The painting did not load: the paper waits bare'));
            }
            const slow = setTimeout(() => { // a wait for the page, never audio
                mine.line = Object.assign(document.createElement('p'), { className: 'fs-waits' });
                mine.line.setAttribute('aria-hidden', 'true'); // the bar says it
                mine.line.append(Object.assign(document.createElement('span'), { textContent: says }));
                bar.after(mine.line);
                mine.line.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: still ? 0 : 900 });
            }, SLOW);
            mine.stop.push(() => clearTimeout(slow));
            filled();
        },
        /** What the live picture begins on, so its coming isn't seen (js/flight-world/paper.js uLaid): the painting as it's laid here, or null. */
        under() {
            if (!waiting?.all) return null;
            const image = picture.querySelector('img');
            const { clientWidth: width, clientHeight: height } = canvas;
            const on = Object.assign(document.createElement('canvas'), { width, height });
            const size = Math.max(width / image.naturalWidth, height / image.naturalHeight);
            const [w, h] = [image.naturalWidth * size, image.naturalHeight * size];
            on.getContext('2d').drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
            return { image: on, amount: AMOUNT };
        },
        /** No longer waited for: the live picture is there, over everything here, or (`drawn` false) the painting comes back whole. */
        end(drawn) {
            if (picture) Object.assign(picture.style, { transition: 'opacity 0.7s ease', opacity: drawn ? 0 : 1 });
            if (!waiting) return;
            const { bar, line, sheet, stop } = waiting;
            waiting = null;
            stop.forEach((end) => end());
            [bar, line].forEach((el) => el?.remove());
            if (!sheet) return;
            if (drawn || !sheet.animate) return sheet.remove();
            sheet.animate([{ opacity: AMOUNT }, { opacity: 0 }], { duration: 700, easing: 'ease', fill: 'both' }).finished.then(() => sheet.remove(), () => sheet.remove());
        },
    };
}
