"""A singer's takes are never lost or mixed up (the singers' UX report, 2026-12-08), on My parts against the mock: one recorded
and not sent is still there after Skip, Back, the list, recording again (begun and stopped, or sung) and a reload, until it's
deleted or sent; while one is recorded, nothing leads away from it; a double tap on Done sends nothing; one too quiet can be
sent anyway, saying so; a list that can't be read again after Send, or while recording, changes nothing on screen; a call cuts
a take off, says so, and the next records."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from singers_ask import SESSION, t  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
DRAFTS = "(await import('/js/beta-drafts.js')).drafts.list"


def my_parts(f):
    """My parts with three clips, from a fresh page; `globalThis.down` fails the list."""
    f.go("/record?api=mock&scenario=&as=singer", "document.querySelector('main h1')")
    f.mic_checked()
    f.run(f"""const api = await import('/js/api.js'); const {{ mockFetch }} = await import('/js/api-mock.js');
        globalThis.down = false; globalThis.sentTakes = [];
        api.useTransport(async (url, init = {{}}) => {{
            if (init.operation === 'beta.parts.list' && globalThis.down) throw new TypeError('Failed to fetch');
            if (init.operation === 'beta.submissions.create' && globalThis.noSend) throw new TypeError('Failed to fetch');
            if (init.operation === 'beta.submissions.create') globalThis.sentTakes.push(JSON.parse(init.body));
            const answer = await mockFetch(url, init);
            if (init.operation !== 'beta.parts.list') return answer;
            const json = await answer.json();
            {SESSION}
            return new Response(JSON.stringify(json), {{ status: answer.status, headers: {{ 'Content-Type': 'application/json' }} }});
        }});
        const {{ navigate }} = await import('/js/router.js'); navigate('/settings'); await new Promise((r) => setTimeout(r, 300)); navigate('/record');""")
    f.wait("document.querySelector('[data-clip-sit]') && document.querySelector('[data-clip-row=Say1]')", what="the clips")
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")


def press(f, what):
    """A button pressed as a person does, so it has the focus."""
    f.run(f"const b = document.querySelector('[data-clip-{what}]'); b.focus(); b.click();")


def begin(f):
    settle(f)
    press(f, "record")
    f.wait("document.querySelector('[data-clip-screen]')?.dataset.stage === 'singing' && (await import('/js/audio.js')).engine.positionSeconds() > 0.2", timeout=15, what="recording")


def tone(f, seconds, level=0.3):
    f.run(f"""const {{ engine }} = {AUDIO}; const sr = engine.sampleRate;
        engine.preview(Float32Array.from({{ length: Math.round(sr * {seconds}) }}, (_, i) => {level} * Math.sin(2 * Math.PI * 220 * i / sr)), sr); await new Promise((r) => setTimeout(r, {int(seconds * 1000)} + 200));""")


def sing(f, seconds=2.4, level=0.3):
    """Record, sing a note over loopback, Done."""
    begin(f)
    tone(f, seconds, level)
    press(f, "done")
    f.wait("document.querySelector('[data-clip-screen]')?.dataset.stage === 'idle'", what="the take")


def on(f, clip):
    f.wait(f"document.querySelector('[data-clip-screen]')?.dataset.clip === {json.dumps(clip)}", what=clip)


def row(f, clip):
    return f.js(f"document.querySelector('[data-clip-row={clip}]').dataset.state")


def drop(f):
    f.run(f"const d = await import('/js/beta-drafts.js'); await d.loadDrafts(); for (const x of [...d.drafts.list]) await d.dropDraft(x.id); for (const x of await (await import('/js/db.js')).all('betaTakes')) await (await import('/js/beta-outbox.js')).discard(x.id);")


def count(f):
    return f.js(f"{DRAFTS}.length")


def settle(f, ms=800):
    """Past the moment after the bar changes, when a tap is taken as the second of a double tap."""
    f.run(f"await new Promise((r) => setTimeout(r, {ms}))")


def journey(f):
    my_parts(f)
    drop(f)
    f.run("document.querySelector('[data-clip-sit]').click()")
    on(f, "Say1")

    # A double tap records nothing, cancels nothing: not on the screen just opened, nor on Record. Cancel ends it at once.
    press(f, "record")
    assert f.js("document.querySelector('[data-clip-screen]').dataset.stage") == "idle", "the second of a double tap began recording"
    settle(f)
    press(f, "record")
    f.wait("document.querySelector('[data-clip-screen]').dataset.stage === 'counting'", what="counting in")
    f.run("document.querySelector('[data-clip-cancel]').click()")
    f.run("await new Promise((r) => setTimeout(r, 300))")
    assert f.js("document.querySelector('[data-clip-screen]').dataset.stage") == "counting", "a double tap on Record cancelled it"
    assert f.js("document.activeElement.hasAttribute('data-clip-cancel')"), "the focus fell off the page"
    settle(f)
    f.run("document.querySelector('[data-clip-cancel]').click()")
    f.wait("document.querySelector('[data-clip-screen]').dataset.stage === 'idle'", timeout=0.8, what="cancelled at once")

    # While it records, nothing leads away from it.
    begin(f)
    assert f.js("[...document.querySelectorAll('[data-clip-screen] button')].filter((b) => !b.disabled).map((b) => Object.keys(b.dataset).join()).join()") == "clipDone", "a way to leave mid-take"
    f.no_sideways("recording")
    f.shot("recording")
    press(f, "done")
    f.wait("document.querySelector('[data-clip-missed]')", what="nothing heard, said")
    assert count(f) == 0, "silence kept as a take"
    f.shot("nothing-heard")

    # Recorded, not sent: a second tap on Done isn't Send, and it's there after Back, the list and a reload.
    sing(f)
    f.run("document.querySelector('[data-clip-send]').click()")
    f.run("await new Promise((r) => setTimeout(r, 300))")
    assert count(f) == 1 and not f.js("globalThis.sentTakes.length"), "sent by a second tap on Done"
    assert f.js("document.activeElement.hasAttribute('data-clip-hear')"), "the focus fell off the page, or onto Send"
    assert f.js("document.querySelector('[data-clip-said]').textContent.trim()") == t(f, "beta.clips.recorded"), "not said to be unsent"
    f.no_sideways("recorded")
    f.shot("recorded")
    f.run("document.querySelector('[data-clip-list]').click()")
    f.wait("document.querySelector('[data-clip-row=Say1]')", what="the list")
    assert row(f, "Say1") == "unsent" and row(f, "Sing2") == "to_record", [row(f, "Say1"), row(f, "Sing2")]
    f.run("document.querySelector('[data-clip-row=Sing2]').click()")
    on(f, "Sing2")
    assert not f.js("!!document.querySelector('[data-clip-send]')"), "the first clip's take on the second"
    # On from here, not back to the top; then round to the first, its take still there, which can be left for later too.
    f.run("document.querySelector('[data-clip-skip]').click()")
    on(f, "Sing3")
    f.run("document.querySelector('[data-clip-skip]').click()")
    on(f, "Say1")
    assert f.js("!!document.querySelector('[data-clip-send]') && !!document.querySelector('[data-clip-skip]')"), "the take gone after Skip, or no way to leave it"
    f.run("document.querySelector('[data-clip-back]').click()")
    on(f, "Sing3")
    my_parts(f)
    assert row(f, "Say1") == "unsent", "the take gone after a reload"
    f.run("document.querySelector('[data-clip-row=Say1]').click()")
    on(f, "Say1")
    f.wait("document.querySelector('[data-clip-send]')", what="the take after a reload")
    assert not f.js("globalThis.sentTakes.length"), "sent by itself"

    # The browser's Back, from a clip: the list, where they were; List goes the same way.
    f.run("history.back()")
    f.wait("document.querySelector('[data-clip-row=Say1]') && location.pathname === '/record'", what="Back, to the list")
    assert f.js("document.activeElement?.dataset.clipRow") == "Say1", "the list lost their place"
    f.run("document.querySelector('[data-clip-row=Say1]').click()")
    on(f, "Say1")
    length = f.js("history.length")
    f.run("document.querySelector('[data-clip-list]').click()")
    f.wait("document.querySelector('[data-clip-row=Say1]')", what="the list")
    settle(f)
    f.run("document.querySelector('[data-clip-row=Say1]').click()")
    on(f, "Say1")
    assert f.js("history.length") == length, "each look at the list lengthens the way back"

    # A sheet pressed shut twice (Tell us, Delete?) never lands on Send, nor does the take before one that heard nothing.
    settle(f, 1300)
    f.run("document.querySelector('[data-clip-delete]').click()")
    f.wait("document.querySelector('[role=dialog] form')", what="Delete?")
    f.run("[...document.querySelectorAll('[role=dialog] button')].find((b) => b.type !== 'submit').click()")
    f.wait("!document.querySelector('[role=dialog]')", what="kept")
    f.run("document.querySelector('[data-clip-send]').click(); document.querySelector('[data-clip-record]').click(); await new Promise((r) => setTimeout(r, 200))")
    assert not f.js("globalThis.sentTakes.length") and f.js("document.querySelector('[data-clip-screen]').dataset.stage") == "idle", "a double tap on a sheet sent it, or recorded"
    begin(f)
    settle(f)
    press(f, "done")
    f.wait("document.querySelector('[data-clip-before]')", what="nothing heard, and the take before")
    settle(f)
    f.run("document.querySelector('[data-clip-before]').click()")
    f.wait("document.querySelector('[data-clip-send]')", what="the take before")
    f.run("document.querySelector('[data-clip-send]').click(); await new Promise((r) => setTimeout(r, 300))")
    assert not f.js("globalThis.sentTakes.length"), "a double tap on My take before sent it"

    # Recording again, stopped before it began: the first is still theirs. Sung again: both, to choose from.
    settle(f)
    press(f, "record")
    f.wait("document.querySelector('[data-clip-screen]').dataset.stage === 'counting'", what="counting in")
    settle(f)
    f.run("document.querySelector('[data-clip-cancel]').click()")
    f.wait("document.querySelector('[data-clip-send]')", what="the first take, kept")
    assert count(f) == 1, count(f)
    sing(f, level=0.01)
    f.wait("document.querySelectorAll('[data-clip-takes] input').length === 2", what="two to choose from")
    assert f.js("document.querySelectorAll('[data-clip-takes] input')[1].checked"), "the newest isn't the one to send"
    # Too quiet: said kindly, trying again first, and theirs to send all the same.
    f.wait("document.querySelector('[data-clip-misses]')", what="too quiet")
    assert f.js("document.querySelector('[data-clip-record]').classList.contains('btn-primary') && !document.querySelector('[data-clip-send]').classList.contains('btn-primary')"), "Try again isn't first"
    f.no_sideways("two takes")
    f.shot("too-quiet")
    f.run("document.querySelectorAll('[data-clip-takes] input')[0].click()")
    f.wait("!document.querySelector('[data-clip-misses]')", what="the first chosen")
    f.run("document.querySelectorAll('[data-clip-takes] input')[1].click()")
    f.run("document.querySelector('[data-clip-delete]').click()")
    f.wait("document.querySelector('[role=dialog] form')", what="asked first")
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait(f"{DRAFTS}.length === 1", what="only the one deleted")
    sing(f, level=0.01)
    settle(f, 1700)

    # Sent anyway, and the list can't be read again: on to the next all the same, and what's being recorded goes on.
    f.expected_errors.append("My parts could not be read again")
    f.run("globalThis.down = true; document.querySelector('[data-clip-send]').click()")
    on(f, "Sing2")
    f.wait("globalThis.sentTakes.length === 1", timeout=20, what="sent")
    sent = f.js("globalThis.sentTakes[0]")
    assert sent["assignmentId"] == "Say1" and sent["scores"] == {"verdict": "anyway", "misses": ["quiet"]}, sent
    f.wait("document.querySelector('[data-beta-behind]')", timeout=20, what="said quietly")
    f.wait(f"document.querySelector('[data-clip-progress]').textContent === {json.dumps(t(f, 'beta.clips.progress', {'sent': 1, 'count': 3}))}", what="counted")
    f.no_sideways("no signal")
    f.shot("no-signal")
    # A sung one: its first note, by itself, before the count-in.
    settle(f)
    press(f, "record")
    f.wait_text(t(f, "beta.clips.hereNote"))
    f.wait("document.querySelector('[data-clip-screen]').dataset.stage === 'singing' && (await import('/js/audio.js')).engine.positionSeconds() > 0.2", timeout=15, what="recording")
    f.run("window.dispatchEvent(new Event('online')); await new Promise((r) => setTimeout(r, 800))")
    assert f.js("document.querySelector('[data-clip-screen]').dataset.stage === 'singing' && (await import('/js/audio.js')).engine.playing?.recording === true"), "a failed refresh stopped the recording"

    # A call: cut off, said so, and not ready; the next records without a reload.
    tone(f, 1)
    f.js(f"{AUDIO}.engine.ctx.suspend()")
    f.wait("document.querySelector('[data-clip-screen]').dataset.stage === 'idle'", what="the take ended by the call")
    f.wait_text(t(f, "beta.clips.cutOff"))
    assert f.js("document.querySelector('[data-clip-record]').classList.contains('btn-primary')"), "half a take is ready to send"
    f.shot("cut-off")
    f.run("globalThis.down = false; globalThis.sentClips = ['Say1']")  # as the server has it
    sing(f)
    # Heard back by itself, with a way to stop it.
    f.wait("document.querySelector('[data-clip-hear]')?.textContent.includes(" + json.dumps(t(f, "studio.stop")) + ")", what="playing by itself")

    # The last sent with no signal: not thanked as if it had gone; then it goes, and it's said.
    settle(f, 1700)
    f.run("globalThis.noSend = true; document.querySelector('[data-clip-send]').click()")
    on(f, "Sing3")
    f.wait("document.querySelector('[data-clip-going]')", timeout=20, what="waiting to send")
    sing(f)
    settle(f, 1700)
    f.run("document.querySelector('[data-clip-send]').click()")
    f.wait("document.querySelector('[data-clip-end]')", what="the end")
    f.wait_text(t(f, "beta.clips.endGoing", {"count": 2}))
    f.no_sideways("the end, two waiting")
    f.shot("end-waiting")
    f.run("globalThis.noSend = false; globalThis.sentClips = ['Say1', 'Sing2', 'Sing3']; window.dispatchEvent(new Event('online'))")
    f.wait_text(t(f, "beta.clips.endAll", {"count": 3}), timeout=20)
    f.run("document.querySelector('[data-clip-list]').click()")
    f.wait("document.querySelector('[data-clip-row=Sing3]')", what="the list")
    assert [row(f, c) for c in ("Say1", "Sing2", "Sing3")] == ["submitted"] * 3, "a row doesn't say it's sent"
    f.run("document.querySelector('[data-clip-row=Sing3]').click()")
    on(f, "Sing3")

    # Leaving the page mid-take keeps what there is.
    before = count(f)
    begin(f)
    tone(f, 1)
    f.run("(await import('/js/router.js')).navigate('/settings')")
    f.wait(f"{DRAFTS}.length === {before + 1}", what="the take they left")
    drop(f)


if __name__ == "__main__":
    run("singer_takes", journey)
