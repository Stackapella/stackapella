// News by email, only for whoever asks for it (Hillel, 2026-12-24): off until they say yes. They're asked in one place, once, by a
// card on Home (components/news-ask.js) with a yes and a no alike, and Settings > Emails has the switch. The account says whether
// it may be asked at all (account.show's `newsEmails`: null under 18, or while the news_emails switch is off) and keeps their
// answer, and of a yes when, where and to which wording: WORDING names the words shown (locales newsEmails.*). Change any of
// them and it needs a new name, here and in the server's App\Support\Mail\NewsEmails, whose test compares the words.

import { reactive } from 'vue';
import { api } from './api.js';
import { local } from './storage.js';
import { account } from './stores/account.js';

export const WORDING = '2026-12-24';
const KEY = 'stackapella.newsAsk'; // the accounts that closed the question here, newest last: ["<account id>"]
const MOST = 12;

function read() {
    try {
        const kept = JSON.parse(local.get(KEY) ?? '[]');
        return Array.isArray(kept) ? kept.filter((id) => typeof id === 'string') : [];
    } catch (error) {
        console.info('Who closed the question about news was unreadable', error?.message ?? error);
        return [];
    }
}

const state = reactive({ shut: read() });

/** `{ on, asked }`, or null where it isn't offered. */
export const newsEmails = () => account.me?.newsEmails ?? null;

/** Offered, and never answered or closed. */
export const newsQuestionDue = () => newsEmails()?.asked === false && !state.shut.includes(account.me.id);

/** Their answer, kept at once; what's on screen follows only once it is. `place`: card or settings. */
export async function answerNews(on, place) {
    await api.account.update({ newsEmails: on ? { on: true, wording: WORDING, place } : { on: false, place } });
    if (account.me) account.me = { ...account.me, newsEmails: { on, asked: true } };
}

/**
 * Closed without an answer: no yes, and not counted as a no, but it was asked, so it isn't again. Gone here at once; the account
 * is told, for their other devices (not reached, only this one knows).
 */
export async function shutNewsQuestion() {
    const id = account.me?.id;
    if (!id) return;
    state.shut = [...state.shut.filter((other) => other !== id), id].slice(-MOST);
    local.set(KEY, JSON.stringify(state.shut));
    try {
        await api.account.update({ newsEmails: { on: false, closed: true } }, { quietly: true });
    } catch (error) {
        console.info('That the question about news was closed was not kept with the account', error?.message ?? error);
    }
}
