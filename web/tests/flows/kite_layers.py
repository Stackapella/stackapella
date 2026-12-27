"""Their own voices over one another (docs/fly-replay-plan.md, "Voices of your own"; js/flight-layers.js), against the mock: Fly again asks to sing with the
last flight, in harmony by its rings or along with it; the end keeps both or goes back to one, which takes off only the newest; the third voice takes Plus,
asked before a note is sung; on Plus it's sung, and two planes and then three are watched. Any of them opens again after a reload, one sung along too. What's kept is read from the device's own store.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402
from kite_saved import END  # noqa: E402
from kite_watch import FIND, WATCH  # noqa: E402

OVER = "document.querySelector('[data-kite-over]')"
KEPT = """(async () => { const db = await import('/js/db.js'); const sung = (await db.all('parts')).filter((p) => p.takeId && p.flight?.takeId === p.takeId);
    return (await Promise.all(sung.map(async (p) => [p.id, p.takeId, p.flight.over?.length ?? 0, (await db.getAudio(p.id))?.length ?? 0]))).sort((a, b) => a[2] - b[2]); })()"""
CARD = f"{PHASE} === 'done' && {END} && document.querySelector('[data-kite-watch]:not(:disabled)')"
SMALL = "[...document.querySelectorAll('[data-kite-intro] button, [data-kite-end] button')].map((b) => [b.textContent.trim(), b.getBoundingClientRect()]).filter(([, r]) => r.width && (r.height < 36 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight)).map(([name]) => name)"


def settled(f, name, what):
    f.run("await new Promise((r) => setTimeout(r, 900))")
    f.no_sideways(what)
    assert not f.js(SMALL), f"{what}, hard to tap or off the screen: {f.js(SMALL)}"
    f.shot(name)


def over(f, press, what):
    """Another voice, begun by a button on the end card, sung over what's there by `press` and kept."""
    f.run(f"document.querySelector('{press}').click()")
    f.wait(f"{PHASE} === 'ready' && {OVER}", timeout=30, what=f"{what}: over their last flight")
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")


def on_plus(f):
    f.run("const { account } = await import('/js/stores/account.js'); account.config = { ...account.config, partLimit: { ...account.config.partLimit, limit: null } };")


def opened_again(f, kept, voices):
    """The newest flight by its own address, as after a reload: every voice is there, and nothing of them has changed."""
    f.go(f"/fly-the-song?flown={kept[-1][0]}", ROOT)
    f.wait(f"{CARD} && document.querySelector('[data-kite-layers=\"{voices}\"]')", timeout=60, what=f"the card with {voices} voices, opened again")
    f.js(FIND)
    f.run("await new Promise((r) => setTimeout(r, 1500))")
    assert f.js(KEPT) == kept, f"opened again: {f.js(KEPT)}"


def went_back(f, left):
    """Back by one, and off the card: only the newest is taken off."""
    f.run("document.querySelector('[data-kite-keep-all=false]').click()")
    f.wait("document.querySelector('[data-kite-another]')", what="gone back by one")
    f.run("document.querySelector('[data-kite-another]').click()")
    f.wait("document.querySelector('[data-flight-close]')", what="the list")
    f.run("document.querySelector('[data-flight-close]').click()")
    f.wait(f"await {KEPT.strip()}.then((kept) => kept.length === {len(left)})", timeout=20, what="the newest taken off")
    assert f.js(KEPT) == left, f"only the newest: {f.js(KEPT)}"


NARROW = """(() => { const box = (s) => document.querySelector(s).getBoundingClientRect(); const mic = document.querySelector('[data-kite-mic-change]'), listen = document.querySelector('[data-kite-listen-change]'), say = box('[data-kite-say]'), foot = box('[data-kite-foot]');
    const rolls = [...document.querySelectorAll('[data-kite] *')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => e.scrollHeight - e.clientHeight);
    const words = [...listen.querySelectorAll('.truncate')].every((e) => e.scrollWidth <= e.clientWidth);
    return { scrolls: Math.max(0, ...rolls), low: Math.round(innerHeight - foot.bottom), apart: Math.round(foot.top - say.bottom), row: words && Math.abs(mic.getBoundingClientRect().top - listen.getBoundingClientRect().top) < 2 ? 1 : 2, mic: mic.textContent.includes('Fake Default Audio Input') && mic.offsetWidth < 90 && mic.offsetWidth >= 44 }; })()"""


def on_the_smallest(f):
    """320 by 568: the question and every way whole in their card, nothing to scroll, in the longer language too."""
    if f.size != "phone":
        return
    phone = {"deviceScaleFactor": 2, "mobile": True}
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 320, "height": 568, **phone})
    for lang in ("es", "en"):
        f.run(f"await (await import('/js/i18n.js')).loadLanguage(['{lang}']); await new Promise((r) => setTimeout(r, 700));")
        card = f.js("(() => { const c = document.querySelector('[data-kite-say]'); return { over: c.scrollHeight - c.clientHeight, ways: [...c.querySelectorAll('[data-kite-start-button]')].map((b) => b.offsetHeight) }; })()")
        print(f"  {f.name}: 320 px, {lang}: {card}")
        f.shot(f"start-320-{lang}")
        # Every song's name fits there with its three ways: the first song's, and the longest there is; the mic a picture with its whole name for who's read to, beside the headphones.
        for name in ("Twinkle, Twinkle, Little Star", "O Haupt voll Blut und Wunden (St Matthew Passion No. 54)", "Amazing Grace"):
            f.run(f"game.ui.title = {json.dumps(name)}; await new Promise((r) => setTimeout(r, 500))")
            small = f.js(NARROW)
            print(f"  {f.name}: 320 px, {lang}, {name[:14]}: {small}")
            f.shot(f"start-320-{lang}-{name[:7].strip().lower()}")
            assert small["scrolls"] <= 0 and small["low"] >= 0 and small["apart"] >= 0 and small["row"] == 1 and small["mic"], f"{name} at 320 px, {lang}: {small}"
        assert t(f, "kite.layers.takesPlace") not in f.js(f"{OVER}.closest('[data-kite-say]').innerText"), "a third way in one line there"
        assert card["over"] <= 1 and len(set(card["ways"])) == 1 and card["ways"][0] >= 52, f"the ways at 320 px, {lang}: {card}"
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, **phone})
    f.run("await new Promise((r) => setTimeout(r, 700))")


def sung(f, way, voices, shots=True):
    f.run(f"document.querySelector('[data-kite-start-button={way}]').click()")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=60, what="the count-in, with no note asked for")
    f.js(SING)
    f.wait(f"Number({ROOT}.dataset.kiteThrough) >= 3 || game.measure().song > 6", timeout=40, what="well into it")
    if shots:
        f.shot(f"flying-{voices}")
    f.wait(f"{WATCH} === 'playing'", timeout=80, what="every voice together, by itself")
    f.run("await new Promise((r) => setTimeout(r, 5000))")
    if shots:
        f.shot(f"watched-{voices}")
    f.press("Escape")
    f.wait(f"{CARD} && document.querySelector('[data-kite-layers=\"{voices}\"]')", timeout=60, what=f"the card with {voices} voices")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("await (await import('/js/db.js')).keys('projects')")
    f.run("sessionStorage.setItem('stackapella.mockFlySong', '1'); sessionStorage.setItem('stackapella.mockFlightShares', '1')")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    assert not f.js(f"!!{OVER}"), "nothing to sing over yet"
    f.js(FIND)
    lift_off(f)
    f.js(SING)
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")
    f.wait(CARD, timeout=30, what="the first one kept")
    first = f.js(KEPT)
    assert len(first) == 1 and first[0][3] > 0, first

    # In harmony with it, or along.
    over(f, "[data-kite-again]", "again")
    ways = f.js("[...document.querySelectorAll('[data-kite-start-button]')].map((b) => b.dataset.kiteStartButton)")
    assert ways == ["rings", "free", "alone"], ways
    settled(f, "start", "sing with your last flight")
    on_the_smallest(f)
    # On a speaker it says both are heard at the end; the start is the same.
    f.run("(await import('/js/audio.js')).chooseRoute('speakers')")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready' && {OVER}")
    f.js(FIND)
    f.wait("document.querySelector('[data-kite-over-speaker]')", what="a word about the speaker")
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")
    settled(f, "start-speaker", "the start on a speaker")
    f.run(HEADPHONES)
    f.wait("!document.querySelector('[data-kite-over-speaker]')", what="headphones again")
    sung(f, "rings", 2)
    two = f.js(KEPT)
    assert len(two) == 2 and two[0] == first[0] and two[1][2] == 1, f"the first is untouched, the second over it: {two}"
    assert "with yourself" in f.js("document.querySelector('[data-kite-end]').textContent")
    settled(f, "end-two", "the end card with two")

    # Back to one and then both again, for as long as the card is there.
    f.run("document.querySelector('[data-kite-keep-all=false]').click()")
    f.wait("document.querySelector('[data-kite-keep-all=false]').ariaPressed === 'true'", what="back to one")
    settled(f, "back-to-one", "gone back to one")
    assert f.js(KEPT) == two, "something was taken off while the card was still there"
    assert not f.js("!!document.querySelector('[data-kite-link-stops]')"), "no link was made, so none stops"
    f.run("document.querySelector('[data-kite-keep-all=true]').click()")
    f.wait("document.querySelector('[data-kite-add-voice]')", what="both again")
    # With a link made of both, going back says it stops, and keeping both doesn't.
    f.run("game.linked(true, 'lnk123lnk123')")
    f.run("document.querySelector('[data-kite-keep-all=false]').click()")
    f.wait("document.querySelector('[data-kite-link-stops]')", what="the link with both stops")
    settled(f, "back-to-one-linked", "gone back to one, with a link")
    f.run("document.querySelector('[data-kite-keep-all=true]').click()")
    f.wait("!document.querySelector('[data-kite-link-stops]')", what="kept after all: the link stays")

    # The third takes Plus, asked here.
    f.run("document.querySelector('[data-kite-add-voice]').click()")
    f.wait("document.querySelector('[data-plus-moment]')?.dataset.moment === 'flight_voice'", what="the third voice takes Plus")
    f.wait_text(t(f, "kite.layers.plus"))
    f.run("await new Promise((r) => setTimeout(r, 600))")
    f.shot("third-plus")
    f.press("Escape")
    f.wait(f"!document.querySelector('[data-plus-moment]') && {CARD}", what="not now: the card as it was")

    # A guest is asked for an account first, told there that it takes Plus, and Not now is this card's flight again.
    f.run("const { account } = await import('/js/stores/account.js'); window.me = account.me; account.me = null;")
    f.run("document.querySelector('[data-kite-add-voice]').click()")
    f.wait("location.pathname === '/signin' && document.querySelector('form input[type=email]')", what="an account first")
    f.wait_text(t(f, "auth.reason.layer"))
    f.wait_text(t(f, "auth.introLayer"))
    f.no_sideways("signing up for a third voice")
    f.shot("third-guest")
    f.click_t("auth.notNow")
    f.wait(f"location.pathname === '/fly-the-song' && {CARD}", timeout=60, what="the same flight again")
    f.js(FIND)
    assert f.js(KEPT) == two, "both voices, as they were"
    f.run("const { account } = await import('/js/stores/account.js'); account.me = window.me;")
    f.run("await new Promise((r) => setTimeout(r, 1500))")  # what's asked again for whoever is signed in now comes in, before it's changed here

    # On Plus: along with both.
    on_plus(f)
    f.wait("document.querySelector('[data-kite-layers=\"2\"]')", what="the card as it was: kept or gone back from")
    over(f, "[data-kite-add-voice]", "a third")
    sung(f, "free", 3)
    three = f.js(KEPT)
    assert len(three) == 3 and three[:2] == two and three[2][2] == 2, f"the first two untouched: {three}"
    assert t(f, "kite.layers.addThird") not in f.js("document.querySelector('[data-kite-add-voice]').textContent"), "a third is there already"
    settled(f, "end-three", "the end card with three")

    # The third was sung freely. Opened again after a reload, it's all three, and back to two is for good once they leave the card.
    opened_again(f, three, 3)
    on_plus(f)
    went_back(f, two)
    f.wait(OVER, timeout=30, what="and what's left to sing over")

    # The same with one sung along as the second: opened again, and back to one.
    opened_again(f, two, 2)
    went_back(f, first)
    f.wait(f"{PHASE} === 'ready' && {OVER}", timeout=30, what="the first alone, to sing over")
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")
    sung(f, "free", 2, shots=False)
    along = f.js(KEPT)
    assert len(along) == 2 and along[:1] == first and along[1][2] == 1 and along[1][1] != two[1][1], f"sung along over the first: {along}"
    opened_again(f, along, 2)
    went_back(f, first)


if __name__ == "__main__":
    run("kite_layers", journey)
