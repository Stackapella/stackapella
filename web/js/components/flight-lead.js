// The way in, on Fly the Song's start (views/kite.js; docs/design-rules.md, "Fly the Song's look"): the first ring breathes softly, and a few dots go from
// the plane to its middle. Over the painting and under everything else, and only there: in the air a ring's own light says how it's going.

const TRIES = 20; // the painting may still be washing in
const EVERY = 300; // ms
const DOTS = 9;
const APART = 13; // px between two at the least: fewer of them where the ring is close
const NOSE = { along: 0.83, down: 0.16 }; // where the plane's nose is in its box on the grass, from the side its tail is on and from the top

/** `sight()`: scene.inSight(), or null while the picture isn't all there. */
export const FlightLead = {
    props: { sight: { type: Function, required: true } },
    data: () => ({ ring: null, dots: [] }),
    mounted() {
        this.look();
        addEventListener('resize', this.again);
    },
    beforeUnmount() {
        clearTimeout(this.next);
        removeEventListener('resize', this.again);
    },
    methods: {
        /** Another shape of the screen: where they are now, once the picture has it too. */
        again() {
            this.ring = null;
            clearTimeout(this.next);
            this.next = setTimeout(() => this.look(), EVERY);
        },
        look(tries = TRIES) {
            const seen = this.sight();
            const [wide, tall] = [this.$el.parentElement?.clientWidth ?? innerWidth, this.$el.parentElement?.clientHeight ?? innerHeight];
            const px = ({ left, right, top, bottom }) => ({ x: ((left + right) / 2) * wide, y: ((top + bottom) / 2) * tall, r: Math.min((right - left) * wide, (bottom - top) * tall) / 2 });
            if (!seen?.ahead) { // the start's own ring; the song's aren't out yet
                if (tries) this.next = setTimeout(() => this.look(tries - 1), EVERY);
                return;
            }
            const ring = px(seen.ahead);
            const { left, right, top, bottom } = seen.plane;
            const along = ring.x >= (left + 0.4 * (right - left)) * wide ? NOSE.along : 1 - NOSE.along;
            const nose = { x: (left + along * (right - left)) * wide, y: (top + NOSE.down * (bottom - top)) * tall };
            const far = Math.hypot(ring.x - nose.x, ring.y - nose.y);
            const from = Math.min(1, 12 / Math.max(1, far)); // a gap before the first
            const many = Math.min(DOTS, 1 + Math.floor((far * (1 - from)) / APART));
            this.ring = ring;
            this.dots = many < 3 ? [] : Array.from({ length: many }, (_, i) => from + ((1 - from) * i) / (many - 1)).map((k) => ({
                x: nose.x + (ring.x - nose.x) * k,
                y: nose.y + (ring.y - nose.y) * k - Math.sin(Math.PI * k) * far * 0.06, // a little over the straight line, as it flies
                r: 2.2 + 1.6 * k,
            }));
        },
    },
    template: `
        <div class="fly-lead" aria-hidden="true" data-flight-lead>
            <template v-if="ring">
                <div class="fly-halo" :style="{ left: ring.x + 'px', top: ring.y + 'px', width: 2.7 * ring.r + 'px', height: 2.7 * ring.r + 'px' }"></div>
                <span v-for="(dot, i) in dots" :key="i" :style="{ left: dot.x + 'px', top: dot.y + 'px', width: 2 * dot.r + 'px', height: 2 * dot.r + 'px', animationDelay: 90 * i + 'ms' }"></span>
            </template>
        </div>`,
};
