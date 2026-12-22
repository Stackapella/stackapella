"""Home for a hired singer (Hillel, 2026-12-22): opened with parts waiting on them, those lead Home, over the course: the
one to sing again first, then the rest, each in the key it's asked for when that isn't the song's own, all of it in a
phone's first screen, and one tap opens their recordings. With nothing waiting, the course leads as it does for everyone.
Both skins, phone and desktop.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from beta_other_key import answers  # noqa: E402
from flow import run  # noqa: E402

BAND = "document.querySelector('section[aria-labelledby=band-beta]')"
LEAD = "document.querySelector('[data-lead]')"
# A soprano asked for in E (three half steps under the song's G), the alto asked for again, and a part that isn't open yet.
WORK = """
    const grace = json.data.find((p) => p.template?.id === 'amazing-grace');
    json.data = [{ ...structuredClone(grace), id: 'So7En2', partKey: 'soprano', transpose: -3, key: 'E', status: 'to_record', latestSubmission: null }, grace, json.data.find((p) => p.template?.id === 'silent-night')];"""
# Six waiting, as one song in four keys makes them: three rows, and the button says how many there are.
SIX = WORK + """
    json.data = [...json.data, ...[-1, -4, 2, 5].map((transpose, i) => ({ ...structuredClone(grace), id: 'Ky' + i, transpose, key: ['F#', 'Eb', 'A', 'C'][i], status: 'to_record', latestSubmission: null }))];"""
DONE = "json.data = json.data.filter((p) => p.status === 'guide');"


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    f.go("/settings?api=mock&scenario=&as=singer", "document.querySelector('main h1')")
    f.run("localStorage.setItem('stackapella.welcomed', '1')")
    answers(f, {"beta.parts.list": WORK}, "/")
    f.wait(f"!!{BAND} && !!{LEAD} && !{LEAD}.querySelector('.skeleton')", what="the parts waiting on Home")
    f.shot("work-first")
    assert f.js(f"{BAND}.querySelector('[data-asked-open]').textContent.trim()") == t(f, "beta.parts.title"), "a count where every part shows"
    words = f.js(f"{BAND}.innerText")
    print("BAND", json.dumps(words), "top", f.js(f"Math.round({BAND}.getBoundingClientRect().top)"), "bottom", f.js(f"Math.round({BAND}.getBoundingClientRect().bottom)"), "of", f.js("innerHeight"))
    assert f.js(f"!!({BAND}.compareDocumentPosition({LEAD}) & Node.DOCUMENT_POSITION_FOLLOWING)"), "the parts waiting aren't above the course"
    assert f.js(f"{BAND}.getBoundingClientRect().bottom <= innerHeight"), "the parts waiting aren't all in the first screen"
    for key in ("E", "G"):  # one song in two keys: both rows say theirs
        assert t(f, "beta.parts.detailsKey", {"key": key}) in words, f"the key of {key} isn't said on Home"

    assert not f.js(f"[...{BAND}.querySelectorAll('li a span')].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'hidden')"), "a part's name is cut off"
    assert words.index(t(f, "beta.status.retake")) < words.index(t(f, "beta.status.to_record")), "the one to sing again isn't first"
    assert "Silent Night" not in words, "a part that isn't open yet is said to be waiting"
    f.no_sideways("Home with parts waiting")
    # One tap: their recordings, with what needs them at the top.
    f.run(f"{BAND}.querySelector('li a').click()")
    f.wait("location.pathname === '/record' && !!document.querySelector('[data-beta-part=So7En2]')", what="their recordings, one tap from Home")
    f.wait(f"[...document.querySelectorAll('main h2')].some((h) => h.textContent.trim() === {json.dumps(t(f, 'beta.parts.needsYou'))})", what="what needs them")
    for part, key in (("So7En2", "E"), ("Ab3Cd9", "G")):
        assert t(f, "beta.parts.detailsKey", {"key": key}) in f.js(f"document.querySelector('[data-beta-part={part}]').innerText"), f"the key of {key} isn't said on its card"
    f.shot("one-tap")
    # Six waiting: three rows, and the button counts them all.
    answers(f, {"beta.parts.list": SIX}, "/")
    f.wait(f"{BAND}?.querySelector('[data-asked-open]')?.textContent.trim() === {json.dumps(t(f, 'beta.parts.title') + ' (6)')}", what="the button says six wait")
    assert f.js(f"{BAND}.querySelectorAll('li a').length") == 3, "not three rows"
    f.no_sideways("Home with six waiting")
    f.shot("six-waiting")
    # Nothing waiting: the course leads, and nothing sits above it.
    answers(f, {"beta.parts.list": DONE}, "/")
    f.wait(f"!!{BAND} && !!{LEAD}", what="Home with nothing waiting")
    assert f.js(f"!!({LEAD}.compareDocumentPosition({BAND}) & Node.DOCUMENT_POSITION_FOLLOWING)"), "finished parts lead Home"
    assert not f.js("document.querySelector('[data-came-for]').children.length"), "something above the course with nothing waiting"


if __name__ == "__main__":
    run("home_singer_work", journey, sizes=("phone", "desktop"))
