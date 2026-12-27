// Usage counts (js/usage.js): only the allowlisted moments, added up into one batch with whether
// someone was signed in and nothing else; none sent while the server hasn't turned counting on.
import { addTried, backVia, count, countBreadth, countFor, countReturn, countShare, sangBack, send, shareRef, tried } from '/js/usage.js';
import { account } from '/js/stores/account.js';
import { assert, test } from './harness.js';

test('usage counts: a batch of allowlisted moments, with no ID, only when the server says so', async () => {
    const sent = [];
    const beacon = navigator.sendBeacon;
    const had = { config: account.config, me: account.me };
    navigator.sendBeacon = (url, blob) => {
        sent.push({ url, blob });
        return true;
    };
    try {
        account.config = { usageCounts: false };
        count('lesson_done');
        send();
        assert(sent.length === 0, 'nothing goes while counting is off');
        account.config = { usageCounts: true };
        account.me = null;
        count('lesson_done');
        count('lesson_done');
        count('song_created');
        count('somebody@example.com'); // not a moment: ignored
        send();
        assert(sent.length === 1 && sent[0].url === '/api/counts', 'one batch, to our own server');
        const body = JSON.parse(await sent[0].blob.text());
        assert(JSON.stringify(Object.keys(body).sort()) === '["events","signedIn"]', `only the moments and signed in: ${Object.keys(body)}`);
        assert(body.signedIn === false, 'a guest');
        const n = Object.fromEntries(body.events.map((e) => [e.kind, e.n]));
        assert(n.lesson_done === 2 && n.song_created === 1 && Object.keys(n).length === 2, JSON.stringify(n));
        send();
        assert(sent.length === 1, 'nothing more to send');
    } finally {
        navigator.sendBeacon = beacon;
        Object.assign(account, had);
    }
});

test('usage counts: a flight goes by its song too, a long name and all', async () => {
    const sent = [];
    const beacon = navigator.sendBeacon;
    const had = { config: account.config, me: account.me };
    navigator.sendBeacon = (url, blob) => {
        sent.push({ url, blob });
        return true;
    };
    try {
        account.config = { usageCounts: true };
        account.me = null;
        for (const kind of ['flight_open', 'flight_mic', 'flight_again', 'flight_with', 'flight_own']) count(kind);
        countFor('flight_from', 'shared'); // how it was opened, by a door of ours
        countFor('flight_flew', 'shared');
        countFor('flight_from', 'h-Ab12'); // never the link's own tag
        count('flight_second');
        count('flight_today_shown');
        count('flight_today_flown');
        countFor('fly_s', 'twinkle-twinkle-little-star');
        countFor('fly_d', 'twinkle-twinkle-little-star');
        countFor('fly_s', undefined); // no song: nothing to say
        countFor('fly_x', 'amazing-grace'); // not a moment
        send();
        const kinds = JSON.parse(await sent[0].blob.text()).events.map((e) => e.kind);
        assert(kinds.join() === 'flight_open,flight_mic,flight_again,flight_with,flight_own,flight_from:shared,flight_flew:shared,flight_second,flight_today_shown,flight_today_flown,fly_s:twinkle-twinkle-little-star,fly_d:twinkle-twinkle-little-star', kinds.join());
    } finally {
        navigator.sendBeacon = beacon;
        Object.assign(account, had);
    }
});

test('usage counts: a free lesson step reached goes as fs_r:<lesson>.<step>; a malformed one is dropped', async () => {
    const sent = [];
    const beacon = navigator.sendBeacon;
    const had = { config: account.config, me: account.me };
    navigator.sendBeacon = (url, blob) => {
        sent.push({ url, blob });
        return true;
    };
    try {
        account.config = { usageCounts: true };
        account.me = null;
        count('fs_r:4-phrasing.1');
        count('fs_r:4-phrasing.1');
        count('fs_r:1-match.0');
        count('fs_r:4-phrasing.x'); // not a step: dropped here
        send();
        const n = Object.fromEntries(JSON.parse(await sent[0].blob.text()).events.map((e) => [e.kind, e.n]));
        assert(n['fs_r:4-phrasing.1'] === 2 && n['fs_r:1-match.0'] === 1, JSON.stringify(n));
        assert(!('fs_r:4-phrasing.x' in n), JSON.stringify(n));
    } finally {
        navigator.sendBeacon = beacon;
        Object.assign(account, had);
    }
});

test('usage counts: a share counts as sh:<surface>.<method> only for the server\'s surfaces and methods', async () => {
    const sent = [];
    const beacon = navigator.sendBeacon;
    const had = { config: account.config, me: account.me };
    navigator.sendBeacon = (url, blob) => {
        sent.push({ url, blob });
        return true;
    };
    try {
        account.config = { usageCounts: true };
        account.me = null;
        send();
        sent.length = 0;
        countShare('daily', 'sheet');
        countShare('daily', 'sheet');
        countShare('daily', 'fax'); // not a method: dropped
        countShare('somewhere', 'copy'); // not a surface: dropped
        count('sh:daily.copy'); // count() never takes a share: countShare does
        send();
        // A share is also breadth's "share" (ft:share, once a device): left aside here, tested with the tried set.
        const kinds = Object.fromEntries(JSON.parse(await sent[0].blob.text()).events.filter((e) => !e.kind.startsWith('ft:')).map((e) => [e.kind, e.n]));
        assert(JSON.stringify(kinds) === '{"sh:daily.sheet":2}', `only the known share, twice: ${JSON.stringify(kinds)}`);
        assert(shareRef('daily') === 'share-daily', 'a shared link\'s source tag');
    } finally {
        navigator.sendBeacon = beacon;
        Object.assign(account, had);
    }
});

test('usage counts: the way back is the calendar\'s, the welcome email\'s, another link\'s, or direct', () => {
    assert(backVia('?ref=back-calendar') === 'calendar', 'the calendar entry');
    assert(backVia('?ref=welcome&x=1') === 'welcome', 'day one\'s welcome email');
    assert(backVia('?ref=share-song') === 'link' && backVia('?song=x&ref=tool-drone') === 'link', 'any other ref is a link');
    assert(backVia('') === 'direct' && backVia('?song=x') === 'direct' && backVia(undefined) === 'direct', 'no ref: direct');
});

test('usage counts: countReturn says when an open was the day\'s return, so its way back is counted once', () => {
    const had = { config: account.config, me: account.me, funnel: localStorage.getItem('stackapella.funnel'), backDay: localStorage.getItem('stackapella.backDay'), returned: localStorage.getItem('stackapella.returned') };
    try {
        account.config = { usageCounts: true };
        account.me = null;
        localStorage.removeItem('stackapella.backDay');
        const day = (n) => new Date(2026, 10, 1 + n, 12).getTime();
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: '2026-11-01' }));
        assert(countReturn(day(0)) === false, 'the arrival day is no return');
        assert(countReturn(day(2)) === true, 'the first open of day 2 is');
        assert(countReturn(day(2) + 3600000) === false, 'a second open that day isn\'t');
        assert(countReturn(day(40)) === false, 'past day 30: no return counted');
        localStorage.removeItem('stackapella.funnel');
        assert(countReturn(day(3)) === false, 'no arrival kept: none');
    } finally {
        account.config = had.config;
        account.me = had.me;
        for (const [key, value] of [['stackapella.funnel', had.funnel], ['stackapella.backDay', had.backDay], ['stackapella.returned', had.returned]]) {
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
        }
    }
});

test('usage counts: coming back on day 1, 7, 14 or 30 since arriving, and once in days 1 to 6', async () => {
    const sent = [];
    const beacon = navigator.sendBeacon;
    const had = { config: account.config, me: account.me, funnel: localStorage.getItem('stackapella.funnel'), returned: localStorage.getItem('stackapella.returned'), backDay: localStorage.getItem('stackapella.backDay') };
    navigator.sendBeacon = (url, blob) => {
        sent.push({ url, blob });
        return true;
    };
    const kinds = async () => {
        send();
        const batch = sent.pop();
        return batch ? JSON.parse(await batch.blob.text()).events.map((e) => e.kind) : [];
    };
    try {
        account.config = { usageCounts: true };
        account.me = null;
        localStorage.removeItem('stackapella.returned');
        localStorage.removeItem('stackapella.backDay');
        const day = (n) => new Date(2026, 10, 1 + n, 12).getTime(); // noon, local, n days after 1 November
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: '2026-11-01' }));
        countReturn(day(1));
        assert(JSON.stringify((await kinds()).sort()) === '["back_d1","back_d1:desktop","back_w1","back_w1:desktop"]', 'day 1: back_d1 and the week\'s once');
        countReturn(day(3));
        assert((await kinds()).length === 0, 'day 3: the week was counted already');
        countReturn(day(7));
        assert(JSON.stringify((await kinds()).sort()) === '["back_d7","back_d7:desktop"]', 'day 7, on a desktop');
        countReturn(day(30));
        assert(JSON.stringify(await kinds()) === '["back_d30"]', 'day 30');
        // With day one kept (retention item 1): each return also carries its tail, day one's step and how it was opened.
        localStorage.removeItem('stackapella.returned');
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: '2026-11-01', dayOne: 'lesson3' }));
        countReturn(day(1));
        assert(JSON.stringify((await kinds()).sort()) === '["back_d1","back_d1:desktop","back_d1:lesson3.browser","back_w1","back_w1:desktop","back_w1:lesson3.browser"]', 'day 1 with its tail');
        countReturn(day(30));
        assert(JSON.stringify(await kinds()) === '["back_d30"]', 'day 30 has no tail');
        localStorage.removeItem('stackapella.funnel');
        countReturn(day(7));
        assert((await kinds()).length === 0, 'no arrival day kept: nothing');
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: '2026-11-01' }));
        countReturn(day(7));
        assert(JSON.stringify((await kinds()).sort()) === '["back_d7","back_d7:desktop"]', 'day 7 again, after the day 30 above');
        countReturn(day(7) + 3600000);
        assert((await kinds()).length === 0, 'a second open the same local day: nothing');
    } finally {
        navigator.sendBeacon = beacon;
        account.config = had.config;
        account.me = had.me;
        for (const [key, value] of [['stackapella.funnel', had.funnel], ['stackapella.returned', had.returned], ['stackapella.backDay', had.backDay]]) {
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
        }
    }
});

test('usage counts: a feature\'s first use goes once as ft:, never for one already held; br:<n> once a day after the fill-in', async () => {
    const sent = [];
    const beacon = navigator.sendBeacon;
    const keys = ['stackapella.tried', 'stackapella.breadthDay'];
    const had = { config: account.config, me: account.me, kept: keys.map((k) => localStorage.getItem(k)) };
    navigator.sendBeacon = (url, blob) => {
        sent.push({ url, blob });
        return true;
    };
    const kinds = async () => {
        send();
        const batch = sent.pop();
        return batch ? JSON.parse(await batch.blob.text()).events.map((e) => e.kind).sort() : [];
    };
    try {
        account.config = { usageCounts: true };
        account.me = null;
        keys.forEach((k) => localStorage.removeItem(k));
        const day = new Date(2026, 10, 12, 12).getTime();
        countBreadth(day);
        assert((await kinds()).length === 0, 'no br before the set is filled in');
        addTried({ lesson: true, share: '2026-11-01' }, { at: day }); // what the device held: never counted
        tried('lesson', { at: day });
        tried('nonsense', { at: day });
        tried('record', { at: day });
        tried('record', { at: day });
        assert(JSON.stringify(await kinds()) === '["ft:record"]', 'only the new feature, once');
        countBreadth(day);
        countBreadth(day);
        assert(JSON.stringify(await kinds()) === '["br:3"]', 'three tried, counted once that day');
    } finally {
        navigator.sendBeacon = beacon;
        account.config = had.config;
        account.me = had.me;
        keys.forEach((k, i) => (had.kept[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, had.kept[i])));
    }
});

test('usage: a robot (navigator.webdriver: a crawler running our pages, a headless probe) sends no count at all', async () => {
    const { useAutomated } = await import('/js/automated.js');
    const beacon = navigator.sendBeacon;
    const sent = [];
    navigator.sendBeacon = (url) => sent.push(url) > 0;
    useAutomated(() => true);
    try {
        count('app_open');
        send();
        const { countAnon } = await import('/js/public/count.js');
        countAnon('render_fallback');
        assert(sent.length === 0, `sent ${sent.join(', ')}`);
    } finally {
        useAutomated(() => false);
        navigator.sendBeacon = beacon;
    }
    const { automated } = await import('/js/automated.js');
    useAutomated(() => navigator.webdriver === true);
    assert(automated() === (navigator.webdriver === true), 'the real check reads navigator.webdriver');
    useAutomated(() => false);
});

test('usage: counts wait for the first real interaction, then go once; a page closed untouched sends nothing', async () => {
    const { useHuman, interactNow } = await import('/js/automated.js');
    const beacon = navigator.sendBeacon;
    const sent = [];
    navigator.sendBeacon = (url, blob) => {
        blob.text().then((text) => sent.push(...JSON.parse(text).events.map((e) => e.kind)));
        return true;
    };
    const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
    const config = account.config;
    account.config = { usageCounts: true };
    try {
        // Untouched: held.
        useHuman(false);
        count('app_open');
        send();
        await settle();
        assert(sent.length === 0, `sent before any interaction: ${sent}`);
        // The first press: what was held goes, once; a second press sends nothing more.
        interactNow();
        await settle();
        assert(sent.filter((k) => k === 'app_open').length === 1, `after the press: ${sent}`);
        interactNow();
        await settle();
        assert(sent.filter((k) => k === 'app_open').length === 1, `sent twice: ${sent}`);
        // A new page, closed untouched: what it held is dropped (useHuman stands for the next page).
        useHuman(false);
        count('app_open');
        send();
        useHuman(true);
        await settle();
        assert(sent.filter((k) => k === 'app_open').length === 1, `an untouched page's count went: ${sent}`);
    } finally {
        useHuman(true);
        navigator.sendBeacon = beacon;
        account.config = config;
    }
});

test('usage counts: a return counts on the local day after arriving even when the UTC day has not changed (New York, Tokyo)', async () => {
    const { countReach } = await import('/js/usage.js');
    const sent = [];
    const beacon = navigator.sendBeacon;
    const keys = ['stackapella.funnel', 'stackapella.returned', 'stackapella.backDay', 'stackapella.reach'];
    const had = { config: account.config, me: account.me, kept: keys.map((key) => localStorage.getItem(key)) };
    navigator.sendBeacon = (url, blob) => {
        sent.push(blob);
        return true;
    };
    const kinds = async () => {
        send();
        const bodies = await Promise.all(sent.splice(0).map((blob) => blob.text()));
        return bodies.flatMap((body) => JSON.parse(body).events.map((e) => e.kind)).filter((kind) => kind.startsWith('back_'));
    };
    // A first day that runs into the evening, then a return the next local day before that UTC day ends.
    const open = async ({ offset, arrived, first, back }) => {
        for (const key of keys) localStorage.removeItem(key);
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, arrived }));
        countReach(Date.parse(first), offset); // the arrival's evening: its UTC day marked
        await kinds();
        const utcDay = JSON.parse(localStorage.getItem('stackapella.reach') || '{}').app_day;
        assert(utcDay === back.slice(0, 10), `the return falls in the UTC day the arrival already marked: ${utcDay}`);
        countReach(Date.parse(back), offset);
        return (await kinds()).sort();
    };
    try {
        account.config = { usageCounts: true };
        account.me = null;
        // New York (UTC-5): arrived 1 November 9pm (2 November 02:00 UTC), back 2 November 6pm (23:00 UTC).
        let got = await open({ offset: 300, arrived: '2026-11-01', first: '2026-11-02T02:00:00Z', back: '2026-11-02T23:00:00Z' });
        assert(JSON.stringify(got) === '["back_d1","back_d1:desktop","back_via:direct","back_w1","back_w1:desktop"]', `New York, the next evening: ${got}`); // and its way back (back_via): the test page has no ref
        // Tokyo (UTC+9): arrived 1 November 11pm (14:00 UTC), back 2 November 8am (1 November 23:00 UTC).
        got = await open({ offset: -540, arrived: '2026-11-01', first: '2026-11-01T14:00:00Z', back: '2026-11-01T23:00:00Z' });
        assert(JSON.stringify(got) === '["back_d1","back_d1:desktop","back_via:direct","back_w1","back_w1:desktop"]', `Tokyo, the next morning: ${got}`); // and its way back (back_via): the test page has no ref
    } finally {
        navigator.sendBeacon = beacon;
        account.config = had.config;
        account.me = had.me;
        keys.forEach((key, i) => (had.kept[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, had.kept[i])));
    }
});

test('usage counts: a week song picked adds back_d7:song and back_d14:song beside the step tail, by how the app was opened', async () => {
    const sent = [];
    const beacon = navigator.sendBeacon;
    const keys = ['stackapella.funnel', 'stackapella.returned', 'stackapella.backDay', 'stackapella.weekSong'];
    const had = { config: account.config, me: account.me, kept: keys.map((key) => localStorage.getItem(key)) };
    navigator.sendBeacon = (url, blob) => {
        sent.push(blob);
        return true;
    };
    const kinds = async () => {
        send();
        const bodies = await Promise.all(sent.splice(0).map((blob) => blob.text()));
        return bodies.flatMap((body) => JSON.parse(body).events.map((e) => e.kind)).sort();
    };
    try {
        account.config = { usageCounts: true };
        account.me = null;
        for (const key of keys) localStorage.removeItem(key);
        const day = (n) => new Date(2026, 10, 1 + n, 12).getTime();
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: '2026-11-01', dayOne: 'lesson1' }));
        countReturn(day(7));
        assert(JSON.stringify(await kinds()) === '["back_d7","back_d7:desktop","back_d7:lesson1.browser"]', 'no song picked: no song tail');
        localStorage.setItem('stackapella.weekSong', JSON.stringify({ song: 'amazing-grace', part: 'alto', picked: '2026-11-03', phrase: 0 }));
        countReturn(day(14));
        assert(JSON.stringify(await kinds()) === '["back_d14","back_d14:desktop","back_d14:lesson1.browser","back_d14:song.browser"]', 'day 14 with a song');
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: '2026-11-01' }));
        countReturn(day(7));
        assert(JSON.stringify(await kinds()) === '["back_d7","back_d7:desktop","back_d7:song.browser"]', 'day 7 with a song and no day one kept');
        countReturn(day(1));
        assert(!(await kinds()).some((kind) => kind.includes(':song.')), 'day 1 never carries the song');
    } finally {
        navigator.sendBeacon = beacon;
        account.config = had.config;
        account.me = had.me;
        keys.forEach((key, i) => (had.kept[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, had.kept[i])));
    }
});

test('usage counts: signed in, a return goes to the account once a local day (account.back.create), and counts here only when the account cannot be told', async () => {
    const { useTransport } = await import('/js/api.js');
    const { mockFetch } = await import('/js/api-mock.js');
    const sent = [];
    const posted = [];
    let answer = 204;
    const beacon = navigator.sendBeacon;
    const keys = ['stackapella.funnel', 'stackapella.returned', 'stackapella.backDay', 'stackapella.weekSong'];
    const had = { config: account.config, me: account.me, kept: keys.map((key) => localStorage.getItem(key)) };
    navigator.sendBeacon = (url, blob) => {
        sent.push(blob);
        return true;
    };
    useTransport(async (input, init) => {
        const url = new URL(typeof input === 'string' ? input : input.url, location.href);
        if (url.pathname === '/api/account/back') {
            posted.push(JSON.parse(init.body));
            if (answer === 'offline') throw new TypeError('Failed to fetch');
            return new Response(answer === 204 ? null : JSON.stringify({ message: 'no', code: 'unauthenticated' }), { status: answer, headers: { 'Content-Type': 'application/json' } });
        }
        return mockFetch(input, init);
    });
    /** A request holds the line first (js/request-line.js): `count` of them sent, and no more a moment later. */
    const sentOff = async (count) => {
        for (const end = performance.now() + 3000; posted.length < count && performance.now() < end; ) await new Promise((r) => setTimeout(r, 5));
        await new Promise((r) => setTimeout(r, 30));
    };
    const kinds = async () => {
        await new Promise((r) => setTimeout(r, 50));
        send();
        const bodies = await Promise.all(sent.splice(0).map((blob) => blob.text()));
        return bodies.flatMap((body) => JSON.parse(body).events.map((e) => e.kind)).filter((kind) => kind.startsWith('back_')).sort();
    };
    try {
        account.config = { usageCounts: true };
        for (const key of keys) localStorage.removeItem(key);
        const day = (n) => new Date(2026, 10, 1 + n, 12).getTime();
        // This browser arrived on day 0 with day one's lesson 1; the account's first day is the same.
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: '2026-11-01', dayOne: 'lesson1' }));
        account.me = { id: 7, firstDay: '2026-11-01' };
        countReturn(day(1));
        await sentOff(1);
        assert(JSON.stringify(await kinds()) === '[]', 'signed in: nothing counted here');
        assert(JSON.stringify(posted.at(-1)) === JSON.stringify({ day: '2026-11-02', step: 'lesson1', how: 'browser', song: false, form: 'desktop' }), `posted: ${JSON.stringify(posted)}`);
        countReturn(day(1) + 3600000);
        await sentOff(1);
        assert(posted.length === 1, 'once a local day');
        // A browser that arrived later than the account: the account's day counts, with no tail (day one isn't this browser's).
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: '2026-11-08', dayOne: 'take' }));
        localStorage.setItem('stackapella.weekSong', JSON.stringify({ song: 'amazing-grace', part: 'alto' }));
        countReturn(day(7));
        await sentOff(2);
        assert(JSON.stringify(posted.at(-1)) === JSON.stringify({ day: '2026-11-08', step: null, how: 'browser', song: true, form: 'desktop' }), `the account's day 7: ${JSON.stringify(posted.at(-1))}`);
        // Signed out meanwhile (401): this browser counts its own return, from its own arrival (the next day is its day 1).
        answer = 401;
        // Kept again: with someone signed in, the app takes the account's first day over as the browser's in its own time (funnel.js).
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: '2026-11-08', dayOne: 'take' }));
        countReturn(day(8));
        await sentOff(3);
        const guest = JSON.stringify(await kinds());
        assert(guest === '["back_d1","back_d1:desktop","back_d1:take.browser","back_w1","back_w1:desktop","back_w1:take.browser"]', `401: counted here as a guest: ${guest}, posted ${posted.length}`);
        // Past day 30 from the account's first day: nothing is asked.
        answer = 204;
        const before = posted.length;
        countReturn(day(40));
        await sentOff(before);
        assert(posted.length === before, 'past day 30: no post');
    } finally {
        useTransport(mockFetch);
        navigator.sendBeacon = beacon;
        account.config = had.config;
        account.me = had.me;
        keys.forEach((key, i) => (had.kept[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, had.kept[i])));
    }
});

test('usage: a day is marked as counted only once someone interacted, so an untouched open never takes the day', async () => {
    const { useHuman, interactNow } = await import('/js/automated.js');
    const { countReach } = await import('/js/usage.js');
    const before = localStorage.getItem('stackapella.reach');
    try {
        localStorage.removeItem('stackapella.reach');
        useHuman(false);
        countReach(Date.parse('2026-11-14T12:00:00Z'));
        assert(localStorage.getItem('stackapella.reach') === null, 'marked before any interaction');
        interactNow();
        assert(JSON.parse(localStorage.getItem('stackapella.reach') || '{}').app_day, 'not marked after the press');
    } finally {
        useHuman(true);
        if (before === null) localStorage.removeItem('stackapella.reach');
        else localStorage.setItem('stackapella.reach', before);
    }
});

test('usage counts: sang_back once a day a device sings, from the day after its first day', async () => {
    const sent = [];
    const beacon = navigator.sendBeacon;
    const had = { config: account.config, me: account.me, funnel: localStorage.getItem('stackapella.funnel'), sang: localStorage.getItem('stackapella.sangBack') };
    navigator.sendBeacon = (url, blob) => {
        sent.push({ url, blob });
        return true;
    };
    const kinds = async () => {
        send();
        const batch = sent.pop();
        return batch ? JSON.parse(await batch.blob.text()).events.map((e) => e.kind) : [];
    };
    try {
        account.config = { usageCounts: true };
        account.me = null;
        localStorage.removeItem('stackapella.sangBack');
        const day = (n, hour = 12) => new Date(2026, 10, 1 + n, hour).getTime(); // local, n days after 1 November
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: '2026-11-01' }));
        await kinds(); // what other tests left waiting goes first, so each read below is this test's alone
        const sang = async () => (await kinds()).filter((k) => k === 'sang_back').length;
        sangBack(day(0));
        assert((await sang()) === 0, 'the first day: not coming back');
        sangBack(day(2, 9));
        sangBack(day(2, 21));
        assert((await sang()) === 1, 'day 2: once, however many takes');
        sangBack(day(3));
        assert((await sang()) === 1, 'day 3: once again');
        localStorage.removeItem('stackapella.funnel');
        sangBack(day(9));
        assert((await sang()) === 0, 'no arrival day kept: nothing');
    } finally {
        navigator.sendBeacon = beacon;
        account.config = had.config;
        account.me = had.me;
        if (had.funnel === null) localStorage.removeItem('stackapella.funnel');
        else localStorage.setItem('stackapella.funnel', had.funnel);
        if (had.sang === null) localStorage.removeItem('stackapella.sangBack');
        else localStorage.setItem('stackapella.sangBack', had.sang);
    }
});
