"""The singer's own AI choir behind a flight watched again (docs/fly-replay-plan.md, step 5; js/components/flight-choir.js), against the mock with
the choir's own answers set here. With a saved voice and none made, the switch says what it takes and the flight waits; asked for, it's in the
flight's key. Made, it comes in as the flight plays, on the beat, the singer never stopping, and goes again for the chords. Share sends it with its
parts named, so the page says AI. With no voice kept, the flight itself is lent as the recording, through the choir's own screens, and the
ready choir's notice opens the flight with it on. Nothing for a guest or with AI features off.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402
from kite_watch import FIND, TAP, WATCH  # noqa: E402

SHOWN = json.dumps(json.loads((Path(__file__).parents[3] / "contract/examples/ownChoir.show.200.json").read_text())["data"])
SWITCH = "document.querySelector('[data-flight-choir]')"
CARD = "document.querySelector('[data-flight-choir-card]')"
# The choir's own answers (ownChoir.show, requests.create), and its parts as sound: a noise of its own for each, so there's no taking one for the chords or the singer.
CHOIR = r"""const { api } = await import('/js/api.js'); const { ownChoir, loadOwnChoir } = await import('/js/own-choir-state.js'); const { account } = await import('/js/stores/account.js');
    const { loadTemplate } = await import('/js/templates.js'); const { encodeWav } = await import('/js/wav.js');
    const template = await loadTemplate('amazing-grace'); const shown = SHOWN; const base = shown.requests[0];
    account.config = { ...account.config, ownChoir: true, flightShares: true };
    window.asked = []; window.choir = { ...shown, requests: [] };
    window.song = (status, keyShift, ready) => ({ ...base, id: 'RqFly1', templateId: 'amazing-grace', title: 'Amazing Grace', version: template.version, status, keyShift, seen: false, leadTake: null,
        parts: status === 'ready' ? template.parts.map((p) => ({ ...base.parts[0], id: `Cp${p.key}`, partKey: p.key, url: `https://choir.example.com/${p.key}/${keyShift}`, offsetFrames: 0 })) : [],
        progress: template.parts.map((p, i) => ({ partKey: p.key, status: i < ready ? 'ready' : 'waiting' })) });
    window.partSound = (key) => { let seed = 7 + key.charCodeAt(0); return Float32Array.from({ length: 48000 * 40 }, () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return 0.2 * (seed / 0x40000000 - 1); }); };
    const real = window.fetch; window.fetch = async (url, options) => { const [, key] = String(url).match(/^https:\/\/choir\.example\.com\/(\w+)/) ?? []; if (!key) return real(url, options);
        return new Response(encodeWav([partSound(key)], 48000)); };
    api.ownChoir.show = async () => ({ data: structuredClone(window.choir) });
    api.ownChoir.requests.create = async (body) => { asked.push(body); const made = song('queued', body.transpose ?? body.clipTranspose ?? 0, 0); choir.requests = [made]; const put = body.sampleRate ? { url: 'https://uploads.example.com/clip.wav', method: 'PUT', headers: {} } : null; return { data: made, upload: put, leadUpload: body.lead ? put : null }; };
    api.ownChoir.requests.complete = async () => ({ data: choir.requests[0] }); api.ownChoir.requests.seen = async () => ({ data: choir.requests[0] });
    window.nowChoir = async (more) => { Object.assign(choir, more); await loadOwnChoir(); }; await loadOwnChoir();"""
# How much of a part is in the sound just out, and how far off its place, by its shape (kite_watch.py's SOUND).
HEARD = r"""await (async () => { const { engine } = await import('/js/audio.js'); const { outputDelay } = await import('/engine/clock.js'); 
    const whole = (window.sounds ??= {}).KEY ??= partSound('KEY');
    const position = game.measure().position; const { rate, samples } = heardNow(); const step = 48000 / rate; const at = (position + outputDelay(engine.ctx)) * rate - samples.length;
    const score = (shift) => { let xy = 0, xx = 0, yy = 0; for (let i = 0; i < samples.length; i += 5) { const y = whole[Math.round((at + i + shift) * step)] ?? 0; xy += samples[i] * y; yy += y * y; xx += samples[i] ** 2; } return xx && yy ? xy / Math.sqrt(xx * yy) : 0; };
    let best = [0, 0]; for (let d = -Math.round(0.08 * rate); d <= 0.08 * rate; d += 1) { const s = score(d); if (s > best[0]) best = [s, d]; }
    return { much: Math.round(best[0] * 100) / 100, off: Math.round(best[1] / rate * 1000), position }; })()"""


def watch_again(f):
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=20, what="Watch and listen")
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing'", timeout=40, what="the flight again")


def pressed(f, on):
    f.run(f"{SWITCH}.click()")
    f.wait(f"{SWITCH}.getAttribute('aria-checked') === '{str(on).lower()}'", timeout=20, what=f"the choir {'on' if on else 'off'}")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": TAP})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.run(CHOIR.replace("SHOWN", SHOWN))
    lift_off(f)
    assert f.js(SING) == 35
    f.wait(f"{PHASE} === 'done'", timeout=80, what="the end of the song")
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=40, what="the take scored")
    f.js(FIND)

    # A voice kept, no choir of this song: what it takes, and the flight waits until it's read.
    f.run("(await import('/js/game/badge-news.js')).sayBadges(['Just said'])")
    watch_again(f)
    f.wait(f"{SWITCH}?.dataset.offer === 'make'", what="the switch")
    # Nothing over the controls: a new badge waits for the flight to be closed, even one that was up, and any other message shows under them.
    f.run("(await import('/js/game/badge-news.js')).sayBadges(['Lift off'])")
    f.run("(await import('/js/components/ui.js')).toast('Something else')")
    f.wait("document.querySelector('[data-toast-tone]')", what="a message")
    f.run("await new Promise((r) => setTimeout(r, 200))")
    over = f.js("(() => { const bar = document.querySelector('[data-flight-watch] header').getBoundingClientRect(); return [...document.querySelectorAll('[data-toast-tone]')].map((el) => [el.dataset.toastTone, Math.round(el.getBoundingClientRect().top - bar.bottom)]); })()")
    assert len(over) == 1 and over[0][0] == "info" and over[0][1] >= 0, f"over the controls: {over}"
    f.shot("message")
    assert f.js(f"{SWITCH}.getAttribute('aria-checked')") == "false", "off until it's turned on"
    f.run(f"{SWITCH}.click()")
    f.wait(f"{CARD} && {WATCH} === 'paused'", what="what it takes, the flight held")
    f.wait_text(t(f, "choirWait.hold.costMinutes", {"m": 2, "left": 48}))
    f.no_sideways("the choir's card")
    covered = f.js(f"""[...{CARD}.querySelectorAll('button')].filter((b) => {{ const r = b.getBoundingClientRect(); return r.height < 44 || !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }}).length""")
    assert covered == 0, f"{covered} of the card's buttons covered, or too small"
    f.shot("make")
    f.run("document.querySelector('[data-flight-choir-close]').click()")
    f.wait(f"!{CARD} && {WATCH} === 'playing'", what="on it goes")
    f.run(f"{SWITCH}.click()")
    f.wait(CARD, what="the card again")
    f.run("document.querySelector('[data-flight-choir-go]').click()")
    f.wait(f"{SWITCH}.dataset.offer === 'making'", what="asked for")
    asked = f.js("asked")
    shift = f.js("game.course().shift")
    assert len(asked) == 1 and asked[0]["templateId"] == "amazing-grace" and (asked[0].get("transpose", 0) - shift) % 12 == 0 and "sampleRate" not in asked[0], (asked, shift)
    key = asked[0].get("transpose", 0)
    f.run(f"await nowChoir({{ requests: [song('rendering', {key}, 2)] }})")
    f.wait(f"{SWITCH}.textContent.includes('2/4')", what="its parts as they're made")
    f.shot("making")

    # Ready: in it comes as the flight plays, where the beat is, and the singer goes on.
    f.run(f"await nowChoir({{ requests: [song('ready', {key}, 4)] }})")
    f.wait(f"{SWITCH}.dataset.offer === 'ready'", what="ready")
    f.run("document.querySelector('[data-flight-watch-over]').click()")
    f.wait(f"{WATCH} === 'playing' && game.measure().position > 3", timeout=40, what="from the start")
    before = f.js(HEARD.replace("KEY", "bass"))
    pressed(f, True)
    at = f.js("game.measure().position")
    f.wait(f"game.measure().position > {at} + 2", timeout=10, what="it going on")
    with_it = f.js(HEARD.replace("KEY", "bass"))
    knob = "(() => { const mark = document.querySelector('[data-flight-choir-mark]'); return { check: !!mark.querySelector('svg'), left: mark.firstElementChild.getBoundingClientRect().left - mark.getBoundingClientRect().left }; })()"
    on = f.js(knob)
    f.shot("choir")
    pressed(f, False)
    at = f.js("game.measure().position")
    f.wait(f"game.measure().position > {at} + 2", timeout=10, what="the chords again")
    after = f.js(HEARD.replace("KEY", "bass"))
    off = f.js(knob)
    assert on["check"] and not off["check"] and on["left"] > off["left"] + 10, f"on and off look alike without their colors: {on}, {off}"
    print(f"  {f.name}: the bass in what's heard, before {before}, with the choir {with_it}, after {after}")
    assert with_it["much"] > 0.1 and with_it["much"] > 3 * max(before["much"], after["much"]) and abs(with_it["off"]) <= 25, (before, with_it, after)
    pressed(f, True)
    f.run("document.querySelector('[data-flight-watch-close]').click()")
    f.wait(f"{PHASE} === 'done'", what="the end card")
    f.wait("document.querySelector('[data-toast-tone=badge]')?.textContent.includes('Lift off')", what="the badge, now the flight is closed")

    # Shared as last heard: with the choir, each of its parts named for the page, never the one they sang.
    f.run("const { session } = await import('/js/stores/session.js'); const db = await import('/js/db.js'); session.project.version = Math.max(1, session.project.version || 0); session.project.notSaved = false; const p = await db.get('projects', session.project.id); await db.put('projects', { ...p, version: session.project.version, notSaved: false });")
    f.run("globalThis.mockShareBody = null; document.querySelector('[data-kite-share]').click()")
    f.wait("document.querySelector('form[data-share]')", what="the share sheet")
    f.wait_text(t(f, "kite.choir.with"))
    f.shot("share")
    f.click_t("share.createLink")
    f.wait("globalThis.mockShareBody", timeout=60, what="the share sent")
    sent = f.js("mockShareBody")
    assert sorted(sent["choirParts"]) == ["Cpalto", "Cpbass", "Cptenor"], sent["choirParts"]
    f.wait("document.querySelector('[data-copy-link], [data-share-done]') || document.body.textContent.includes('/h/')", timeout=20, what="the link")

    # No voice kept yet: the flight is the recording, sent only from the choir's own page.
    f.run("asked.length = 0; await nowChoir({ voice: null, requests: [] })")
    f.run("game.closeShare()")
    watch_again(f)
    f.wait(f"{SWITCH}?.dataset.offer === 'start'", what="no voice yet")
    if f.js(f"{SWITCH}.getAttribute('aria-checked')") == "true":
        pressed(f, False)
    f.run(f"{SWITCH}.click()")
    f.wait(CARD, what="how it's made")
    f.wait_text(t(f, "kite.choir.lendIt"))
    f.shot("lend")
    f.run("document.querySelector('[data-flight-choir-go]').click()")
    f.wait("location.pathname === '/t/amazing-grace/choir' && document.querySelector('[data-choir-take-open]')", timeout=30, what="the choir's page, the take waiting")
    assert f.js("asked.length") == 0, "nothing sent yet"
    f.run("document.querySelector('[data-choir-take-open]').click()")
    f.wait("document.querySelector('[data-choir-review]')", timeout=30, what="the choir's own review of the take")
    f.shot("review")
    f.run("document.querySelector('[data-choir-make]').click()")
    f.wait("asked.length === 1 && location.pathname === '/t/amazing-grace/choir'", timeout=30, what="the choir asked for, from the flight")
    lent = f.js("asked[0]")
    assert lent["clipTemplateId"] == "amazing-grace" and lent["lead"]["frames"] > lent["frames"] > 0 and (lent.get("clipTranspose", 0) - shift) % 12 == 0, lent

    # Ready: its notice opens the flight, and Watch has the choir from the first note.
    f.run("const { navigate } = await import('/js/router.js'); navigate('/settings')")
    f.wait("location.pathname === '/settings' && !document.querySelector('[data-choir-wait]')", what="away from the choir's own page, where it counts as heard")
    f.run(f"await nowChoir({{ requests: [song('ready', {key}, 4)] }})")
    f.wait("document.querySelector('[data-choir-banner][data-state=ready] [data-choir-banner-open]')", timeout=30, what="the choir's notice")
    f.run("document.querySelector('[data-choir-banner-open]').click()")
    f.wait(f"location.pathname === '/fly-the-song' && {PHASE} === 'done'", timeout=60, what="the flight, as it was left")
    watch_again(f)
    f.wait(f"{SWITCH}?.getAttribute('aria-checked') === 'true'", timeout=20, what="the choir on by itself")


run("kite_choir", journey)
