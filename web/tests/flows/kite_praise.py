"""How a flight of Fly the Song went, said at its end (docs/kite-game-plan.md, "The stars"; js/flight-praise.js, js/components/flight-stars.js): three flights
of Twinkle by the fake singer, one sung well, one with every third note off, and one mostly off, each with its stars painted one by one, a warm line that isn't
the last one said, and the three things known. The card never scrolls, and nothing is painted again when it's come back to. With less motion they're there at once.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402

CARD = "document.querySelector('[data-kite-end]')"
WATCH = f"{ROOT}?.dataset.kiteWatching"
CLOSE = "document.querySelector('[data-flight-watch-close]').click()"
STARS = "document.querySelector('[data-flight-stars]')"
# Sung as SING does, but note i is off by OFF(i) semitones and, where it's let go early, silent for its last part.
SUNG = SING.replace("const hz = (m)", "const off = OFF; const hz = (m)").replace("hz(midi)", "hz(midi + off(i))")
WAYS = {
    "great": ("(i) => 0", 3),
    "middling": ("(i) => (i % 5 === 1 || i % 5 === 3 ? 4.5 : 0.35)", 2),
    "hard": ("(i) => (i % 6 === 0 ? 0.6 : i % 2 ? 5.5 : -5.5)", 1),
}

# The stars' top, the card's top and foot, the screen's height, what of the card is out of sight, and how tall it is.
PLACE = f"(() => {{ const c = {CARD}, s = {STARS}.getBoundingClientRect(), r = c.getBoundingClientRect(); return [s.top, r.top, r.bottom, innerHeight, c.scrollHeight - c.clientHeight, r.height]; }})()"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    said = []
    for way, (off, stars) in WAYS.items():
        lift_off(f) if not said else again(f)
        f.js(SUNG.replace("OFF", off))
        f.wait(f"{PHASE} === 'done'", timeout=90, what=f"{way}: the end of the song")
        f.wait(STARS, timeout=12, what=f"{way}: its card")
        f.wait(f"{STARS}.getAnimations({{ subtree: true }}).some((a) => a.playState === 'running' && a.currentTime > a.effect.getTiming().delay)", timeout=8, what=f"{way}: the first star")
        f.shot(f"{way}-landing")
        f.wait("getComputedStyle(document.querySelector('[data-kite-praise]')).opacity === '1'", timeout=10, what=f"{way}: the line")
        won = f.js(f"Number({STARS}.dataset.flightStars)")
        line = f.js("document.querySelector('[data-kite-praise]').textContent")
        told = f.js("Object.fromEntries([...document.querySelectorAll('[data-told]')].map((e) => [e.dataset.told, e.querySelector('dd').textContent]))")
        box = f.js(PLACE)
        print(f"  {f.name}: {way}: {won} stars, {line!r}, {told}, card {round(box[5])} px")
        f.no_sideways(f"{way}: the card")
        f.shot(f"{way}-end")
        assert won == stars, f"{way}: {won} stars, {told}"
        assert line not in said[-1:], f"the same line twice: {line}"
        if f.size == "phone":
            # Opened halfway first (js/flight-half-card.js): all that's said, the stars and the two buttons are in the picture; a key has the rest.
            main = f.js(f"{CARD}.querySelector('.is-main').getBoundingClientRect().bottom")
            assert box[0] >= 0 and main <= box[3] < box[2], f"{way}: the card's first half: {box}, {main}"
            f.wait(f"{CARD}.parentElement.parentElement.style.touchAction === 'none'", timeout=8, what=f"{way}: the card, open halfway")
            f.js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })), 1")
            f.wait(f"!{CARD}.parentElement.style.transform && !{CARD}.parentElement.getAnimations().length", timeout=4, what=f"{way}: the rest of the card")
            box = f.js(PLACE)
        assert box[0] >= 0 and box[2] <= box[3] and box[4] <= 1, f"{way}: the card's place: {box}"
        spoken = f.js(f"{CARD}.getAttribute('aria-label')")
        assert spoken.startswith(f"{line} {won} star") and all(much in spoken for much in told.values()), f"{way}: said to a screen reader: {spoken}"
        said.append(line)
        # Many rings right on the note take the longest note's place, on one line; few leave it (js/flight-praise.js, tellsRight).
        if way == "great":
            lines = f.js("(() => { const e = document.querySelector('[data-told=right] dt'); return e && Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)); })()")
            assert lines == 1 and "longest" not in told, f"how many were right on the note: {lines} lines, {told}"
        # A harmony comes from two stars up, the first of all a round in another song; after a hard flight, the line that was hard.
        offered = f.js("!!document.querySelector('[data-kite-fly-part], [data-kite-first-round]')")
        assert way == "middling" or offered is (way == "great"), f"{way}: the harmony offered: {offered}"
        # A badge it earned is on the card with the rest, never a message over the picture; the next flight's card has its own only.
        badge = f.js("[document.querySelector('[data-kite-badge]')?.innerText ?? '', !!document.querySelector('[data-toast-tone=badge]')]")
        assert badge[0].startswith("New badge") is (way == "great") and not badge[1], f"{way}: a new badge: {badge}"
        if way == "great":
            come_back(f, line)
            on_its_side(f)

    # Three flights' shares lower than the ones after them, so the next one is really better (js/flight-better.js, risen).
    f.run("const key = 'stackapella.flight.tunes'; const all = JSON.parse(localStorage.getItem(key)); Object.values(all.songs)[0].headphones = [38, 41, 40, 52, 53]; localStorage.setItem(key, JSON.stringify(all))")
    # Better than the last flight of it, and a tap that hurries the card: the stars are painted, whatever the bells are doing.
    again(f)
    f.js(SUNG.replace("OFF", WAYS["middling"][0]))
    f.wait(f"{PHASE} === 'done'", timeout=90, what="flown once more: the end")
    f.run("document.querySelector('[data-kite] canvas').click()")
    f.wait(CARD, timeout=2, what="the card, hurried")
    assert f.js(f"{STARS}.getAnimations({{ subtree: true }}).length") == 0, "a hurried card's stars are still being painted"
    # The card was there small, so its line of praise fades in with the tap (0.3 s) instead of coming with the card.
    f.wait(f"!!{CARD} && getComputedStyle(document.querySelector('[data-kite-praise]')).opacity === '1'", timeout=1, what="hurried: the line of praise")
    line = f.js("document.querySelector('[data-kite-praise]').textContent")
    assert "etter" in line, f"hurried: {line}"
    # More in tune than before as well: from what, in the longest note's place (js/flight-better.js).
    shares = f.js("Object.values(JSON.parse(localStorage.getItem('stackapella.flight.tunes')).songs)[0].headphones")
    tune = f.js("[document.querySelector('[data-told=tune] dt')?.textContent, !!document.querySelector('[data-told=longest]')]")
    assert shares[:-1] == [38, 41, 40, 52, 53] and shares[-1] >= 50 and tune == ["in tune, up from 40%", False], f"hurried: {shares}: {tune}"
    f.shot("hurried-better")

    # Not a sound sung: nothing to watch, nothing to share, and to fly again is the one dark button.
    again(f)
    f.js("(() => { const { c, gain } = window.fakeSinger; gain.gain.cancelScheduledValues(0); gain.gain.setValueAtTime(0, c.currentTime); return true; })()")
    f.wait(f"{PHASE} === 'done'", timeout=90, what="nothing sung: the end")
    f.wait(CARD, timeout=6, what="nothing sung: its card, with no wait")
    f.wait("!document.querySelector('[data-kite-watch]')", timeout=20, what="nothing sung: nothing to watch")
    f.shot("nothing-sung")
    ways = f.js("[!!document.querySelector('[data-kite-share]'), document.querySelector('[data-kite-again]').classList.contains('is-soft'), document.querySelectorAll('[data-kite-end] .fly-btn:not(.is-soft, .is-line, .is-next)').length]")
    assert ways == [False, False, 1], f"nothing sung: no Share, and Fly again the one dark button: {ways}"
    # Said kindly, with what helps, and nothing else asked of them: no number, no harmony.
    said_so = f.js("[document.querySelector('[data-kite-praise]').textContent, document.querySelector('[data-kite-unheard]')?.textContent, !!document.querySelector('[data-kite-end] [data-told], [data-kite-end] .fly-next')]")
    assert said_so == ["We couldn't hear you", "Sing a little closer, or try a quieter room.", False], f"nothing sung: {said_so}"
    assert f.js("document.querySelector('[data-kite-unheard-mic] [translate=no]')?.textContent.trim()"), "and by which mic"
    assert f.js(f"{CARD}.getAttribute('aria-label')") == ". ".join(said_so[:2]), "nothing sung: said to a screen reader"

    f.run("document.querySelector('[data-kite-again]').click()")  # nothing was kept to sing over, so it's the first moment at once
    lift(f)
    f.js(SUNG.replace("OFF", WAYS["great"][0]))
    f.wait(f"{PHASE} === 'done'", timeout=90, what="sung again: the end")
    f.wait(CARD, timeout=12, what="sung again: its card, open")  # its stars are there from the song's end, on the small sheet
    f.wait("document.querySelector('[data-kite-delete]:not(:disabled)')", timeout=30, what="kept")

    # The fullest card there is: a guest, asked to keep it, in Spanish. Never scrolled, on the smallest phone too.
    f.run("""const { account } = await import('/js/stores/account.js'); account.config = { ...account.config, flySong: true }; account.me = null;
        await (await import('/js/i18n.js')).loadLanguage(['es']);""")
    f.wait("document.querySelector('[data-kite-invite]') && document.querySelector('[data-told=rings] dt').textContent.includes('aros')", what="a guest's card, in Spanish")
    f.run("await new Promise((r) => setTimeout(r, 400))")
    over = f.js(f"[{CARD}.scrollHeight - {CARD}.clientHeight, {CARD}.offsetHeight, {STARS}.getBoundingClientRect().top]")
    print(f"  {f.name}: a guest's, in Spanish: {over}")
    f.no_sideways("a guest's card, in Spanish")
    f.shot("guest-spanish")
    assert over[0] <= 1 and over[2] >= 0, f"it scrolls: {over}"


def come_back(f, line):
    """Watched again and closed: the card as it was, its stars painted once and not again."""
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=20, what="Watch and listen")
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing'", timeout=40, what="the flight again")
    f.run(CLOSE)
    f.wait(STARS, what="the card again")
    assert f.js(f"{STARS}.getAnimations({{ subtree: true }}).length") == 0, "the stars painted a second time"
    assert f.js("document.querySelector('[data-kite-praise]').textContent") == line, "another line for the same flight"


def on_its_side(f):
    """A phone turned: the card at the left with its stars, all of it in sight."""
    if f.size != "phone":
        return
    turned = {"deviceScaleFactor": 2, "mobile": True}
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 844, "height": 390, **turned})
    f.wait(f"{CARD}.getBoundingClientRect().left < 80 && {CARD}.offsetWidth <= 392", what="the card at the left, clear of Back")
    f.run("await new Promise((r) => setTimeout(r, 700))")
    box = f.js(f"(() => {{ const c = {CARD}, s = {STARS}.getBoundingClientRect(), r = c.getBoundingClientRect(); return [s.top, s.left + s.width / 2 - r.left - r.width / 2, r.bottom, innerHeight, c.scrollHeight - c.clientHeight]; }})()")
    print(f"  {f.name}: on its side {[round(x) for x in box]}")
    f.shot("great-on-its-side")
    assert box[0] >= 0 and abs(box[1]) < 2 and box[2] <= box[3] and box[4] <= 1, f"on its side: {box}"
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, **turned})
    f.wait(f"{CARD}.offsetWidth > 345", what="upright again")


def again(f):
    from kite import fly_again
    fly_again(f)
    lift(f)


def lift(f):
    from kite import HUSH, TONE
    f.wait(f"{PHASE} === 'tone'", timeout=30, what="the first moment again")
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=10, what="the count-in")
    f.run(HUSH)


if __name__ == "__main__":
    run("kite_praise", journey)
