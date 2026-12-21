// The onboarding funnel (js/funnel.js): each step counted once per device, the experiment's arm
// drawn on the first open while one enrols (and sent with the counts), and the day-2 and first-week
// returns counted from the day the device arrived.
import { arrive, askShown, askYes, countWeekOne, first, funnelRecord, goalMet, planSeen, variant, weekOneTakeSeconds } from '/js/funnel.js';
import { count, countEnrol, send } from '/js/usage.js';
import { account } from '/js/stores/account.js';
import { local, session } from '/js/storage.js';
import { assert, test } from './harness.js';

const DAY = 86400000;

async function sending(run) {
    const sent = [];
    const beacon = navigator.sendBeacon;
    const had = { config: account.config, me: account.me };
    const kept = local.get('stackapella.funnel');
    navigator.sendBeacon = (url, blob) => {
        sent.push(blob);
        return true;
    };
    try {
        account.config = { usageCounts: true };
        account.me = null;
        send(); // anything another test left queued
        sent.length = 0;
        local.remove('stackapella.funnel');
        session.remove('stackapella.landingVariant');
        await run(async () => {
            send();
            const bodies = await Promise.all(sent.splice(0).map((blob) => blob.text()));
            return bodies.map((b) => JSON.parse(b));
        });
    } finally {
        navigator.sendBeacon = beacon;
        Object.assign(account, had);
        if (kept) local.set('stackapella.funnel', kept);
        else local.remove('stackapella.funnel');
        session.remove('stackapella.landingVariant');
    }
}

const kinds = (bodies) => Object.fromEntries(bodies.flatMap((b) => b.events).map((e) => [e.kind, e.n]));

test('funnel: a step is counted once on this device, however often it happens', async () => {
    await sending(async (sent) => {
        assert(first('f_mic') === true, 'the first time counts');
        assert(first('f_mic') === false, 'the second does not');
        askShown('goal');
        askShown('goal');
        askYes('goal');
        askShown('somebody'); // not an ask: ignored
        const n = kinds(await sent());
        assert(n.f_mic === 1 && n.ask_goal_shown === 1 && n.ask_goal_yes === 1 && Object.keys(n).length === 3, JSON.stringify(n));
        assert(funnelRecord().firsts.f_mic === true, 'the device remembers the step, and nothing about anyone');
    });
});

test('funnel: the first open draws an arm while an experiment enrols, and the counts carry it', async () => {
    await sending(async (sent) => {
        const at = Date.parse('2026-11-02T12:00:00');
        arrive({ experiment: { id: 'onb1', arms: ['a', 'b'], enrol: true }, query: new URLSearchParams('from=start'), at });
        assert(['onb1-a', 'onb1-b'].includes(variant()), `an arm: ${variant()}`);
        const drawn = variant();
        arrive({ experiment: { id: 'onb1', arms: ['a', 'b'], enrol: true }, query: new URLSearchParams(), at });
        assert(variant() === drawn, 'the arm is kept');
        count('app_open');
        const bodies = await sent();
        const n = kinds(bodies);
        assert(n.f_arrive_start === 1 && !n.f_arrive, `an arrival from the landing's Start, once: ${JSON.stringify(n)}`);
        assert(bodies.every((b) => b.variant === drawn), 'the batch carries the arm');
    });
});

test("funnel: an arm the landing's Start drew is the device's, not drawn again", async () => {
    await sending(async () => {
        arrive({ experiment: { id: 'onb1', arms: ['a', 'b'], enrol: true }, query: new URLSearchParams('from=start&v=onb1-a') });
        assert(funnelRecord().variant === 'onb1-a', `the landing's arm: ${funnelRecord().variant}`);
    });
});

test('funnel: no experiment, no arm; a landing variant holds for the visit', async () => {
    await sending(async (sent) => {
        arrive({ experiment: { id: 'onb1', arms: ['a', 'b'], enrol: false }, query: new URLSearchParams('v=land1-b') });
        assert(funnelRecord().variant === null, 'not enrolling: no arm drawn');
        assert(variant() === 'land1-b', `the landing's variant, for this visit: ${variant()}`);
        const bodies = await sent();
        assert(kinds(bodies).f_arrive === 1 && bodies[0].variant === 'land1-b', JSON.stringify(bodies));
        session.remove('stackapella.landingVariant');
        arrive({ query: new URLSearchParams('v=Not a variant!') });
        assert(variant() === null, 'a malformed variant is ignored');
    });
});

test('funnel: a return the next day counts day 2 and week 1; later opens count neither', async () => {
    await sending(async (sent) => {
        const monday = Date.parse('2026-11-02T20:00:00');
        arrive({ at: monday });
        arrive({ at: monday + 3600000 }); // the same day
        arrive({ at: monday + DAY });
        arrive({ at: monday + 3 * DAY });
        goalMet(true, monday + 5 * DAY);
        let n = kinds(await sent());
        assert(n.f_arrive === 1 && n.f_day2 === 1 && n.f_week1 === 1 && n.f_goal_met === 1, JSON.stringify(n));
        local.remove('stackapella.funnel');
        arrive({ at: monday });
        arrive({ at: monday + 8 * DAY });
        goalMet(true, monday + 8 * DAY);
        n = kinds(await sent());
        assert(n.f_arrive === 1 && !n.f_day2 && !n.f_week1 && !n.f_goal_met, `after the first week, neither: ${JSON.stringify(n)}`);
    });
});

test('funnel: day 7 is its own return, counted once', async () => {
    await sending(async (sent) => {
        const monday = Date.parse('2026-11-02T20:00:00');
        arrive({ at: monday });
        arrive({ at: monday + 6 * DAY });
        arrive({ at: monday + 6 * DAY + 3600000 });
        const n = kinds(await sent());
        assert(n.f_day7 === 1 && n.f_week1 === 1 && !n.f_day2, JSON.stringify(n));
    });
});

test('funnel: Plus started here counts once an account seen on the free plan turns Plus; one already Plus never does', async () => {
    await sending(async (sent) => {
        planSeen('plus');
        assert(!kinds(await sent()).f_plus, 'signed in already on Plus: nothing');
        planSeen('free');
        planSeen('plus');
        planSeen('plus');
        assert(kinds(await sent()).f_plus === 1, 'free, then Plus: once');
    });
});

test('experiments: an arm just drawn goes alone with only that arm, the rest of the batch apart', async () => {
    await sending(async (sent) => {
        count('app_open');
        countEnrol('short1-b');
        const bodies = await sent();
        const enrol = bodies.find((b) => b.events.some((e) => e.kind === 'exp_enrol'));
        assert(enrol && enrol.events.length === 1 && JSON.stringify(enrol.variants) === '["short1-b"]', `exp_enrol alone: ${JSON.stringify(bodies)}`);
        assert(bodies.some((b) => b.events.some((e) => e.kind === 'app_open') && !b.events.some((e) => e.kind === 'exp_enrol')), 'the rest apart');
    });
});

test('funnel: day one keeps its furthest step, and each step reached on it counts once with any it went past', async () => {
    await sending(async (sent) => {
        arrive({ at: Date.now() });
        assert(funnelRecord().dayOne === 'none', 'a new arrival starts at none');
        first('f_lesson1'); // straight to lesson 1: note is passed on the way
        let n = kinds(await sent());
        assert(n['f_step:note'] === 1 && n['f_step:lesson1'] === 1 && !n['f_step:lesson3'], JSON.stringify(n));
        assert(funnelRecord().dayOne === 'lesson1', funnelRecord().dayOne);
        first('f_note'); // behind it already: nothing more
        first('f_harmony');
        n = kinds(await sent());
        assert(!n['f_step:note'] && n['f_step:lesson3'] === 1 && n['f_step:take'] === 1 && n['f_step:harmony'] === 1, JSON.stringify(n));
        assert(funnelRecord().dayOne === 'harmony', 'the furthest is kept');
        // A later day: day one is what it was.
        local.remove('stackapella.funnel');
        arrive({ at: Date.now() - 2 * DAY });
        first('f_take');
        n = kinds(await sent());
        assert(!Object.keys(n).some((k) => k.startsWith('f_step:')) && funnelRecord().dayOne === 'none', `after day one: ${JSON.stringify(n)}`);
        // A device that arrived before day one was kept: no step, and no tail later (null).
        local.set('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: new Date().toISOString().slice(0, 10) }));
        first('f_note');
        n = kinds(await sent());
        assert(!n['f_step:note'] && funnelRecord().dayOne === null, `an older device: ${JSON.stringify(n)}`);
    });
});

test('funnel: signed in, an earlier account first day is taken here, an earlier device day is sent up, and an account\'s browser counts no funnel steps', () =>
    sending(async (sentNow) => {
        const { shareFirstDay } = await import('/js/funnel.js');
        const { useTransport } = await import('/js/api.js');
        const { mockFetch } = await import('/js/api-mock.js');
        const patched = [];
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        useTransport(async (input, init) => {
            const url = new URL(typeof input === 'string' ? input : input.url, location.href);
            if (url.pathname === '/api/account' && init?.method === 'PATCH') {
                const body = JSON.parse(init.body);
                patched.push(body);
                return new Response(JSON.stringify({ data: { id: 9, firstDay: body.firstDay } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
            }
            return mockFetch(input, init);
        });
        try {
            const at = Date.parse('2026-11-20T12:00:00Z');
            // This browser came first (the account was made later): its day goes up.
            local.set('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: '2026-11-10', dayOne: 'note' }));
            await shareFirstDay({ id: 9, firstDay: '2026-11-15', timezone: zone }, at);
            assert(patched.length === 1 && JSON.stringify(patched[0]) === JSON.stringify({ firstDay: '2026-11-10' }), `sent up: ${JSON.stringify(patched)}`);
            assert(funnelRecord().arrived === '2026-11-10' && !funnelRecord().accountDay, 'this browser\'s own day kept');
            // The account came first (another browser): its day is taken here, nothing sent.
            await shareFirstDay({ id: 10, firstDay: '2026-11-03', timezone: zone }, at);
            assert(funnelRecord().arrived === '2026-11-03' && funnelRecord().accountDay, `taken: ${JSON.stringify(funnelRecord())}`);
            assert(patched.length === 1, 'nothing sent when the account is earlier');
            // That browser isn't a new arrival: no funnel steps.
            assert(first('f_week1') === false && first('f_lesson1') === false, 'funnel steps counted on an account\'s browser');
            // Named, so a count leaking in from another test's unfinished work says which (CI, 2026-12-21: a one-off).
            const went = (await sentNow()).flatMap((b) => b.events.map((e) => e.kind)).filter((kind) => kind.startsWith('f_'));
            assert(!went.length, `an f_ count went: ${went.join(', ')}`);
            // An account day of today, or a bad one, is never taken.
            local.set('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: null }));
            await shareFirstDay({ id: 11, firstDay: '2026-11-20', timezone: zone }, at);
            await shareFirstDay({ id: 12, firstDay: 'soon', timezone: zone }, at);
            assert(funnelRecord().arrived === null, `not taken: ${JSON.stringify(funnelRecord())}`);
            // The device's zone goes up when the account's differs, with nothing else to send.
            local.set('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: '2026-11-03' }));
            await shareFirstDay({ id: 13, firstDay: '2026-11-03', timezone: 'Etc/Unknown' }, at);
            assert(JSON.stringify(patched.at(-1)) === JSON.stringify({ timezone: zone }), `the zone alone: ${JSON.stringify(patched.at(-1))}`);
        } finally {
            useTransport(mockFetch);
        }
    }));

test('funnel: the home-screen app opening with no record counts f_arrive_installed, not an arrival; each arrival says phone or desktop', () =>
    sending(async (sent) => {
        const at = Date.parse('2026-11-02T12:00:00');
        arrive({ query: new URLSearchParams(), at });
        let n = kinds(await sent());
        assert(n.f_arrive === 1 && n['f_arrive:desktop'] === 1 && !n['f_arrive:phone'], `a browser's arrival, on a desktop: ${JSON.stringify(n)}`);
        local.remove('stackapella.funnel');
        Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
        try {
            arrive({ query: new URLSearchParams(), at });
            n = kinds(await sent());
            assert(n.f_arrive_installed === 1 && n['f_arrive_installed:desktop'] === 1 && !n.f_arrive && !n.f_arrive_start, `the installed app's first open: ${JSON.stringify(n)}`);
            assert(funnelRecord().arrived === '2026-11-02', 'its returns count from its first open');
        } finally {
            delete navigator.standalone;
        }
    }));

test('funnel: week one counts a day with the app open once a local day, takes, and whole minutes of kept takes; nothing after it', async () => {
    // The experiments' engagement measures (part1's, docs/part1-test-plan.md): the arrival day and the six after it only.
    await sending(async (sent) => {
        const monday = Date.parse('2026-11-02T20:00:00');
        arrive({ at: monday });
        arrive({ at: monday + 3600000 }); // the same day: not again
        arrive({ at: monday + 2 * DAY });
        arrive({ at: monday + 6 * DAY }); // day 7, the last of week one
        arrive({ at: monday + 7 * DAY }); // past it
        countWeekOne('w1_take', 1, monday + DAY);
        countWeekOne('w1_take', 1, monday + 7 * DAY);
        weekOneTakeSeconds(50, monday + DAY);
        weekOneTakeSeconds(80, monday + DAY); // 130 seconds: two whole minutes, ten seconds waiting
        weekOneTakeSeconds(55, monday + 2 * DAY); // 65: one more
        weekOneTakeSeconds(600, monday + 8 * DAY); // past week one: nothing
        const n = kinds(await sent());
        assert(n.w1_day === 3 && n.w1_take === 1 && n.w1_min === 3, JSON.stringify(n));
        assert(funnelRecord().w1Sec === 5, `the seconds short of a minute wait: ${funnelRecord().w1Sec}`);
    });
});
