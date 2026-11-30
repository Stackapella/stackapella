// The invoice address's countries (js/countries.js): every ISO code once, named by the browser, and the likely one.
import { COUNTRY_CODES, POSTAL_REQUIRED, countries, likelyCountry } from '/js/countries.js';
import { assert, test } from './harness.js';

test('countries: each ISO code once, named in the language and sorted by name; the likely one from the browser, else the currency', () => {
    assert(COUNTRY_CODES.length === new Set(COUNTRY_CODES).size && COUNTRY_CODES.every((c) => /^[A-Z]{2}$/.test(c)), 'two capitals, each once');
    assert(POSTAL_REQUIRED.every((c) => COUNTRY_CODES.includes(c)), 'the postal-code countries are listed');
    const es = countries('es');
    assert(es.find((c) => c.code === 'DE')?.name === 'Alemania', es.find((c) => c.code === 'DE')?.name);
    assert(es.every((c, i) => i === 0 || es[i - 1].name.localeCompare(c.name, 'es') <= 0), 'sorted by name');
    assert(likelyCountry('eur', ['de-DE', 'en']) === 'DE', "the browser's region first");
    assert(likelyCountry('usd', ['en']) === 'US', 'else the currency');
    assert(likelyCountry('gbp', []) === 'GB', 'pounds');
    assert(likelyCountry('eur', ['fr']) === '', 'euros name no one country');
    assert(likelyCountry(null, ['es-419']) === '', 'a region that is not a country');
});
