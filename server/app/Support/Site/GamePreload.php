<?php

declare(strict_types=1);

namespace App\Support\Site;

use Illuminate\Support\HtmlString;

/**
 * What a public page's first screen draws with, asked for without a wait: a tiny inline script at the top of the head that
 * starts Figtree, the reading face, before the stylesheet that names it has arrived. A page that opens on a painting (the
 * home, 2026-12-24) names it in <meta name="calm-first">, one for each hour of the day and each for a phone: only the one shown
 * is fetched, with its headline's face. The hour is the visitor's own clock's, read here and nowhere else and never sent or kept:
 * <html data-hour> says morning (5 to 11), afternoon (to 17), sunset (to 21) or night, and the dark theme is always the night
 * (Hillel, 2026-12-24). ?hour=18 shows another hour; the browser tests choose theirs with window.__stackapellaHour. Without this
 * script a light page is the morning. It reads light or dark as theme-boot.js does (this address's stored choice or the newest
 * `sa_theme` cookie, else the device's own). Until its visitor scrolls, <html data-far> keeps the pictures further down
 * unfetched, their places held (css/landing-paper.css); a window tall enough to show them from the start has them at once.
 * A page that opens at dusk or at night in the light theme too (<html data-sky>, the public layout's section('sky')) has its painting asked for here
 * as well: named only in the stylesheet it stood in line behind every script, half a second on a slow phone.
 * The other painted pages ask for their headlines' face as early (a headline that broke elsewhere in the stand-in face moved the page), and say data-far="page": their closing night and Fly the Song's painting wait the same way (css/paper.css).
 * The same bytes on every page, so one CSP hash covers it (SecurityHeaders) and the page can be cached at the edge. (Named
 * for game mode, whose sheet and fonts it once started too; there is one look since 2026-12-24: docs/one-look-plan.md.)
 */
final class GamePreload
{
    public const SCRIPT = <<<'JS'
(function () {
    var c = null;
    try { c = JSON.parse(localStorage.getItem('stackapella.appearance') || 'null'); } catch (e) { /* no storage: the cookie, else the device's own */ }
    document.cookie.split('; ').forEach(function (k) {
        if (k.indexOf('sa_theme=') !== 0) return;
        try { var v = JSON.parse(decodeURIComponent(k.slice(9))); if (v && (!c || (v.at || 0) > (c.at || 0))) c = v; } catch (e) { /* an unreadable cookie: as theme-boot.js, skipped */ }
    });
    var r = document.documentElement, h = document.head, add = function (a) { var l = document.createElement('link'); for (var k in a) l[k] = a[k]; h.appendChild(l); };
    var a = document.querySelector('meta[name="calm-first"]'), d = (c && c.mode) || 'system', o = 'night', n;
    if (a) {
        n = window.__stackapellaHour;
        if (n === undefined) n = (/[?&]hour=(\d+)/.exec(location.search) || [])[1] || new Date().getHours();
        if (n >= 5 && n < 21) o = n < 11 ? 'morning' : n < 17 ? 'afternoon' : 'sunset';
        r.setAttribute('data-hour', o);
        if (d === 'system') d = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        add({ rel: 'preload', as: 'image', type: 'image/avif', fetchPriority: 'high', href: a.getAttribute('data-' + (d === 'light' ? o : 'night') + (matchMedia('(max-width: 767px)').matches ? '-phone' : '')) });
        add({ rel: 'preload', as: 'font', type: 'font/woff2', href: a.getAttribute('data-font'), crossOrigin: 'anonymous' });
    }
    else if (r.classList.contains('pp')) {
        n = r.getAttribute('data-sky');
        if (n) {
            if (d === 'system') d = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
            add({ rel: 'preload', as: 'image', type: 'image/avif', fetchPriority: 'high', href: '/icons/home/head-' + (d === 'light' ? n : 'night') + (matchMedia('(max-width: 767px)').matches ? '-phone' : '') + '.avif' });
        }
        add({ rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/alegreya-latin-800.woff2', crossOrigin: 'anonymous' });
    }
    if (innerHeight < 1200 && r.classList.contains('pp')) {
        r.setAttribute('data-far', a ? '' : 'page');
        ['scroll', 'resize', 'beforeprint'].forEach(function (e) { addEventListener(e, function () { r.removeAttribute('data-far'); }, { once: true, passive: true }); });
    }
    add({ rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/figtree-latin.woff2', crossOrigin: 'anonymous' });
})();
JS;

    /** The script, ready for the head (its bytes exactly SCRIPT's, so the CSP hash matches). */
    public static function tag(): HtmlString
    {
        return new HtmlString('<script>'.self::SCRIPT.'</script>');
    }

    /** Its CSP source, 'sha256-...', for the public pages' script-src. */
    public static function hash(): string
    {
        return "'sha256-".base64_encode(hash('sha256', self::SCRIPT, true))."'";
    }
}
