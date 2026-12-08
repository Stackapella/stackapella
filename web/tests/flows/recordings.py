"""Admin > Library > Recordings (Hillel, 2026-12-07: "id like to be easily track which course audio files need recording"):
how many are recorded and to review; every clip by course, the beginner course first, with its lesson, words, length,
language and one state; the filters, kept in the address; playing what learners hear; asking for one, or several at once.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from singers_ask import PEOPLE, SENT, answers, choose, t  # noqa: E402

CLIPS = """
    const find = (id) => json.data.find((c) => c.id === id);
    Object.assign(find('vibrato.wobble'), { state: 'asked', status: 'assigned', asked: [{ singerId: 'Aa1', name: 'Ana Ruiz', at: '2026-12-01T10:00:00Z' }] });
    Object.assign(find('vibrato.natural').published, { singer: 'Kim Lee' });
    Object.assign(find('stackapella-course.vowels'), { state: 'review', status: 'submitted', reviewId: 'Tz4Kq8' });
    const hold = { ...structuredClone(find('stackapella-course.vowels')), id: 'stackapella-course.hold', sing: 'An easy "oo", held still.', state: 'needs', status: 'open', reviewId: null, lessons: [{ id: '2-hold', title: 'Hold it still' }] };
    const hola = { ...structuredClone(find('stackapella-course.hello')), id: 'stackapella-course.hola', say: 'Hola. Vamos a buscar tu nota.', language: 'es' };
    const spare = { ...structuredClone(hold), id: 'stackapella-course.spare', sing: 'Nothing plays this one.', lessons: [] };
    json.data.push(hold, hola, spare);"""
ROWS = "[...document.querySelectorAll('[data-recordings] [data-clip]')].map((r) => r.dataset.clip)"


def open_page(f, path="/admin/recordings"):
    answers(f, {"admin.beta.clips.list": CLIPS, "admin.beta.singers.list": PEOPLE}, path)
    f.wait("document.querySelector('[data-recordings-total]')", what="the recordings")


def journey(f):
    f.go("/admin/singers?api=mock&scenario=&as=admin", "document.querySelector('main')")
    open_page(f)
    f.wait("document.querySelector('[data-course]')", what="the courses")
    total = f.js("document.querySelector('[data-recordings-total]').innerText")
    assert t(f, "admin.recordings.total", {"recorded": "1", "count": "7"}) in total and t(f, "admin.recordings.toReview", {"count": 1}) in total, total
    # What needs recording first, the beginner course at the top; nothing a lesson doesn't play.
    assert f.js(ROWS) == ["stackapella-course.hello", "stackapella-course.hold", "stackapella-course.hola", "vibrato.straight"], f.js(ROWS)
    f.no_sideways("the recordings")
    f.shot("needs")

    # Everything: each state, plainly, with who and since when; the lesson linked; a take opens the review.
    choose(f, "[data-filter-status]", "all")
    f.wait(f"{ROWS}.length === 7", what="every recording")
    assert f.js("location.pathname + location.search") == "/admin/recordings?status=all", f.js("location.search")
    row = lambda i: f"document.querySelector('[data-clip=\"{i}\"]')"
    states = f.js("Object.fromEntries([...document.querySelectorAll('[data-clip]')].map((r) => [r.dataset.clip, r.querySelector('[data-state]').dataset.state]))")
    assert states["vibrato.wobble"] == "asked" and states["vibrato.natural"] == "live" and states["stackapella-course.vowels"] == "review", states
    assert "Ana Ruiz" in f.js(f"{row('vibrato.wobble')}.querySelector('[data-detail]').innerText") and "Kim Lee" in f.js(f"{row('vibrato.natural')}.querySelector('[data-detail]').innerText")
    assert f.js(f"{row('stackapella-course.hold')}.querySelector('[data-lesson]').getAttribute('href')") == "/learn/2-hold"
    assert f.js(f"{row('stackapella-course.vowels')}.querySelector('[data-review]').getAttribute('href')") == "/admin/review/Tz4Kq8"
    # What a learner hears now: the guide voice, the recording, or said in words.
    assert f.js(f"!!{row('vibrato.straight')}.querySelector('[data-play-now]') && !!{row('vibrato.natural')}.querySelector('[data-play-recording]') && !!{row('stackapella-course.hello')}.querySelector('[data-now]')")
    f.run(f"{row('vibrato.straight')}.querySelector('[data-play-now]').click()")
    f.no_sideways("every recording")
    # Two lines a row on a desktop, to scan.
    if f.size == "desktop":
        tall = f.js("Math.max(...[...document.querySelectorAll('[data-recordings] [data-clip]')].map((r) => r.getBoundingClientRect().height))")
        assert tall <= 80, f"a row {tall}px tall"
    f.shot("all")

    # By course and language, kept in the address; opened again from it.
    choose(f, "[data-filter-language]", "es")
    f.wait(f"{ROWS}.join() === 'stackapella-course.hola'", what="Spanish only")
    open_page(f, "/admin/recordings?status=all&course=vibrato")
    f.wait(f"{ROWS}.length === 3", what="a bookmarked view")
    assert f.js("document.querySelector('[data-filter-course]').value") == "vibrato"

    # One from its row; then several ticked, in the page's order, asked of one person at once.
    open_page(f)
    f.wait(f"{ROWS}.length === 4", what="what needs recording")
    f.run(f"{row('vibrato.straight')}.querySelector('[data-ask-clip]').click()")
    f.wait("document.querySelector('[data-ask-singer]')", what="Ask a singer")
    choose(f, "[data-ask-who]", "Bb2")
    f.run("globalThis.mockBodies = []; document.querySelector('[data-ask-singer]').requestSubmit()")
    f.wait("document.querySelector('[data-asked-message]')", what="asked")
    assert f.js(SENT % "admin.beta.assignments.create") == [{"clipId": "vibrato.straight", "minutes": 7}]
    f.run("document.querySelector('[role=dialog] button[aria-label]')?.click()")
    f.wait("!document.querySelector('[data-asked]')", what="closed")
    # Select all: everything on screen, asked for or not, sung or spoken, in any language; then what will be asked, of whom,
    # with what needs a special voice to leave out (another language starts left out), the paid minutes, and what they have already.
    choose(f, "[data-filter-status]", "all")
    f.wait(f"{ROWS}.length === 7", what="every recording")
    every = "document.querySelector('[data-pick-all]')"
    f.run(f"{every}.click()")
    f.wait_text(t(f, "admin.recordings.chosen", {"count": 7}))
    assert f.js(f"{every}.checked && [...document.querySelectorAll('[data-recordings] [data-clip] input')].every((i) => i.checked)"), "everything ticked"
    f.run(f"{row('stackapella-course.hold')}.querySelector('input[type=checkbox]').click()")
    f.wait(f"{every}.indeterminate", what="all but one")
    f.run(f"{every}.click()")
    f.no_sideways("everything ticked")
    f.shot("select-all")
    f.run("document.querySelector('[data-ask-picked]').click()")
    f.wait("document.querySelector('[data-ask-skills]')", what="what needs a special voice")
    assert f.js("!!document.querySelector('[data-ask-again]')"), "said that some were asked for before"
    choose(f, "[data-ask-who]", "Aa1")  # Ana has two of the three vibrato ones
    f.wait("document.querySelector('[data-ask-theirs]')", what="what they have already")
    summary = lambda n, spoken: t(f, "admin.singers.ask.summaryKinds", {"said": t(f, "admin.singers.ask.summary", {"name": "Ana Ruiz", "count": n}), "spoken": spoken, "sung": n - spoken})
    assert f.js("document.querySelector('[data-ask-summary]').innerText").strip() == summary(4, 1), f.js("document.querySelector('[data-ask-summary]').innerText")
    boxes = f.js("[...document.querySelectorAll('[data-ask-skills] label')].map((l) => [l.innerText.replace(/\\s+/g, ' ').trim(), l.querySelector('input').checked])")
    assert [(("Spanish" in w), on) for w, on in boxes] == [(True, False), (False, True)], boxes
    # The minutes: the sessions' own estimates, Hillel's to change (and gone for someone with no rate).
    assert f.js("Number(document.querySelector('[data-ask-minutes]').value)") > 0
    f.run("document.querySelector('[data-ask-theirs] summary').click()")
    f.no_sideways("the ask sheet")
    f.shot("ask-all")
    f.run("[...document.querySelectorAll('[data-ask-skills] input')].at(-1).click()")
    f.wait("!document.querySelector('[data-ask-theirs]')", what="the special ones left out")
    assert f.js("document.querySelector('[data-ask-summary]').innerText").strip() == summary(3, 1)
    f.run("const m = document.querySelector('[data-ask-minutes]'); m.value = '20'; m.dispatchEvent(new Event('input'))")
    f.run("globalThis.mockBodies = []; document.querySelector('[data-ask-singer]').requestSubmit()")
    f.wait("document.querySelector('[data-asked-message]')", what="asked")
    assert sorted(b["clipId"] for b in f.js(SENT % "admin.beta.assignments.create")) == ["stackapella-course.hello", "stackapella-course.hold", "stackapella-course.vowels"], f.js(SENT % "admin.beta.assignments.create")
    message = f.js("document.querySelector('[data-asked-message]').value")
    assert sum(b["minutes"] for b in f.js(SENT % "admin.beta.assignments.create")) == 20, "the minutes as changed"
    assert "3 short clips" in message and message.count(f.js("location.origin") + "/record") == 1, message
    f.shot("message")
    f.run("document.querySelector('[role=dialog] button[aria-label]')?.click()")
    f.wait("!document.querySelector('[data-asked]')", what="closed")
    choose(f, "[data-filter-status]", "needs")
    f.wait(f"{ROWS}.length === 4", what="what needs recording")
    # A course's tick: all of it, then none; some of it shows as some.
    tick = "document.querySelector('[data-course=stackapella-course] [data-pick-course]')"
    f.run(f"{tick}.click()")
    f.wait_text(t(f, "admin.recordings.chosen", {"count": 3}))
    assert f.js(f"{tick}.checked && !{tick}.indeterminate"), "all of the course"
    f.shot("course")
    f.run(f"{row('stackapella-course.hold')}.querySelector('input[type=checkbox]').click()")
    f.wait(f"{tick}.indeterminate", what="some of the course")
    f.run(f"{tick}.click()")
    f.wait_text(t(f, "admin.recordings.chosen", {"count": 3}))
    f.run(f"{tick}.click()")
    f.wait("!document.querySelector('[data-picked]')", what="none of it")
    # Nothing bright until something's ticked; then one button.
    bright = "[...document.querySelectorAll('[data-recordings] .btn-primary')].filter((b) => b.offsetParent || b.closest('[data-picked]')).length"
    assert f.js(bright) == 0, "the rows' buttons are quiet"
    for i in ("vibrato.straight", "stackapella-course.hold"):
        f.run(f"{row(i)}.querySelector('input[type=checkbox]').click()")
    f.wait("document.querySelector('[data-picked]')", what="two chosen")
    assert f.js(bright) == 1, "one bright button"
    f.shot("chosen")
    f.run("document.querySelector('[data-ask-picked]').click()")
    f.wait("document.querySelector('[data-ask-singer]')", what="Ask a singer")
    choose(f, "[data-ask-who]", "Aa1")
    f.run("globalThis.mockBodies = []; document.querySelector('[data-ask-singer]').requestSubmit()")
    f.wait("document.querySelector('[data-asked-message]')", what="asked for both")
    assert [b["clipId"] for b in f.js(SENT % "admin.beta.assignments.create")] == ["stackapella-course.hold", "vibrato.straight"]
    f.shot("asked")
    f.run("document.querySelector('[role=dialog] button[aria-label]')?.click()")
    f.wait("!document.querySelector('[data-picked]')", what="nothing chosen any more")

    # A filter changed: only what's on screen is ever ticked. A spoken one can be asked for like any other.
    open_page(f, "/admin/recordings?language=es")
    f.wait(f"{ROWS}.length === 1", what="the Spanish one")
    assert f.js(f"{row('stackapella-course.hola')}.querySelectorAll('[data-ask-clip], input').length") == 2, "a spoken one, ticked or asked for"
    # From Singers, the sessions link here.
    answers(f, {"admin.beta.clips.list": CLIPS, "admin.beta.singers.list": PEOPLE}, "/admin/singers")
    f.wait("document.querySelector('[data-all-recordings]')", what="See every recording")
    f.run("document.querySelector('[data-all-recordings]').click()")
    f.wait("location.pathname === '/admin/recordings'", what="there")


if __name__ == "__main__":
    run("recordings", journey)
