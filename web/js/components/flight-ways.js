// The ways on from Fly the Song's end card, never more than three (docs/design-rules.md, "The end card's tiles"; Hillel's own design, 2026-12-23):
// each a small tile of the card's paper with a picture. Their own flight's is a still of its fireworks (views/kite.js keeps one), a song's its land
// (icons/fly/lands/, by tool/fly_lands.py), and a part's its rings, drawn here. With no picture to be had, or a line too slow for one, the drawn one stands in.

import { t } from '../i18n.js';
import { WORLDS, worldFor } from '../flight-world/worlds.js';

const SAND = '#ecdfc8';
const thrifty = () => navigator.connection?.saveData === true || /(^|-)2g$/.test(String(navigator.connection?.effectiveType ?? ''));

/**
 * Which part of a flight's canvas makes its still, 9 by 16: the plane a little past the middle and just under it, between Share's play sign and the words
 * on the picture (flight-share.js). `plane` is where it is, 0 to 1 across and down. Null when that leaves too little of the canvas, or puts it at an edge.
 */
export function stillBox(plane, { width, height }) {
    const [across, down] = [((plane.left + plane.right) / 2) * width, ((plane.top + plane.bottom) / 2) * height];
    const tall = Math.min(height * 0.7, (width * 16) / 9, down / 0.55, (height - down) / 0.45);
    const wide = (tall * 9) / 16;
    if (!(tall >= height * 0.4)) return null;
    const x = Math.max(0, Math.min(width - wide, across - wide * 0.58));
    const at = (across - x) / wide;
    return at > 0.25 && at < 0.75 ? { x, y: down - tall * 0.55, wide, tall } : null;
}

/** The picture of the land a song (`{ id, genre }`) is flown over, or null on a line it isn't worth. */
export function landOf(song) {
    const world = worldFor(song);
    return WORLDS[world] && !thrifty() ? `/icons/fly/lands/${world}.webp` : null;
}

/** Rings to fly through, at night: `rings` a part's, under the tune's notes; `line` a few, with the way through them. */
const DRAWN = {
    rings: '<g stroke="#f09a5e" stroke-width="4"><path d="M8 19h10M23 14h10M38 19h10"/></g><path d="M4 41q8 1 15-3t18 0 15 1" stroke="#d9543a" stroke-width="2"/><g stroke="#a99bf5" stroke-width="3"><circle cx="13" cy="40" r="5.5"/><circle cx="28" cy="35" r="5.5"/><circle cx="43" cy="39" r="5.5"/></g>',
    line: '<path d="M3 40c9 2 11-14 25-13s14-9 25-12" stroke="#d9543a" stroke-width="2.5"/><g stroke="#f0c25e" stroke-width="3"><circle cx="13" cy="37" r="6"/><circle cx="28" cy="27" r="6"/><circle cx="43" cy="19" r="6"/></g>',
    learn: '<path d="M6 18h44M6 25h44M6 32h44M6 39h44" stroke="#8f97cf" stroke-width="1"/><g fill="#f0c25e" stroke="none"><ellipse cx="16" cy="35.5" rx="4.2" ry="3.2"/><ellipse cx="29" cy="28.5" rx="4.2" ry="3.2"/><ellipse cx="42" cy="21.5" rx="4.2" ry="3.2"/></g><path d="M20 35V20M33 28V13M38 22v15" stroke="#f0c25e" stroke-width="1.8"/>',
};

export const FlightWays = {
    // ways: [{ key, name, picture, drawn, href, target, off, plus, attrs, go }], in the order they matter. `plus`: it needs Plus, which the tile says. `attrs` go on the tile itself, `said` is a longer name where the short one leaves something out.
    props: { ways: { type: Array, required: true }, dress: { type: Object, required: true }, wide: Boolean, low: Boolean },
    data: () => ({ lost: {} }), // pictures that didn't come
    setup: () => ({ DRAWN, SAND }),
    methods: {
        shown(way) {
            return way.picture && !this.lost[way.picture] ? way.picture : null;
        },
        t,
    },
    template: `
        <div class="grid" :class="low ? 'mt-2' : 'mt-3'" :style="{ gap: wide ? '10px' : '8px', gridTemplateColumns: 'repeat(' + ways.length + ', minmax(0, 1fr))', fontFamily: dress.font }" data-kite-ways>
            <component :is="way.href ? 'a' : 'button'" v-for="way in ways" :key="way.key" :type="way.href ? null : 'button'" :href="way.href ?? null" :target="way.href ? way.target : null" :disabled="way.href ? null : !!way.off" v-bind="way.attrs" :aria-label="way.said ?? null"
                class="flex items-center font-bold" :class="wide ? 'text-start' : 'flex-col text-center'" :style="{ background: SAND, borderRadius: '14px', padding: low ? '4px' : '6px', minHeight: '44px', gap: wide ? '10px' : '4px', color: 'inherit', textDecoration: 'none', justifyContent: low ? 'center' : 'flex-start' }" @click="way.go">
                <span v-if="!low" class="block shrink-0 overflow-hidden" :style="{ width: wide ? '56px' : '100%', height: wide ? '56px' : 'clamp(32px, 7dvh, 56px)', borderRadius: '9px', background: '#1d2a5c' }" aria-hidden="true">
                    <img v-if="shown(way)" :src="shown(way)" alt="" loading="lazy" decoding="async" class="block h-full w-full" style="object-fit: cover;" @error="lost[way.picture] = true" />
                    <svg v-else viewBox="0 0 56 56" preserveAspectRatio="xMidYMid meet" fill="none" stroke-linecap="round" class="block h-full w-full" v-html="DRAWN[way.drawn] ?? DRAWN.rings" />
                </span>
                <span class="min-w-0" :style="{ fontSize: low ? '12.5px' : wide ? '15px' : '14px', lineHeight: 1.2, overflowWrap: 'anywhere', textWrap: 'balance' }">{{ way.name }}<template v-if="way.plus"> <span class="inline-block px-1.5 text-xs font-bold" style="border-radius: 6px;" :style="{ border: '1.5px solid ' + dress.line }" data-kite-plus>{{ t('home.plus') }}</span></template></span>
            </component>
        </div>`,
};
