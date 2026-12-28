// What someone has typed into a form with more than a line to type, kept in this tab for a send that failed or a reload in the same visit
// (docs/decisions.md, 2026-12-27): a change that gets no answer asks them to reload, and a reload would lose it. Only in the tab
// (sessionStorage), never sent anywhere, and never an email. Gone once it's sent, once they leave the form without having sent it, once anyone
// signs in, out or changes account, and KEPT_MS after it was last typed.

import { watch } from 'vue';
import { session as tabStorage } from './storage.js';
import { account } from './stores/account.js';

export const KEPT_MS = 30 * 60_000;
const KEY = 'stackapella.typed'; // { who, forms: { form: { at, values } } }
/** Who is here; null until that's known (a page just opened, with no account kept from last time: stores/account.js). */
export const whoNow = () => account.me?.id ?? (account.loaded ? 'guest' : null);

/** The forms kept for whoever is here; another's are as if they weren't there. */
function kept() {
    try {
        const all = JSON.parse(tabStorage.get(KEY) ?? 'null');
        if (all?.who === whoNow() && all.forms && typeof all.forms === 'object') return all.forms;
    } catch (error) {
        console.info('What was typed could not be read', error?.message ?? error);
    }
    return {};
}
const keep = (forms) => whoNow() && (Object.keys(forms).length ? tabStorage.set(KEY, JSON.stringify({ who: whoNow(), forms })) : tabStorage.remove(KEY));

// Someone else is here: what the last one typed goes, not only out of sight.
watch(whoNow, (now) => {
    if (!now) return;
    keep(Object.fromEntries(Object.entries(kept()).filter(([form]) => !given.has(form))));
    given.clear();
}, { flush: 'sync' });
const given = new Set(); // forms sent or left before it was known who is here: what was kept for them goes once it is

const fresh = (at, now = Date.now()) => at <= now && now - at < KEPT_MS;

/** What was typed into `form` and not sent: { field: value }, or null. */
export function typedIn(form) {
    const one = kept()[form];
    if (!one?.values || typeof one.values !== 'object') return null;
    if (fresh(one.at)) return one.values;
    forgetTyped(form);
    return null;
}

/** When it was last typed (0: nothing is kept). */
export const typedWhen = (form) => kept()[form]?.at ?? 0;

const filled = (value) => (value && typeof value === 'object' ? Object.values(value).some(filled) : typeof value === 'string' && value.trim() !== '');

/** Keeps `values` for `form`, or nothing once they're all empty. Whatever has been kept too long goes then too. */
export function keepTyped(form, values) {
    const forms = Object.fromEntries(Object.entries(kept()).filter(([name, one]) => name !== form && fresh(one?.at)));
    if (Object.values(values).some(filled)) forms[form] = { at: Date.now(), values };
    keep(forms);
}

/** It's sent, or given up: nothing is kept. */
export function forgetTyped(form) {
    if (!whoNow()) return void given.add(form);
    const { [form]: gone, ...others } = kept();
    keep(others);
}

/**
 * A form that keeps what's typed: `fields` are its data's names (a string, or an object of strings); `form` its name, or `(vm) => name` where one
 * form is about many things (a report's says what of). `fits(vm, kept)`: whether what was kept is for this opening. Its `busy` says that it's being
 * sent; it calls `typedSent()` once it is. Left without a send begun, it keeps nothing.
 */
export const keepsTyped = (form, fields, { fits = () => true } = {}) => ({
    created() {
        const name = typeof form === 'function' ? form(this) : form;
        const typed = () => Object.fromEntries(fields.map((field) => [field, this[field]]));
        const put = (values) => {
            for (const field of fields) {
                if (typeof values[field] !== typeof this[field]) continue;
                if (typeof this[field] === 'object') Object.assign(this[field], values[field]);
                else this[field] = values[field];
            }
        };
        const blank = JSON.parse(JSON.stringify(typed()));
        let tried = false;
        let sent = null; // what was, which may stay in the form behind its thanks
        const before = typedIn(name);
        if (before && fits(this, before)) put(before);
        this.$watch(typed, (values) => keepTyped(name, values), { deep: true, flush: 'sync' });
        this.$watch('busy', (busy) => (tried ||= busy === true), { flush: 'sync' });
        this.$watch(whoNow, (now, was) => {
            if (was) return put(blank); // on the screen too
            // Only now it's known who was here all along: what they've typed already is kept, else what was kept is put back.
            const has = JSON.stringify(typed());
            if (has === sent) return undefined;
            if (has !== JSON.stringify(blank)) return keepTyped(name, typed());
            const kept = typedIn(name);
            if (kept && fits(this, kept)) put(kept);
        }, { flush: 'sync' });
        this.typedSent = () => {
            tried = false;
            sent = JSON.stringify(typed());
            forgetTyped(name);
        };
        this.typedLeft = () => tried || forgetTyped(name);
    },
    unmounted() {
        this.typedLeft();
    },
});
