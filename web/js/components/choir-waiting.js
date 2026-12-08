// An AI choir being made (Hillel's "Choir Onboarding", 2026-12-08: between screens 5a and 6a, in their look): the third step,
// each part filling in as it's ready (the server's own word for it, never an estimate), how long, and what they can do
// meanwhile. The email is at most one, only if they're away; turned off here in a tap.

import { t } from '../i18n.js';
import { Icon } from './icon.js';

export const ChoirWaiting = {
    components: { Icon },
    props: {
        song: { type: String, required: true },
        parts: { type: Array, required: true }, // [{ key, name, color, status: 'waiting' | 'making' | 'ready', word }]
        minutes: { type: Number, default: null }, // how long it'll take, where the server says
        tomorrow: Boolean, // today's making is full
        email: { type: String, default: '' }, // where the one email goes, or ''
        emailOff: Boolean, // just turned off
        busy: Boolean,
        plus: Boolean,
        begun: Boolean, // being made: it counts now, so a free singer isn't offered to sing again (there'd be no choir left to make)
    },
    emits: ['email-off', 'app', 'again'],
    computed: {
        ready: (vm) => vm.parts.filter((p) => p.status === 'ready').length,
        lead: (vm) => (vm.tomorrow ? t('ownChoir.busy.tomorrow') : vm.minutes ? t('ownChoir.wait.leadMinutes', { m: vm.minutes }) : t('ownChoir.wait.lead')),
    },
    template: `
        <div class="mx-auto flex w-full max-w-[480px] flex-1 flex-col min-[900px]:grid min-[900px]:max-w-[1160px] min-[900px]:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] min-[900px]:content-start min-[900px]:items-start min-[900px]:gap-x-16 min-[900px]:gap-y-7 min-[900px]:py-10" data-choir-wait role="status">
            <header class="pt-7 [@media(max-height:44rem)]:pt-4 min-[900px]:col-span-2 min-[900px]:pt-0">
                <p class="choir-kick text-[13px] font-semibold uppercase tracking-[0.06em] text-subtle" translate="no">{{ song }}</p>
                <h1 tabindex="-1" class="mt-2 text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] text-cream outline-none [text-wrap:balance] min-[900px]:text-[48px]">{{ t('ownChoir.wait.title') }}</h1>
                <p class="mt-2 text-base leading-normal text-muted [text-wrap:pretty] min-[900px]:text-lg" :data-choir-tomorrow="tomorrow ? '' : null">{{ lead }}</p>
            </header>
            <div class="mt-6 rounded-3xl bg-panel px-[18px] py-5 min-[900px]:mt-0 min-[900px]:px-8 min-[900px]:py-7" data-ui="choir-panel" data-choir-parts>
                <ul class="flex flex-col"><li v-for="p in parts" :key="p.key" class="grid min-h-11 grid-cols-[minmax(4.75rem,auto)_minmax(0,1fr)_auto] items-center gap-3 min-[900px]:min-h-14 min-[900px]:gap-5" :data-choir-part="p.key" :data-choir-part-status="p.status">
                    <span class="text-sm font-medium text-cream min-[900px]:text-base" translate="no">{{ p.name }}</span>
                    <span class="block h-2.5 overflow-hidden rounded-full bg-raised min-[900px]:h-4" aria-hidden="true"><span class="block h-full rounded-full transition-[width] duration-500" :class="p.status === 'making' ? 'motion-safe:animate-pulse' : ''" :style="{ width: p.status === 'ready' ? '100%' : p.status === 'making' ? '50%' : '0%', background: p.color, opacity: p.status === 'making' ? 0.6 : 1 }"></span></span>
                    <span class="flex min-w-16 items-center justify-end gap-1.5 text-[13px]" :class="p.status === 'ready' ? 'font-semibold text-good' : p.status === 'making' ? 'text-cream' : 'text-subtle'"><Icon v-if="p.status === 'ready'" name="check" :size="14" />{{ p.word }}</span>
                </li></ul>
                <p class="mt-3 border-t border-line pt-3.5 text-sm text-subtle tabular-nums" data-choir-parts-count>{{ t('ownChoir.wait.partsReady', { n: ready, count: parts.length }) }}</p>
            </div>
            <div class="flex flex-1 flex-col min-[900px]:flex-none">
                <div class="mt-4 rounded-[20px] border border-line px-[18px] py-4 text-sm leading-normal text-muted min-[900px]:mt-0" data-ui="choir-box">
                    <p v-if="email" data-choir-email>{{ t('choirWait.email.line', { email }) }} <button type="button" class="link tap-44 inline" data-choir-email-off @click="$emit('email-off')">{{ t('choirWait.email.off') }}</button></p>
                    <p v-else-if="emailOff" role="status" data-choir-email-done>{{ t('choirWait.email.offDone') }}</p>
                    <p :class="email || emailOff ? 'mt-2' : ''">{{ plus ? t('ownChoir.wait.kept') : t('ownChoir.wait.keptFree') }}</p>
                </div>
                <div class="flex-1 min-[900px]:hidden"></div>
                <div class="flex flex-col items-center gap-1.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 min-[900px]:pb-0" data-choir-foot>
                    <button type="button" class="btn-primary min-h-14 w-full text-lg font-bold" data-choir-app @click="$emit('app')">{{ t('ownChoir.wait.app') }}</button>
                    <button v-if="plus || !begun" type="button" class="inline-flex min-h-11 items-center px-3 text-base font-semibold text-cream disabled:opacity-45" :disabled="busy" data-choir-sing-again @click="$emit('again')">{{ t('ownChoir.wait.again') }}</button>
                </div>
            </div>
        </div>`,
};
