"""Fly the Song's staff at the right (docs/kite-game-plan.md, "The staff"): bars for everyone; real notes for who chose the Staff view in Sing, by that
choice alone, on this song or the last one sung, with nothing about it on the start panel. Flown and watched again it's the same."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects, new_song  # noqa: E402
from kite import FAKE_MIC, HUSH, PHASE, ROOT, SING, clear_view, lift_off, open_kite, simple_start  # noqa: E402

STAFF = f"{ROOT}.dataset.kiteStaff"
SESSION = "(await import('/js/stores/session.js'))"


def painted(f, staff, where):
    f.wait(f"{ROOT}.dataset.kiteDrawn === '' && {STAFF} === '{staff}'", timeout=90, what=f"{staff} on the staff: {where}")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    clear_projects(f)
    open_kite(f)
    painted(f, "bars", "someone who never chose a view")

    # The Staff view chosen in Sing, by its own button.
    song = new_song(f)
    f.go(f"/p/{song}/sing", "document.querySelector('#app header')")
    f.wait(f"{SESSION}.session.parts.length > 3", what="the parts")
    f.run(f"const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), way: 'whole', fitSaid: true, keyChosen: true }}; s.practise(s.session.parts.find((p) => p.templatePartKey === 'soprano')); s.savePractice();")
    f.sing_view("staff")
    f.wait("(await (await import('/js/stores/projects.js')).readsStaff('amazing-grace'))", what="the choice kept")
    open_kite(f)
    painted(f, "notes", "who has the Staff view")
    simple_start(f)
    lift_off(f)
    f.run(SING)
    f.wait(f"Number({ROOT}.dataset.kiteThrough) >= 5", timeout=60, what="flown by real notes")
    clear_view(f)
    f.shot("notes")
    f.wait(f"{PHASE} === 'done'", timeout=120, what="the end")
    f.run(HUSH)
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=30, what="Watch and listen")
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{ROOT}.dataset.kiteWatching === 'playing'", timeout=90, what="watched again")
    assert f.js(STAFF) == "notes", "the same staff, watched again"
    f.run("await new Promise((r) => setTimeout(r, 9000))")
    f.shot("watched")

    # And back to bars with another view.
    f.go(f"/p/{song}/sing", "document.querySelector('#app header')")
    f.sing_view("words")
    f.wait("!(await (await import('/js/stores/projects.js')).readsStaff('amazing-grace'))", what="the choice changed")
    open_kite(f)
    painted(f, "bars", "the Words view")


if __name__ == "__main__":
    run("kite_staff", journey)
