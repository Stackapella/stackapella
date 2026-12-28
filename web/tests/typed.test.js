// What's typed into a form is kept in the tab for a send that failed or a reload (js/typed.js), and for nothing and no one else.
import { createApp, h } from 'vue';
import { ask, forgetOldWords, homeQuestion, sent } from '/js/home-question.js';
import { account } from '/js/stores/account.js';
import { KEPT_MS, forgetTyped, keepsTyped, keepTyped, typedIn } from '/js/typed.js';
import { assert, test } from './harness.js';

/** `work` as `id` (null: a guest). */
async function as(id, work) {
    const was = { me: account.me, loaded: account.loaded };
    Object.assign(account, { me: id && { id }, loaded: true });
    try {
        return await work();
    } finally {
        Object.assign(account, was);
        sessionStorage.removeItem('stackapella.typed');
    }
}
/** `work` with the clock `ms` ahead. */
function later(ms, work) {
    const now = Date.now;
    Date.now = () => now.call(Date) + ms;
    try {
        return work();
    } finally {
        Date.now = now;
    }
}

/** A form opened: its component, and `close()`. (A reload never closes it.) */
function open(mixin, props = {}) {
    const app = createApp({ props: ['title'], mixins: [mixin], data: () => ({ text: '', fields: { title: '', why: '' }, busy: false }), render: () => h('i') }, props);
    return { form: app.mount(document.createElement('div')), close: () => app.unmount() };
}
const mixin = keepsTyped('test', ['text', 'fields']);

for (const who of ['u1', null]) {
    test(`typed: what ${who ? 'a member' : 'a guest'} typed is there after a reload, and gone once sent`, () => as(who, () => {
        const first = open(mixin);
        first.form.text = 'A long message';
        first.form.fields.why = 'because';
        const again = open(mixin); // the page loaded anew
        assert(again.form.text === 'A long message' && again.form.fields.why === 'because' && again.form.fields.title === '', JSON.stringify(again.form.$data));
        again.form.busy = true;
        again.form.typedSent();
        assert(!typedIn('test'), 'sent: nothing is kept');
        again.form.text = 'Another';
        assert(typedIn('test')?.text === 'Another', 'the next one is kept too');
        Object.assign(again.form, { text: ' ' }).fields.why = '';
        assert(!typedIn('test') && sessionStorage.getItem('stackapella.typed') === null, 'an empty form keeps nothing');
    }));

    test(`typed: ${who ? 'a member' : 'a guest'} who leaves the form finds it empty, unless a send was begun`, () => as(who, () => {
        const left = open(mixin);
        left.form.text = 'Changed my mind';
        left.close();
        assert(!typedIn('test'), 'left');
        const failed = open(mixin);
        failed.form.text = 'It did not go';
        failed.form.busy = true;
        failed.form.busy = false;
        failed.close();
        assert(open(mixin).form.text === 'It did not go', 'a send that failed');
    }));
}

test('typed: once anyone signs in, out or changes account it is gone, on the screen too, and does not come back', () => as(null, () => {
    for (const [one, next] of [[null, 'u1'], ['u1', null], ['u1', 'u2']]) {
        account.me = one && { id: one };
        const form = open(mixin).form;
        form.text = 'Mine';
        form.fields.why = 'mine too';
        account.me = next && { id: next };
        assert(form.text === '' && form.fields.why === '' && !typedIn('test'), `${one} to ${next}`);
        assert(!sessionStorage.getItem('stackapella.typed')?.includes('ine'), 'nowhere in the tab');
        account.me = one && { id: one };
        assert(!typedIn('test'), 'nor for the first one again');
    }
}));

test('typed: gone 30 minutes after it was last typed, and coming back to it is not typing', () => as(null, () => {
    open(mixin).form.text = 'Slowly';
    later(KEPT_MS - 1000, () => assert(open(mixin).form.text === 'Slowly', 'still there'));
    later(KEPT_MS + 1000, () => assert(open(mixin).form.text === '' && sessionStorage.getItem('stackapella.typed') === null, 'gone'));
}));

test('typed: only where it fits this opening, and never what it cannot read', () => as('u1', () => {
    const fitting = keepsTyped('test', ['fields'], { fits: (vm, kept) => !vm.title || kept.fields?.title === vm.title });
    keepTyped('test', { fields: { title: 'Danny Boy', why: 'for Dad' } });
    assert(open(fitting, { title: 'Shenandoah' }).form.fields.why === '', 'another song');
    assert(open(fitting, { title: 'Danny Boy' }).form.fields.why === 'for Dad', 'the same one');
    keepTyped('test', { fields: 'x' });
    assert(typeof open(fitting).form.fields === 'object', 'a field of another shape is left');
    sessionStorage.setItem('stackapella.typed', '{');
    assert(typedIn('test') === null, 'broken');
    forgetTyped('test');
}));

test("typed: Home's question: the words through a reload, never the email, gone with the account and after 30 minutes", () => as(null, () => {
    const was = { ...homeQuestion };
    try {
        const asked = () => {
            Object.assign(homeQuestion, { key: null, state: null });
            Object.assign(homeQuestion, { text: '', email: '' });
            ask('regular');
        };
        asked();
        Object.assign(homeQuestion, { text: 'More lullabies', email: 'someone@example.com' });
        assert(!sessionStorage.getItem('stackapella.typed').includes('example.com'), 'the email is not kept');
        asked(); // a reload
        assert(homeQuestion.text === 'More lullabies' && homeQuestion.email === '', JSON.stringify(homeQuestion));
        forgetOldWords();
        assert(homeQuestion.text, 'not yet');
        later(KEPT_MS + 1000, forgetOldWords);
        assert(!homeQuestion.text, 'too long ago');
        Object.assign(homeQuestion, { text: 'Again', email: 'someone@example.com' });
        account.me = { id: 'u1' };
        assert(!homeQuestion.text && !homeQuestion.email && !typedIn('homeQuestion.regular'), 'someone else is here');
    } finally {
        Object.assign(homeQuestion, was);
    }
}));

for (const who of ['u1', null]) {
    test(`typed: a page opened before it's known who is here (${who ? 'a member' : 'a guest'}): what was kept comes back, what's typed meanwhile stays, and another's never shows`, () => as(who, () => {
        const known = () => Object.assign(account, { me: who && { id: who }, loaded: true });
        const reload = () => {
            Object.assign(account, { loaded: false, me: null }); // in this order: not known, never signed out
            return open(mixin).form;
        };
        open(mixin).form.text = 'Kept';
        const again = reload();
        assert(again.text === '', 'not before it is known whose it is');
        known();
        assert(again.text === 'Kept', again.text);
        const typing = reload();
        typing.text = 'Typed at once';
        known();
        assert(typing.text === 'Typed at once' && typedIn('test')?.text === 'Typed at once', `${typing.text}, ${typedIn('test')?.text}`);
        const other = reload();
        Object.assign(account, { me: { id: 'u2' }, loaded: true });
        assert(other.text === '' && !sessionStorage.getItem('stackapella.typed')?.includes('Typed'), 'someone else');
    }));
}

test("typed: sent, or left, before it's known who is here, it's forgotten all the same", () => as('u1', () => {
    const unknown = () => Object.assign(account, { loaded: false, me: null });
    const known = () => Object.assign(account, { me: { id: 'u1' }, loaded: true });
    const was = { ...homeQuestion };
    try {
        unknown();
        const form = open(mixin).form;
        form.text = 'Sent at once';
        form.busy = true;
        form.typedSent(); // its words stay in it, behind the thanks
        form.busy = false;
        known();
        assert(form.text === 'Sent at once' && !typedIn('test'), `sent: ${typedIn('test')?.text}`);
        form.text = 'One more';
        assert(typedIn('test')?.text === 'One more', 'typed again');
        form.text = '';
        for (const [how, end] of [['left', (one) => one.close()], ['sent', (one) => one.form.typedSent()]]) {
            unknown();
            sessionStorage.setItem('stackapella.typed', JSON.stringify({ who: 'u1', forms: { test: { at: Date.now(), values: { text: 'From before' } }, other: { at: Date.now(), values: { text: 'Stays' } } } }));
            end(open(mixin));
            known();
            assert(!typedIn('test') && typedIn('other')?.text === 'Stays', `${how}: ${sessionStorage.getItem('stackapella.typed')}`);
        }
        unknown();
        sessionStorage.setItem('stackapella.typed', JSON.stringify({ who: 'u1', forms: { 'homeQuestion.regular': { at: Date.now(), values: { text: 'From before' } } } }));
        Object.assign(homeQuestion, { key: 'regular', state: 'ask', text: 'An answer' });
        sent();
        known();
        assert(!homeQuestion.text && !typedIn('homeQuestion.regular'), 'an answer sent');
    } finally {
        Object.assign(homeQuestion, was);
        localStorage.removeItem('stackapella.homeQuestion');
    }
}));
