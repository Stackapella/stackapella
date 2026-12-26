// Fly the Song's announcement on Home and the one question about news by email (js/fly-news.js, js/news-emails.js; Hillel,
// 2026-12-24): what shows when, once for each account.
import { askHold } from '/js/asks.js';
import { api } from '/js/api.js';
import { NewsAsk } from '/js/components/news-ask.js';
import { doneWithFlyNews, flyNewsShown, hereBefore } from '/js/fly-news.js';
import { cardTurn } from '/js/home-card-slot.js';
import { newsQuestionDue, shutNewsQuestion } from '/js/news-emails.js';
import { local } from '/js/storage.js';
import { account } from '/js/stores/account.js';
import { createApp, h, nextTick } from 'vue';
import { assert, test } from './harness.js';

const BEFORE = '2026-11-02T00:00:00Z';
const SINCE = '2026-12-26T00:00:00Z';
const ASKABLE = { on: false, asked: false };
const KEYS = ['stackapella.flyNews', 'stackapella.newsAsk', 'stackapella.asks'];

/** `run` with the account, the switches and this device's notes put back after. */
async function apart(run) {
    const was = { me: account.me, config: account.config };
    const kept = KEYS.map((key) => local.get(key));
    const { update } = api.account;
    try {
        account.config = { flySong: true };
        await run();
    } finally {
        api.account.update = update;
        Object.assign(account, was);
        KEYS.forEach((key, i) => (kept[i] === null ? local.remove(key) : local.set(key, kept[i])));
    }
}

test('fly news: the announcement is for accounts older than it, until they are done with it, each by itself', () =>
    apart(() => {
        account.me = null;
        doneWithFlyNews();
        assert(!flyNewsShown() && !hereBefore(), 'not for a guest');
        account.me = { id: 'news-new', createdAt: SINCE };
        assert(!flyNewsShown(), 'nor for an account made since: the game was always there');
        account.me = { id: 'news-a', createdAt: BEFORE, newsEmails: null };
        assert(flyNewsShown(), 'an older account, whether or not news by email is offered');
        account.config = { flySong: false };
        assert(!flyNewsShown(), 'not while the game is closed to them');
        account.config = { flySong: true };
        doneWithFlyNews();
        assert(!flyNewsShown(), 'then never');
        account.me = { id: 'news-b', createdAt: BEFORE };
        assert(flyNewsShown(), 'another account here still has it');
    }));

test('news by email: asked once, of whoever may be asked, and closing it is sent as no answer', () =>
    apart(async () => {
        const sent = [];
        api.account.update = async (body) => body.newsEmails && sent.push(body); // the app may be keeping other things meanwhile
        account.me = null;
        assert(!newsQuestionDue(), 'nobody');
        account.me = { id: 'news-c', newsEmails: null };
        assert(!newsQuestionDue(), 'not offered: under 18, or the switch off');
        account.me = { id: 'news-c', newsEmails: { on: false, asked: true } };
        assert(!newsQuestionDue(), 'answered, on any device');
        account.me = { id: 'news-c', newsEmails: ASKABLE };
        assert(newsQuestionDue(), 'asked');
        await shutNewsQuestion();
        assert(!newsQuestionDue() && JSON.stringify(sent) === JSON.stringify([{ newsEmails: { on: false, closed: true } }]), JSON.stringify(sent));
        account.me = { id: 'news-d', newsEmails: ASKABLE };
        assert(newsQuestionDue(), 'another account here is still asked');
        api.account.update = () => Promise.reject(new Error('offline'));
        await shutNewsQuestion();
        assert(!newsQuestionDue(), 'closed offline: not here again');
    }));

test('news by email: the question is one of the one-a-visit cards and waits for the next visit when another ask is up', () =>
    apart(async () => {
        account.me = { id: 'news-e', newsEmails: ASKABLE };
        const mounted = async () => {
            const box = document.body.appendChild(document.createElement('div'));
            const app = createApp({ render: () => h(NewsAsk, { homeCard: 'news' }) });
            app.config.globalProperties.t = (key) => key;
            app.mount(box);
            await nextTick();
            return { up: () => !!box.querySelector('[data-news-ask]'), gone: () => (app.unmount(), box.remove()) };
        };
        askHold('home_question', true);
        const waiting = await mounted();
        assert(!waiting.up() && cardTurn() !== 'news', 'beside another ask');
        askHold('home_question', false);
        await nextTick();
        assert(!waiting.up(), 'nor right after it');
        waiting.gone();
        const next = await mounted();
        assert(next.up() && cardTurn() === 'news', 'the next visit');
        const [yes, no] = [...document.querySelectorAll('[data-news-yes], [data-news-no]')];
        assert(yes.className === no.className, 'two answers alike');
        next.gone();
        assert(cardTurn() !== 'news', 'gone, and the place is free');
    }));
