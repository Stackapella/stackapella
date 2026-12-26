"""Fly the Song's announcement on Home (js/components/fly-news.js) and the one question about news by email
(js/components/news-ask.js; Hillel, 2026-12-24: news is told in the app, and emailed only to whoever asks for it). For an account
older than the news: one card where the game's everyday card is, never both, over the songs, until it's closed, tapped or flown.
Then, in that same place, "Want to hear when there's something new?" with a yes and a no of the same size and look, asked once: an
answer is kept with the account, and closing it is sent as no answer. The visit that says game mode's look has gone has neither. With another card up that asks (Install), it waits for the next visit. A new account has the everyday card where it always is and the
question under it, the first time it's Home. Not for a guest, for someone who can't be asked (as while the news_emails switch is
off), or for a singer with parts to record. Spanish, 320 px and large text all fit.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

NEWS = "document.querySelector('[data-fly-news]')"
ASK = "document.querySelector('[data-news-ask]')"
CARD = "document.querySelector('[data-fly-card]')"
YES = "document.querySelector('[data-news-yes]')"
NO = "document.querySelector('[data-news-no]')"
SHUT = "document.querySelector('[data-news-shut]')"
LOADED = "import('/js/stores/account.js').then((m) => m.account.loaded && !!m.account.config)"
WATCH = """const { api } = await import('/js/api.js'); const real = api.account.update; window.sentNews = [];
    api.account.update = (body) => { window.sentNews.push(body); return window.refuseNews ? Promise.reject(new Error('offline')) : real(body); };"""


def pause(f, ms=500):
    f.js(f"new Promise((r) => setTimeout(() => r(true), {ms}))")


def home(f, who="member", lang=""):
    f.go(f"/?api=mock&scenario=&as={who}{lang}", "document.querySelector('#app header')")
    f.wait(LOADED, what="who is here, and the switches")
    f.wait(f"{NEWS} || {ASK} || {CARD}", what="one of the game's cards")
    pause(f, 800)
    assert not f.js(f"!!{NEWS} && !!({CARD} || {ASK})"), f"{who}: the announcement beside another card"
    assert f.js("document.querySelectorAll('[data-news-yes], [data-name-ask-skip], [data-remind-not-now], [data-install-later]').length") <= 1, f"{who}: two cards ask at once"


def fresh(f, asked="ask", lang="", done=False, who="member", new=False):
    """Home as it is before anything was closed or answered here (`asked`: the mock's mockNewsEmails; `done`: with the announcement;
    `new`: an account made since it)."""
    f.run(f"""['flyNews', 'newsAsk', 'asks'].forEach((key) => localStorage.removeItem('stackapella.' + key)); sessionStorage.setItem('stackapella.mockNewsEmails', '{asked}');
        sessionStorage.setItem('stackapella.mockAccount', JSON.stringify({{ createdAt: '{"2026-12-26T09:00:00Z" if new else "2026-11-02T09:00:00Z"}' }}));
        const {{ account }} = await import('/js/stores/account.js'); if ({json.dumps(done)}) localStorage.setItem('stackapella.flyNews', JSON.stringify([account.me.id]));""")
    home(f, who, lang)


def put_away(f):
    """The other card that asks, put away as a person does it, so the place is the question's this visit."""
    f.run("document.querySelector('[data-install-later]')?.click()")
    pause(f)


def fits(f, card, where, page=True):
    """The card within the screen, nothing of it cut off (`page`: and nothing else on Home too wide; in text twice the size on the
    narrowest phone Home's song rows and its install card are, whichever card is up)."""
    if page:
        f.no_sideways(where)
    assert f.js(f"(() => {{ const r = {card}.getBoundingClientRect(); return r.left >= 0 && r.right <= document.documentElement.clientWidth + 1; }})()"), f"{where}: wider than the screen"
    over = f.js(f"[...{card}.querySelectorAll('*')].filter((e) => e.getClientRects().length && !e.closest('svg') && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map((e) => e.className)")
    assert not over, f"{where}: cut off: {over}"
    small = f.js(f"[...{card}.querySelectorAll('a, button')].map((e) => e.getBoundingClientRect()).filter((r) => r.height < 44 || r.width < 44).length")
    assert small == 0, f"{where}: {small} of its controls are under 44 px"


def alike(f, where):
    """The yes and the no: one size, one look, neither chosen."""
    look = "(e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return [Math.round(r.width), Math.round(r.height), s.backgroundColor, s.color, s.borderColor, s.fontSize, s.fontWeight, s.boxShadow, e.className].join('|'); }"
    assert f.js(f"({look})({YES}) === ({look})({NO})"), f"{where}: the two answers aren't alike"
    assert not f.js(f"[{YES}, {NO}].includes(document.activeElement)"), f"{where}: an answer is chosen beforehand"


def journey(f):
    f.expected_errors += ["/api/counts"]  # the mock's server keeps no counts
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.run("sessionStorage.setItem('stackapella.mockFlySong', '1'); localStorage.removeItem('stackapella.flyNews')")
    home(f, "signedOut")
    assert f.js(f"!!{CARD}"), "a guest has the everyday card"

    home(f)
    fresh(f)
    f.wait("document.querySelector('[data-fly-news-picture]')?.naturalWidth > 0", what="its painting")
    assert f.js(f"(() => {{ const top = (e) => e.getBoundingClientRect().top + scrollY; const songs = document.querySelector('#home-songs, #home-yours'); return !songs || top({NEWS}) < top(songs); }})()"), "over the songs"
    assert not f.js(f"!!{NEWS}.closest('[role=dialog]')"), "never a popup"
    clear = "(a, b) => { const [p, q] = [a, b].map((e) => e.getBoundingClientRect()); return p.right <= q.left || q.right <= p.left || p.bottom <= q.top || q.bottom <= p.top; }"
    assert f.js(f"({clear})(document.querySelector('[data-fly-news-close]'), document.querySelector('#fly-news'))"), "the close over the title"
    assert f.js(f"({clear})(document.querySelector('[data-fly-news-picture]'), document.querySelector('#fly-news'))"), "the title over the painting"
    f.run(f"{NEWS}.scrollIntoView({{ block: 'center' }})")
    f.shot("card")
    fits(f, NEWS, "Home with the announcement")

    # Closed: the question, in its place. Closed too, the everyday card is back, it's sent as no answer, and it's never asked again.
    install = "document.querySelector('[data-install-later]')"
    if f.js(f"!!{install}"):
        f.run("document.querySelector('[data-fly-news-close]').click()")
        f.wait(CARD, what="the everyday card")
        assert f.js(f"!!{install} && !{ASK}"), "the question beside another card that asks"
        home(f)
        assert f.js(f"!!{ASK} && !{install}"), "the next visit is the question's"
        f.run("localStorage.removeItem('stackapella.flyNews')")
        home(f)
    put_away(f)
    f.run(WATCH + " document.querySelector('[data-fly-news-close]').click();")
    f.wait(ASK, what="the question")
    assert not f.js(f"!!{CARD}"), "the question takes the announcement's place"
    alike(f, "the card")
    f.shot("ask")
    fits(f, ASK, "Home with the question")
    f.run(f"{SHUT}.click()")
    f.wait(f"!{ASK} && !!{CARD}", what="the everyday card")
    assert f.js("window.sentNews") == [{"newsEmails": {"on": False, "closed": True}}], f.js("window.sentNews")
    f.wait("sessionStorage.getItem('stackapella.mockNewsEmails') === '0'", what="it kept with the account")
    home(f)
    assert f.js(f"!!{CARD} && !{ASK}"), "asked again after it was closed"
    f.run("localStorage.removeItem('stackapella.newsAsk')")
    home(f)
    assert f.js(f"!{ASK}"), "asked again on another device"

    # A yes that isn't saved says so and stays; saved, it's sent with the words' version and where, and never asked again.
    fresh(f, done=True)
    f.wait(ASK, what="the question, the visit after")
    f.run(WATCH + " window.refuseNews = true;")
    f.run(f"{YES}.click()")
    f.wait(f"{ASK}?.querySelector('[role=alert]')", what="that it didn't save")
    f.run("window.refuseNews = false")
    f.run(f"{YES}.click()")
    f.wait(f"!{ASK} && !!{CARD}", what="answered")
    assert f.js("window.sentNews.at(-1)") == {"newsEmails": {"on": True, "wording": f.js("(await import('/js/news-emails.js')).WORDING"), "place": "card"}}, f.js("window.sentNews")
    home(f)
    assert f.js(f"!!{CARD} && !{ASK}"), "asked again after a yes"

    # A new account: the game's everyday card where it always is, and the question under it, the first time it's Home.
    fresh(f, new=True)
    f.wait(f"{CARD} && {ASK}", what="the everyday card and the question")
    assert f.js(f"{CARD}.getBoundingClientRect().bottom <= {ASK}.getBoundingClientRect().top"), "the question under the game's card"
    alike(f, "a new account")
    f.run(f"{ASK}.scrollIntoView({{ block: 'center' }})")
    f.shot("new-account")
    fits(f, ASK, "a new account's Home")
    f.run(WATCH + f" {NO}.click();")
    f.wait(f"!{ASK} && !!{CARD}", what="answered")
    assert f.js("window.sentNews.at(-1)") == {"newsEmails": {"on": False, "place": "card"}}, f.js("window.sentNews")
    fresh(f, "none", new=True)
    assert f.js(f"!!{CARD} && !{ASK}"), "with the switch off, a new account's Home is as it was"

    # One piece of news a visit: the one that says the old look has gone shows the everyday card, and neither of these, before or
    # after its OK. The next visit is the announcement's.
    retired = "document.querySelector('[data-arcade-retired]')"
    look = f.js("localStorage.getItem('stackapella.appearance')")
    f.run("localStorage.setItem('stackapella.appearance', JSON.stringify({ skin: 'game' })); localStorage.removeItem('stackapella.arcadeRetired');")
    fresh(f)
    assert f.js(f"!!{retired} && !!{CARD} && !{NEWS} && !{ASK}"), "two pieces of news in a visit"
    f.run(f"{retired}.querySelector('button').click()")
    f.wait(f"!{retired}", what="OK takes it away")
    pause(f)
    assert f.js(f"!!{CARD} && !{NEWS} && !{ASK}"), "more news in the same visit"
    home(f)
    assert f.js(f"!!{NEWS} && !{retired}"), "the announcement, the visit after"
    f.run(f"const was = {json.dumps(look)}; if (was === null) localStorage.removeItem('stackapella.appearance'); else localStorage.setItem('stackapella.appearance', was);")

    # Answered already, or someone who mustn't be asked (under 18, or the switch off): after the announcement, the everyday card.
    for asked in ("0", "none"):
        fresh(f, asked)
        assert f.js(f"!!{NEWS}"), f"the announcement needs no question ({asked})"
        f.run("document.querySelector('[data-fly-news-close]').click()")
        f.wait(f"!{NEWS} && !{ASK} && !!{CARD}", what=f"no question ({asked})")

    # Each button takes them there, and it's done with.
    fresh(f, "0")
    f.run("document.querySelector('[data-fly-news-tell]').click()")
    f.wait("location.pathname === '/contact' && document.querySelector('#app form')", what="Contact us")
    about = f.js("Object.fromEntries(new URLSearchParams(location.search))")
    assert about.get("page") == "/fly-the-song" and about.get("topic") == "idea" and about.get("from") == "/", about
    f.shot("tell-us")
    home(f)
    assert f.js(f"!!{CARD}"), "it came back after Tell us what you think"
    fresh(f)
    f.run("document.querySelector('[data-fly-news-go]').click()")
    f.wait("location.pathname === '/fly-the-song' && document.querySelector('[data-kite]')?.dataset.kiteSongId === 'twinkle-twinkle-little-star'", timeout=60, what="the game, on Twinkle")
    home(f)
    assert f.js(f"!{NEWS} && !!{ASK}"), "after flying, the question once"

    # Spanish, on the narrowest phone, and in large text.
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 320, "height": 640, "deviceScaleFactor": 2, "mobile": True})
    fresh(f, lang="&lang=es")
    assert "Tu voz hace volar" in f.js("document.querySelector('[data-fly-news-line]').textContent"), "Spanish"
    for size in ("", "200%"):
        f.run(f"document.documentElement.style.fontSize = '{size}'")
        pause(f)
        fits(f, NEWS, f"320 px, in Spanish {size}", page=not size)
    put_away(f)
    f.run("document.querySelector('[data-fly-news-close]').click()")
    f.wait(ASK, what="the question")
    for size in ("200%", ""):
        f.run(f"document.documentElement.style.fontSize = '{size}'")
        pause(f)
        fits(f, ASK, f"the question, 320 px, in Spanish {size}", page=not size)
        alike(f, f"320 px {size}")
    f.shot("ask-320-es")


if __name__ == "__main__":
    run("fly_news", journey)
