"""A flight with a second voice of their own, sung along freely, given to a friend (docs/fly-replay-plan.md, "Voices of your own"; js/views/kite.js, shareFlight),
against the mock: the link is made and the video saved, and both voices are heard in each. The first voice leads such a flight, as it alone has rings, and until
2026-12-25 neither could be made of one. The link is then opened as a friend opens it: the page's own markup (server/resources/views/public/flight.blade.php)
and script, given what was sent, with both planes. The second voice sings a quarter tone off every note there is, so nothing else in the mix is taken for it.
"""
import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402
from kite_layers import CARD, over  # noqa: E402
from kite_watch import FIND, WATCH  # noqa: E402

WEB = Path(__file__).resolve().parents[2]
SONG = "twinkle-twinkle-little-star"
OFF = 3.5  # half steps from the first voice to the second
ALONG = SING.replace("hz(midi)", f"hz(midi + {OFF})")
FLIGHT = "document.querySelector('[data-flight]')?.dataset.flight"
KEEP = "(await caches.open('kite-along'))"
# How loud each voice is in a sound: at the middle of each long note, its own pitch against the space beside it. `from` is where the song's first beat is; null looks for it.
VOICES = r"""window.voicesIn = async (blob, notes, spb, from) => {
    const sound = await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(await blob.arrayBuffer()); const x = sound.getChannelData(0); const N = 9600;
    const hz = (m) => 440 * 2 ** ((m - 69) / 12);
    const level = (at, f) => { const i0 = Math.round(at * 48000 - N / 2); if (i0 < 0 || i0 + N > x.length) return 0; let c = 0, s = 0;
        for (let i = 0; i < N; i += 1) { const w = 1 - Math.cos(2 * Math.PI * i / N); const a = 2 * Math.PI * f * i / 48000; c += w * x[i0 + i] * Math.cos(a); s += w * x[i0 + i] * Math.sin(a); } return Math.hypot(c, s) / N * 2; };
    const middle = (all) => all.sort((a, b) => a - b)[Math.floor(all.length / 2)];
    const long = notes.filter(([, length]) => length * spb > 0.4);
    const heard = (start, by) => middle(long.map(([beat, length, midi]) => level(start + (beat + length / 2) * spb, hz(midi + by))));
    if (from === null) { let best = -1; for (let at = 0; at < 9; at += 0.15) { const v = heard(at, OFF); if (v > best) [best, from] = [v, at]; } }
    return { first: heard(from, 0), second: heard(from, OFF), beside: heard(from, OFF + 2), from, seconds: sound.duration, notes: long.length };
};""".replace("OFF", str(OFF))


def both(f, sound, notes, start, what):
    f.js(f"void ({VOICES.rstrip(';')})")
    got = f.js(f"await voicesIn({sound}, {json.dumps(notes)}, {f.spb}, {json.dumps(start)})")
    print(f"  {f.size}: {what}: { {k: round(v, 4) for k, v in got.items()} }")
    assert got["second"] > 0.01 and got["second"] > 8 * got["beside"], f"{what}: the voice sung along isn't in it: {got}"
    assert 0.4 < got["first"] / got["second"] < 2.5, f"{what}: one voice is lost under the other: {got}"


def page_of(flight, title):
    """The flight's page as the server makes it, of its own section: what Blade puts in is put in here, and both ways of each choice are left out."""
    view = (WEB.parent / "server/resources/views/public/flight.blade.php").read_text()
    section = re.sub(r"\{\{--.*?--\}\}", "", view[view.index("<section aria-labelledby"):], flags=re.S)
    section = section[:section.index("</section>") + len("</section>")]
    section = re.sub(r"@if \(\$links.*?@endif", "", section, flags=re.S)
    section = section.replace("{{ $harmony['audioUrl'] }}", "SOUND").replace("{{ $harmony['audioType'] }}", "audio/wav").replace("{{ $harmony['title'] }}", title)
    section = section.replace("{{ $painting['tall'] }}", "/icons/icon-512.png").replace("{{ $painting['wide'] }}", "/icons/icon-512.png")
    section = section.replace("@json($flight)", json.dumps(flight).replace("<", "\\u003c"))
    section = re.sub(r"@include\([^\n]*?\]\)|@(?:if|elseif) \([^\n]*\)$|@if \(\$harmony\['plusBadge'\]\)|@(?:else|endif)\b", "", section, flags=re.M)
    section = re.sub(r"\{\{.*?\}\}|\{!!.*?!!\}", "words", section, flags=re.S)
    maps = re.search(r'<script type="importmap">.*?</script>', (WEB / "index.html").read_text(), re.S)[0]
    return f'<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1">{maps}<link rel="stylesheet" href="/css/app.css"><link rel="stylesheet" href="/css/flight.css"></head><body><main>{section}</main><script type="module" src="/js/public/flight-page.js"></script></body></html>'


def opened_by_a_friend(f, sent, notes):
    f.expected_errors.append("/api/counts")  # the page is not the app: it asks the server itself, and there is none here
    flight = {k: v for k, v in sent["flight"].items() if k != "won"}
    flight["with"] = [{k: v for k, v in one.items() if k != "partId"} for one in flight["with"]]
    song = json.loads((WEB / f"templates/{SONG}.json").read_text())
    data = {**flight, "template": {"id": SONG, "version": song.get("version", 1)}, "song": song, "beatZeroSeconds": sent["beatZeroSeconds"]}
    f.go("/tests/chord-demo.html?blank=1", "document.readyState === 'complete'")
    f.run(f"const sound = URL.createObjectURL(await (await {KEEP}.match('/sound')).blob()); const page = {json.dumps(page_of(data, 'Twinkle'))}; document.open(); document.write(page.replaceAll('SOUND', sound)); document.close();")
    f.wait(f"{FLIGHT} === 'ready' && document.querySelector('[data-flight]').hasAttribute('data-drawn')", timeout=60, what="the friend's page, painted")
    f.shot("friend-cover")
    f.run("document.querySelector('[data-play]').click()")
    f.wait(f"{FLIGHT} === 'playing' && document.querySelector('[data-audio]').currentTime > 9", timeout=40, what="it plays for the friend")
    f.shot("friend-hears")
    playing = f.js("(({ muted, volume, paused, currentSrc }) => ({ muted, volume, paused, sound: currentSrc.slice(0, 5) }))(document.querySelector('[data-audio]'))")
    assert playing == {"muted": False, "volume": 1, "paused": False, "sound": "blob:"}, playing
    both(f, "await (await fetch(document.querySelector('[data-audio]').currentSrc)).blob()", notes, sent["beatZeroSeconds"], "the friend's page")


def saved_as_a_video(f, notes):
    # The short one first, which made itself: both voices in the song's last notes, and both planes.
    f.wait("document.querySelector('[data-flight-sides] [data-short-video] a[download$=\".mp4\"]')", timeout=120, what="the short video beside the link")
    last = [[beat - notes[-5][0], length, midi] for beat, length, midi, *_ in notes[-5:]]
    both(f, "await (await fetch(document.querySelector('[data-short-video] a[download]').href)).blob()", last, None, "the short video")
    seen_at(f, 2, "short-at-2")
    seen_at(f, "v.duration - 0.2", "short-at-the-end")
    f.run("document.querySelector('[data-save-whole]').click()")
    f.wait("document.querySelector('[data-flight-filming]')", what="the video begun")
    f.wait("document.querySelector('a[download$=\".mp4\"]')", timeout=150, what="the video")
    f.shot("video-ready")
    both(f, "await (await fetch(document.querySelector('a[download$=\".mp4\"]').href)).blob()", notes, None, "the video")
    seen_at(f, 12, "video-at-12")


def seen_at(f, at, label):
    """A moment of it, to be looked at: both planes are in the picture."""
    f.run("""const v = Object.assign(document.createElement('video'), { muted: true, src: document.querySelector('a[download$=".mp4"]').href, id: 'seen' }); v.style.cssText = 'position:fixed;inset:0;z-index:99999;height:100%;background:#000';
        document.body.append(v); await new Promise((ok) => { v.onloadeddata = ok; }); v.currentTime = AT; await new Promise((ok) => { v.onseeked = ok; });""".replace("AT", str(at)))
    f.shot(label)
    f.run("document.querySelector('#seen').remove()")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("sessionStorage.setItem('stackapella.mockFlySong', '1'); sessionStorage.setItem('stackapella.mockFlightShares', '1')")
    f.go(f"/fly-the-song?song={SONG}&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.js(FIND)
    lift_off(f)
    f.js(SING)
    f.wait(CARD, timeout=120, what="the first voice kept")
    over(f, "[data-kite-again]", "again")
    f.run("document.querySelector('[data-kite-start-button=free]').click()")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=60, what="the count-in")
    f.js(ALONG)
    notes, f.spb = f.js(f"JSON.parse({ROOT}.dataset.kiteNotes)"), f.js(f"Number({ROOT}.dataset.kiteSpb)")
    f.wait(f"{WATCH} === 'playing'", timeout=90, what="both together, by themselves")
    f.press("Escape")
    f.wait(f"{CARD} && document.querySelector('[data-kite-layers=\"2\"]')", timeout=60, what="the card with both")

    # The mock has no account to save to: the project as the account would have it, so sharing goes on.
    f.run("const { session } = await import('/js/stores/session.js'); const db = await import('/js/db.js'); session.project.version = Math.max(1, session.project.version || 0); session.project.notSaved = false; const p = await db.get('projects', session.project.id); await db.put('projects', { ...p, version: Math.max(1, p.version || 0), notSaved: false });")
    f.run("const { account } = await import('/js/stores/account.js'); account.me = { ...account.me, plan: 'plus' }; globalThis.mockShareBody = null; document.querySelector('[data-kite-share]').click()")
    f.wait("document.querySelector('[data-share-create]:not(:disabled)')", what="Share")
    f.run("document.querySelector('[data-share-create]').click()")
    f.wait("globalThis.mockShareBody && document.querySelector('[data-share-copy]')", timeout=60, what="the link made")
    sent = f.js("mockShareBody")
    assert sent["flight"]["part"] and sent["flight"]["rings"], "the voice with rings leads"
    assert [one["part"] for one in sent["flight"]["with"]] == [None], "one voice beside it, sung freely"
    assert sent["partId"] != sent["flight"]["with"][0]["partId"], "each voice is its own part"
    f.run(f"await {KEEP}.put('/sound', new Response(globalThis.mockUpload));")
    if os.environ.get("FLOW_FILM", "phone") == f.size:
        saved_as_a_video(f, notes)
    opened_by_a_friend(f, sent, notes)


if __name__ == "__main__":
    run("kite_along", journey)
