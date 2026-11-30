"""Sing again once a take is sent for an AI choir (2026-11-30: a real singer's song was deleted by a tap in its wait,
without a word): it always asks first, Keep it the safe answer. In the wait it says nothing is used yet; once begun, that
it still counts, decided from the song as the server has it now, never the app's older copy. Keep it keeps the song;
Sing again deletes it and starts a new take.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, clear_projects  # noqa: E402
from own_choir_auto import to_hold  # noqa: E402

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
    to_hold(f)
    song = f.js(f"{CHOIR}.data.requests[0].id")
    # In the wait: asked, nothing used yet; Keep it keeps the song.
    asked(f, t(f, "choirWait.stop.bodyHold"), "the question, in the wait")
    f.no_sideways("Sing again's question")
    f.shot("hold-ask")
    f.click(t(f, "choirWait.stop.keep"))
    f.wait(f"!{DIALOG}", what="the question closed")
    assert f.js(f"{CHOIR}.data.requests.some((r) => r.id === {json.dumps(song)})"), "Keep it deleted the song"
    # Begun, with the app's own copy older than the server's (it said "queued", nothing claimed): still asked, saying it counts.
    f.run("document.querySelector('[data-choir-start-now]')?.click()")
    f.wait(f"(async () => (await (await import('/js/own-choir.js')).loadOwnChoir({{ force: true }}), {CHOIR}.data.requests[0]?.claimedAt))()", timeout=20, what="the song begun")
    f.run(f"const r = {CHOIR}.data.requests[0]; r.claimedAt = null; r.status = 'queued';")
    asked(f, t(f, "choirWait.stop.bodyFree"), "the question once begun, from the server's song")
    f.shot("begun-ask")
    f.click(t(f, "choirWait.stop.keep"))
    f.wait(f"!{DIALOG}", what="the question closed")
    assert f.js(f"{CHOIR}.data.requests.some((r) => r.id === {json.dumps(song)})"), "Keep it deleted the begun song"
    # Sing again: the song goes, and a new take starts.
    f.run("document.querySelector('[data-choir-sing-again]').click()")
    f.wait(DIALOG, what="the question again")
    f.run(f"{DIALOG}.requestSubmit()")
    f.wait(f"!{CHOIR}.data.requests.some((r) => r.id === {json.dumps(song)})", timeout=20, what="the song deleted")
    f.wait(f"!!{AUDIO}.engine.playing?.recording || !!document.querySelector('[data-headphones]')", timeout=30, what="a new take")
    f.press("Escape")
    clear_projects(f)


if __name__ == "__main__":
    run("choir_sing_again", journey)
