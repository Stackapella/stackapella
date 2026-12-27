"""Singing with yourself from the end card (docs/fly-replay-plan.md, "Voices of your own"; Hillel, 2026-12-23: "after finishing the first recording, I clicked the alto
option expecting that I would see my first plane and another plane"), against the mock: Twinkle is flown, and kept as a flight was before any of this, in a copy of the song whose
alto has another note since. Its card opened again, the alto's button is one tap: nothing is asked, no note is held, and the first plane flies beside with its own voice in the
sound, over the alto that goes with it. Both are kept, watched together and shared together. On a speaker the card says when both are heard, and the first plane flies all the same, unheard.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SENT, SING, lift_off  # noqa: E402
from kite_layers import CARD, KEPT, settled  # noqa: E402
from kite_watch import FIND, TAP, WATCH  # noqa: E402

ALTO = "document.querySelector('[data-kite-fly-part]')"
SPOKEN = "document.querySelector('[data-fly-next] .fly-next-what')"
# What was sung, as the game kept it until now: nothing about what it's over. And the song's alto had another note then: its third, a tone up.
BEFORE = r"""(async () => { const db = await import('/js/db.js'); const [part] = (await db.all('parts')).filter((p) => p.flight); const project = await db.get('projects', part.projectId);
    const extra = Object.keys(part.flight).filter((key) => ['over', 'before', 'leaves', 'links'].includes(key) && part.flight[key] !== undefined);
    const alto = project.template.parts.find((p) => p.key === 'alto'); alto.guide.notes.filter((n) => Number.isFinite(n.pitch))[2].pitch += 2; project.template.version += 1; await db.put('projects', project);
    return { id: part.id, key: part.templatePartKey, extra, alto: alto.guide.notes.filter((n) => Number.isFinite(n.pitch)).map((n) => n.pitch + part.flight.shift) }; })()"""
# Every state the page is in from now on, and whether anything was asked.
SEEN = r"""(() => { window.phases = []; window.asked = 0; const see = () => { const now = document.querySelector('[data-kite]')?.dataset.kite; if (now && phases.at(-1) !== now) phases.push(now);
    if (document.querySelector('[data-kite-over], [data-kite-tone], [data-kite-route-choice]')) asked += 1; window.seeing = requestAnimationFrame(see); }; cancelAnimationFrame(window.seeing ?? 0); see(); })()"""
# The first voice found in what just came out, against where the song is: how far apart, in ms, and how alike.
FIRST = r"""await (async () => { const [{ engine }, { outputDelay }, db] = await Promise.all([import('/js/audio.js'), import('/engine/clock.js'), import('/js/db.js')]);
    const part = (await db.all('parts')).find((p) => p.id === 'PART'); const take = window.firstTake ??= await db.getAudio(part.id);
    // The analyser is live, but the clock the position is told by stands still until the page's next turn: on a busy machine the sound is ahead of it by a buffer or more.
    // So a few readings, a turn apart, and the nearest counts: a voice that's really off is off in every one.
    const reads = []; for (let n = 0; n < 5; n++) { await new Promise((r) => setTimeout(r, 12)); reads.push({ position: game.measure().song, ...heardNow() }); }
    const delay = outputDelay(engine.ctx);
    const all = reads.map(({ position, rate, samples }) => { const tail = samples.subarray(samples.length - 16384);
    const guess = Math.round((position + delay - part.offsetSeconds) * rate) - tail.length; let best = [-Infinity, 0];
    const score = (from, step) => { let xy = 0, yy = 0, xx = 0; for (let i = 0; i < tail.length; i += step) { const y = take[from + i] ?? 0; xy += tail[i] * y; yy += y * y; xx += tail[i] * tail[i]; } return xx && yy ? xy / Math.sqrt(xx * yy) : 0; };
    for (let d = -Math.round(0.15 * rate); d <= 0.15 * rate; d += 1) { const s = score(guess + d, 8); if (s > best[0]) best = [s, d]; }
    return { off: Math.round((best[1] / rate) * 10000) / 10, alike: Math.round(best[0] * 100) / 100, loud: Math.max(...tail.map(Math.abs)) }; });
    return { ...all.reduce((a, b) => (Math.abs(b.off) < Math.abs(a.off) ? b : a)), every: all.map(({ off }) => off) }; })()"""

# The alto's own guide under them as they sing it, in what the engine plays: how loud, and what else is let through.
GUIDE = r"""await (async () => { const [{ session }, { engine }, { guideId }] = await Promise.all([import('/js/stores/session.js'), import('/js/audio.js'), import('/js/practice.js')]);
    const alto = guideId(session.parts.find((p) => p.templatePartKey === 'alto').id); const on = [...engine.parts].filter(([, part]) => part.mix?.audible);
    return { level: on.find(([id]) => id === alto)?.[1].mix.volume ?? 0, others: on.filter(([id]) => id !== alto).map(([id]) => id) }; })()"""


def changing(after):
    """A new pitch of the first voice in what was just heard: a held note lines up anywhere. Twinkle's tune moves on beats 2, 4, 6, 8."""
    return f"(() => {{ const at = game.measure().song; const spb = Number({ROOT}.dataset.kiteSpb); return at > {after} && [2, 4, 6, 8, 10, 12, 18, 20].some((beat) => at - beat * spb > 0.12 && at - beat * spb < 0.24); }})()"


def sing_alto(f, first, label):
    """One tap, and they're flying: nothing asked, no note to hold, the first plane beside them, and the alto as it was in the copy they sang in."""
    f.js(SEEN)
    f.run(f"{ALTO}.click()")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=60, what=f"the count-in, {label}")
    f.js(SING)
    phases = f.js("window.phases")
    assert f.js("window.asked") == 0 and not {"ready", "route", "tone", "part"} & set(phases), f"asked something on the way: {phases}"
    notes = [note[2] for note in json.loads(f.js(f"{ROOT}.dataset.kiteNotes"))]
    sung, wrote = ([pitch for i, pitch in enumerate(line) if not i or line[i - 1] != pitch] for line in (notes, first["alto"]))  # one pitch again is one ring
    assert sung == wrote, f"the alto of the song as they sang it: {sung}, not {wrote}"
    f.wait(f"Number({ROOT}.dataset.kiteThrough) >= 1", timeout=30, what="the alto's rings are the ones to sing")
    # Their first plane is there, and moves as they sang it: the tune's own heights, while their own is on the alto's.
    f.wait("game.measure().beside.length === 1 && game.measure().song > 1.5", timeout=20, what="the first plane beside them")
    tune = f.js("(() => { const seen = new Set(); return new Promise((done) => { const see = () => { const m = game.measure(); seen.add(Math.round(m.beside[0])); if (seen.size >= 4 || m.song > 12) return done([...seen]); requestAnimationFrame(see); }; see(); }); })()")
    assert len(tune) >= 3, f"the first plane stays at one height: {tune}"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": TAP})
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("await (await import('/js/db.js')).keys('projects')")
    f.run("sessionStorage.setItem('stackapella.mockFlySong', '1'); sessionStorage.setItem('stackapella.mockFlightShares', '1')")
    f.run("localStorage.setItem('stackapella.flight', JSON.stringify({ best: { 'row-row-row': { stars: 1, points: 1 } } }))")  # they've had the round, which comes first (js/flight-songs.js, firstRound)
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.js(FIND)
    lift_off(f)
    f.js(SING)
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")
    f.wait(f"{CARD} && {ALTO}", timeout=30, what="the first one kept, and the alto to sing")
    label = t(f, "kite.layers.addPart", {"part": f.js("(await import('/js/templates.js')).templatePartName((await import('/js/stores/session.js')).session.parts.find((p) => p.templatePartKey === 'alto')).toLowerCase()")})
    assert f.js(f"{ALTO}.textContent.trim()") == label, f"{f.js(ALTO + '.textContent')}, not {label}"
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=30, what="scored, so nothing is still being kept")

    # As it was kept before this, its card opened again.
    first = f.js(BEFORE)
    assert first["key"] == "soprano" and not first["extra"], first
    f.go(f"/fly-the-song?flown={first['id']}", ROOT)
    f.wait(f"{CARD} && {ALTO} && !{ALTO}.disabled", timeout=60, what="the kept flight's card, opened again")
    f.js(FIND)
    settled(f, "card", "the first flight's card")
    before = f.js(KEPT)
    f.run("globalThis.countsSent = []")
    sing_alto(f, first, "with headphones")
    f.wait(changing(1), timeout=20, what="a new note of their first voice")
    heard = [f.js(FIRST.replace("PART", first["id"]))]
    guide = f.js(GUIDE)
    print(f"  {f.size}: the alto's guide {guide}")
    assert 0 < guide["level"] < 0.5 and not guide["others"], f"the alto's own help, under their voice: {guide}"
    f.shot("two-planes")
    f.wait(f"Number({ROOT}.dataset.kiteThrough) >= 9", timeout=60, what="well into it")
    f.shot("two-planes-later")
    f.wait(f"{WATCH} === 'playing'", timeout=80, what="both, together, by itself")
    f.wait(changing(1), timeout=30, what="a new note, watched")
    heard.append(f.js(FIRST.replace("PART", first["id"])))
    f.shot("watched")
    f.press("Escape")
    f.wait(f"{CARD} && document.querySelector('[data-kite-layers=\"2\"]')", timeout=60, what="the card with both voices")
    print(f"  {f.size}: their first voice against the song {[(h['off'], h['alike'], h['every']) for h in heard]}")
    assert all(abs(h["off"]) <= 30 and h["alike"] > 0.3 for h in heard), f"their first voice isn't there, or isn't in time: {heard}"
    both = f.js(KEPT)
    assert len(both) == 2 and both[0] == before[0] and both[1][2] == 1, f"the first untouched, the alto over it: {both}"
    settled(f, "end", "the end card with both")
    sent = f.js(SENT)
    assert sent.count("flight_own") == 1 and "flight_with" not in sent, f"their own last flight is no friend's: {sent}"

    # Keep both; watched by a tap with both voices, and shared with both.
    f.run("document.querySelector('[data-kite-keep-all=true]').click(); document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing'", timeout=60, what="Watch and listen")
    f.wait(changing(1), timeout=30, what="a new note")
    again = f.js(FIRST.replace("PART", first["id"]))
    assert abs(again["off"]) <= 30 and again["alike"] > 0.3, f"watched by a tap: {again}"
    f.press("Escape")
    f.wait(CARD, timeout=60, what="the card again")
    f.run("document.querySelector('[data-kite-share]').click()")
    f.wait("game.ui.sharing", timeout=20, what="Share")
    shared = f.js("(() => { const { data } = game.ui.sharing.flight; return { part: data.part, with: data.with.map((one) => [one.partId, one.part, one.line.length > 0]) }; })()")
    assert shared == {"part": "alto", "with": [[first["id"], "soprano", True]]}, shared
    mix = f.js("(async () => { const { channels: [sound] } = await game.ui.sharing.flight.mix(); let most = 0; for (const x of sound.subarray(0, 48000 * 20)) most = Math.max(most, Math.abs(x)); return most; })()")
    assert mix > 0.05, f"the shared sound is silent: {mix}"
    f.run("await new Promise((r) => setTimeout(r, 900))")
    f.no_sideways("Share")
    f.shot("share")

    # On a speaker: said on the card, and the first plane flies beside them unheard.
    f.run("(await import('/js/audio.js')).chooseRoute('speakers')")
    f.go(f"/fly-the-song?flown={first['id']}", ROOT)
    f.wait(f"{CARD} && {ALTO} && !{ALTO}.disabled && {SPOKEN}?.textContent.trim() === {json.dumps(t(f, 'kite.layers.speakerEnd'))}", timeout=60, what="the first flight's card on a speaker")
    f.js(FIND)
    settled(f, "card-speaker", "the first flight's card on a speaker")
    sing_alto(f, first, "on a speaker")
    f.wait("game.measure().song > 3", timeout=20, what="into the song")
    assert f.js(FIRST.replace("PART", first["id"]))["loud"] < 0.01, "their first voice is in the mic"
    assert f.js(GUIDE)["level"] == 0, "the alto's help is in the mic"
    f.shot("speaker")
    assert f.js(KEPT)[0] == before[0], "the first is untouched"


if __name__ == "__main__":
    run("kite_alto", journey)
