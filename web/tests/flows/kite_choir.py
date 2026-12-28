"""A choir of them, behind their own flight (docs/kite-game-plan.md, "A choir of you"; js/components/flight-choir.js), against the mock with the choir's own
answers set here. A first flight that would make a voice is offered one on the end card, in one quiet row; one yes, with the terms a tap away, sends the
flight's first lines and nothing before it. The row says how it's coming on, then plays it: the choir under the singer from the first note, on the beat,
with Band one tap away. Share sends it with its parts named, so the page says AI, and The video, Plus's once the free one was another flight's, needs no link. One that couldn't be made says the
flight is still saved. Its notice opens the flight. Not for me hides it for good. Nothing for a guest, an unconfirmed email, or a flight that wouldn't do.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, WHOLE_ONLY, lift_off  # noqa: E402
from kite_saved import END, small  # noqa: E402
from kite_watch import FIND, TAP, WATCH  # noqa: E402

SHOWN = json.dumps(json.loads((Path(__file__).parents[3] / "contract/examples/ownChoir.show.200.json").read_text())["data"])
ROW = "document.querySelector('[data-flight-choir-row]')"
STATE = f"{ROOT} && ({ROW}?.dataset.flightChoirRow ?? 'none')"
ASK = "document.querySelector('[data-flight-choir-ask]')"
BEHIND = "document.querySelector('[data-flight-behind]')"
PICKED = f"Number({BEHIND}?.querySelector('[aria-checked=true]')?.dataset.flightBehindPick === 'choir')"  # 0 the band, 1 the choir
# The choir's own answers (ownChoir.show, requests.create), and its parts as sound: a noise of its own for each, so there's no taking one for the chords or the singer.
CHOIR = r"""const { api } = await import('/js/api.js'); const { ownChoir, loadOwnChoir } = await import('/js/own-choir-state.js'); const { account } = await import('/js/stores/account.js');
    const { loadTemplate } = await import('/js/templates.js'); const { encodeWav } = await import('/js/wav.js');
    const template = await loadTemplate('amazing-grace'); const shown = SHOWN; const base = shown.requests[0];
    account.config = { ...account.config, ownChoir: true, flightShares: true, flySong: true, aiOptional: true };
    const FREE = { plus: false, unit: 'songs', freeLeft: 1, monthLeft: 0, todayLeft: 5, minutesLeft: null, minutesPerMonth: null, resetsAt: null };
    window.asked = []; window.choir = { ...shown, consent: null, voice: null, quota: FREE, requests: [], clipSongs: [{ templateId: 'amazing-grace', songId: 'amazing-grace', stopBeat: 36 }] };
    api.ownChoir.consent = async (body) => { window.agreed = body; choir.consent = { version: body.version, acceptedAt: '2026-12-23T10:00:00Z' }; return { data: structuredClone(choir) }; };
    window.song = (status, keyShift, ready) => ({ ...base, id: 'RqFly1', templateId: 'amazing-grace', title: 'Amazing Grace', version: template.version, status, keyShift, seen: false, leadTake: null,
        parts: status === 'ready' ? template.parts.map((p) => ({ ...base.parts[0], id: `Cp${p.key}`, partKey: p.key, url: `https://choir.example.com/${p.key}/${keyShift}`, offsetFrames: 0 })) : [],
        progress: template.parts.map((p, i) => ({ partKey: p.key, status: i < ready ? 'ready' : 'waiting' })) });
    window.partSound = (key) => { let seed = 7 + key.charCodeAt(0); return Float32Array.from({ length: 48000 * 40 }, () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return 0.2 * (seed / 0x40000000 - 1); }); };
    const real = window.fetch; window.fetch = async (url, options) => { const [, key] = String(url).match(/^https:\/\/choir\.example\.com\/(\w+)/) ?? []; if (!key) return real(url, options);
        return new Response(encodeWav([partSound(key)], 48000)); };
    api.ownChoir.show = async () => ({ data: structuredClone(window.choir) });
    api.ownChoir.requests.create = async (body) => { asked.push(body); const made = song('queued', body.transpose ?? body.clipTranspose ?? 0, 0); choir.requests = [made]; const put = body.sampleRate ? { url: 'https://uploads.example.com/clip.wav', method: 'PUT', headers: {} } : null; return { data: made, upload: put, leadUpload: body.lead ? put : null }; };
    api.ownChoir.requests.complete = async () => ({ data: choir.requests[0] }); api.ownChoir.requests.seen = async () => { choir.requests[0].seen = true; return { data: choir.requests[0] }; };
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


def behind(f, choir):
    f.run(f"{BEHIND}.querySelector('[data-flight-behind-pick={'choir' if choir else 'band'}]').click()")
    f.wait(f"{PICKED} === {int(choir)}", timeout=20, what="the choir" if choir else "the band")


def heard(f, key="bass"):
    at = f.js("game.measure().position")
    f.wait(f"game.measure().position > {at} + 2", timeout=10, what="it going on")
    return f.js(HEARD.replace("KEY", key))


def end(f, what, state):
    f.wait(f"{PHASE} === 'done' && {END}", timeout=30, what=what)
    f.wait(f"{STATE} === '{state}'", timeout=30, what=f"{what}: {state}")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": WHOLE_ONLY})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": TAP})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    # Theirs already, as for a second flight: the song flown is their own copy, with Vue's objects in it (a choir couldn't be asked for from one, 2026-12-23).
    f.run("const [{ startFromTemplate }, { loadTemplate }] = await Promise.all([import('/js/stores/projects.js'), import('/js/templates.js')]); await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4, renderGuides: false, keyChosen: true });")
    # The harmony comes first on the end card, then a choir (docs/design-rules.md, "The end card"): theirs, sung once before.
    f.run("localStorage.setItem('stackapella.flight', JSON.stringify({ best: { 'amazing-grace/alto': { stars: 20, points: 1, last: 1 }, 'amazing-grace/tenor': { stars: 20, points: 1, last: 1 } }, stars: 40, finished: 2 }))")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.run(CHOIR.replace("SHOWN", SHOWN))
    lift_off(f)
    assert f.js(SING) == 35
    f.wait(f"{PHASE} === 'done'", timeout=80, what="the end of the song")
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=40, what="the take kept")
    f.js(FIND)
    shift = f.js("game.course().shift")

    # Offered in one row, nothing sent, the card still small.
    end(f, "the end card", "offer")
    f.wait("game.flown().voice", what="the check")
    print(f"  {f.name}: the voice check {f.js('game.flown().voice')}")
    f.run("await new Promise((r) => setTimeout(r, 900))")
    print(f"  {f.name}: with the offer the end card is {small(f, END, 610)} px tall")
    f.no_sideways("the end card with the offer")
    f.shot("offer")
    assert f.js("asked.length") == 0 and f.js("!window.agreed")

    # Nobody else is offered one: a guest, an email not confirmed, AI features off.
    f.run("const { account } = await import('/js/stores/account.js'); window.me = account.me; account.me = null;")
    f.wait(f"!{ROW}", what="nothing for a guest")
    f.run("const { account } = await import('/js/stores/account.js'); account.me = { ...window.me, emailVerified: false };")
    f.wait(f"!{ROW}", what="nothing while the email isn't confirmed")
    f.run("const { account } = await import('/js/stores/account.js'); account.me = window.me; await nowChoir({});")  # signing out forgot their choirs: read again, as the page is after signing in
    end(f, "theirs again, before the birth date", "offer")
    # Signed in as someone the server answers "off" for (their birth date says under 18): the "on" read before never lingers, and nothing is said.
    young = """const [{ account, signedIn }, { api }] = await Promise.all([import('/js/stores/account.js'), import('/js/api.js')]);
        const on = { ...account.config }; window.wasConfig = async () => ({ data: on }); api.auth.config = async () => (window.reads = (window.reads ?? 0) + 1, { data: { ...on, ownChoir: false } });
        signedIn({ ...window.me, birthGiven: true, isAdult: false });"""
    f.run(young)
    f.wait(f"!{ROW}", what="nothing at once, before the server is asked again")
    f.run("await (await import('/js/stores/account.js')).configForMe()")
    f.run("await new Promise((r) => setTimeout(r, 500))")
    assert f.js("window.reads") == 1 and not f.js(f"!!{ROW}"), "nothing for someone under 18"
    f.run("const [{ signedIn, configForMe }, { api }] = await Promise.all([import('/js/stores/account.js'), import('/js/api.js')]); api.auth.config = window.wasConfig; signedIn(window.me); await configForMe();")
    end(f, "theirs again", "offer")

    # The one yes: what it is, what's kept, the terms a tap away; Escape says not now.
    f.run(f"{ROW}.querySelector('[data-flight-choir-offer]').click()")
    f.wait(f"{ASK}?.contains(document.activeElement)", what="the question, with the focus")
    f.wait(f"{ASK}.querySelector('[data-flight-choir-read]')", what="its words, which come with their own file")
    said = f.js(f"{ASK}.innerText")
    for key in ("kite.choir.ask.name", "kite.choir.ask.free", "kite.choir.ask.small", "kite.choir.ask.agree"):
        assert t(f, key) in said, f"{key}: {said}"
    assert "3" in said and "undefined" not in said and "{" not in said, said
    f.run("await new Promise((r) => setTimeout(r, 300))")
    print(f"  {f.name}: the question is {small(f, ASK, 500)} px tall")
    f.no_sideways("the question")
    f.shot("ask")
    f.run(f"{ASK}.querySelector('[data-flight-choir-read]').click()")
    f.wait(f"{ASK}.querySelector('[data-flight-choir-terms]')", what="the terms, in place")
    f.no_sideways("the terms")
    f.shot("terms")
    f.run(f"{ASK}.querySelector('[data-flight-choir-terms-back]').click()")
    f.wait(f"{ASK}.querySelector('[data-flight-choir-yes]')", what="back to the question")
    f.run(f"{ASK}.querySelector('[data-flight-choir-yes]').focus()")
    f.press("Escape")
    end(f, "not now", "offer")
    f.wait("document.activeElement?.hasAttribute('data-flight-choir-offer')", what="the focus back on the offer")
    assert f.js("asked.length") == 0 and f.js("!window.agreed"), "something was sent before the yes"
    f.run(f"{ROW}.querySelector('[data-flight-choir-offer]').click()")
    f.wait(f"{ASK}?.querySelector('[data-flight-choir-yes]:not(:disabled)')", what="asked again")
    f.run(f"{ASK}.querySelector('[data-flight-choir-yes]').click()")
    end(f, "asked for", "making")
    asked = f.js("asked")
    assert len(asked) == 1 and f.js("agreed.version") == 2, asked
    sent = asked[0]
    key = sent.get("transpose") or 0
    assert sent["templateId"] == sent["clipTemplateId"] == "amazing-grace" and (key - shift) % 12 == 0 and (sent.get("clipTranspose") or 0) == key and 0 < sent["frames"] <= 36 * sent["sampleRate"], (sent, shift)

    # How it's coming on, then ready: one tap plays it, the choir there from the first note.
    f.run(f"await nowChoir({{ requests: [song('rendering', {key}, 2)] }})")
    f.wait(f"{ROW}.textContent.includes({json.dumps(t(f, 'kite.choir.making.ready', {'n': 2, 'total': 4}))})", what="its parts as they're made")
    small(f, END, 610)
    f.shot("making")
    f.run(f"await nowChoir({{ requests: [song('ready', {key}, 4)] }})")
    end(f, "made", "ready")
    small(f, END, 610)
    f.shot("ready")
    f.run(f"{ROW}.querySelector('[data-flight-choir-hear]').click()")
    f.wait(f"{WATCH} === 'playing' && {PICKED} === 1", timeout=60, what="the flight with its choir")
    with_it = heard(f)
    f.no_sideways("the flight with its choir")
    f.shot("choir")
    behind(f, False)
    band = heard(f)
    behind(f, True)
    again = heard(f)
    print(f"  {f.name}: the bass in what's heard, with the choir {with_it}, the band {band}, the choir again {again}")
    assert min(with_it["much"], again["much"]) > 0.1 and min(with_it["much"], again["much"]) > 3 * band["much"] and max(abs(with_it["off"]), abs(again["off"])) <= 25, (with_it, band, again)
    f.run("document.querySelector('[data-flight-watch-close]').click()")
    end(f, "heard: Watch has it now", "none")

    # Shared as last heard: with the choir, each of its parts named for the page, never the one they sang. The video, Plus's once the free one was another flight's, needs no link.
    f.run("const { session } = await import('/js/stores/session.js'); const db = await import('/js/db.js'); session.project.version = Math.max(1, session.project.version || 0); session.project.notSaved = false; const p = await db.get('projects', session.project.id); await db.put('projects', { ...p, version: session.project.version, notSaved: false });")
    f.run("const { account } = await import('/js/stores/account.js'); account.me = { ...account.me, plan: 'free' }; account.config = { ...account.config, flightVideo: { take: '00000000-0000-4000-8000-000000000001', limit: 1 } }; globalThis.mockShareBody = null; document.querySelector('[data-kite-share]').click()")
    f.wait("document.querySelector('form[data-share]')", what="the share sheet")
    f.wait_text(t(f, "kite.choir.with"))
    f.wait("document.querySelector('[data-share-just-video]')", timeout=30, what="the video, with no link")
    f.run("document.querySelector('[data-share-just-video]').click()")
    f.wait("document.querySelector('[data-save-video]')", what="the video's own panel")
    f.no_sideways("the share sheet with the video")
    f.shot("share")
    f.run("document.querySelector('[data-save-video]').click()")
    f.wait("document.querySelector('[data-plus-moment]')?.dataset.moment === 'video_flight'", what="Plus's")
    f.run(f"[...document.querySelectorAll('[data-plus-moment] button')].find((b) => b.textContent.includes({json.dumps(t(f, 'common.notNow'))})).click()")
    f.wait("document.querySelector('[data-save-video]')", what="back to Share")
    f.run("const { account } = await import('/js/stores/account.js'); account.me = { ...account.me, plan: 'plus' }; document.querySelector('[data-save-video]').click()")
    f.wait("Number(document.querySelector('[data-flight-filming] [role=progressbar]')?.getAttribute('aria-valuenow')) >= 3", timeout=60, what="the video being made")
    f.shot("video")
    f.run("document.querySelector('[data-flight-film-stop]').click()")
    f.wait("document.querySelector('[data-flight-sides] [data-save-video]')", what="stopped: the video's panel as it was")
    f.run("document.querySelector('[data-share-back]').click()")
    f.wait("document.querySelector('form[data-share]')", what="back to the link")
    assert f.js("globalThis.mockShareBody") is None, "a link was made for a video"
    f.wait("document.querySelector('[data-share-create]:not(:disabled)')", what="whether there's an earlier link")
    f.run("document.querySelector('[data-share-create]').click()")
    f.wait("globalThis.mockShareBody", timeout=60, what="the share sent")
    sent = f.js("mockShareBody")
    assert sorted(sent["choirParts"]) == ["Cpalto", "Cpbass", "Cptenor"], sent["choirParts"]
    f.wait("document.querySelector('[data-share-done]')", timeout=20, what="the link")
    f.press("Escape")

    # Its notice, from elsewhere, opens the flight, and Watch has the choir from the first note.
    f.run("const { navigate } = await import('/js/router.js'); navigate('/settings')")
    f.wait("location.pathname === '/settings'", what="away")
    f.run(f"await nowChoir({{ requests: [song('ready', {key}, 4)] }})")
    f.wait("document.querySelector('[data-choir-banner][data-state=ready] [data-choir-banner-open]')", timeout=30, what="the choir's notice")
    f.run("document.querySelector('[data-choir-banner-open]').click()")
    f.wait(f"location.pathname === '/fly-the-song' && {PHASE} === 'done'", timeout=60, what="the flight, as it was left")
    watch_again(f)
    f.wait(f"{PICKED} === 1", timeout=20, what="the choir on by itself")
    f.run("document.querySelector('[data-flight-watch-close]').click()")
    end(f, "heard again", "none")

    # One that couldn't be made: said once, the flight still saved, and the same recording isn't offered again.
    f.run(f"const made = song('failed', {key}, 0); Object.assign(made, {{ failure: 'clip_unusable', counted: false }}); await nowChoir({{ requests: [made] }})")
    end(f, "not made", "failed")
    said = f.js(f"{ROW}.innerText")
    assert t(f, "kite.choir.failed.saved") in said and t(f, "kite.choir.failed.free") in said, said
    assert not f.js(f"!!{ROW}.querySelector('[data-flight-choir-again]')"), "the same recording would only fail again"
    small(f, END, 610)
    f.shot("failed")
    f.run("choir.requests[0].failure = 'render_failed'; await nowChoir({})")
    f.wait(f"{ROW}?.querySelector('[data-flight-choir-again]')", what="not the recording's fault: it can be tried")

    # Not for me: hidden for good, with where to turn it back on.
    f.run("await nowChoir({ requests: [] })")
    end(f, "offered", "offer")
    f.run(f"{ROW}.querySelector('[data-flight-choir-no]').click()")
    f.wait_text(t(f, "kite.choir.offer.hidden"))
    f.wait(f"{PHASE} === 'done' && !{ROW}", what="gone")
    f.shot("no")


if __name__ == "__main__":
    run("kite_choir", journey)
