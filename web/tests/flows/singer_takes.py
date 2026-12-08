"""A singer's takes are never lost or mixed up (the singers' UX report, 2026-12-08), on My parts against the mock: one recorded
and not sent is still there after Skip, Back, the list, recording again (begun and stopped, or sung) and a reload, until it's
deleted or sent; while one is recorded, no other card can record or sound, and nothing leads away from it; a list that can't be
read again after Send, or while recording, changes nothing on screen; a call cuts a take off, says so, and the next records."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from singers_ask import SESSION, t  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
DRAFTS = "(await import('/js/beta-drafts.js')).drafts.list"
SITTING = "document.querySelector('[data-clip-sitting]')"
CARD = "document.querySelectorAll('[data-clip]')"


def my_parts(f):
    """My parts with three clips, from a fresh page; `globalThis.down` fails the list."""
    f.go("/beta?api=mock&scenario=&as=singer", "document.querySelector('main h1')")
    f.mic_checked()
    f.run(f"""const api = await import('/js/api.js'); const {{ mockFetch }} = await import('/js/api-mock.js');
        globalThis.down = false; globalThis.sentTakes = [];
        api.useTransport(async (url, init = {{}}) => {{
            if (init.operation === 'beta.parts.list' && globalThis.down) throw new TypeError('Failed to fetch');
            if (init.operation === 'beta.submissions.create') globalThis.sentTakes.push(JSON.parse(init.body).assignmentId);
            const answer = await mockFetch(url, init);
            if (init.operation !== 'beta.parts.list') return answer;
            const json = await answer.json();
            {SESSION}
            return new Response(JSON.stringify(json), {{ status: answer.status, headers: {{ 'Content-Type': 'application/json' }} }});
        }});
        const {{ navigate }} = await import('/js/router.js'); navigate('/settings'); await new Promise((r) => setTimeout(r, 300)); navigate('/beta');""")
    f.wait("document.querySelector('[data-clip-sit]')", what="the clips")
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")


def begin(f, where="document"):
    f.run(f"{where}.querySelector('[data-clip-record]').click()")
    f.wait("(await import('/js/audio.js')).engine.positionSeconds() > 0.2", timeout=12, what="recording")


def tone(f, seconds):
    f.run(f"""const {{ engine }} = {AUDIO}; const sr = engine.sampleRate;
        engine.preview(Float32Array.from({{ length: Math.round(sr * {seconds}) }}, (_, i) => 0.3 * Math.sin(2 * Math.PI * 220 * i / sr)), sr); await new Promise((r) => setTimeout(r, {int(seconds * 1000)} + 200));""")


def sing(f, where="document", seconds=2.4):
    """Record, sing a note over loopback, Done."""
    begin(f, where)
    tone(f, seconds)
    f.run(f"{where}.querySelector('[data-clip-done]').click()")
    f.wait(f"{where}.querySelector('[data-clip-record]') && !{where}.querySelector('[data-clip-done]')", what="the take")


def count(f):
    return f.js(f"{DRAFTS}.length")


def journey(f):
    my_parts(f)
    f.run(f"for (const d of [...{DRAFTS}]) await (await import('/js/beta-drafts.js')).dropDraft(d.id); for (const x of await (await import('/js/db.js')).all('betaTakes')) await (await import('/js/beta-outbox.js')).discard(x.id);")
    f.run("document.querySelector('[data-clip-sit]').click()")
    f.wait(f"{SITTING}?.querySelector('[data-clip-say]')", what="the first clip")

    # While it records, nothing leads away from it.
    begin(f)
    assert f.js(f"[...{SITTING}.querySelectorAll('[data-sitting-next], [data-sitting-back], [data-sitting-leave]')].every((b) => b.disabled)"), "a way to leave mid-take"
    f.shot("recording")
    f.run("document.querySelector('[data-clip-done]').click()")
    f.wait("!document.querySelector('[data-clip-done]')", what="done")
    f.run(f"for (const d of [...{DRAFTS}]) await (await import('/js/beta-drafts.js')).dropDraft(d.id)")

    # Recorded, not sent: there after Skip, Back, the list and a reload.
    sing(f, SITTING)
    f.wait("document.querySelector('[data-clip-send]')", what="Send")
    f.shot("recorded")
    f.run("document.querySelector('[data-sitting-next]').click()")
    f.wait(f"!{SITTING}.querySelector('[data-clip-say]')", what="the next")
    assert not f.js("!!document.querySelector('[data-clip-send]')"), "the first clip's take on the second"
    f.run("document.querySelector('[data-sitting-back]').click()")
    f.wait(f"{SITTING}.querySelector('[data-clip-say]') && document.querySelector('[data-clip-send]')", what="the take after Skip and Back")
    f.run("document.querySelector('[data-sitting-leave]').click()")
    f.wait(f"{CARD}.length === 3 && {CARD}[0].querySelector('[data-clip-send]')", what="the take in the list")
    my_parts(f)
    f.wait(f"{CARD}[0].querySelector('[data-clip-send]')", what="the take after a reload")
    assert not f.js("globalThis.sentTakes.length"), "sent by itself"

    # Recording again, stopped before it began: the first is still theirs. Sung again: both, to choose from.
    f.run(f"{CARD}[0].querySelector('[data-clip-record]').click()")
    f.wait("document.querySelector('[data-clip-done]')", what="counting in")
    # Meanwhile no other card records, plays or gives a note.
    assert f.js(f"[...{CARD}].slice(1).every((c) => [...c.querySelectorAll('button')].every((b) => b.disabled)) && document.querySelector('[data-clip-sit]').disabled"), "another clip can be recorded over this one"
    f.run("document.querySelector('[data-clip-done]').click()")
    f.wait(f"{CARD}[0].querySelector('[data-clip-send]') && !document.querySelector('[data-clip-done]')", what="the first take, kept")
    assert count(f) == 1, count(f)
    sing(f, f"{CARD}[0]")
    f.wait(f"{CARD}[0].querySelectorAll('[data-clip-takes] input').length === 2", what="two to choose from")
    assert f.js(f"{CARD}[0].querySelectorAll('[data-clip-takes] input')[1].checked"), "the newest isn't the one to send"
    f.no_sideways("two takes")
    f.shot("two-takes")
    f.run(f"{CARD}[0].querySelector('[data-clip-delete]').click()")
    f.wait("document.querySelector('[role=dialog] form')", what="asked first")
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait(f"{DRAFTS}.length === 1", what="only the one deleted")

    # Sent, and the list can't be read again: on to the next all the same, and what's being recorded goes on.
    f.expected_errors.append("My parts could not be read again")
    f.run("globalThis.down = true; document.querySelector('[data-clip-sit]').click()")
    f.wait(f"{SITTING}?.querySelector('[data-clip-send]')", what="the sitting, with the take")
    f.run("document.querySelector('[data-clip-send]').click()")
    f.wait("globalThis.sentTakes.join() === 'Say1'", timeout=20, what="sent")
    f.wait("document.querySelector('[data-beta-behind]')", timeout=20, what="said quietly")
    assert f.js(f"!!{SITTING} && !{SITTING}.querySelector('[data-clip-say]')"), "the page was replaced, or it didn't move on"
    f.no_sideways("no signal")
    f.shot("no-signal")
    begin(f)
    f.run("window.dispatchEvent(new Event('online')); await new Promise((r) => setTimeout(r, 800))")
    assert f.js("!!document.querySelector('[data-clip-done]') && (await import('/js/audio.js')).engine.playing?.recording === true"), "a failed refresh stopped the recording"

    # A call: cut off, said so, and not ready; the next records without a reload.
    f.js(f"{AUDIO}.engine.ctx.suspend()")
    f.wait("!document.querySelector('[data-clip-done]')", what="the take ended by the call")
    f.wait_text(t(f, "beta.clips.cutOff"))
    assert not f.js("!!document.querySelector('[data-clip-send]')"), "half a take is ready to send"
    f.shot("cut-off")
    f.run("globalThis.down = false")
    begin(f)
    f.run("document.querySelector('[data-clip-done]').click()")
    f.wait("!document.querySelector('[data-clip-done]')", what="recorded again after the call")

    # Leaving the page mid-take keeps what there is.
    before = count(f)
    begin(f)
    tone(f, 1)
    f.run("(await import('/js/router.js')).navigate('/settings')")
    f.wait(f"{DRAFTS}.length === {before + 1}", what="the take they left")
    f.run(f"for (const d of [...{DRAFTS}]) await (await import('/js/beta-drafts.js')).dropDraft(d.id)")


if __name__ == "__main__":
    run("singer_takes", journey)
