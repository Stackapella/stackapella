// Plus, asked for from a flight (js/components/flight-plus.js, js/plus-prices.js): every price is the server's, what's worked out from them is right in each
// currency, and the plan that's picked is the one Checkout is asked for. Nothing here reaches a payment page: `stripe.open` is replaced.
import { createApp, h, nextTick } from 'vue';
import { api } from '/js/api.js';
import { FlightPlus } from '/js/components/flight-plus.js';
import { t } from '/js/i18n.js';
import { moneyIn, priceIn, savingIn } from '/js/plus-prices.js';
import { account } from '/js/stores/account.js';
import { plan, stripe } from '/js/stores/plan.js';
import { assert, test } from './harness.js';

const PRICES = [['year', 'usd', 3999], ['month', 'usd', 499], ['year', 'eur', 3999], ['month', 'eur', 499], ['year', 'gbp', 3499], ['month', 'gbp', 449]].map(([interval, currency, amountCents]) => ({ interval, currency, amountCents, taxInclusive: currency !== 'usd' }));

/** Runs `look` with these prices and this account, and puts back what was there. */
async function sold({ prices = PRICES, me = { id: 'a', name: 'Ana', plan: 'free' }, consent = false }, look) {
    const was = [plan.prices, plan.billing, account.me, api.billing.checkout, stripe.open, account.loaded, api.account.update];
    const asked = [];
    const went = [];
    Object.assign(plan, { prices: { prices, startNowConsent: consent }, billing: { plan: 'free', subscription: { currency: 'usd' } } });
    account.me = me;
    account.loaded = true;
    api.account.update = async () => ({ data: me }); // a device's first day goes to a new account (js/funnel.js)
    api.billing.checkout = async (body) => (asked.push(body), { data: { url: `https://pay.test/${body.interval}` } });
    stripe.open = (url) => (went.push(url), 'here');
    try {
        await look({ asked, went });
    } finally {
        [plan.prices, plan.billing, account.me, api.billing.checkout, stripe.open, account.loaded, api.account.update] = was;
    }
}

/** The sheet open, `look`ed at, and closed. */
async function opened(look) {
    const app = createApp({ render: () => h(FlightPlus, { title: 'A title', text: 'Words', from: 'video_flight', next: '/fly-the-song' }) });
    app.config.globalProperties.t = t; // as main.js gives it
    const host = document.body.appendChild(document.createElement('div'));
    app.mount(host);
    try {
        await nextTick();
        await look(document.querySelector('[data-plus-moment]'));
    } finally {
        app.unmount();
        host.remove();
    }
}

test('flight plus: a month of Yearly, and what it saves, are worked out from the prices, to the nearest cent and never more than it is', async () => {
    await sold({}, () => {
        for (const [currency, month, saves] of [['usd', '3.33', 33], ['eur', '3.33', 33], ['gbp', '2.92', 35]]) {
            assert(moneyIn(priceIn('year', currency).amountCents / 12, currency).includes(month) && savingIn(currency) === saves, `${currency}: ${savingIn(currency)}`);
        }
    });
    await sold({ prices: [{ interval: 'year', currency: 'usd', amountCents: 3999 }, { interval: 'month', currency: 'usd', amountCents: 500 }] }, () => assert(savingIn('usd') === 33, `33.35 is 33, not more: ${savingIn('usd')}`));
    await sold({ prices: [{ interval: 'year', currency: 'usd', amountCents: 7000 }, { interval: 'month', currency: 'usd', amountCents: 500 }] }, () => assert(savingIn('usd') === 0, 'no saving, none said'));
});

test('flight plus: the plan picked is the one the button names and Checkout opens', async () => {
    await sold({}, async ({ asked, went }) => {
        await opened(async (sheet) => {
            for (const [interval, price] of [['year', '39.99'], ['month', '4.99'], ['year', '39.99']]) {
                sheet.querySelector(`[data-plan=${interval}]`).click();
                await nextTick();
                const go = sheet.querySelector('[data-plus-go]');
                assert(go.textContent.includes(price) && sheet.querySelectorAll('[aria-checked=true]').length === 1, go.textContent);
                go.click();
                await new Promise((resolve) => setTimeout(resolve));
                assert(asked.at(-1).interval === interval && asked.at(-1).currency === 'usd' && asked.at(-1).moment === 'video_flight' && went.at(-1) === `https://pay.test/${interval}`, JSON.stringify(asked.at(-1)));
            }
        });
        assert(asked.length === 3, `${asked.length} asked for`);
    });
});

test('flight plus: where the law asks for it, Checkout waits for the consent, and it goes with it', async () => {
    await sold({ consent: true }, async ({ asked }) => {
        await opened(async (sheet) => {
            sheet.querySelector('[data-plus-go]').click();
            await nextTick();
            assert(!asked.length && sheet.querySelector('[data-flight-plus-notice]'), 'asked without the consent, or nothing said');
            sheet.querySelector('[data-plus-consent] input').click();
            await nextTick();
            sheet.querySelector('[data-plus-go]').click();
            await new Promise((resolve) => setTimeout(resolve));
            assert(asked.length === 1 && asked[0].startNowConsent === true, JSON.stringify(asked));
        });
    });
});
