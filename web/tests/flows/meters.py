"""Metre changes (docs/meters-plan.md, step 1), as a singer sees them: the fixture from the parked Here We Come
A-wassailing (verse in 6/8, two chorus phrases in 4/4, back to 6/8) opened as a song. Sing's staff on the chorus's first
line writes 4/4 where it starts, with no bar line inside its 6/8 beats; the line across the return to 6/8 writes 6/8 after
its bar line; the printed parts write each new time signature and "♩. = ♩". Shots for Hillel's OK. Against the mock.
Then a song in 9/8 (tests/fixtures/nine-eight.json): Sing's staff has a bar line every three beats, and the printed parts
write 9/8 with no "3"; the same tune written in 3/4 has a bracketed "3" over each triplet, clear of the notes under it.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

SESSION = "(await import('/js/stores/session.js'))"


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    song = f.js("""(async () => {
        const { startFromTemplate } = await import('/js/stores/projects.js');
        const { validateTemplate } = await import('/js/templates.js');
        const fixture = await (await fetch('/tests/fixtures/wassail-meters.json')).json();
        return (await startFromTemplate(validateTemplate(fixture), { singers: 4, renderGuides: false })).id;
    })()""")

    # Sing, the chorus's first line (beats 16 to 24): 4/4 written at its start, its bar line at 20 only.
    f.go(f"/p/{song}/sing", "document.querySelector('#app header')")
    f.wait(f"{SESSION}.session.parts.length >= 4", what="the song open")
    f.run(f"""const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), way: 'whole', view: 'staff', fitSaid: true, keyChosen: true }};
        s.practise(s.session.parts.find((p) => p.templatePartKey === 'soprano')); s.savePractice();""")
    f.run(f"const s = {SESSION}; s.selectPhrase(s.session.phraseList.findIndex((p) => Math.abs(p.startBeat - 16) < 0.01))")
    f.wait("document.querySelector('[data-staff-metre]')", what="the staff's 4/4")
    assert "4" in f.js("document.querySelector('[data-staff-metre]').textContent"), "not 4/4"
    f.shot("staff-chorus")

    # The line that crosses back into 6/8 (verse 2's first phrase starts at 32, the chorus's second ends there).
    f.run(f"const s = {SESSION}; s.selectPhrase(s.session.phraseList.findIndex((p) => Math.abs(p.startBeat - 32) < 0.01))")
    f.wait("[...document.querySelectorAll('[data-staff-metre]')].some((g) => g.textContent.includes('8'))", what="the staff's 6/8")
    f.shot("staff-verse2")

    # The printed parts: each change written, with the beat it was.
    f.go(f"/p/{song}/print", "document.querySelector('[data-score-metre]')")
    assert f.js("document.querySelectorAll('[data-score-equal]').length") >= 2, "the beat equivalences"
    f.shot("print")

    nine_eight(f)


def nine_eight(f):
    def open_song(meter):
        return f.js("""(async () => {
            const { startFromTemplate } = await import('/js/stores/projects.js');
            const { validateTemplate } = await import('/js/templates.js');
            const fixture = await (await fetch('/tests/fixtures/nine-eight.json')).json();
            const song = (await startFromTemplate(validateTemplate({ ...fixture, timeSignature: '%s' }), { singers: 4, renderGuides: false })).id;
            await (await import('/js/db.js')).get('projects', song);
            return song;
        })()""" % meter)

    song = open_song("9/8")
    f.go(f"/p/{song}/sing", "document.querySelector('#app header')")
    f.wait(f"{SESSION}.session.parts.length >= 4", what="the 9/8 song open")
    f.run(f"""const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), way: 'whole', view: 'staff', fitSaid: true, keyChosen: true }};
        s.practise(s.session.parts.find((p) => p.templatePartKey === 'soprano')); s.savePractice(); s.selectPhrase(0);""")
    f.wait("document.querySelector('[data-staff-view], [data-staff], svg')", what="the staff")
    f.shot("nine-eight-staff")
    f.go(f"/p/{song}/print?auto=0", "document.querySelector('[data-print-system]')")
    assert f.js("document.querySelector('[data-print-system]').textContent.replace(/\\s+/g, '').includes('98')"), "9/8 isn't written"
    assert f.js("document.querySelectorAll('[data-score-triplet]').length") == 0, "a 3 in 9/8"
    f.shot("nine-eight-print")

    song = open_song("3/4")
    f.go(f"/p/{song}/print?auto=0", "document.querySelector('[data-score-triplet]')")
    count = f.js("document.querySelectorAll('[data-score-triplet]').length")
    assert count == 4 * 8, f"{count} triplets, not 8 in each of four parts"
    # Each bracket is above every note head it's over.
    low = f.js("""[...document.querySelectorAll('[data-score-triplet]')].filter((g) => {
        const box = g.getBoundingClientRect();
        return [...g.parentElement.querySelectorAll('[data-score-note] ellipse')].some((e) => {
            const head = e.getBoundingClientRect();
            return head.left < box.right && head.right > box.left && head.top < box.bottom - 0.5;
        });
    }).length""")
    assert low == 0, f"{low} brackets on their notes"
    f.shot("three-four-triplets")


if __name__ == "__main__":
    run("meters", journey)
