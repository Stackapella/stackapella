// Send it to someone (the planner's list, Singer 2; behind `gifts`, auth.config `gifts` and `giftSongs`): a birthday
// song, a carol or a Hanukkah song, sung for someone. The song goes as Share's own link (?ref=gift); the person's name
// goes only on a card drawn here, on this device, and in the message the singer sends from their own app. The name is
// never sent to us: not in a request, a link, a count or storage, and it's gone when the sheet closes (ai-voice's
// conditions, 2026-11-28). Where the device's share sheet can't take a file (a computer), the card downloads and the
// message is copied, said plainly. No people drawn: the card is the song's words, its parts' colours and the logo bars.

import { account } from '../stores/account.js';
import { count } from '../usage.js';
import { t, tk } from '../i18n.js';
import { session as tabStorage } from '../storage.js';
import { Field } from './form.js';
import { toast } from './ui.js';

/** The song sheet's way in (Start, then the gift waits in Share), kept for the tab: a song id, never a name. */
export const GIFT_INTENT = 'stackapella.giftFor';

/** Whether Send it to someone is on here. */
export const giftsOn = () => !!account.config?.gifts;

/** A song's gift kind (birthday, carol or hanukkah) when the server offers it here, else null. */
export function giftKind(templateId) {
    if (!giftsOn() || !templateId) return null;
    return (account.config?.giftSongs ?? []).find((song) => song.id === templateId)?.kind ?? null;
}

const CARD_LINE = { birthday: tk('gift.card.birthday'), carol: tk('gift.card.carol'), hanukkah: tk('gift.card.hanukkah') };
const GREETING = { birthday: tk('gift.greet.birthday'), carol: tk('gift.greet.carol'), hanukkah: tk('gift.greet.hanukkah') };

/** The card's big line: the greeting by the song's kind with the name, else the plain one. */
export function cardLine(kind, name) {
    const who = name.trim();
    if (!who) return t('gift.card.noName');
    return CARD_LINE[kind] ? t(CARD_LINE[kind], { name: who }) : t('gift.card.other', { name: who });
}

/** The message sent with the card: the greeting, the song, then the link on its own line. */
export function giftMessage(kind, name, song, url) {
    const who = name.trim();
    let text;
    if (!who) text = t('gift.message.noName', { song });
    else if (kind === 'birthday') text = t('gift.message.birthday', { name: who, song });
    else if (GREETING[kind]) text = t('gift.message.holiday', { greeting: t(GREETING[kind], { name: who }), song });
    else text = t('gift.message.other', { name: who, song });
    return `${text}\n${url}`;
}

/** The first line of the song's words (its melody's), or ''. */
export function firstLine(template) {
    const part = template?.parts?.find((p) => p.melody) ?? template?.parts?.[0];
    const words = [];
    for (const note of part?.guide?.notes ?? []) {
        if (note.br && words.length) break;
        if (typeof note.lyric === 'string') words.push(note.lyric.replace(/\([^)]*\)/g, ''));
    }
    return words.reduce((text, s) => text + (s.endsWith('-') ? s.slice(0, -1) : `${s} `), '').trim();
}

/** A colour as the canvas takes it (a CSS variable or name resolved by the page). */
function resolved(colour) {
    const probe = document.createElement('span');
    probe.style.color = colour;
    document.body.append(probe);
    const out = getComputedStyle(probe).color;
    probe.remove();
    return out;
}

/** `text` broken into lines no wider than `width` at the context's font. */
function wrap(ctx, text, width) {
    const lines = [];
    let line = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width > width && line) {
            lines.push(line);
            line = word;
        } else line = next;
    }
    if (line) lines.push(line);
    return lines;
}

export const CARD = { width: 1080, height: 1350 };

/**
 * The card, drawn on a canvas: the logo bars and the name of the app at the top, left-aligned; the greeting large; the
 * song's title and its first line; at the foot, the way to hear it. `look` is Share's dark or light.
 */
export function drawCard(canvas, { kind, name, title, line, colours, look = 'dark' }) {
    const { width, height } = CARD;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const font = getComputedStyle(document.body).fontFamily;
    const ink = look === 'light' ? '#f7f3ea' : '#121216';
    const text = look === 'light' ? '#16151a' : '#f4efe4';
    const quiet = look === 'light' ? '#5b5866' : '#a7a3b3';
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, width, height);
    const left = 96;
    // The logo bars, left-aligned (never a centred pyramid): the app's four part colours, as its logo has them.
    const bars = [1, 2, 3, 4].map((n, i) => resolved(colours[i] ?? `var(--color-part-${n})`));
    bars.forEach((colour, i) => {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.roundRect(left, 96 + i * 22, 120 - i * 22, 12, 6);
        ctx.fill();
    });
    ctx.fillStyle = text;
    ctx.font = `700 44px ${font}`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Stackapella', left + 150, 150); // i18n-ignore: the app's name
    // The greeting, the song and its first line, as one block in the middle of the card.
    const wide = width - left * 2;
    ctx.font = `800 88px ${font}`;
    const greeting = wrap(ctx, cardLine(kind, name), wide).slice(0, 4);
    ctx.font = `700 52px ${font}`;
    const titled = wrap(ctx, title, wide).slice(0, 2);
    ctx.font = `italic 400 42px ${font}`;
    const words = line ? wrap(ctx, `“${line}”`, wide).slice(0, 2) : [];
    const block = greeting.length * 104 + 40 + titled.length * 64 + words.length * 64;
    let y = Math.max(320, (height - block) / 2 + 60);
    ctx.fillStyle = text;
    ctx.font = `800 88px ${font}`;
    for (const l of greeting) {
        ctx.fillText(l, left, y);
        y += 104;
    }
    y += 40;
    ctx.font = `700 52px ${font}`;
    for (const l of titled) {
        ctx.fillText(l, left, y);
        y += 64;
    }
    ctx.fillStyle = quiet;
    ctx.font = `italic 400 42px ${font}`;
    for (const l of words) {
        y += 12;
        ctx.fillText(l, left, y);
        y += 52;
    }
    // At the foot: the way to hear it.
    ctx.fillStyle = quiet;
    ctx.font = `500 38px ${font}`;
    ctx.fillText(t('gift.card.open'), left, height - 110);
    return canvas;
}

/**
 * Send it to someone, in Share once the link is made: who it's for, the card as it will look, and Send. `url` is the
 * shared song's page; `kind` the song's gift kind; `colours` its parts'. Counts the card made (by kind) and how it left.
 */
export const GiftSection = {
    components: { Field },
    props: { kind: { type: String, required: true }, title: { type: String, required: true }, url: { type: String, required: true }, line: { type: String, default: '' }, colours: { type: Array, default: () => [] }, look: { type: String, default: 'dark' }, open: Boolean },
    data: () => ({ name: '', preview: null, sending: false, made: false, said: '' }),
    template: `
        <section class="space-y-3 border-t border-line pt-4" aria-labelledby="gift-heading" data-gift>
            <div>
                <h3 id="gift-heading" class="font-semibold text-cream">{{ t('gift.offer') }}</h3>
                <p class="text-sm text-muted">{{ t('gift.subLine') }}</p>
            </div>
            <Field :label="t('gift.who')" :help="t('gift.note')" v-slot="f">
                <input :id="f.id" v-model="name" maxlength="40" class="input" autocomplete="off" :placeholder="t('gift.placeholder')" :aria-describedby="f.describedby" translate="no" data-gift-name />
            </Field>
            <img v-if="preview" :src="preview" :alt="t('gift.cardAlt', { line: cardLine })" class="w-full max-w-[16rem] rounded-xl border border-line" data-gift-card />
            <div class="flex flex-wrap items-center gap-3">
                <button type="button" class="btn-secondary btn-sm" :aria-disabled="sending ? 'true' : null" :aria-busy="sending ? 'true' : null" data-gift-send @click="send">{{ t('gift.send') }}</button>
            </div>
            <!-- Kept on the page, filled when there's something to say: a region made with its words isn't always read. -->
            <p class="text-sm text-cream" role="status" data-gift-said>{{ said }}</p>
        </section>`,
    computed: {
        cardLine() {
            return cardLine(this.kind, this.name);
        },
        message() {
            return giftMessage(this.kind, this.name, this.title, this.url);
        },
    },
    watch: {
        name() {
            this.draw();
        },
        look() {
            this.draw();
        },
    },
    async mounted() {
        await document.fonts?.ready;
        this.draw();
        if (this.open) this.$el.scrollIntoView({ block: 'center' });
    },
    beforeUnmount() {
        // The name lives only in this sheet: gone with it.
        this.name = '';
        if (this.preview) URL.revokeObjectURL(this.preview);
    },
    methods: {
        canvas() {
            return drawCard(document.createElement('canvas'), { kind: this.kind, name: this.name, title: this.title, line: this.line, colours: this.colours, look: this.look });
        },
        draw() {
            this.canvas().toBlob((blob) => {
                if (!blob) return;
                if (this.preview) URL.revokeObjectURL(this.preview);
                this.preview = URL.createObjectURL(blob);
            }, 'image/png');
        },
        async send() {
            if (this.sending) return; // aria-disabled, not disabled, so focus stays on it
            this.sending = true;
            this.said = '';
            try {
                const blob = await new Promise((resolve) => this.canvas().toBlob(resolve, 'image/png'));
                const file = new File([blob], `${t('gift.fileName')}.png`, { type: 'image/png' });
                if (!this.made) count(`gift_made:${this.kind}`);
                this.made = true;
                if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
                    try {
                        await navigator.share({ files: [file], text: this.message });
                        count('gift_sent:share');
                        return;
                    } catch (error) {
                        if (error?.name === 'AbortError') return;
                        console.info('The share sheet took no file', error?.name);
                    }
                }
                this.download(blob);
                count('gift_sent:download');
                try {
                    await navigator.clipboard.writeText(this.message);
                    count('gift_sent:copy');
                    this.said = t('gift.computer');
                } catch {
                    toast(t('share.copyFailed'));
                }
            } finally {
                this.sending = false;
            }
        },
        download(blob) {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `${t('gift.fileName')}.png`;
            document.body.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        },
    },
};

/** The song sheet's way in was used for this song (this tab): Share opens on the gift. Read once. */
export function giftIntended(templateId) {
    const wanted = tabStorage.get(GIFT_INTENT) === templateId;
    if (wanted) tabStorage.remove(GIFT_INTENT);
    return wanted;
}
