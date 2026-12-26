"""The courses page's filters (Hillel's design, 2026-11-13; site/courses.blade.php, js/public/courses-filter.js): a group's
chip shows only that group's cards and hides the others, pressed and remembered for the next visit; a search narrows the
cards as you type, and one that matches nothing says so with a way back to every course; every chip is a 44 px button
and nothing scrolls sideways. A chip tapped and words typed before the page's script is up count too (js/public/early-press.js). The flow
waits as a visitor does: for what the tap shows, never for the script. Needs the real server (a site page)."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

STATE = """JSON.stringify({
  pressed: [...document.querySelectorAll('[data-filter][aria-pressed=true]')].map((c) => c.dataset.filter),
  groups: [...document.querySelectorAll('[data-course-group]')].filter((g) => !g.hidden).map((g) => g.dataset.courseGroup),
  cards: [...document.querySelectorAll('[data-course-card]')].filter((c) => !c.hidden).length,
  empty: !document.querySelector('[data-courses-empty]').hidden,
  emptyLine: document.querySelector('[data-courses-empty] [data-words]').textContent,
  chipHeights: [...document.querySelectorAll('[data-filter]')].map((c) => Math.round(c.getBoundingClientRect().height)),
})"""


# Taps the Harmony chip twice and types a word at the first moment both can be seen, on a page asked for with ?early.
EARLY = """(() => { if (!location.search.includes('early')) return;
    new MutationObserver((_, watch) => {
        const chip = document.querySelector('[data-filter=harmony]'), search = document.querySelector('[data-courses-search]');
        if (!chip || !search) return;
        watch.disconnect();
        window.__early = { reading: document.readyState };
        chip.click(); chip.click();
        window.__early.busy = chip.getAttribute('aria-busy') === 'true' && chip.getAttribute('aria-pressed') === 'false';
        search.value = 'zzzq'; search.dispatchEvent(new Event('input', { bubbles: true }));
    }).observe(document, { childList: true, subtree: true });
})()"""


def pressed(f, chip, what=None):
    """The chip shows as the one pressed, whenever its script comes."""
    f.wait(f"[...document.querySelectorAll('[data-filter][aria-pressed=true]')].map((c) => c.dataset.filter).join() === '{chip}'", timeout=10, what=what or f"the {chip} chip pressed")


def early(f):
    """A tap and a word before courses-filter.js are never lost."""
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": EARLY})
    f.go("/courses?early", "window.__early")
    at = f.js("window.__early")
    assert at["reading"] == "loading" and at["busy"], f"tapped before the script: {at}"
    pressed(f, "harmony", "the chip tapped before its script")
    f.wait("!document.querySelector('[data-courses-empty]').hidden", timeout=5, what="the word typed before its script")
    state = json.loads(f.js(STATE))
    assert state["cards"] == 0 and "zzzq" in state["emptyLine"], f"both of them count: {state}"
    assert not f.js("!!document.querySelector('[aria-busy]')"), "nothing is left busy"
    f.run("document.querySelector('[data-courses-reset]').click()")
    pressed(f, "all")


def journey(f):
    f.go("/courses", "document.querySelector('[data-courses-filter]')")
    f.wait("document.fonts.status === 'loaded'", what="fonts")
    f.run("try { localStorage.removeItem('stackapella.coursesChip'); } catch {}")
    f.go("/courses", "document.querySelector('[data-courses-filter]')")
    start = json.loads(f.js(STATE))
    assert start["pressed"] == ["all"] and len(start["groups"]) >= 3, f"All, every group: {start}"
    assert min(start["chipHeights"]) >= 44, f"a chip under 44 px: {start['chipHeights']}"
    f.no_sideways("/courses")
    every = start["cards"]

    # A group's chip: only its cards, the others' groups hidden; remembered for the next visit.
    f.run("document.querySelector('[data-filter=harmony]').click()")
    pressed(f, "harmony")
    harmony = json.loads(f.js(STATE))
    assert harmony["pressed"] == ["harmony"] and harmony["groups"] == ["harmony"], f"Harmony alone: {harmony}"
    assert 0 < harmony["cards"] < every
    f.shot("harmony")
    f.go("/courses", "document.querySelector('[data-courses-filter]')")
    pressed(f, "harmony", "the chip is remembered")
    f.run("document.querySelector('[data-filter=all]').click()")
    pressed(f, "all")

    # A search narrows as you type; one that matches nothing says so, and Show all courses brings every course back.
    f.run("const s = document.querySelector('[data-courses-search]'); s.value = 'vibrato'; s.dispatchEvent(new Event('input'));")
    found = json.loads(f.js(STATE))
    assert found["cards"] == 1 and not found["empty"], f"vibrato finds one course: {found}"
    f.run("const s = document.querySelector('[data-courses-search]'); s.value = 'zzzq'; s.dispatchEvent(new Event('input'));")
    none = json.loads(f.js(STATE))
    assert none["cards"] == 0 and none["empty"] and "zzzq" in none["emptyLine"], f"the empty state: {none}"
    f.shot("empty")
    f.run("document.querySelector('[data-courses-reset]').click()")
    back = json.loads(f.js(STATE))
    assert back["cards"] == every and back["pressed"] == ["all"] and not back["empty"], f"every course again: {back}"
    assert f.js("document.querySelector('[data-courses-search]').value") == ""
    early(f)


run("courses_filters", journey, sizes=("narrow", "phone", "desktop"))
