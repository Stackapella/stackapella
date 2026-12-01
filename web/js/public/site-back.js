// The public site's own returns (docs/coming-back-plan.md, "Now" item 5): a choir singer who comes back to a part or
// song page never opens the app, so the app's back_dN can't see them. The site keeps its own first day on this device
// (the local day only, 'YYYY-MM-DD': no ID, no time) and the last local day it counted, and once a local day says one of:
// site_first on the day it first keeps that day, site_back_d1 on the next local day, site_back_d7 on the seventh.
// Read site_back_d1 on a day against site_first the day before, and d7 against seven days before. Always the device's
// local day, never UTC: a singer in New York at 9 pm is still on their own day.
import { local } from '../storage.js';

const FIRST = 'stackapella.site.first';
const COUNTED = 'stackapella.site.counted';
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The device's own calendar day at `at`, as 'YYYY-MM-DD'. */
export const localDay = (at = Date.now()) => new Date(at - new Date(at).getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/**
 * The return kinds this page view adds, at most one a local day: ['site_first'], ['site_back_d1'], ['site_back_d7'] or
 * none. Blocked storage counts nothing, since without the kept day every page would count again.
 */
export function siteBack(at = Date.now()) {
    const today = localDay(at);
    if (local.get(COUNTED) === today) return [];
    local.set(COUNTED, today);
    if (local.get(COUNTED) !== today) return [];
    const first = local.get(FIRST);
    if (!first || !DAY.test(first)) {
        local.set(FIRST, today);
        return ['site_first'];
    }
    const days = Math.round((Date.parse(today) - Date.parse(first)) / 86400000);
    if (days === 1) return ['site_back_d1'];
    if (days === 7) return ['site_back_d7'];
    return [];
}
