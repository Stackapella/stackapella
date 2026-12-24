// What Plus costs and what is said when it can't be bought, once for the Plus page (views/plus.js) and for the sheet that sells it from a flight
// (components/flight-plus.js). Every price is the server's (billing.prices), in one currency; what's worked out from them is worked out here.

import { ApiError } from './api.js';
import { formatNumber, t } from './i18n.js';
import { plan } from './stores/plan.js';

/** The price for a year or a month in this currency, or null until the prices are here. */
export const priceIn = (interval, currency) => plan.prices?.prices.find((p) => p.interval === interval && p.currency === currency) ?? null;

/** An amount in cents as money: "$39.99". A part of a cent (a year's price over twelve) goes to the nearest one. */
export const moneyIn = (cents, currency) => formatNumber(Math.round(cents) / 100, { style: 'currency', currency: currency.toUpperCase() });

/** Yearly's saving over twelve months of Monthly, in whole percent and never more than it is; 0 until the prices are here, or when there's none. */
export function savingIn(currency) {
    const [year, month] = ['year', 'month'].map((interval) => priceIn(interval, currency)?.amountCents);
    return year && month ? Math.max(0, Math.floor((1 - year / (12 * month)) * 100)) : 0;
}

/** The words of the EU, EEA and UK consent to start at once: the server's, versioned (it records which); the same approved words here until they're served. */
export const consentWords = () => plan.prices?.startNowWords?.text || t('plus.startNow');

/** Why Checkout, or the billing page, didn't open. */
export function refusal(error, failed = t('plus.failed')) {
    if (!(error instanceof ApiError)) return failed;
    if (error.code === 'email_unverified') return t('plus.verifyFirst');
    if (error.code === 'already_plus') return t('plus.alreadyPlus');
    if (error.code === 'paused') return t('plus.paused');
    if (error.code === 'no_subscription') return t('plus.noSubscription');
    if (error.code === 'rate_limited') return t('auth.error.wait');
    if (error.code === 'offline') return t('common.offline');
    return failed;
}
