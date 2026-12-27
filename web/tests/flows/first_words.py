"""A first visit's lesson 1 starts with its own words (locales/lesson1/en.json, the coordinator's
first-load step): none of its keys missing from that short list, the rest of en.json arriving once
the page is idle, and a view loaded later (the home) in full words. In Spanish the same, from
locales/lesson1/es.json and locales/home1/es.json (the first-session walk, 2026-11-14), never all of es.json first. A link to a song opens its sheet with locales/song1 (2026-12-26),
and signing in and a song's own page (/t/<song>), where our emails lead, open with locales/open1.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

WORDS = "(await import('/js/i18n.js'))"
FETCHED = "performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname)"


def journey(f):
    f.go("/learn/1-comfortable?api=mock&scenario=", "document.querySelector('main h1') && document.querySelector('[data-go-on]')")
    if f.js("!!navigator.serviceWorker?.controller"):
        return  # a controlled visit reads all of en.json from the cache: nothing to check here
    assert f.js(f"{FETCHED}.includes('/locales/lesson1/en.json')"), "lesson 1's words fetched"
    f.wait(f"{FETCHED}.includes('/locales/en.json')", timeout=20, what="the rest of the words, once idle")
    assert f.js(f"{WORDS}.words.missed") == [], f.js(f"{WORDS}.words.missed")
    f.shot("lesson")
    # A view loaded later, in full words.
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("document.querySelector('#lead-title') || document.querySelector('main h1')", what="the home")
    assert f.js(f"{WORDS}.words.missed") == [], f.js(f"{WORDS}.words.missed")

    # In Spanish: lesson 1 from its own Spanish words, all of es.json only after; then Home's, the same way.
    for path, bundle, ready in (("/learn/1-comfortable", "lesson1", "document.querySelector('main h1') && document.querySelector('[data-go-on]')"), ("/", "home1", "document.querySelector('#app main h1, #lead-title')")):
        # A first visit again: no service worker in control, nothing cached, nothing chosen.
        f.run("for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); localStorage.clear()")  # sessionStorage keeps the mock (clearing it sent the page's requests to the real API)
        f.chrome.send("Network.clearBrowserCache", {})
        f.go(f"{path}?api=mock&scenario=&lang=es", ready)
        f.wait("document.documentElement.lang === 'es'", what="Spanish")
        early = f.js(f"{FETCHED}")
        assert f"/locales/{bundle}/es.json" in early and f"/locales/{bundle}/es.source.json" in early, f"{bundle}'s Spanish words: {[u for u in early if 'locales' in u]}"
        f.wait(f"{FETCHED}.includes('/locales/es.json')", timeout=20, what="the rest of the Spanish, once idle")
        assert f.js(f"{WORDS}.words.missed") == [], f.js(f"{WORDS}.words.missed")
        assert f.js(f"{WORDS}.t('common.back')") == "Atrás", "not in Spanish"
        f.shot(f"es-{bundle}")

    # A link to a song, a first visit again: its sheet opens with its own few words beyond Home's (locales/song1), before all of en.json is in.
    for lang in ("en", "es"):
        f.run("for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); localStorage.clear()")
        f.chrome.send("Network.clearBrowserCache", {})
        f.go(f"/?api=mock&scenario=&as=signedOut&x=part1-a&song=amazing-grace&part=soprano&ref=song-page&lang={lang}", "document.querySelector('[data-song-start]')")
        early = f.js(FETCHED)
        assert f"/locales/song1/{lang}.json" in early, f"the sheet's own words: {[u for u in early if 'locales' in u]}"
        f.wait(f"{FETCHED}.includes('/locales/{lang}.json')", timeout=20, what="the rest of the words, once idle")
        assert f.js(f"{WORDS}.words.missed") == [], f"the sheet's words lack {f.js(f'{WORDS}.words.missed')}"
        f.shot(f"song-{lang}")

    # Signing in, making an account and a song's own page, a first visit again: their own few words, in English and in Spanish.
    for lang in ("en", "es"):
        for name, path, ready in (("signin", "/signin?", "document.querySelector('#app main input')"), ("signup", "/signin?mode=signup&for=songs&", "document.querySelector('#app main input')"), ("song-page", "/t/amazing-grace?", "document.querySelector('[data-pick-part] [role=radio]')")):
            f.run("for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); localStorage.clear()")
            f.chrome.send("Network.clearBrowserCache", {})
            f.go(f"{path}api=mock&scenario=&as=signedOut&lang={lang}", ready)
            early = f.js(FETCHED)
            assert f"/locales/open1/{lang}.json" in early, f"{name}: its own words: {[u for u in early if 'locales' in u]}"
            f.wait(f"{FETCHED}.includes('/locales/{lang}.json')", timeout=20, what="the rest of the words, once idle")
            assert f.js(f"{WORDS}.words.missed") == [], f"{name}: its words lack {f.js(f'{WORDS}.words.missed')}"
            f.shot(f"{name}-{lang}")

    # Someone with an account from before the game, on a new device: Home's news and its question about news are in Home's own first words.
    for card, done in (("[data-fly-news]", "[]"), ("[data-news-ask]", "[account.me.id]")):
        f.run(f"""const {{ account }} = await import('/js/stores/account.js'); const done = JSON.stringify({done});
            for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); localStorage.clear();
            localStorage.setItem('stackapella.flyNews', done); sessionStorage.setItem('stackapella.mockNewsEmails', 'ask'); sessionStorage.setItem('stackapella.mockFlySong', '1');
            sessionStorage.setItem('stackapella.mockAccount', JSON.stringify({{ createdAt: '2026-11-02T09:00:00Z' }}));""")
        f.chrome.send("Network.clearBrowserCache", {})
        f.go("/?api=mock&scenario=&as=member&lang=en", f"document.querySelector('{card}')")
        assert "/locales/home1/en.json" in f.js(FETCHED), f"{card}: not Home's first words"
        f.wait(f"{FETCHED}.includes('/locales/en.json')", timeout=20, what="the rest of the words, once idle")
        assert f.js(f"{WORDS}.words.missed") == [], f"{card}: Home's words lack {f.js(f'{WORDS}.words.missed')}"
        f.shot(f"home-{'question' if 'ask' in card else 'news'}")


if __name__ == "__main__":
    run("first_words", journey)
