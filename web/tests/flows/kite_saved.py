"""What the game says of the recording, and Delete (docs/kite-game-plan.md, "The recording is said, and can be deleted"), against the mock. Until the first
flight is done the start says the singing is recorded and where it's kept, a guest's on this device until they sign in; afterwards never again. The end
card says where it is, by link once it's shared, and Delete asks once on a card of its own: Keep it goes back; Delete it takes the recording, its
score, its best and its flight off the device, and leaves the account's to go with its links (the outbox's deleteTake; tests/sync.test.js sends it).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, SING, lift_off, listen_on  # noqa: E402

RECORDED = "document.querySelector('[data-kite-recorded]')?.textContent.trim() ?? null"
SAVED = "document.querySelector('[data-kite-saved] .fly-foot-words')?.textContent.trim() ?? null"
END = "document.querySelector('[data-kite-end]')"
ASKED = "document.querySelector('[data-kite-deleting]')"
ACCOUNT = "const { account } = await import('/js/stores/account.js');"
FLOWN = """(async () => { const db = await import('/js/db.js'); const parts = await db.all('parts'); const sung = parts.filter((p) => p.takeId); return { takes: sung.map((p) => [p.id, p.takeId, !!p.flight, p.syncedTakeId ?? null]),
    sounds: (await Promise.all(parts.map((p) => db.getAudio(p.id)))).filter(Boolean).length, waiting: (await db.all('outbox')).filter((e) => e.kind === 'deleteTake').map((e) => e.targetId) }; })()"""


def small(f, card, most=300):
    f.wait(f"{card}.getBoundingClientRect().bottom <= innerHeight", timeout=45, what="the card, settled where it stays")  # on a phone it opens halfway about 6.5 s after the song, and the rest once the plane is down
    box = f.js(f"(() => {{ const r = {card}.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight]; }})()")
    badge = 38 if f.js("!!document.querySelector('[data-kite-badge]')") else 0  # a new badge has a line of its own on the card, that once
    assert box[0] >= 0 and box[2] <= box[4] and box[3] <= box[5] and box[3] - box[1] < most + badge, f"{f.size}: the card's place: {box}"
    tight = f.js(f"[...{card}.querySelectorAll('button, a')].filter((b) => b.offsetHeight < 36).map((b) => b.textContent)")
    assert not tight, f"hard to tap: {tight}"
    return round(box[3] - box[1])


def fly(f):
    lift_off(f)
    f.js(SING)
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")
    f.wait("document.querySelector('[data-kite-delete]:not(:disabled)')", timeout=15, what="the take kept")
    f.run("await new Promise((r) => setTimeout(r, 900))")


def told_first(f):
    """Nothing answered yet: that the singing is recorded is said at the foot of the question that comes before the mic, whole on the screen, and once."""
    f.run("sessionStorage.removeItem('stackapella.headphones'); localStorage.removeItem('stackapella.flight.sound')")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    assert f.js(RECORDED) is None, "the first start says only what it takes to begin"
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'route'", what="how are you listening?")
    f.run("await new Promise((r) => setTimeout(r, 600))")
    assert f.js(RECORDED) == t(f, "kite.recorded.account"), f"said there, in the same words: {f.js(RECORDED)}"
    seen = f.js("(() => { const line = document.querySelector('[data-kite-recorded]'); const r = line.getBoundingClientRect(); return [r.top >= 0 && r.bottom <= innerHeight && line.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)), document.querySelector('[data-fly-sheet]').getAttribute('aria-describedby') === line.id]; })()")
    assert seen == [True, True], f"in sight without a scroll, and read with the question: {seen}"
    assert not f.js("(await import('/js/audio.js')).engine.mic"), "the mic was opened before it was said"
    f.shot("told")
    listen_on(f, "wired")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="answered, the first note")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait(f"{PHASE} === 'ready'", what="the start again")
    assert f.js(RECORDED) is None, "said once"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    told_first(f)
    f.run(HEADPHONES)
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    f.run("await new Promise((r) => setTimeout(r, 900))")
    assert f.js(RECORDED) == t(f, "kite.recorded.account")
    f.no_sideways("the start")
    f.shot("start")
    # A guest, once the game is open to them.
    f.run(f"{ACCOUNT} window.me = account.me; account.config = {{ ...account.config, flySong: true, flightShares: true }}; account.me = null;")
    f.wait(f"({RECORDED}) === {json.dumps(t(f, 'kite.recorded.guest').replace('**', ''))}", what="a guest's words")
    f.shot("start-guest")
    f.run(f"{ACCOUNT} account.me = {{ ...window.me, emailVerified: false }};")
    f.wait(f"({RECORDED}) === {json.dumps(t(f, 'kite.recorded.here'))}", what="nothing goes to an account whose email isn't confirmed")
    f.run(f"{ACCOUNT} account.me = window.me;")

    fly(f)
    assert f.js(SAVED) == t(f, "kite.saved.account")
    print(f"  {f.size}: the end card is {small(f, END, 610)} px tall")
    f.no_sideways("the end")
    f.shot("end")
    assert not f.js("!!document.querySelector('[data-kite-new-best]')"), "a first flight has nothing to beat"
    f.run(f"{ACCOUNT} account.me = null;")
    f.wait(f"({SAVED}) === {json.dumps(t(f, 'kite.saved.here'))}", what="a guest's end, its invitation the one ask")
    f.wait("document.querySelector('[data-kite-invite]')", what="a guest's invitation")
    small(f, END, 610)  # with the invitation, whose words take two lines and have air
    f.shot("end-guest")
    f.run(f"{ACCOUNT} account.me = window.me;")

    # Asked once; kept by the button, and by Escape.
    f.run("document.querySelector('[data-kite-delete]').click()")
    f.wait(ASKED, what="asked")
    assert t(f, "kite.delete.gone") in f.js(f"{ASKED}.textContent"), "the account hasn't got it: nothing would bring it back"
    f.wait("document.activeElement?.hasAttribute('data-kite-keep')", what="the focus on Keep it")
    f.press("Escape")
    f.wait(f"!{ASKED} && {END} && document.activeElement?.hasAttribute('data-kite-delete')", what="kept: the end card again")
    had = f.js(FLOWN)
    assert len(had["takes"]) == 1 and had["sounds"] == 1 and had["takes"][0][2] and not had["waiting"], had

    # Shared by link: said, and Delete says the link goes.
    f.run("const { session } = await import('/js/stores/session.js'); const db = await import('/js/db.js'); session.project.version = Math.max(1, session.project.version || 0); session.project.notSaved = false; const p = await db.get('projects', session.project.id); await db.put('projects', { ...p, version: session.project.version, notSaved: false });")
    f.run("document.querySelector('[data-kite-share]').click()")
    f.wait("document.querySelector('form[data-share]')", what="the share sheet")
    f.wait("document.querySelector('[data-share-create]:not(:disabled)')", what="whether there's an earlier link")
    f.run("document.querySelector('[data-share-create]').click()")
    f.wait("document.querySelector('[data-share-done]')", timeout=60, what="the link")
    f.press("Escape")
    f.wait(f"({SAVED}) === {json.dumps(t(f, 'kite.saved.link'))}", what="shared by link")
    f.shot("end-shared")
    f.run(f"const db = await import('/js/db.js'); const p = await db.get('parts', '{had['takes'][0][0]}'); await db.put('parts', {{ ...p, syncedTakeId: p.takeId }});")
    f.run("document.querySelector('[data-kite-delete]').click()")
    f.wait(ASKED, what="asked again")
    f.run("await new Promise((r) => setTimeout(r, 900))")
    said = f.js(f"{ASKED}.textContent")
    assert f"{t(f, 'kite.delete.back')} {t(f, 'kite.delete.link')}" in said, said
    small(f, ASKED)
    f.no_sideways("asked")
    f.shot("delete")

    f.run("document.querySelector('[data-kite-delete-it]').click()")
    f.wait(f"{PHASE} === 'ready' && document.querySelector('[data-kite-deleted]')", timeout=30, what="gone, and the song there to fly again")
    left = f.js(FLOWN)
    assert not left["takes"] and not left["sounds"] and left["waiting"] == [had["takes"][0][1]], f"what's left of it: {left}"
    kept = f.js("JSON.parse(localStorage.getItem('stackapella.flight'))")
    assert kept["finished"] == 1 and not kept["best"], f"its best is gone, the count of flights isn't: {kept}"
    assert kept["deleted"] == 1 and f.js(RECORDED) == t(f, "kite.recorded.account"), "their only flight is deleted, so the next is their first again: it's said again"
    f.run("await new Promise((r) => setTimeout(r, 900))")
    f.no_sideways("the start again")
    f.shot("deleted")
    # And it isn't opened again by its address.
    f.go(f"/fly-the-song?flown={had['takes'][0][0]}", f"{PHASE} === 'ready'")
    assert not f.js(f"!!{END}"), "a deleted flight opened again"


if __name__ == "__main__":
    run("kite_saved", journey)
