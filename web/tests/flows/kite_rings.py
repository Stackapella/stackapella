"""Following the rings beside a flight someone shared (docs/fly-replay-plan.md, step 6; js/flight-parts.js), against the mock: a friend's link asks
how to sing with them, two buttons of one size. Follow the rings finds the part that suits the note held, in the friend's key, says so when one goes
low, and changes it in a tap. Its first note is heard under the count-in, both planes are in the picture, the friend's voice is on time, and the take is
the part's own, scored. Both voices play by themselves at the end; the part is remembered, and Fly free is a tap away. The friend is kite_with.py's.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, HUSH, PHASE, ROOT, SING, TONE  # noqa: E402
from kite_paper import SEEN, counted  # noqa: E402
from kite_watch import FIND, TAP, WATCH  # noqa: E402
from kite_with import FLIGHT, GIVEN, SKY, THEIRS, here  # noqa: E402

CARD = "document.querySelector('[data-kite-part-card]')"
# A higher voice than the other flights' (G4, not D4), so a bass is low for it.
HIGHER = TONE.replace("293.66", "392")
PART = "document.querySelector('[data-kite-part-pick][aria-checked=true]')?.dataset.kitePartPick"
PITCHES = f"JSON.parse({ROOT}.dataset.kiteNotes).map((note) => note[2])"
# A new pitch in the friend's own tune, just sung: a held note lines up anywhere.
THEIR_NOTE = """(() => { const at = game.measure().song; const { beside, secondsPerBeat: spb } = game.course();
    return at > AFTER && beside.some((note, i) => i && beside[i - 1].midi !== note.midi && at - note.beat * spb > 0.12 && at - note.beat * spb < 0.24); })()"""
# How much of what's heard is the pitch MIDI, 0 to 1.
TONE_OF = """(() => { const { rate, samples } = heardNow(); const w = 2 * Math.PI * 440 * 2 ** ((MIDI - 69) / 12) / rate; let [c, s, e] = [0, 0, 0];
    samples.forEach((x, i) => { c += x * Math.cos(w * i); s += x * Math.sin(w * i); e += x * x; }); return e ? Math.sqrt((2 * (c * c + s * s)) / samples.length / e) : 0; })()"""


def pick(f, key):
    f.run(f"document.querySelector('[data-kite-part-pick={key}]').click()")
    f.wait(f"{PART} === '{key}'", what=f"the {key}")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": TAP})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run(GIVEN)
    f.run(HEADPHONES)
    here(f, "/fly-the-song?with=abc123abc123")
    f.wait(f"{PHASE} === 'ready' && document.querySelector('[data-kite-ways]')", timeout=60, what="how to sing with them")
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")
    f.js(FIND)
    sizes = f.js("[...document.querySelectorAll('[data-kite-start-button]')].map((b) => { const r = b.getBoundingClientRect(); return [b.dataset.kiteStartButton, Math.round(r.width), Math.round(r.height), b.scrollHeight - b.clientHeight, r.bottom <= innerHeight]; })")
    assert [s[0] for s in sizes] == ["rings", "free"] and sizes[0][1:3] == sizes[1][1:3] and all(s[3] <= 0 and s[4] for s in sizes), f"two buttons of one size: {sizes}"
    f.no_sideways("the two ways")
    f.shot("ways")

    # Any comfortable note: the part that suits it, and another in a tap.
    f.run("document.querySelector('[data-kite-start-button=rings]').click()")
    f.wait(f"{PHASE} === 'tone'", timeout=20, what="any comfortable note")
    f.run(HIGHER)
    f.wait(CARD, timeout=20, what="the part found")
    f.run(HUSH)
    assert f.js(PART) == "alto" and f.js("game.course().shift") == FLIGHT["shift"], f"{f.js(PART)}, in their key"
    alto = f.js(PITCHES)
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="its rings painted")
    f.no_sideways("the part")
    f.shot("part")
    pick(f, "bass")
    assert max(f.js(PITCHES)) < min(alto), "the bass's own notes"
    f.wait_text("goes a little low")
    f.shot("low")
    pick(f, "alto")
    assert f.js(PITCHES) == alto, "the alto again"
    f.run("document.querySelector('[data-kite-part-start]').click()")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=60, what="the count-in")
    f.wait("game.measure().song > -1.6", what="its first note, under the count")
    first = f.js(TONE_OF.replace("MIDI", str(alto[0])))
    f.js(SING)
    f.wait(THEIR_NOTE.replace("AFTER", "2"), timeout=20, what="a new note of theirs")
    heard = [f.js(THEIRS)]
    assert not f.js(SKY), "a part is flown by its rings"
    assert f.js("game.course().forks.length") == 0, "one line to sing: the friend is a plane, never a second set of rings"
    f.wait("game.measure().song > 8", timeout=20, what="well into it")
    f.no_sideways("the two of them")
    f.shot("flying")

    # Both voices, with nothing asked first; then its score, and the take the part's own.
    f.wait(f"{WATCH} === 'playing'", timeout=80, what="both, together, by itself")
    f.wait(THEIR_NOTE.replace("AFTER", "2"), timeout=30, what="a new note, watched")
    heard.append(f.js(THEIRS))
    f.shot("watched")
    f.run(SEEN)
    f.wait(f"{PHASE} === 'done' && document.querySelector('[inert] > .fly-end')?.style.clipPath && Number(document.querySelector('[inert] [data-tally]')?.textContent) >= 6", timeout=90, what="its end, their rings counted on the card itself")
    f.shot("counting")
    counted(f, "with a friend", focus="data-kite-watch")
    assert f.js("!!document.querySelector('[data-kite-together]')"), "their card"
    through, rings = f.js("(() => { const { result } = game.ui; return [result.stars, result.rings]; })()")
    kept = f.js("(async () => { const { session, takeOf } = await import('/js/stores/session.js'); return session.parts.filter((p) => takeOf(p)).map((p) => [p.templatePartKey, p.score?.pitchPercent ?? null, p.flight?.part ?? null]); })()")
    print(f"  {f.size}: {through} of {rings} rings; the first note {first:.2f} of the count-in's sound; their voice against the picture {[(h['off'], h['alike']) for h in heard]}; kept {kept}")
    assert first > 0.3, f"the first note under the count-in: {first}"
    assert all(abs(h["off"]) <= 30 for h in heard), heard
    assert through >= rings - 1, "sung right, the rings are caught"
    assert len(kept) == 1 and kept[0][0] == "alto" and kept[0][1] >= 85 and kept[0][2] == "alto", kept
    f.run("await new Promise((r) => setTimeout(r, 2600))")
    f.no_sideways("the end")
    f.shot("end")
    card = f.js("document.querySelector('[data-kite-together]').innerText")
    assert "alto" in card.lower() and "Dana" in card and str(rings) in card, card

    # Again: the same part, with no note asked for; and freely, with no rings.
    f.run("document.querySelector('[data-kite-end] [data-kite-again]').click()")
    f.wait(f"{CARD} && {PART} === 'alto'", timeout=60, what="the part again, their note known")
    f.run("document.querySelector('[data-kite-part-free]').click()")
    f.wait(f"{PHASE} === 'flying' && game.course().free", timeout=60, what="flying free")


if __name__ == "__main__":
    run("kite_rings", journey)
