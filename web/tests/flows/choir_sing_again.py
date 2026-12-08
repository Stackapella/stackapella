"""Stop and sing again while an AI choir is being made (2026-11-30: a real singer's song was deleted by a tap in its wait,
without a word): it always asks first, Keep it the safe answer. In the wait it says nothing is used yet; once begun, that
it still counts, decided from the song as the server has it now, never the app's older copy. Keep it keeps the song;
Sing again deletes it, and the choir's page is ready to start.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects  # noqa: E402
from own_choir_take import loopback, sent, to_take  # noqa: E402

CHOIR = "(await import('/js/own-choir.js')).ownChoir"
DIALOG = "document.querySelector('[role=dialog] form')"


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def asked(f, body, what):
    f.run("document.querySelector('[data-choir-sing-again]').click()")
    f.wait(f"{DIALOG} && document.querySelector('[role=dialog]').textContent.includes({json.dumps(t(f, 'choirWait.stop.title'))})", what=what)
    said = f.js("document.querySelector('[role=dialog] form p').textContent.trim()")
    assert said == body, f"{what}: {said}"
    assert f.js("document.activeElement?.textContent.trim()") == t(f, "choirWait.stop.keep"), "Keep it isn't the answer ready"


def journey(f):
    to_take(f)
    f.mic_checked()
    loopback(f)
    sent(f)
    song = f.js(f"{CHOIR}.data.requests[0].id")
    # In line, not begun: asked, nothing used yet; Keep it keeps the song.
    f.run("""const { api } = await import('/js/api.js'); window.realShow = api.ownChoir.show;
        api.ownChoir.show = async (...a) => { const answer = await window.realShow(...a); for (const r of answer.data.requests) Object.assign(r, { status: 'queued', claimedAt: null, progress: (r.progress ?? []).map((p) => ({ ...p, status: 'waiting' })) }); return answer; };
        await (await import('/js/own-choir.js')).loadOwnChoir({ force: true });""")
    asked(f, t(f, "choirWait.stop.bodyHold"), "the question, in the wait")
    f.no_sideways("Sing again's question")
    f.shot("hold-ask")
    f.click(t(f, "choirWait.stop.keep"))
    f.wait(f"!{DIALOG}", what="the question closed")
    assert f.js(f"{CHOIR}.data.requests.some((r) => r.id === {json.dumps(song)})"), "Keep it deleted the song"
    # Begun, with the app's own copy older than the server's (it said "queued", nothing claimed): still asked, saying it counts.
    f.run("(await import('/js/api.js')).api.ownChoir.show = window.realShow")
    f.wait(f"(async () => (await (await import('/js/own-choir.js')).loadOwnChoir({{ force: true }}), {CHOIR}.data.requests[0]?.claimedAt || {CHOIR}.data.requests[0]?.status === 'rendering'))()", timeout=20, what="the song begun")
    # A free singer isn't offered it once it's begun: there'd be no choir left to make from a new take.
    f.wait("!document.querySelector('[data-choir-sing-again]')", what="no Stop and sing again once begun, without Plus")
    f.run(f"const r = {CHOIR}.data.requests[0]; Object.assign(r, {{ claimedAt: null, status: 'queued', progress: r.progress.map((p) => ({{ ...p, status: 'waiting' }})) }});")
    asked(f, t(f, "choirWait.stop.bodyFree"), "the question once begun, from the server's song")
    f.shot("begun-ask")
    f.click(t(f, "choirWait.stop.keep"))
    f.wait(f"!{DIALOG}", what="the question closed")
    assert f.js(f"{CHOIR}.data.requests.some((r) => r.id === {json.dumps(song)})"), "Keep it deleted the begun song"
    # (From the app's older copy again: the button is there until it hears that it's begun.)
    f.run(f"const r = {CHOIR}.data.requests[0]; Object.assign(r, {{ claimedAt: null, status: 'queued', progress: r.progress.map((p) => ({{ ...p, status: 'waiting' }})) }});")
    f.wait("document.querySelector('[data-choir-sing-again]')", what="Stop and sing again")
    # Sing again: the song goes, and a new take starts.
    f.run("document.querySelector('[data-choir-sing-again]').click()")
    f.wait(DIALOG, what="the question again")
    f.run(f"{DIALOG}.requestSubmit()")
    f.wait(f"!{CHOIR}.data.requests.some((r) => r.id === {json.dumps(song)})", timeout=20, what="the song deleted")
    f.wait("document.querySelector('[data-choir-start]')", what="Start singing again")
    clear_projects(f)


if __name__ == "__main__":
    run("choir_sing_again", journey)
