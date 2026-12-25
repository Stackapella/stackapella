// The public site's header (server/resources/views/components/site/header.blade.php): the light and
// dark switch, which flips what's showing through theme-boot.js's choose() (the one way to change
// the look, kept for this host and shared with the app's), and the phone menu, which closes on
// Escape, a tap outside it, or focus moving out of it.

import { showHats } from './season.js';
import { automated, whenHuman } from '../automated.js';
import { siteBack } from './site-back.js';

// The logo's Santa hat on the visitor's own Christmas Eve and Day (season.js); the carols page wears it all season.
showHats();

for (const button of document.querySelectorAll('[data-theme-toggle]')) {
    button.addEventListener('click', () => {
        const light = (document.documentElement.dataset.theme ?? '').endsWith('-light');
        window.stackapellaTheme?.choose({ mode: light ? 'dark' : 'light' });
    });
}

for (const menu of document.querySelectorAll('.s-menu')) {
    document.addEventListener('click', (event) => {
        if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
    menu.addEventListener('focusout', (event) => {
        if (menu.open && !menu.contains(event.relatedTarget)) menu.open = false;
    });
    menu.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && menu.open) {
            menu.open = false;
            menu.querySelector('summary')?.focus();
        }
    });
}

// Suggest a correction (components/site/correction.blade.php): its script comes at the first press, and the press is then made again
// for it to answer, so a page that nobody corrects doesn't carry it.
const fix = document.querySelector('[data-correction-open]');
fix?.addEventListener('click', function first() {
    fix.removeEventListener('click', first);
    import('./correction.js').then(() => fix.click(), (error) => {
        console.warn('Suggest a correction did not load', error); // i18n-ignore
        fix.addEventListener('click', first); // the next press tries again
    });
});

// This page load's one count, by its section only (sv_<section>, App\Support\Site\SiteVisit): the footer
// carries the kind only on the public site while counts are on, and it goes as funnel.js's site_visit does,
// a beacon to our own server with no source, no id and no path.
// With it, at most once a local day, this device's return to the site (site-back.js): site_first, site_back_d1 or
// site_back_d7, decided when it goes.
// Not for a robot (js/automated.js): a crawler running our JavaScript counts nothing, nor beats.
const visit = automated() ? null : document.querySelector('[data-site-visit]');
if (visit) {
    const { kind } = JSON.parse(visit.textContent);
    // Once a person has interacted with the page (held till then): js/automated.js.
    whenHuman(() => {
        const events = [kind, ...siteBack()].map((each) => ({ kind: each }));
        navigator.sendBeacon?.('/api/counts', new Blob([JSON.stringify({ events, signedIn: false })], { type: 'application/json' }));
    });
}

// Admin > Live's heartbeat for the public pages (docs/realtime-dashboard-plan.md; Hillel: "Allow, cache only"): the same
// section, no ID and no path, once as this page's view and then every 30 seconds while the tab is in view, so "right now"
// counts the people reading the site. Only where the section count goes (counts on, the public site). A page timer, never
// for audio.
if (visit) {
    const section = String(JSON.parse(visit.textContent).kind ?? '').replace(/^sv_/, '');
    const area = section === 'tools' ? 'tools' : 'site';
    const beat = (view) => {
        if (document.visibilityState !== 'visible' || !/^[a-z0-9_-]{1,40}$/.test(section)) return;
        navigator.sendBeacon?.('/api/live/beat', new Blob([JSON.stringify({ area, page: section, view })], { type: 'application/json' }));
    };
    beat(true);
    setInterval(() => beat(false), 30000);
}
