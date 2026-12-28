"""The one thing to do better, for somebody who did well (js/flight-advice.js, wellAgain; docs/fly-easy-plan.md): the high notes a half step low and the rest right is three stars, and the
card's one next step is that line with its sentence, said as an invitation, in the harmony's place. Whole on the card at 320 px in both languages. Opened again it's the same; sung the same
way again, it's the harmony's turn. A guest is asked for an account first, and has it after Not now.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT  # noqa: E402
from kite_first import NEXT, lift_off, sing  # noqa: E402
from kite_praise import again  # noqa: E402
from kite_saved import END  # noqa: E402

STARS = "Number(document.querySelector('[data-flight-stars]').dataset.flightStars)"
WAYS = "['[data-kite-watch]', '[data-kite-share]'].every((one) => document.querySelector(`[data-kite-end] ${one}`))"
TOLD = "(({ advised, owed }) => [advised ?? null, owed ?? null])(JSON.parse(localStorage.getItem('stackapella.flight') ?? '{}'))"
KEPT = "(await (await import('/js/db.js')).all('parts')).find((one) => one.flight)"


def high_low(f):
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=20, what="the count")
    high = f"JSON.parse({ROOT}.dataset.kiteNotes)"
    sing(f, f"((notes) => {{ const top = notes.map((n) => n[2]).sort((a, b) => a - b)[Math.floor(notes.length * 0.7)]; return (beat) => (notes.find((n) => n[0] === beat)[2] >= top ? -1 : 0); }})({high})")
    f.wait(f"{PHASE} === 'done'", timeout=120, what="the end")
    f.wait(f"{END} && document.querySelector('[data-kite-end] [data-fly-next] button:not(:disabled)')", timeout=60, what="the end card, with its next step")
    f.wait("getComputedStyle(document.querySelector('[data-kite-praise]')).opacity === '1'", timeout=20, what="all of it there")


def whole(f, name_of):
    """The advice on the card, all of it, in both languages; on a phone at 320 px."""
    if f.size == "phone":
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 320, "height": 568, "deviceScaleFactor": 2, "mobile": True})
    for lang in ("es", "en"):
        f.run(f"await (await import('/js/i18n.js')).loadLanguage(['{lang}']); await new Promise((r) => setTimeout(r, 900));")
        name = f.js(NEXT)[0][0]
        assert name == t(f, "kite.next.wellHigh"), f"{lang}: {name}"
        f.wait("document.querySelector('[data-kite-end]').getBoundingClientRect().bottom <= innerHeight", timeout=10, what=f"{lang}: the card, settled where it stays")
        cut = f.js("[...document.querySelectorAll('[data-kite-end] [data-fly-next] *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').map((e) => e.className)")
        lines = f.js("(() => { const e = document.querySelector('[data-kite-end] .fly-next-name'); return Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)); })()")
        box = f.js("(() => { const c = document.querySelector('[data-kite-end]'); const r = c.getBoundingClientRect(); return [r.top, r.bottom, innerHeight, c.scrollHeight - c.clientHeight]; })()")
        print(f"  {f.name}: {lang}: {name!r} on {lines} lines, card {[round(x) for x in box]}")
        assert not cut and lines <= 2, f"{lang}, cut short: {cut}, {lines} lines"
        assert box[0] >= 0 and box[1] <= box[2] and box[3] <= 1, f"{lang}: the card's place: {box}"
        f.no_sideways(f"the card, {lang}")
        f.shot(f"{name_of}-{lang}")
    if f.size == "phone":
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 2, "mobile": True})


def guest(f):
    """An account is asked for first, and the advice is what comes after Not now: opened again before that, or after it, it's still there, and it's told once."""
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.run("localStorage.removeItem('stackapella.flight'); localStorage.removeItem('stackapella.flight.keepLater'); sessionStorage.setItem('stackapella.mockFlySong', '1')")
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77&waits=0", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f, "[data-kite-alone]")  # not over the flight this device has already
    high_low(f)
    asked = f.js(NEXT)
    assert f.js(STARS) == 3 and len(asked) == 1 and asked[0][0] == t(f, "kite.invite.name"), f"an account first: {asked}"
    assert f.js(TOLD)[0] is None, f"told, and never seen: {f.js(TOLD)}"
    f.shot("guest-asked")
    part = f.js(f"{KEPT}.id")
    f.go(f"/fly-the-song?flown={part}", f"{END} && document.querySelector('[data-kite-invite-later]')")
    f.run("document.querySelector('[data-kite-invite-later]').click()")
    f.wait("!document.querySelector('[data-kite-invite]')", timeout=10, what="not now")
    rows = f.js(NEXT)
    print(f"  {f.name}: a guest, after Not now: {rows}")
    assert len(rows) == 1 and rows[0][0] == t(f, "kite.next.wellHigh") and rows[0][2] == t(f, "kite.next.lineGo"), f"what would make it shine, after Not now: {rows}"
    told = f.js(TOLD)
    assert told[0] and told[1] is None, f"told now: {told}"
    whole(f, "guest")
    f.go(f"/fly-the-song?flown={part}", f"{END} && document.querySelector('[data-kite-end] [data-fly-next]')")
    assert f.js(NEXT)[0][0] == t(f, "kite.next.wellHigh"), f"opened again, another step: {f.js(NEXT)}"
    again(f)
    high_low(f)
    rows = f.js(NEXT)
    assert len(rows) == 1 and rows[0][0] not in (t(f, "kite.next.wellHigh"), t(f, "kite.invite.name")), f"the same said twice running, or asked again: {rows}"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("await (await import('/js/db.js')).keys('projects')")
    f.run("localStorage.removeItem('stackapella.flight'); sessionStorage.setItem('stackapella.mockFlySong', '1')")
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77&waits=0", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f)
    high_low(f)
    rows = f.js(NEXT)
    assert f.js(STARS) == 3 and f.js(WAYS), "three stars, with Watch and Share"
    assert len(rows) == 1 and rows[0][0] == t(f, "kite.next.wellHigh") and rows[0][1] and rows[0][2] == t(f, "kite.next.lineGo"), f"what would make it better still, over the line's words: {rows}"
    print(f"  {f.name}: {f.js('document.querySelector(`[data-kite-praise]`).textContent')!r}, {rows[0]}")
    part = f.js(f"{KEPT}.id")
    whole(f, "well")
    f.go(f"/fly-the-song?flown={part}", f"{END} && document.querySelector('[data-kite-end] [data-fly-next]')")
    assert f.js(NEXT)[0][0] == t(f, "kite.next.wellHigh"), f"opened again, another step: {f.js(NEXT)}"
    again(f)
    high_low(f)
    rows = f.js(NEXT)
    assert f.js(STARS) == 3 and len(rows) == 1 and rows[0][0] != t(f, "kite.next.wellHigh"), f"the same said twice running: {rows}"
    print(f"  {f.name}: the time after: {rows[0]}")
    f.shot("turn")
    guest(f)


if __name__ == "__main__":
    run("kite_well", journey)
