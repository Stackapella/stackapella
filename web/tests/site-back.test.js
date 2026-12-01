// The public site's own returns (js/public/site-back.js): the device's first site day kept as a local day, and once a
// local day site_first, site_back_d1 or site_back_d7, never by the UTC day.
import { localDay, siteBack } from '/js/public/site-back.js';
import { local } from '/js/storage.js';
import { assert, test } from './harness.js';

const KEYS = ['stackapella.site.first', 'stackapella.site.counted'];
// Local times (no Z): the device's own clock, whatever its zone.
const at = (day, time = '12:00') => Date.parse(`${day}T${time}:00`);

async function kept(run) {
    const had = KEYS.map((key) => local.get(key));
    try {
        for (const key of KEYS) local.remove(key);
        await run();
    } finally {
        KEYS.forEach((key, i) => (had[i] === null ? local.remove(key) : local.set(key, had[i])));
    }
}

test('site returns: the first day, then day 1 and day 7, once a local day', async () => {
    await kept(() => {
        assert(JSON.stringify(siteBack(at('2026-12-01', '09:00'))) === '["site_first"]', 'the first page counts the first day');
        assert(local.get('stackapella.site.first') === '2026-12-01', 'only the day is kept');
        assert(siteBack(at('2026-12-01', '18:00')).length === 0, 'another page the same day: nothing');
        assert(JSON.stringify(siteBack(at('2026-12-02', '08:00'))) === '["site_back_d1"]', 'the next day: back_d1');
        assert(siteBack(at('2026-12-02', '21:00')).length === 0, 'back_d1 once that day');
        assert(siteBack(at('2026-12-05')).length === 0, 'day 4: nothing');
        assert(JSON.stringify(siteBack(at('2026-12-08', '07:30'))) === '["site_back_d7"]', 'day 7: back_d7');
        assert(siteBack(at('2026-12-08', '22:00')).length === 0, 'back_d7 once that day');
        assert(siteBack(at('2026-12-09')).length === 0, 'day 8: nothing');
        assert(local.get('stackapella.site.first') === '2026-12-01', 'the first day never moves');
    });
});

test('site returns: by the device\'s local day, never the UTC day', async () => {
    await kept(() => {
        // Late evening and early morning, local: the UTC day differs from the local one in most zones.
        assert(localDay(at('2026-12-01', '23:30')) === '2026-12-01', 'late evening is still that local day');
        assert(localDay(at('2026-12-02', '00:30')) === '2026-12-02', 'just after midnight is the next local day');
        assert(JSON.stringify(siteBack(at('2026-12-01', '23:30'))) === '["site_first"]', 'first at 23:30 local');
        assert(JSON.stringify(siteBack(at('2026-12-02', '00:30'))) === '["site_back_d1"]', 'back an hour later, past local midnight: day 1');
        // A DST change between the days (March, Europe and the US) still makes them whole days apart.
        local.set('stackapella.site.first', '2027-03-07');
        local.remove('stackapella.site.counted');
        assert(JSON.stringify(siteBack(at('2027-03-14', '10:00'))) === '["site_back_d7"]', 'seven days across a clock change');
    });
});

test('site returns: an unreadable first day starts again, and blocked storage counts nothing', async () => {
    await kept(() => {
        local.set('stackapella.site.first', 'somebody');
        assert(JSON.stringify(siteBack(at('2026-12-03'))) === '["site_first"]', 'not a day: kept anew as the first');
        assert(local.get('stackapella.site.first') === '2026-12-03', 'the day replaces it');
    });
    const setItem = Storage.prototype.setItem;
    await kept(() => {
        Storage.prototype.setItem = () => {
            throw new Error('blocked');
        };
        try {
            assert(siteBack(at('2026-12-03')).length === 0, 'nothing kept: nothing counted');
            assert(siteBack(at('2026-12-03', '13:00')).length === 0, 'and still nothing on the next page');
        } finally {
            Storage.prototype.setItem = setItem;
        }
    });
});
