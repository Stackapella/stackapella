"""Singing freely with a flight someone shared (docs/fly-replay-plan.md, step 4; js/flight-friend.js, js/flight-together.js), against the mock: a friend's
link opens their song, key and country with their name; Fly free, one of its two buttons, asks for no note and no part. On headphones their voice is heard, on
time with their plane; thirds braid and leave stars, the tune itself flies close, and a phrase left out costs nothing. As it ends both voices play
together, with both planes, before anything is asked; then the card says it's kept here and nothing was sent. On a speaker their voice waits for the end.
A link to one that's gone says so and opens the song; one whose singer's Plus has ended opens its song too, to fly alone. The friend's flight is flight-v1.json, its voice a tone made from its own line.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT  # noqa: E402
from kite_watch import FIND, TAP, WATCH  # noqa: E402

FLIGHT = json.loads((Path(__file__).parents[1] / "fixtures/flight-v1.json").read_text())
AHEAD = 1.66  # where the song starts in the friend's recording, seconds
# What the server answers (harmonies.flight), its audio made here.
GIVEN = r"""const [{ api, ApiError }, { unpackLine }] = await Promise.all([import('/js/api.js'), import('/js/flight-line.js')]);
    const song = await (await fetch('/templates/amazing-grace.json')).json(); const theirs = FLIGHT; const line = unpackLine(theirs); const rate = 48000;
    const samples = new Float32Array(Math.round((AHEAD + line.from + line.heard.length / 60) * rate) + 4800); let turn = 0; let loud = 0; let hz = 220;
    for (let i = 0; i < samples.length; i++) { const x = line.heard[Math.round((i / rate - AHEAD - line.from) * 60)]; if (x) hz = 440 * 2 ** ((x / 20 - 69) / 12);
        loud += ((x ? 0.3 : 0) - loud) * 0.003; turn += (2 * Math.PI * hz) / rate; samples[i] = loud * (Math.sin(turn) + 0.4 * Math.sin(2 * turn)); }
    const bytes = new DataView(new ArrayBuffer(44 + samples.length * 2)); const say = (at, text) => [...text].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)));
    say(0, 'RIFF'); bytes.setUint32(4, 36 + samples.length * 2, true); say(8, 'WAVEfmt '); bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 1, true); bytes.setUint32(24, rate, true); bytes.setUint32(28, rate * 2, true); bytes.setUint16(32, 2, true); bytes.setUint16(34, 16, true); say(36, 'data'); bytes.setUint32(40, samples.length * 2, true);
    samples.forEach((x, i) => bytes.setInt16(44 + i * 2, x * 32767, true));
    window.friendVoice = samples;
    const data = { id: 'abc123abc123', title: 'Amazing Grace', template: { id: song.id, version: 1 }, song, land: theirs.land, shift: theirs.shift, beatZeroSeconds: AHEAD, audio: { url: URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })), type: 'audio/wav', sampleRate: rate, frames: samples.length }, flights: [{ ...theirs, name: 'Dana' }], addsOpen: false };
    api.harmonies.flight = async (id) => { window.askedFor = id; const no = (status, code, body = null) => new ApiError({ status, code, body, operation: 'harmonies.flight' });
        if (id === 'pausedpaused') throw no(403, 'shared_paused', { flight: { name: 'Dana', song: song.id, part: 'soprano' } });
        if (id !== data.id) throw no(404, 'not_found'); return { data }; };""".replace("FLIGHT", json.dumps(FLIGHT)).replace("AHEAD", str(AHEAD))
# A third above the tune in its first phrase (in G: each note's own third), the tune an octave down in the second, nothing in the third, thirds in the last.
HARMONIZE = r"""(() => { const root = document.querySelector('[data-kite]'); const start = Number(root.dataset.kiteStart); const spb = Number(root.dataset.kiteSpb); const notes = JSON.parse(root.dataset.kiteNotes);
    const { c, osc, gain } = window.fakeSinger; gain.gain.cancelScheduledValues(0); gain.gain.setValueAtTime(0, c.currentTime); const third = { 7: 4, 9: 3, 11: 3, 2: 4, 4: 3 }; const last = notes.at(-1)[0];
    notes.forEach(([beat, length, midi], i) => { const quarter = Math.min(3, Math.floor((beat / last) * 4)); const at = start + beat * spb; const mine = quarter === 1 ? midi - 12 : midi + third[midi % 12];
        osc.frequency.setValueAtTime(440 * 2 ** ((mine - 69) / 12), at); gain.gain.setValueAtTime(quarter === 2 ? 0 : 0.3, at);
        if (!notes[i + 1] || notes[i + 1][0] > beat + length + 0.01) gain.gain.setValueAtTime(0, start + (beat + length) * spb); });
    return notes.length; })()"""
SKY = "(() => { const { sky } = game.measure(); return sky && { close: sky.close, braid: sky.braid, light: sky.light, stars: sky.stars.map((s) => s.kind), sung: sky.sung.filter((run) => run.length > 1).length }; })()"
# The friend's voice found in what just came out, against where the song is (`position`, seconds): how far apart, in ms, and how alike.
THEIRS = r"""await (async () => { const { engine } = await import('/js/audio.js'); const { outputDelay } = await import('/engine/clock.js');
    const position = game.measure().song; const { rate, samples } = heardNow(); const delay = outputDelay(engine.ctx); const take = window.friendVoice; const tail = samples.subarray(samples.length - 16384);
    const guess = Math.round((position + delay + AHEAD) * rate) - tail.length; let best = [-Infinity, 0];
    const score = (from, step) => { let xy = 0, yy = 0, xx = 0; for (let i = 0; i < tail.length; i += step) { const y = take[from + i] ?? 0; xy += tail[i] * y; yy += y * y; xx += tail[i] * tail[i]; } return xx && yy ? xy / Math.sqrt(xx * yy) : 0; };
    for (let d = -Math.round(0.15 * rate); d <= 0.15 * rate; d += 1) { const s = score(guess + d, 8); if (s > best[0]) best = [s, d]; }
    return { off: Math.round((best[1] / rate) * 10000) / 10, alike: Math.round(best[0] * 100) / 100, loud: Math.max(...tail.map(Math.abs)) }; })()""".replace("AHEAD", str(AHEAD))


def here(f, link):
    """Into the game from a link, in the page: the friend's flight was put there by hand."""
    f.run(f"(await import('/js/router.js')).navigate('{link}')")


def changing(after):
    """A new pitch of the tune in what was just heard: a held note lines up anywhere."""
    return f"""(() => {{ const at = game.measure().song; const spb = Number({ROOT}.dataset.kiteSpb);
        return at > {after} && JSON.parse({ROOT}.dataset.kiteNotes).some(([beat, , midi], i, all) => i && all[i - 1][2] !== midi && at - beat * spb > 0.12 && at - beat * spb < 0.24); }})()"""


def set_out(f, label=None):
    here(f, "/fly-the-song?with=abc123abc123")
    f.wait(f"{PHASE} === 'ready' && document.querySelector('[data-kite-with]')", timeout=60, what="the friend's flight, on the grass")
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")
    f.js(FIND)
    if label:
        f.shot(label)
    f.run("document.querySelector('[data-kite-start-button=free]').click()")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=40, what="the count-in, with no note asked for")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": TAP})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run(GIVEN)
    f.run(HEADPHONES)
    set_out(f, "start")
    assert f.js("window.askedFor") == "abc123abc123" and f.js(f"{ROOT}.dataset.kiteLand") == str(FLIGHT["land"]), "their country"
    f.js(HARMONIZE)
    f.wait(changing(1), timeout=20, what="a new note of theirs")
    heard = [f.js(THEIRS)]
    f.wait(f"{SKY}?.braid > 0.6", timeout=15, what="a third braids")
    f.wait("document.querySelector('[data-kite-note]')", what="the note sung, by name")
    assert not f.js("document.querySelector('[data-flight-way]')?.dataset.flightWay"), "nothing here is too high or too low"
    height = f.js("(() => { const { sky } = game.measure(); return sky.fold; })()")
    assert height == 0, f"a voice in the tune's own octave is drawn in it, not {height} away"
    f.no_sideways("the two of them flying")
    f.shot("braid")
    f.wait(f"{SKY}?.close > 0.6", timeout=25, what="the tune, an octave down, draws them close")
    f.shot("close")
    heard.append(f.js(THEIRS))
    f.wait(f"game.measure().song / Number({ROOT}.dataset.kiteSpb) > 27", timeout=40, what="the phrase left out")
    quiet = f.js(SKY)
    assert quiet["close"] < 0.1 and quiet["braid"] < 0.1 and quiet["light"] < 0.1, quiet
    f.shot("alone")

    # Both voices at once, with nothing asked first.
    f.wait(f"{WATCH} === 'playing'", timeout=60, what="both, together, by itself")
    assert not f.js("!!document.querySelector('[data-kite-together]')"), "the card waits for the two of them"
    f.wait(changing(2), timeout=30, what="a new note, watched")
    heard.append(f.js(THEIRS))
    f.wait(f"{SKY}?.braid > 0.6", timeout=20, what="the braid again")
    f.shot("watched")
    f.wait(f"{PHASE} === 'done' && document.querySelector('[data-kite-together]')", timeout=70, what="its end, and the card")
    sky = f.js(SKY)
    print(f"  {f.size}: their voice against the picture {[(h['off'], h['alike']) for h in heard]}; the sky {sky}")
    assert sky["stars"].count("braid") >= 3 and "close" in sky["stars"], sky
    assert all(abs(h["off"]) <= 30 for h in heard), f"their voice and the picture are apart: {heard}"
    f.run("await new Promise((r) => setTimeout(r, 2600))")
    f.no_sideways("the end")
    f.shot("end")
    card = f.js("document.querySelector('[data-kite-together]').innerText")
    assert "Dana" in card and " of " not in f.js("document.querySelector('[data-kite-result]').textContent"), card
    kept = f.js("(async () => { const { session, takeOf } = await import('/js/stores/session.js'); const p = session.parts.find((x) => takeOf(x)); return { name: p.name, key: p.key ?? p.templateKey ?? null, scoring: p.scoring ?? null }; })()")
    assert kept["name"] == "Harmony" and not kept["key"] and not kept["scoring"], kept

    # The same song alone: its own start, with a note to hold.
    f.run("document.querySelector('[data-kite-end] [data-kite-alone]').click()")
    f.wait(f"{PHASE} === 'ready' && !document.querySelector('[data-kite-with]')", what="on their own")

    # On a speaker nothing of theirs sounds while the mic is open.
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("!document.querySelector('[data-kite]')", what="out of the game")
    f.run("(await import('/js/audio.js')).chooseRoute('speakers')")
    set_out(f)
    f.wait("game.measure().song > 2.5", timeout=20, what="into the song")
    assert f.js(THEIRS)["loud"] < 0.01, "their voice is in the mic"
    f.shot("speaker")
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("!document.querySelector('[data-kite]')", what="out of the game")

    # One that's gone.
    here(f, "/fly-the-song?with=gonegonegone")
    f.wait(f"{PHASE} === 'ready' && document.querySelector('[data-kite-gone]')", timeout=60, what="said, and a song to fly all the same")
    f.no_sideways("a flight that's gone")
    f.shot("gone")
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("!document.querySelector('[data-kite]')", what="out of the game")

    # One whose singer hasn't Plus (now): its song to fly alone, the way to hear it, and nothing of money.
    here(f, "/fly-the-song?with=pausedpaused")
    f.wait(f"{PHASE} === 'ready' && document.querySelector('[data-kite-paused]')", timeout=60, what="only to watch now, and said")
    assert f.js("document.querySelector('[data-kite-paused]').textContent") == t(f, "kite.with.paused", {"name": "Dana"})
    assert f.js(f"{ROOT}.dataset.kiteSongId") == "amazing-grace" and not f.js("!!document.querySelector('[data-kite-gone], [data-kite-with], [data-kite-locked]')")
    assert f.js("new URL(document.querySelector('[data-kite-paused-hear]').href).pathname") == "/h/pausedpaused"
    assert "plus" not in f.js(f"{ROOT}.innerText").lower()
    f.no_sideways("a flight only to watch")
    f.shot("paused")


if __name__ == "__main__":
    run("kite_with", journey)
