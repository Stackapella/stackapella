// Fly the Song's page, as the app links to it (js/hosts.js): at the site's own /fly-the-song, and under /games where one host
// serves both, since /fly-the-song is the game there.
import { flyPageUrl } from '/js/hosts.js';
import { assert, test } from './harness.js';

function withSite(url, run) {
    const had = document.querySelector('meta[name="public-url"]');
    had?.remove();
    const meta = Object.assign(document.createElement('meta'), { name: 'public-url', content: url });
    document.head.append(meta);
    try {
        run();
    } finally {
        meta.remove();
        if (had) document.head.append(had);
    }
}

test('Fly the Song\'s page: the site\'s own address, and under /games on one host', () => {
    withSite('https://example.com', () => {
        assert(flyPageUrl() === 'https://example.com/fly-the-song', flyPageUrl());
        assert(flyPageUrl('es') === 'https://example.com/es/fly-the-song', flyPageUrl('es'));
    });
    withSite(location.origin, () => {
        assert(flyPageUrl() === `${location.origin}/games/fly-the-song`, flyPageUrl());
        assert(flyPageUrl('es') === `${location.origin}/es/games/fly-the-song`, flyPageUrl('es'));
    });
});
