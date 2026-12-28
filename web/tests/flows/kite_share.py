"""A flight shared from its end card (docs/fly-replay-plan.md, steps 2 and 3; js/flight-share.js, js/flight-film.js), against the mock: with
`flight_shares` on, Share opens the share sheet every song has, and the link carries the flight (its line, its rings) with one part's sound.
Below it, letting friends sing along is Plus's, a button of its own; and once the browser's own trial has shown it can, the video offers Flight: without Plus it opens Plus's sheet and makes nothing. With Plus it's flown again as it's recorded, can be
stopped, says so when the recorder has stopped and tries again, and is an MP4 as tall as a phone (made to the end on one size, FLOW_FILM, the phone's unless asked: it takes as long as the song). With the switch off, Share is the
picture of the fireworks, as before.
"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, WHOLE_ONLY, lift_off, touched  # noqa: E402
from kite_watch import FIND  # noqa: E402
from kite_paper import no_seams  # noqa: E402
from share_looks import paper_sheet  # noqa: E402

SHEET = "document.querySelector('[data-plus-moment]')"
FILMING = "document.querySelector('[data-flight-filming]')"
# How many pictures the page holds: a phone has room for one.
PICTURES = """(() => { const made = new Set(); window.pictures = () => [...made].filter((gl) => !gl.isContextLost()).length; const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { const got = get.call(this, kind, ...rest); if (got && kind.startsWith('webgl')) made.add(got); return got; }; })()"""
ACCOUNT = "const { account } = await import('/js/stores/account.js');"


def buys(f):
    """Plus's sheet: the prices are the server's, what's worked out from them is right, and the plan picked is the one Checkout is asked for. Stripe's own page is never opened."""
    f.wait(f"{SHEET}.querySelectorAll('[role=radio]').length === 2", what="the two plans")
    f.run("globalThis.mockBodies = []; window.went = []; (await import('/js/stores/plan.js')).stripe.open = (url) => { window.went.push(url); return 'here'; };")
    cents = f.js("(async () => { const { plan, guessCurrency } = await import('/js/stores/plan.js'); const of = (i) => plan.prices.prices.find((p) => p.interval === i && p.currency === guessCurrency()).amountCents; return [of('year'), of('month')]; })()")
    (year, month), dollars = cents, lambda c: f"${c / 100:.2f}"
    said = f.js(f"[...{SHEET}.querySelectorAll('[role=radio]')].map((r) => r.innerText)")
    assert dollars(year) in said[0] and dollars(year / 12) in said[0] and f"{int(100 * (1 - year / (12 * month)))}%" in said[0] and dollars(month) in said[1] and "%" not in said[1], f"{cents}: {said}"
    for plan, price in (("month", month), ("year", year)):
        f.run(f"{SHEET}.querySelector('[data-plan={plan}]').click()")
        f.wait(f"{SHEET}.querySelector('[data-plan={plan}]').getAttribute('aria-checked') === 'true' && {SHEET}.querySelector('[data-plus-go]').innerText.includes({json.dumps(dollars(price))})", what=f"the button says the {plan}'s price")
        f.run(f"{SHEET}.querySelector('[data-plus-go]').click()")
        f.wait(f"window.went.length === {1 if plan == 'month' else 2} && !{SHEET}.querySelector('[data-plus-go]').disabled", what=f"Checkout for a {plan}")
        asked = f.js("globalThis.mockBodies.filter((b) => b.operation === 'billing.checkout').at(-1).body")
        assert asked["interval"] == plan and asked["moment"] == "video_flight", asked
    f.press("ArrowDown")  # nothing focused in the plans: the choice stays
    f.run(f"{SHEET}.querySelector('[data-plan=year]').focus()")
    f.press("ArrowDown")
    f.wait(f"document.activeElement?.dataset.plan === 'month' && document.activeElement.getAttribute('aria-checked') === 'true'", what="an arrow key picks the other plan")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": WHOLE_ONLY})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": PICTURES})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": "window.handed = []; navigator.share = async (what) => void window.handed.push(what);"})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run("localStorage.setItem('stackapella.flight', JSON.stringify({ best: { 'amazing-grace': { stars: 1, points: 1 } } }))")  # an earlier, poorer flight
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.run(f"{ACCOUNT} account.config = {{ ...account.config, flightShares: true, plusTeams: true }}; account.me = {{ ...account.me, plan: 'free' }};")
    lift_off(f)
    assert f.js(SING) == 35
    f.wait(f"{PHASE} === 'done'", timeout=80, what="the end of the song")
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=15, what="the take kept")
    assert f.js("!!document.querySelector('[data-kite-new-best]')"), "an earlier flight, beaten"
    # The mock has no account to save to: the project as the account would have it, so sharing goes on.
    f.run("const { session } = await import('/js/stores/session.js'); const db = await import('/js/db.js'); session.project.version = Math.max(1, session.project.version || 0); session.project.notSaved = false; const p = await db.get('projects', session.project.id); await db.put('projects', { ...p, version: session.project.version, notSaved: false });")
    # A name longer than its field is read from its start (a phone showed "winkle, Little Star", 2026-12-23), also when it's an earlier link's, which comes a moment after the window.
    f.run("const style = document.createElement('style'); style.id = 'short-field'; style.textContent = '#share-title { width: 5rem !important }'; document.head.append(style)")
    f.run("globalThis.mockShareBody = null; document.querySelector('[data-kite-share]').click()")
    f.wait("document.querySelector('form[data-share]')", what="the share sheet")
    f.wait("document.activeElement?.hasAttribute('data-share-card')", what="what friends will see comes first, with no keyboard over it")
    f.wait("document.querySelector('[data-share-create]:not(:disabled)')", what="whether there's an earlier link")
    f.run("document.querySelector('#share-title').focus()")
    f.run("await new Promise((r) => setTimeout(r, 300))")
    name = f.js("(() => { const n = document.querySelector('#share-title'); return { value: n.value, from: n.scrollLeft, over: n.scrollWidth - n.clientWidth }; })()")
    assert name["over"] > 0 and name["from"] == 0, f"the name's start is out of sight: {name}"
    f.run("document.querySelector('#short-field').remove()")
    assert not f.js("!!document.querySelector('form[data-share] [role=radiogroup]')"), "a flight is one part: nothing to choose"
    f.wait_text(t(f, "kite.share.anyone"))
    # "Sung by" begins as their own name, and a nickname is this link's alone: what friends will see says it at once, and it's what's sent.
    own = f.js(f"(async () => {{ {ACCOUNT} return account.me.name; }})()")
    assert f.js("document.querySelector('[data-share-by]').value") == own and own in f.js("document.querySelector('[data-share-card-who]').innerText"), "their own name to begin with"
    f.run("const by = document.querySelector('[data-share-by]'); by.value = 'Captain Kite'; by.dispatchEvent(new Event('input'))")
    f.wait("document.querySelector('[data-share-card-who]').innerText.includes('Captain Kite')", what="the nickname on the card")
    f.no_sideways("the share sheet")
    paper_sheet(f, "the share window")
    no_seams(f, "the share window", "body > .fixed > [role=dialog]")
    f.shot("sheet")
    touched(f, "the share window")
    # A server older than the app doesn't know the stars its end card gave: shared all the same, without them.
    f.run("const { api } = await import('/js/api.js'); const real = api.harmonies.create; globalThis.refusedShares = []; api.harmonies.create = (body) => 'won' in body.flight ? (refusedShares.push(body.flight.won), Promise.reject(Object.assign(new Error('Unprocessable'), { status: 422, code: 'validation_failed', errors: { flight: ['Unknown field.'] } }))) : real(body);")
    f.run("document.querySelector('[data-share-create]').click()")
    f.wait("document.querySelector('[data-share-done]')", timeout=60, what="the link")
    f.wait("document.querySelector('[data-flight-sides] [data-save-video]')", timeout=30, what="the video beside it")
    assert t(f, "kite.share.done") in f.js("document.querySelector('[role=dialog] header').innerText") and not f.js("!!document.querySelector('#share-guides')"), "a flight isn't offered for featuring"
    body = f.js("globalThis.mockShareBody")
    assert body["flight"]["land"] == 77 and body["flight"]["rings"] == f.js(f"{ROOT}.dataset.kiteRingStates").replace("t", "c"), body["flight"]
    refused = f.js("refusedShares")
    assert len(refused) == 1 and 0 <= refused[0] <= 3 and "won" not in body["flight"], f"an older server: {refused}, then {body['flight'].keys()}"
    assert body["sungBy"] == "Captain Kite" and f.js(f"(async () => {{ {ACCOUNT} return account.me.name; }})()") == own, "the name on this link, and the account's as it was"
    assert len(body["tracks"]) == 1 and body["beatZeroSeconds"] > 0, "one part's sound, and where its first beat is"

    # On a phone its own share sheet is the way to send it, in one button before Copy; at a computer the ways by name.
    if f.js("matchMedia('(pointer: coarse)').matches"):
        assert not f.js("!!document.querySelector('[data-share-send]')"), "no list of ways beside the phone's own"
        f.wait("document.activeElement?.hasAttribute('data-share-sheet')", what="sending it is next")
        f.run("window.handed = []; document.querySelector('[data-share-sheet]').click()")
        given = f.js("window.handed[0]")
        assert given and given["url"].endswith(f.js("document.querySelector('[data-share-address]').value")), f"the link itself: {given}"
    else:
        assert f.js("document.querySelectorAll('[data-share-send] .fly-send').length") == 5 and not f.js("!!document.querySelector('[data-share-sheet]')"), "the ways by name"

    # Friends singing along is Plus's too: asked for on its own button once there's a link, free for them, and after Not now it stays away.
    f.run("document.querySelector('[data-sing-along=plus]').click()")
    f.wait(SHEET, what="Plus's sheet, to sing along")
    assert f.js(f"{SHEET}.dataset.moment") == "flight_friends"
    f.wait_text(t(f, "kite.share.singAlongPlus"))
    f.no_sideways("Plus's sheet, to sing along")
    f.shot("along-plus")
    label = json.dumps(t(f, "common.notNow"))
    f.run(f"[...{SHEET}.querySelectorAll('button')].find((b) => b.textContent.includes({label})).click()")
    f.wait("document.querySelector('[data-share-done] input[readonly]')", what="back to the same link")
    assert not f.js("!!document.querySelector('[data-sing-along]')"), "asked again after Not now"

    # One video, the flight, with nothing to choose. The first is free, and says so, with no Plus mark; once it was another flight's, it's Plus's.
    f.wait("document.querySelector('[data-film-free]')", what="their first one is free")
    assert t(f, "home.plus") not in f.js("document.querySelector('[data-save-video]').textContent"), "the free one has no Plus mark"
    # The address is read from its start, the site's name, also when it's in focus, all of it chosen to copy.
    # So it is as the window opens, whether or not the page is in focus: with no focus there's no focus event.
    assert f.js("document.querySelector('[data-share-address]').scrollLeft") == 0, "the link opens at its address's end"
    f.chrome.send("Emulation.setFocusEmulationEnabled", {"enabled": True})
    field = f.js("(async () => { const e = document.querySelector('[data-share-address]'); e.blur(); e.focus(); await new Promise((r) => setTimeout(r, 200)); return [e.scrollLeft, e.selectionEnd - e.selectionStart === e.value.length, e.value]; })()")
    assert field[0] == 0 and field[1] and not field[2].startswith("http"), f"the link's address: {field}"
    f.run("document.querySelector('[data-share-film]').scrollIntoView({ block: 'center' })")
    f.shot("video-free")
    f.run(f"{ACCOUNT} account.config = {{ ...account.config, flightVideo: {{ take: '00000000-0000-4000-8000-000000000001', limit: 1 }} }};")
    f.wait("!document.querySelector('[data-film-free]')", what="the free one spent on another flight")
    assert not f.js("!!document.querySelector('[data-flight-sides] :is([data-video-layout], [data-video-preview], input[type=checkbox], [role=switch], select)')"), "a choice for a flight's video"
    assert f.js("JSON.parse(localStorage.getItem('stackapella.flightFilm')).works") is True, "the browser's own trial, kept"
    f.wait("/about 5[3-5] seconds/.test(document.querySelector('[data-share-film]').innerText)", what="how long it takes")
    assert t(f, "home.plus") in f.js("document.querySelector('[data-save-video]').textContent"), "the button says it's Plus"
    f.run("document.querySelector('[data-save-video]').scrollIntoView({ block: 'center' })")
    f.no_sideways("the link, and the video")
    paper_sheet(f, "the link, and the video")
    f.shot("video")
    f.run("document.querySelector('[data-save-video]').click()")
    f.wait(SHEET, what="Plus's sheet")
    assert f.js(f"{SHEET}.dataset.moment") == "video_flight" and not f.js(f"!!{FILMING}")
    paper_sheet(f, "Plus's sheet")
    f.no_sideways("Plus's sheet")
    f.shot("plus")
    buys(f)
    label = json.dumps(t(f, "common.notNow"))
    f.run(f"[...{SHEET}.querySelectorAll('button')].find((b) => b.textContent.includes({label})).click()")
    f.wait("document.querySelector('[data-save-video]')", what="back to the link")

    # With Plus: made here, and stopped when asked, with nothing of it left on the page.
    f.run(f"{ACCOUNT} account.me = {{ ...account.me, plan: 'plus' }};")
    f.wait("document.querySelector('[data-sing-along=on]')", what="with Plus the link says friends can sing along")
    # Never an empty black box where it's made (Hillel, 2026-12-25): its canvas is black until it's drawn on, so till then there's the flight's own picture.
    f.run(f"""window.boxes = []; document.querySelector('[data-save-video]').click();
        window.boxing = setInterval(() => {{ const box = {FILMING}; if (!box) return; const c = box.querySelector('canvas'); const still = box.querySelector('img');
            if (!c) return window.boxes.push(still?.complete && still.naturalWidth ? 'still' : 'nothing');
            const g = Object.assign(document.createElement('canvas'), {{ width: 9, height: 16 }}).getContext('2d'); g.drawImage(c, 0, 0, 9, 16);
            window.boxes.push(g.getImageData(0, 0, 9, 16).data.some((v, i) => i % 4 < 3 && v > 12) ? 'picture' : 'black'); }}, 60);""")
    f.wait(f"Number({FILMING}?.querySelector('[role=progressbar]').getAttribute('aria-valuenow')) >= 8", timeout=60, what="the film under way")
    boxes = f.js("(clearInterval(window.boxing), Object.entries(Object.groupBy(window.boxes, (b) => b)).map(([k, v]) => [k, v.length]))")
    assert {"still", "picture"} <= {k for k, _ in boxes} and "black" not in dict(boxes), f"what the box showed while the video was made: {boxes}"
    f.run(f"{FILMING}.scrollIntoView({{ block: 'center' }})")
    f.no_sideways("the film being made")
    assert f.js("window.pictures()") == (1 if f.size == "phone" else 2), f"{f.js('window.pictures()')} pictures at once while a video is made"
    f.shot("filming")
    f.run("document.querySelector('[data-flight-film-stop]').click()")
    f.wait("document.querySelector('[data-save-video]')", what="stopped, back to the choices")
    f.js(FIND)
    f.wait("game.ui.drawn && !document.querySelector('[data-flight-stand-in]') && window.pictures() === 1", timeout=30, what="the flight's own picture again, behind the window")
    assert f.js("document.querySelectorAll('body > canvas').length") == 0, "its canvas is left on the page"
    assert t(f, "home.plus") not in f.js("document.querySelector('[data-save-video]').textContent")
    f.expected_errors.append("The recorder gave nothing")
    # A recorder that stops giving anything: said within seconds, with a way to try again, and never a bar that sits still.
    f.run("""window.realData = Object.getOwnPropertyDescriptor(MediaRecorder.prototype, 'ondataavailable'); Object.defineProperty(MediaRecorder.prototype, 'ondataavailable', { configurable: true, set() {} });
        document.querySelector('[data-save-video]').click()""")
    f.wait("document.querySelector('[data-flight-film-failed]')", timeout=30, what="said that it stopped")
    f.run("Object.defineProperty(MediaRecorder.prototype, 'ondataavailable', window.realData); document.querySelector('[data-flight-film-failed]').scrollIntoView({ block: 'center' })")
    f.no_sideways("the video that stopped")
    f.shot("stopped")
    f.run("document.querySelector('[data-flight-film-retry]').click()")
    f.wait(f"Number({FILMING}?.querySelector('[role=progressbar]').getAttribute('aria-valuenow')) >= 3", timeout=60, what="tried again")
    # Stopped, and saved again at once: the one before it lets its own picture go first, and the game's waits for both.
    f.run("window.most = 0; const look = () => { window.most = Math.max(window.most, window.pictures()); if (window.most < 100) requestAnimationFrame(look); }; look(); document.querySelector('[data-flight-film-stop]').click()")
    f.wait("document.querySelector('[data-save-video]')", what="stopped")
    f.run("document.querySelector('[data-save-video]').click()")
    f.wait(f"Number({FILMING}?.querySelector('[role=progressbar]').getAttribute('aria-valuenow')) >= 3", timeout=60, what="saved again at once")
    most = f.js("window.most")
    f.run("window.most = 100")
    assert most == (1 if f.size == "phone" else 2), f"{most} pictures at once when a video is stopped and begun again"
    if os.environ.get("FLOW_FILM", "phone") == f.size:
        f.wait("document.querySelector('a[download$=\".mp4\"]')", timeout=120, what="the film")
        film = f.js("""(async () => { const url = document.querySelector('a[download$=".mp4"]').href; const blob = await (await fetch(url)).blob(); const v = document.createElement('video'); v.muted = true; v.src = url;
            await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; }); return { type: blob.type, bytes: blob.size, wide: v.videoWidth, tall: v.videoHeight, seconds: v.duration }; })()""")
        print(f"  {f.size}: {film}")
        assert film["type"] == "video/mp4" and (film["wide"], film["tall"]) == (1080, 1920) and film["bytes"] > 1_000_000, film
        f.run("document.querySelector('a[download$=\".mp4\"]').scrollIntoView({ block: 'center' })")
        f.shot("film-ready")
    else:
        f.run("document.querySelector('[data-flight-film-stop]').click()")  # the sheet doesn't close on a film being made
        f.wait("document.querySelector('[data-save-video]')", what="stopped again")

    # Closed: the end card, focus back on Share. With the switch off, the sheet never comes.
    f.press("Escape")
    f.wait(f"{PHASE} === 'done' && !document.querySelector('[data-share-done]')", what="back at the end card")
    f.wait("game.ui.drawn && window.pictures() === 1", timeout=30, what="its picture, at its end")
    f.run(f"{ACCOUNT} account.config = {{ ...account.config, flightShares: false }}; navigator.share = undefined; navigator.canShare = undefined; document.querySelector('[data-kite-share]').click(); await new Promise((r) => setTimeout(r, 1500));")
    assert not f.js("!!document.querySelector('form[data-share]')"), "the sheet came with the switch off"


if __name__ == "__main__":
    run("kite_share", journey)
