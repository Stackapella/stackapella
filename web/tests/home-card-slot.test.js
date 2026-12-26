// Home's one card a visit (js/home-card-slot.js): who has the place, and that a card is used up (the ask ledger's day, its week's
// rest, its count) only when it was on the screen, never by being due behind another.
import { askAllowed, readLedger } from '/js/asks.js';
import { api } from '/js/api.js';
import { install, InstallCard } from '/js/components/install.js';
import { NameAsk } from '/js/components/name-ask.js';
import { RemindAsk } from '/js/components/session-wrap.js';
import { cardTurn, homeCardSlot, lateHomeCard, order, rules } from '/js/home-card-slot.js';
import { local } from '/js/storage.js';
import { account } from '/js/stores/account.js';
import { learning } from '/js/stores/learning.js';
import { createApp, h, nextTick, reactive } from 'vue';
import { assert, test } from './harness.js';

const DAY = 86400000;
const ASKS = 'stackapella.asks';

/** One visit to Home with the name question, Remind me and Install on it, in that order on the page. */
async function visit() {
    const box = document.body.appendChild(document.createElement('div'));
    const app = createApp({ render: () => [h(NameAsk, { homeCard: 'name' }), h(RemindAsk, { ref: 'remind', homeCard: 'remind' }), h(InstallCard, { homeCard: 'install' })] });
    app.config.globalProperties.t = (key) => key;
    const root = app.mount(box);
    await nextTick();
    return {
        up: () => ['name-ask', 'remind-ask', 'install'].filter((card) => box.querySelector(`[data-${card}]`)).join(),
        remindIsDue: async () => {
            root.$refs.remind.due = true;
            await nextTick();
        },
        skipName: async () => {
            box.querySelector('[data-name-ask-skip]').click();
            await nextTick();
            await nextTick();
        },
        leave: () => (app.unmount(), box.remove()),
    };
}

async function apart(run) {
    const was = { me: account.me, loaded: account.loaded };
    const wasLoaded = learning.loaded;
    const prompt = install.prompt;
    const kept = local.get(ASKS);
    const { update } = api.account;
    const { firstWeekLeads } = rules;
    try {
        api.account.update = async () => ({});
        local.set(ASKS, '{}');
        install.prompt = null;
        learning.loaded = true;
        Object.assign(account, { me: { id: 'slot-a', name: '', nameAsked: false }, loaded: true });
        await run();
    } finally {
        rules.firstWeekLeads = firstWeekLeads;
        api.account.update = update;
        install.prompt = prompt;
        learning.loaded = wasLoaded;
        Object.assign(account, was);
        if (kept === null) local.remove(ASKS);
        else local.set(ASKS, kept);
    }
}

test('home cards: Install due behind the name question isn\'t used up, and has its turn when the place is free', () =>
    apart(async () => {
        for (let day = 0; day < 7; day++) {
            const home = await visit();
            install.prompt = {}; // the browser's offer comes after the page
            await nextTick();
            assert(home.up() === 'name-ask', `visit ${day + 1}: ${home.up()}`);
            assert(!readLedger().today && !readLedger().seenAt.install, 'seen without being seen');
            assert(askAllowed('install', readLedger(), Date.now() + DAY), 'put to rest without being seen');
            install.prompt = null;
            home.leave();
        }
        const home = await visit();
        install.prompt = {};
        await nextTick();
        await home.skipName();
        assert(home.up() === 'install' && cardTurn() === 'install', `its turn: ${home.up()}`);
        assert(readLedger().today === 'install' && readLedger().seenAt.install > 0, 'on the screen, it is the day\'s ask');
        home.leave();
    }));

test('home cards: Remind me due behind the name question isn\'t used up either', () =>
    apart(async () => {
        for (let day = 0; day < 7; day++) {
            const home = await visit();
            await home.remindIsDue();
            assert(home.up() === 'name-ask', `visit ${day + 1}: ${home.up()}`);
            assert(!readLedger().today && !readLedger().seenAt.remind, 'seen without being seen');
            home.leave();
        }
        const home = await visit();
        await home.remindIsDue();
        await home.skipName();
        assert(home.up() === 'remind-ask', `its turn: ${home.up()}`);
        assert(readLedger().today === 'remind' && readLedger().seenAt.remind > 0, 'on the screen, it is the day\'s ask');
        home.leave();
    }));

test('home cards: due together, the first in the listed order has the place, wherever it is on the page', () =>
    apart(async () => {
        assert(order().indexOf('install') < order().indexOf('name'), order().join());
        install.prompt = {};
        const home = await visit();
        assert(home.up() === 'install', home.up());
        home.leave();
        assert(cardTurn() === null, 'gone, and the place is free');
    }));

test('home cards: the place is a visit\'s, never kept into the next', () =>
    apart(async () => {
        install.prompt = {};
        const home = await visit();
        assert(home.up() === 'install', home.up());
        home.leave();
        local.set(ASKS, '{}');
        const next = await lateVisit(); // the first week card's file is on its way, and Install is due again
        assert(next.up() === '', `Install kept last visit's place: "${next.up()}"`);
        await next.arrives(true);
        assert(next.up() === 'first-week', next.up());
        next.leave();
    }));

test('home cards: news by email first, then the first week card, before Install and Remind me', () => {
    assert(rules.firstWeekLeads === true && order().join() === 'news,first_week,install,remind,name', order().join());
});

// The first week card's file served late (the coordinator, 2026-12-24: on day 7 Install could hold the place meanwhile). Whether
// it leads is one line in js/home-card-slot.js (`rules`), so both answers are held here.
const WeekCard = { mixins: [homeCardSlot], props: { due: Boolean }, computed: { shown: (vm) => vm.due }, template: '<p v-if="cardShown" data-first-week></p>' };

/** A visit with Install due and the first week card's file still on its way: `arrives(due)` lets it in, `fails()` loses it. */
async function lateVisit() {
    let arrives;
    let fails;
    const card = reactive({ due: false });
    const file = new Promise((resolve, reject) => {
        arrives = () => resolve(WeekCard);
        fails = () => reject(new Error('no file'));
    });
    const Late = lateHomeCard('first_week', () => file);
    const box = document.body.appendChild(document.createElement('div'));
    const app = createApp({ render: () => [h(Late, { homeCard: 'first_week', due: card.due }), h(InstallCard, { homeCard: 'install' })] });
    app.config.globalProperties.t = (key) => key;
    app.config.errorHandler = () => {}; // the lost file, said by Vue
    app.mount(box);
    const settled = async () => {
        for (let i = 0; i < 4; i++) await new Promise((done) => setTimeout(done));
    };
    await settled();
    return {
        up: () => ['first-week', 'install'].filter((card) => box.querySelector(`[data-${card}]`)).join(),
        arrives: (due) => ((card.due = due), arrives(), settled()),
        fails: () => (fails(), settled()),
        leave: () => (app.unmount(), box.remove()),
    };
}

for (const leads of [false, true]) {
    test(`home cards: the first week card's file is late, ${leads ? 'and it leads: its turn is kept' : 'it doesn\'t lead: Install goes first'}`, () =>
        apart(async () => {
            rules.firstWeekLeads = leads;
            install.prompt = {};
            const due = await lateVisit();
            assert(due.up() === (leads ? '' : 'install'), `before the file: "${due.up()}"`);
            assert(!leads || !readLedger().seenAt.install, 'Install used up while it waits');
            await due.arrives(true);
            assert(due.up() === (leads ? 'first-week' : 'install'), `the file in: "${due.up()}"`);
            due.leave();

            for (const end of [(home) => home.arrives(false), (home) => home.fails()]) {
                local.set(ASKS, '{}');
                const home = await lateVisit();
                await end(home);
                assert(home.up() === 'install', `not due, or its file lost: "${home.up()}"`);
                home.leave();
            }
            assert(cardTurn() === null, 'everything gone, and the place is free');
        }));
}
