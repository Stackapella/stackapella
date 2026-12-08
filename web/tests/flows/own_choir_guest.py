"""The AI choir's page for a guest (Hillel's "Choir Onboarding", 2026-12-08; components/choir-guest.js), on the mock, both skins:
1. 1b: the headline, three steps with the bars, AI said plainly and once, and, pinned in view whatever the screen's height,
   that it's free, Make a free account and I have an account, each coming back here. How they hear it's ready is only as it is.
2. 1a, once there's a sample (a tone here, never a voice): the roll is the song's own notes, the length is the file's, Play plays
   it and the line follows the audio clock to its end, then rests. A sample with anything missing, or that doesn't load: 1b.
3. oc_step:signin counts once, either way; signed in afterwards, oc_step:signed_in.
Short phone, large type, keyboard focus, light and Spanish (FLOW_SCHEME=light; ES=1). SHOTS=1 leaves out the accessibility checks.
"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from own_choir_take import FLAGS  # noqa: E402
from own_choir_take import checked  # noqa: E402

LANG = "&lang=es" if os.environ.get("ES") else ""
PAGE = f"/t/amazing-grace/choir?api=mock&scenario=&as=signedOut{LANG}"
KIND = "document.querySelector('[data-choir-guest]')?.dataset.guest"
COUNTS = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)).filter((k) => k.startsWith('oc_')); })()"
IN_VIEW = "(() => { const b = document.querySelector('[data-choir-sign-up]').getBoundingClientRect(), l = document.querySelector('[data-choir-sign-in]').getBoundingClientRect(); return b.top >= 0 && l.bottom <= innerHeight + 1; })()"


def tone(f, length=12, **changed):
    """A sample for the tab: a quiet tone as a WAV, with Amazing Grace's name and parts (`changed` overrides a field)."""
    f.run(f"""const rate = 8000; const {{ encodeWav }} = await import('/js/wav.js'); const samples = Float32Array.from({{ length: rate * {length} }}, (_, i) => 0.1 * Math.sin((2 * Math.PI * 220 * i) / rate));
        const wav = encodeWav([samples], rate); const audio = await new Promise((done) => {{ const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(wav); }});
        sessionStorage.setItem('stackapella.mockChoirSample', JSON.stringify({{ audio, song: 'amazing-grace', parts: ['soprano', 'alto', 'tenor', 'bass'], seconds: {length}, ...{json.dumps(changed)} }}));""")


def guest(f, kind):
    f.go(PAGE, f"{KIND} === '{kind}'")


def size(f, width, height):
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2, "mobile": True})


def journey(f):
    failures = []
    f.go("/settings?api=mock&scenario=&as=signedOut", "document.querySelector('h1')")
    f.run(FLAGS + "for (const k of Object.keys(localStorage)) if (k.startsWith('stackapella.oc')) localStorage.removeItem(k); sessionStorage.removeItem('stackapella.mockChoirSample');")

    # 1. 1b.
    guest(f, "steps")
    said = f.js("document.querySelector('[data-choir-guest]').innerText")
    assert f.js("document.querySelectorAll('h1').length") == 1 and t(f, "ownChoir.guest.title").lower().split("\n")[1] in said.lower(), said
    assert len([w for w in said.replace(",", " ").split() if w in ("AI", "IA")]) == 1, f"AI said plainly and once: {said}"
    assert f.js("document.querySelectorAll('[data-guest-steps] > li').length") == 3 and f.js("document.querySelectorAll('.btn-primary').length") == 1
    assert f.js("document.querySelector('[data-guest-wait]').textContent.trim()") == t(f, "ownChoir.guest.waitEmail"), "the email is on, and said"
    back = "%2Ft%2Famazing-grace%2Fchoir"
    assert f.js("document.querySelector('[data-choir-sign-up]').getAttribute('href')").startswith(f"/signin?mode=signup&for=choir&next={back}")
    assert f.js("document.querySelector('[data-choir-sign-in]').getAttribute('href')").startswith(f"/signin?next={back}")
    assert f.js(IN_VIEW), "the buttons aren't in view"
    f.no_sideways("a guest's choir page")
    f.shot("steps")
    checked(f, "own_choir_guest-steps", failures)
    # The email switched off: not promised.
    f.run("(await import('/js/stores/account.js')).account.config.choirEmail = false")
    f.wait(f"document.querySelector('[data-guest-wait]').textContent.trim() === {json.dumps(t(f, 'ownChoir.guest.waitApp'))}", what="no email promised while none is sent")
    if f.size == "phone":
        # A short phone: the buttons still in view, the steps scrolling under them to their end.
        size(f, 375, 667)
        guest(f, "steps")
        assert f.js(IN_VIEW), "the buttons are off a short phone"
        f.shot("steps-short")
        f.run("window.scrollTo(0, document.documentElement.scrollHeight)")
        assert f.js("(() => { const p = document.querySelector('[data-guest-parts]').getBoundingClientRect(), b = document.querySelector('[data-guest-foot]').getBoundingClientRect(); return p.bottom <= b.top + 1; })()"), "the last step is under the buttons"
        # Type at twice the size: nothing sideways, and everything reachable.
        f.run("document.documentElement.style.fontSize = '200%'")
        f.no_sideways("a guest's choir page, its type doubled")
        f.run("window.scrollTo(0, document.documentElement.scrollHeight)")
        assert f.js("document.querySelector('[data-choir-sign-in]').getBoundingClientRect().bottom <= innerHeight + 1"), "the sign-in link can't be reached at double size"
        f.shot("steps-large-type")
        f.run("document.documentElement.style.fontSize = ''")
        size(f, 390, 844)

    # 2. 1a: a sample.
    tone(f)
    guest(f, "sample")
    notes = f.js("(async () => { const { loadTemplate } = await import('/js/templates.js'); const song = await loadTemplate('amazing-grace'); return Object.fromEntries(song.parts.map((p) => [p.key, p.guide.notes.filter((n) => n.beat * 60 / song.tempo < 11.97).length])); })()")
    drawn = f.js("Object.fromEntries([...document.querySelectorAll('[data-roll-row]')].map((r) => [r.dataset.rollRow, r.children.length]))")
    assert drawn == {**notes, "you": notes["soprano"]}, f"the roll isn't the song's notes: {drawn} for {notes}"
    assert "0:12" in f.js("document.querySelector('[data-guest-length]').textContent"), "the file's own length"
    # Each row's notes beside its own name, in the notes' column.
    rows = f.js("[...document.querySelectorAll('[data-roll-row]')].map((r) => { const n = r.previousElementSibling.getBoundingClientRect(), b = r.getBoundingClientRect(); return [Math.abs((n.top + n.bottom) / 2 - (b.top + b.bottom) / 2) < 3, n.right <= b.left + 1, b.width > 120]; })")
    assert len(rows) == 5 and all(all(r) for r in rows), f"a row's notes aren't beside its name: {rows}"
    assert t(f, "ownChoir.title").lower() in f.js("document.querySelector('h1').textContent").lower()
    assert f.js(IN_VIEW), "the buttons aren't in view"
    f.no_sideways("the sample's page")
    f.shot("sample")
    checked(f, "own_choir_guest-sample", failures)
    tone(f, 3, seconds=9)
    guest(f, "sample")
    assert "0:03" in f.js("document.querySelector('[data-guest-length]').textContent"), "the length written down, not the file's"
    # Played by the keyboard; the line follows the audio clock; it ends by itself.
    f.run("(await import('/js/audio.js')).unlock(); document.querySelector('[data-guest-play]').focus();")
    f.press("Enter")
    place = """(async () => { const { engine } = await import('/js/audio.js'); const now = engine.positionInfo(); const line = parseFloat(document.querySelector('[data-guest-line]').style.left); return now ? [line / 100 * 3, now.position] : null; })()"""
    f.wait(f"{place}.then((p) => p && p[1] > 0.8)", timeout=15, what="the sample playing")
    line, clock = f.js(place)
    assert abs(line - clock) < 0.15, f"the line isn't on the audio clock: {line} for {clock}"
    f.shot("sample-playing")
    f.wait("document.querySelector('[data-guest-play]').getAttribute('aria-pressed') === 'false'", timeout=15, what="its end")
    assert f.js("document.querySelector('[data-guest-line]').classList.contains('opacity-0')"), "the line stays after the end"
    # Left while it plays: silent.
    f.run("document.querySelector('[data-guest-play]').click()")
    f.wait("document.querySelector('[data-guest-play]').getAttribute('aria-pressed') === 'true'", what="playing again")
    f.run("document.querySelector('[data-choir-sign-up]').click()")
    f.wait("location.pathname === '/signin'", what="sign-up")
    assert not f.js("(await import('/js/audio.js')).engine.positionInfo()"), "the sample plays on over sign-up"
    f.shot("sign-up")
    # Anything missing, a part the song hasn't got, or a file that isn't there: the steps.
    for changed in ({"parts": []}, {"song": ""}, {"audio": ""}, {"seconds": 0}, {"parts": ["soprano", "kazoo"]}):
        tone(f, 2, **changed)
        guest(f, "steps")
    f.expected_errors.append("/no-such-sample.m4a")
    tone(f, 2, audio="/no-such-sample.m4a")
    guest(f, "steps")
    f.run("sessionStorage.removeItem('stackapella.mockChoirSample')")

    # 3. The counts: the card seen, then back signed in.
    f.go("/settings?api=mock&scenario=&as=signedOut", "document.querySelector('h1')")
    f.run("for (const k of Object.keys(localStorage)) if (k.startsWith('stackapella.oc')) localStorage.removeItem(k)")
    guest(f, "steps")
    assert f.js(COUNTS) == ["oc_step:signin"], f.js(COUNTS)
    f.go("/t/amazing-grace/choir?api=mock&scenario=&as=member", "document.querySelector('[data-choir-agree], [data-choir-start]')")
    assert "oc_step:signed_in" in f.js(COUNTS) and not f.js("document.querySelector('[data-choir-guest]')"), f.js(COUNTS)
    assert not failures, failures


if __name__ == "__main__":
    run("own_choir_guest", journey)
