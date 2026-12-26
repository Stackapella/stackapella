"""A guest's flight, and the way back to it (docs/fly-replay-plan.md, step 2), against the mock with the game and shared flights open to everyone.
The end card invites them to keep what they sang; Not now there puts it away for a week. Share asks a guest for an account. Not now is the same flight again, its recording there. After signing up, by the email's code
typed where they are (docs/sign-up-code-plan.md) or its link, opened in the same tab or a new one, they come back to that flight, said to be in their account, with Share open, once: opened again later it's only the flight. That the
recording itself goes up as the same part is tests/sync.test.js's (the mock saves nothing).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, SING, all_songs, lift_off  # noqa: E402
from kite_saved import END, SAVED  # noqa: E402
from kite_watch import FIND, WATCH  # noqa: E402
from share_looks import words_fit  # noqa: E402

OPEN = "sessionStorage.setItem('stackapella.mockFlySong', '1'); sessionStorage.setItem('stackapella.mockFlightShares', '1');"
KEPT = """(async () => { const db = await import('/js/db.js'); const sung = (await db.all('parts')).filter((p) => p.flight && p.takeId === p.flight.takeId);
    return Promise.all(sung.map(async (p) => [p.id, p.takeId, (await db.getAudio(p.id))?.length ?? 0])); })()"""
GUEST = "document.querySelector('[data-share-guest]')"
INVITE = "document.querySelector('[data-kite-invite]')"
SHEET = "document.querySelector('form[data-share]')"
# The last note held on past its end, so the last ring is caught: a flight that left the song on a caught ring didn't open again (2026-12-23).
HOLD_THE_LAST = """(() => { const root = document.querySelector('[data-kite]'); const [beat, length] = JSON.parse(root.dataset.kiteNotes).at(-1);
    const [end, spb, { gain }] = [Number(root.dataset.kiteStart) + (beat + length) * Number(root.dataset.kiteSpb), Number(root.dataset.kiteSpb), window.fakeSinger];
    gain.gain.cancelScheduledValues(end - 0.01); gain.gain.setValueAtTime(0, end + 2 * spb); })()"""


def same_flight(f, had, what):
    f.wait(f"location.pathname === '/fly-the-song' && {PHASE} === 'done'", timeout=60, what=what)
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=20, what=f"{what}: its recording")
    assert f.js(KEPT) == had, f"{what}: another flight, or none: {f.js(KEPT)}"


def to_sign_up(f):
    f.run("document.querySelector('[data-kite-share]').click()")
    f.wait(GUEST, what="a guest is asked for an account")
    assert t(f, "kite.share.guest") in f.js(f"{GUEST}.closest('[role=dialog]').innerText") and f.js(f"!!{GUEST}.querySelector('[data-share-seen] img')"), "their flight, and what a link of it is"
    f.no_sideways("a guest's Share")
    f.shot("share")
    words_fit(f, "a guest's Share")
    f.run("document.querySelector('[data-share-signup]').click()")
    f.wait("location.pathname === '/signin' && document.querySelector('form input[type=email]')", what="sign-up")


def sign_up(f):
    f.type("input[autocomplete=name]", "Ana Ruiz")
    f.type("input[type=email]", "ana@example.com")
    f.type("input[autocomplete=new-password]", "a long enough password")
    f.run("const [m, y] = document.querySelectorAll('form fieldset select'); m.value = '4'; m.dispatchEvent(new Event('change')); y.value = '1990'; y.dispatchEvent(new Event('change'));")
    f.click_t("auth.createAccount")
    f.wait_text(t(f, "auth.sent.title"))


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.run(OPEN)
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f)
    f.js(SING)
    f.run(HOLD_THE_LAST)
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=20, what="the take kept")
    f.wait(END, what="the end card")
    rings = f.js("document.querySelector('[data-kite]').dataset.kiteRingStates")
    assert rings.endswith("t"), f"the last ring wasn't caught, so this doesn't try the way back from one: {rings}"
    assert f.js(SAVED) == t(f, "kite.saved.here"), "the account asked for twice on one card"
    had = f.js(KEPT)
    assert len(had) == 1 and had[0][2] > 0, had

    # The invitation, in the place a singer's choir is: to sign-up in its own words, and Not now there is this flight again, still asked.
    f.wait(INVITE, what="the invitation on a guest's end card")
    assert f.js("document.querySelectorAll('[data-flight-choir-row]').length") == 0, "two offers on one card"
    f.no_sideways("the end card with the invitation")
    f.shot("invitation")
    f.run("document.querySelector('[data-kite-invite-keep]').click()")
    f.wait("location.pathname === '/signin' && document.querySelector('form input[type=email]')", what="sign-up from the invitation")
    f.wait_text(t(f, "auth.reason.flight"))
    assert f.js("new URLSearchParams(location.search).get('next')") == f"/fly-the-song?flown={had[0][0]}", f.js("location.search")
    f.click_t("auth.notNow")
    same_flight(f, had, "back from the invitation")
    f.wait(INVITE, timeout=20, what="still asked: it wasn't answered on the card")

    # Not now on the card: gone for a week, and the saved line is the way back.
    f.run("document.querySelector('[data-kite-invite-later]').click()")
    f.wait(f"!{INVITE} && document.querySelector('[data-kite-invite-link]')", what="sign in, in the saved line")
    assert f.js(SAVED) == t(f, "kite.saved.guestLink").replace("**", ""), f.js(SAVED)
    f.shot("invitation-later")
    f.run("document.querySelector('[data-kite-invite-link]').click()")
    f.wait("location.pathname === '/signin'", what="sign-up from the saved line")
    f.click_t("auth.notNow")
    same_flight(f, had, "back from the saved line")
    f.wait(END, timeout=20, what="its end card")
    assert not f.js(f"!!{INVITE}"), "asked again within the week"

    # Another song: the list says there are more.
    f.run("document.querySelector('[data-kite-another]').click()")
    all_songs(f)
    f.wait("document.querySelector('[data-flight-more] a')", what="the list's last line")
    f.no_sideways("the song list")
    f.shot("songs")
    f.go(f"/fly-the-song?flown={had[0][0]}", f"{PHASE} === 'done'")
    same_flight(f, had, "opened again")
    f.wait(END, timeout=20, what="its end card")
    # Its start card, come to from here by the list, is seen: it had no first coming on this page.
    f.run("document.querySelector('[data-kite-another]').click()")
    all_songs(f)
    f.wait("document.querySelector('[data-flight-pick]')", what="the list again")
    f.run("document.querySelector('[data-flight-pick]').click()")
    f.wait(f"{PHASE} === 'ready' && document.querySelector('[data-kite-intro]')", timeout=30, what="the song's start card")
    f.wait("getComputedStyle(document.querySelector('[data-kite-intro]')).opacity === '1'", timeout=10, what="the start card, there to be seen")
    f.go(f"/fly-the-song?flown={had[0][0]}", f"{PHASE} === 'done'")
    f.wait(END, timeout=20, what="its end card")

    # Not now: the same flight, and nothing opened over it.
    to_sign_up(f)
    f.shot("sign-up")
    f.click_t("auth.notNow")
    same_flight(f, had, "back after Not now")
    f.wait(END, timeout=20, what="its end card")
    assert not f.js(f"!!{GUEST} || !!{SHEET}"), "Share opened again after Not now"

    # Signed up, by the email's code on the same page, then by its link in the sign-up's own tab, then in a new one, which has only what
    # the server kept with the link.
    for way in ("the code", "the same tab", "a new tab"):
        new_tab = way == "a new tab"
        to_sign_up(f)
        sign_up(f)
        if way == "the code":
            f.wait("document.querySelector('[data-auth-code] input')", what="the code's box")
            assert t(f, "auth.sent.orLinkFlight") in f.js("document.body.innerText"), "the link isn't said as the other way"
            f.no_sideways("Check your email")
            f.shot("code")
            # The page loaded again while they were in their mail: the box is still there.
            f.js("window.pageBefore = true")
            f.chrome.send("Page.reload")
            f.wait("!window.pageBefore && document.querySelector('[data-auth-code] input')", timeout=30, what="the box after the page loaded again")
            # What the screen shows on the way back: nothing but the flight.
            f.run("window.titles = []; new MutationObserver(() => { const h = document.querySelector('h1')?.textContent; if (h && h !== window.titles.at(-1)) window.titles.push(h); }).observe(document.body, { childList: true, subtree: true, characterData: true });")
            f.run("const box = document.querySelector('[data-auth-code] input'); box.value = '123 456'; box.dispatchEvent(new Event('input', { bubbles: true }));")
        elif not new_tab:
            assert f.js("globalThis.mockIntendedSent") == f"/fly-the-song?flown={had[0][0]}&share=1", f.js("globalThis.mockIntendedSent")
        else:
            f.run("sessionStorage.clear();" + OPEN)
        where = way
        if way != "the code":
            f.go("/verify?token=demo-verify-token&api=mock&scenario=", "document.querySelector('h1')")
            f.wait_text(t(f, "auth.verified.title"))
            f.click_t("auth.continue")
        same_flight(f, had, f"back from {where}")
        if way == "the code":
            assert t(f, "auth.verified.title") not in f.js("window.titles"), f"a page in between: {f.js('window.titles')}"
        f.wait(SHEET, timeout=20, what=f"Share open, from {where}")
        f.no_sideways("Share, back from signing up")
        f.shot({"the code": "back-code", "the same tab": "back", "a new tab": "back-new-tab"}[way])
        f.press("Escape")
        f.wait(f"!{SHEET} && {END}", timeout=20, what="the end card under it")
        assert f.js(SAVED) == t(f, "kite.saved.account"), f.js(SAVED)
        # Once: the address no longer asks for it.
        assert "share" not in f.js("location.search"), f.js("location.search")
        # Watched, it has its music (flight-music.js), not the chords it falls back on.
        f.run("document.querySelector('[data-kite-watch]').click()")
        assert f.js(FIND)
        f.wait(f"{WATCH} === 'playing' && game.measure().position > 0.3", timeout=40, what=f"watched, back from {where}")
        assert f.js("(async () => { const { singer, music } = await game.flown().heard; return !!(singer.ready && music?.ready && music.right); })()"), "the flight kept has the chords, not its music"
        f.press("Escape")
        f.wait(END, timeout=20, what="its end card again")
        f.go(f"/fly-the-song?flown={had[0][0]}", f"{PHASE} === 'done'")
        f.wait(END, timeout=20, what="only the flight")
        assert not f.js(f"!!{SHEET}"), "Share opened by itself"
        if not new_tab:
            f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
            f.go(f"/fly-the-song?flown={had[0][0]}", f"{PHASE} === 'done'")
            f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=20, what="a guest again")


if __name__ == "__main__":
    run("kite_guest", journey)
