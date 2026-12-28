"""Following the rings beside a flight someone shared (docs/fly-replay-plan.md, step 6; js/flight-parts.js), against the mock: a friend's link asks
how to sing with them, two buttons of one size. Follow the rings finds the part that suits the note held, in the friend's key, says so when one goes
low, and changes it in a tap. Its first note is heard under the count-in, both planes are in the picture, the friend's voice is on time, and the take is
the part's own, scored. Both voices play by themselves at the end; the part is remembered, and Fly free is a tap away. The friend is kite_with.py's.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, HUSH, PHASE, ROOT, SING, TONE  # noqa: E402
from kite_paper import SEEN, counted  # noqa: E402
from kite_watch import FIND, TAP, WATCH  # noqa: E402
from kite_with import AHEAD, FLIGHT, GIVEN, SKY, THEIRS, here  # noqa: E402

SAVED = next(line.strip()[len('f.run("'):-len('")')] for line in (Path(__file__).parent / "kite_along.py").read_text().splitlines() if "session.project.notSaved = false" in line).replace('\\"', '"')
# The friend's voice looked for in the mix that was sent, on its beats: how alike, at the best of a small shift.
ALIKE = r"""await (async () => { const sound = await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(await globalThis.mockUpload.arrayBuffer()); const x = sound.getChannelData(0); const y = window.friendVoice;
    const zero = globalThis.mockShareBody.beatZeroSeconds; let best = 0; const N = 48000 * 4, from = Math.round((zero + 4) * 48000), at = Math.round((AHEAD + 4) * 48000);
    for (let d = -3000; d <= 3000; d += 4) { let xy = 0, xx = 0, yy = 0; for (let i = 0; i < N; i += 16) { const a = x[from + i] ?? 0, b = y[at + d + i] ?? 0; xy += a * b; xx += a * a; yy += b * b; } const s = xy / Math.sqrt(xx * yy || 1); if (Math.abs(s) > Math.abs(best)) best = s; }
    return Math.round(best * 1000) / 1000; })()""".replace("AHEAD", str(AHEAD))

CARD = "document.querySelector('[data-kite-part-card]')"
YOURS = "document.querySelector('[data-kite-your-part]')"  # their part, named, on its way by itself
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


def on_a_side(f, width, lang, name):
    """A phone on its side: "Hear you both" and "Send to Dana" share a row, a screen reader hears the full words, and the card has nothing to scroll, or its last line alone on the smallest."""
    got = f.js("""(() => { const c = document.querySelector('[data-kite-together]'), [hear, send] = c.querySelectorAll('.is-main > .fly-btn'), [short, full] = send.querySelectorAll('span'), of = (b) => b.getBoundingClientRect(); const again = c.querySelector('[data-kite-again]');
        return { row: of(hear).top === of(send).top, high: [hear.offsetHeight, send.offsetHeight], short: short.innerText, hidden: short.ariaHidden, full: full.textContent, cut: short.scrollWidth > short.clientWidth, dots: getComputedStyle(short).textOverflow, hearCut: hear.scrollWidth > hear.clientWidth,
            wide: short.clientWidth, over: c.scrollHeight - c.clientHeight, again: of(again).bottom <= Math.min(innerHeight, of(c).bottom), next: !!c.querySelector('.fly-next') }; })()""")
    print(f"  {f.size}: on its side, {width}, {lang}, {name}: {got}")
    assert got["row"] and max(got["high"]) <= 48 and not got["hearCut"], f"two buttons on one row: {got}"
    assert got["short"] == t(f, "kite.with.sendTo", {"name": name}) and got["hidden"] == "true" and got["full"] == t(f, "kite.with.sendPart", {"name": name}), got
    assert name != "Dana" or not got["cut"], f"a short name is whole: {got}"
    assert got["dots"] == "ellipsis" and got["wide"] >= 70, f"a long name ends in dots: {got}"
    assert got["over"] <= (0 if width > 600 else 48) and got["again"], f"the card scrolls {got['over']} px at {width}, {lang}: {got}"


def sent_back(f):
    """Beside "Hear you both", their own part to send: one voice, one plane, with its rings, and nothing of the friend's."""
    both = f.js("[...document.querySelectorAll('[data-kite-together] .is-main > .fly-btn')].map((b) => [Object.keys(b.dataset)[0], b.disabled, b.offsetHeight, b.scrollWidth - b.clientWidth])")
    assert [b[0] for b in both] == ["kiteWatch", "kiteShare"] and all(not b[1] and b[2] >= 44 and b[3] <= 0 for b in both), f"to hear both, and to send their own: {both}"
    # It says whom it's for, by the name they go by; a name no button holds, and a friend with none, leave it "Share your part".
    named = f.js("""(async () => { const said = () => document.querySelector('[data-kite-together] [data-kite-share]').innerText.trim(), was = game.ui.friend.name, all = [said()];
        for (const name of ['Bartholomew-James Whitlo', 'Bartholomew-James Whitlock', null]) { game.ui.friend.name = name; await new Promise((r) => setTimeout(r, 200)); all.push(said()); }
        game.ui.friend.name = was; return all; })()""")
    assert named == ["Send your part to Dana", "Send your part to Bartholomew-James Whitlo", "Share your part", "Share your part"], f"whom it's for: {named}"
    for width, height in [(844, 390), (568, 320), (320, 568), (390, 844)] if f.size == "phone" else []:
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2, "mobile": True})
        for lang, name in (("es", "Dana"), ("es", "Bartholomew-James Whitlo"), ("en", "Bartholomew-James Whitlo"), ("en", "Dana")):
            f.run(f"await (await import('/js/i18n.js')).loadLanguage(['{lang}']); game.ui.friend.name = '{name}'; await new Promise((r) => setTimeout(r, 800));")
            f.shot(f"end-{width}-{lang}-{name[:4].lower()}")
            card = f.js("(() => { const c = document.querySelector('[data-kite-together]'), r = c.getBoundingClientRect(); return [[...c.querySelectorAll('.is-main > .fly-btn')].every((b) => { const q = b.getBoundingClientRect(); return q.left >= r.left && q.right <= r.right && b.scrollWidth <= b.clientWidth && b.offsetWidth <= b.parentElement.clientWidth; }), c.scrollWidth - c.clientWidth]; })()")
            assert card[0] and card[1] <= 0, f"the end card at {width}, {lang}, {name}: {card}"
            if height < 500:
                on_a_side(f, width, lang, name)
    # The mock has no account to save to: the project as the account would have it, so sharing goes on (kite_along.py).
    f.run(SAVED)
    f.run("sessionStorage.setItem('stackapella.mockFlightShares', '1'); const { account } = await import('/js/stores/account.js'); account.config = { ...account.config, flightShares: true }; globalThis.mockShareBody = null; document.querySelector('[data-kite-share]').click()")
    f.wait("document.querySelector('[data-share-create]:not(:disabled)')", what="Share")
    f.shot("share")
    assert "Send your part to Dana" in f.js("document.querySelector('[data-share]').closest('[role=dialog]').innerText"), "the sheet goes on with whom it's for"
    f.run("document.querySelector('[data-share-create]').click()")
    f.wait("globalThis.mockShareBody && document.querySelector('[data-share-copy]')", timeout=90, what="the link made")
    sent = f.js("mockShareBody")
    print(f"  {f.size}: sent { {k: v for k, v in sent['flight'].items() if k != 'line'} }")
    assert sent["flight"]["part"] == "alto" and set(sent["flight"]["rings"]) <= set("cm") and not sent["flight"].get("with") and "Dana" not in str(sent), "their own part, and nobody else's"
    alike = f.js(ALIKE)
    print(f"  {f.size}: the friend's voice in what was sent: {alike}")
    assert abs(alike) < 0.15, f"the friend's voice is in it: {alike}"
    f.press("Escape")
    f.wait("!document.querySelector('[data-share-copy]') && document.activeElement?.hasAttribute('data-kite-share')", what="their card again")
    assert "Dana" not in f.js("document.querySelector('[data-kite-stays]').innerText"), "it's said to be shared now"
    # The same card where nobody was heard (kite_unheard.py flies one): both to hear, and nothing to send.
    f.run("window.praised = game.ui.result.praise; game.ui.result.praise = { ...praised, unheard: true, line: 'kite.praise.quiet' }; await new Promise((r) => setTimeout(r, 400))")
    left = f.js("[...document.querySelectorAll('[data-kite-together] .is-main > .fly-btn')].map((b) => Object.keys(b.dataset)[0])")
    assert left == ["kiteWatch"] and f.js("!!document.querySelector('[data-kite-together] [data-kite-unheard]')"), f"nobody was heard, and still offered: {left}"
    f.shot("end-unheard")
    f.run("game.ui.result.praise = window.praised; await new Promise((r) => setTimeout(r, 400))")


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
    # And for who would only like to try the game, the song with nobody: a third way in the same card, outlined, whole on every screen.
    turns = [None] if f.size != "phone" else [(844, 390), (667, 375), (320, 568), (390, 844)]
    for turn in turns:
        if turn:
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": turn[0], "height": turn[1], "deviceScaleFactor": 2, "mobile": True})
            f.run("await new Promise((r) => setTimeout(r, 900))")
            f.shot(f"ways-{turn[0]}")
        third = f.js("(() => { const card = document.querySelector('[data-kite-say]'), one = card.querySelector('[data-kite-alone]'), r = one?.getBoundingClientRect(); return one && [one.className.includes('is-line'), Math.round(r.height), card.scrollHeight - card.clientHeight, Math.round(document.querySelector('[data-kite-foot]').getBoundingClientRect().top - card.getBoundingClientRect().bottom), document.querySelectorAll('[data-kite-alone]').length]; })()")
        assert third and third[0] and third[1] >= 44 and third[2] <= 1 and third[3] >= 0 and third[4] == 1, f"{turn}: flying it yourself, in the card: {third}"
    f.no_sideways("the two ways")
    f.shot("ways")

    # Any comfortable note: the part that suits it, and another in a tap.
    # From here to the end card the focus is always somewhere in the game (round 2 of the strict look, 2026-12-27: it fell to the page's own beginning twice).
    f.run("window.fell = []; const look = () => { if (document.activeElement === document.body) fell.push(document.querySelector('[data-kite]')?.dataset.kite); requestAnimationFrame(look); }; const go = document.querySelector('[data-kite-start-button=rings]'); go.focus(); look(); go.click();")
    f.wait(f"{PHASE} === 'tone'", timeout=20, what="any comfortable note")
    f.run(HIGHER)
    f.wait(YOURS, timeout=20, what="the part found, and named")
    f.run(HUSH)
    assert "Alto" in f.js(f"{YOURS}.innerText") and f.js("game.course().shift") == FLIGHT["shift"], f"{f.js(YOURS + '.innerText')}, in their key"
    alto = f.js(PITCHES)
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="its rings painted")
    f.no_sideways("the part")
    f.shot("yours")
    # Nothing to choose: the count comes by itself. The others are on a small link until then, on the card that waits for Start.
    f.run("document.querySelector('[data-kite-other-parts]').click()")
    f.wait(CARD, what="every part to choose from")
    f.run("await new Promise((r) => setTimeout(r, 5000))")
    assert f.js(PHASE) == "part" and f.js(PART) == "alto", "it set off while they were choosing"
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
    fell = f.js("window.fell")
    assert len(fell) <= 8, f"the focus was nowhere in {len(fell)} frames: {sorted(set(fell))}"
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
    sent_back(f)

    # Again: the same part, with no note asked for; and freely, with no rings.
    f.run("document.querySelector('[data-kite-end] [data-kite-again]').click()")
    f.wait(f"{YOURS}?.innerText.includes('Alto')", timeout=60, what="the part again, their note known")
    f.wait(f"{PHASE} === 'flying' && !game.course().free", timeout=60, what="off by itself")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait(f"{PHASE} === 'ready' && document.querySelector('[data-kite-start-button=rings]')", timeout=30, what="the start, the two ways")
    f.run("document.querySelector('[data-kite-start-button=rings]').click()")
    f.wait(YOURS, timeout=60, what="the part once more")
    f.run("document.querySelector('[data-kite-other-parts]').click()")
    f.wait(CARD, what="every part")
    f.run("document.querySelector('[data-kite-part-free]').click()")
    f.wait(f"{PHASE} === 'flying' && game.course().free", timeout=60, what="flying free")


if __name__ == "__main__":
    run("kite_rings", journey)
