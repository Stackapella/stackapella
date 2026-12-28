// The painted app (css/painted.css; docs/design-rules.md, "The painted app"): bass is violet in every theme and nothing is magenta
// (Hillel, 2026-12-24), the paper's and the night's words can be read on every ground they stand on, and the path's points are on it.
import { assert, test } from './harness.js';
import { FLIGHT, onFlight } from '/js/components/painted.js';

const text = async (path) => (await fetch(path, { cache: 'no-store' })).text();
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (hex) => rgb(hex).map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
/** A color's hue, 0 to 360. */
function hue(hex) {
    const [r, g, b] = rgb(hex).map((c) => c / 255);
    const max = Math.max(r, g, b);
    const span = max - Math.min(r, g, b) || 1;
    return ((max === r ? (g - b) / span : max === g ? 2 + (b - r) / span : 4 + (r - g) / span) * 60 + 360) % 360;
}
const tokens = (css) => Object.fromEntries([...css.matchAll(/--(?:color-)?([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));

test('painted: bass is violet in every theme, and no theme\'s accent is magenta', async () => {
    const themes = [...(await text('/css/themes.css')).matchAll(/data-theme=["']([\w-]+)["']\]\s*\{([^}]*)\}/g)].map((m) => [m[1], tokens(m[2])]).filter(([, t]) => t['part-4']);
    assert(themes.length === 8, `eight themes: ${themes.length}`);
    for (const [name, t] of themes) {
        assert(hue(t['part-4']) > 240 && hue(t['part-4']) < 275, `${name}'s bass is violet: ${t['part-4']}`);
        if (t.accent) assert(hue(t.accent) < 290 || hue(t.accent) > 345, `${name}'s accent isn't magenta: ${t.accent}`);
    }
});

/** How far apart two colors look (OKLab, times 100), to every eye or to one that doesn't see red, green or blue (Machado and others, 2009). */
const BLIND = {
    red: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    green: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
    blue: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
function seen(hex, blind) {
    const linear = rgb(hex).map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    const [r, g, b] = blind ? BLIND[blind].map((row) => Math.min(1, Math.max(0, row.reduce((sum, k, i) => sum + k * linear[i], 0)))) : linear;
    const [l, m, s] = [[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]].map((k) => Math.cbrt(k[0] * r + k[1] * g + k[2] * b));
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const apart = (a, b, blind) => 100 * Math.hypot(...seen(a, blind).map((v, i) => v - seen(b, blind)[i]));

test('painted: the eighth part is a brown, never the old magenta, and can be told from the other seven by any eye', async () => {
    const themes = [...(await text('/css/themes.css')).matchAll(/data-theme=["']([\w-]+)["']\]\s*\{([^}]*)\}/g)].map((m) => [m[1], tokens(m[2])]).filter(([, t]) => t['part-8']);
    assert(themes.length === 8, `eight themes: ${themes.length}`);
    for (const [name, t] of themes) {
        assert(hue(t['part-8']) < 50, `${name}'s eighth part is a brown: ${t['part-8']}`);
        for (const blind of [null, 'red', 'green', 'blue'])
            for (let i = 1; i < 8; i++) assert(apart(t['part-8'], t[`part-${i}`], blind) > 7.5, `${name}: part 8 and part ${i}${blind ? `, ${blind} not seen` : ''}: ${apart(t['part-8'], t[`part-${i}`], blind).toFixed(1)}`);
        for (const ground of ['ink', 'panel', 'raised']) if (t[ground] && t['part-ink-8']) assert(contrast(t['part-ink-8'], t[ground]) >= 4.5, `${name}: part 8's words on ${ground}: ${contrast(t['part-ink-8'], t[ground]).toFixed(2)}`);
    }
});

test('painted: the paper\'s and the night\'s words are readable on their grounds, sheets and wells, and on what\'s chosen', async () => {
    const css = await text('/css/painted.css');
    for (const name of ['warm-light', 'graphite-dark']) {
        const t = tokens(css.match(new RegExp(`\\[data-theme='${name}'\\] \\{([^}]*)\\}`))[1]);
        for (const ground of ['ink', 'panel', 'raised', 'pa-white', 'pa-plain', 'pa-chosen', 'pa-chosen-bar', 'pa-tint', 'pa-well'])
            for (const word of ['cream', 'muted', 'subtle', 'pa-red', 'part-ink-1', 'part-ink-2', 'part-ink-3', 'good', 'warn', 'bad'])
                assert(contrast(t[word], t[ground]) >= 4.5, `${name}: ${word} on ${ground} is ${contrast(t[word], t[ground]).toFixed(2)} to 1`);
    }
});

test('painted: a lesson path\'s rings stand along the flight, first to last, inside it', () => {
    assert(/^M/.test(FLIGHT), 'a path');
    for (const n of [1, 3, 5, 9]) {
        const at = Array.from({ length: n }, (_, i) => onFlight(i, n)).map((s) => [parseFloat(s['--x']), parseFloat(s['--y'])]);
        assert(at.every(([x, y]) => x >= 0 && x <= 100 && y >= 0 && y <= 100), `inside: ${JSON.stringify(at)}`);
        assert(at.every(([x], i) => !i || x > at[i - 1][0]), `in order: ${JSON.stringify(at)}`);
    }
});
