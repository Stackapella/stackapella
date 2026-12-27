"""A triplet on Sing's staff and on the note editor's (components/sing/staff.js): Haul on the Bowline (4/4, a quarter and an
eighth) and La paloma (2/4, dotted ones, and notes held into one) have a "3" in a bracket over each triplet's notes, drawn at a
readable size, on no note, word or note name and under nothing above the staff; and while it plays, as the lit note moves
along the line. Pictures of each. Against the mock; the songs are read from the server's copy.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

SESSION = "(await import('/js/stores/session.js'))"
SONGS = Path(__file__).resolve().parents[3] / "server" / "database" / "templates"
# (song, part, a line's start beat)
LINES = [("haul-on-the-bowline", "soprano", 0), ("la-paloma", "alto", 10), ("la-paloma", "soprano", 91.5), ("la-paloma", "alto", 91.5)]

# Every bracket on the page: its 3's height on the screen, and what of the staff's notes and words, or of what's above the staff, it's on.
CHECK = """(() => {
    const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    const out = { count: 0, smallest: 99, on: [], sung: [] };
    for (const staff of document.querySelectorAll('[data-staff]')) {
        const above = [...(staff.parentElement?.children ?? [])].filter((el) => el !== staff && !el.contains(staff) && el.textContent.trim() && !el.closest('.sr-only')).map((el) => el.getBoundingClientRect()).filter((r) => r.height > 2);
        for (const g of staff.querySelectorAll('[data-staff-triplet]')) {
            out.count++;
            const three = g.querySelector('text').getBoundingClientRect();
            out.smallest = Math.min(out.smallest, three.height);
            const whole = g.getBoundingClientRect();
            for (const el of g.ownerSVGElement.querySelectorAll('[data-staff-note] ellipse, [data-staff-note] > text')) if (hit(whole, el.getBoundingClientRect())) out.on.push(el.textContent || 'a note');
            for (const r of above) if (hit(whole, r)) out.on.push('what is above or under the staff');
        }
    }
    return out;
})()"""


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    opened = {}
    for song, part, start in LINES:
        if song not in opened:
            template = json.loads((SONGS / f"{song}.json").read_text())
            opened[song] = f.js(f"""(async () => {{
                const {{ startFromTemplate }} = await import('/js/stores/projects.js');
                const {{ validateTemplate }} = await import('/js/templates.js');
                return (await startFromTemplate(validateTemplate({json.dumps(template)}), {{ singers: 4, renderGuides: false }})).id;
            }})()""")
        f.go(f"/p/{opened[song]}/sing", "document.querySelector('#app header')")
        f.wait(f"{SESSION}.session.parts.length >= 4", what=f"{song} open")
        f.run(f"""const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), way: 'whole', view: 'staff', fitSaid: true, keyChosen: true }};
            s.practise(s.session.parts.find((p) => p.templatePartKey === '{part}')); s.savePractice();
            s.selectPhrase(s.session.phraseList.findIndex((p) => Math.abs(p.startBeat - {start}) < 0.01));""")
        f.wait("document.querySelector('[data-staff] > svg [data-staff-note]')", what=f"{song}'s staff")
        f.run("await new Promise((r) => setTimeout(r, 500))")  # the row split follows the measured width
        f.shot(f"{song}-{part}-{start:g}")
        check(f, f"{song} {part} {start:g}")
    # While it's played, the note sung lit and its row turning: looked at every tenth of a second to the end of the line.
    f.js("(await import('/js/audio.js')).unlock()")
    f.run(f"await {SESSION}.togglePlay()")
    f.wait(f"{SESSION}.session.playing", what="it playing")
    for _ in range(20):
        got = f.js(CHECK)
        assert not got["on"], f"while it plays a bracket is on {got['on']}"
        f.run("await new Promise((r) => setTimeout(r, 100))")
    f.shot("playing")

    f.no_sideways("the staff with its triplets")

    # The note editor's staff, on a copy.
    for song in ("haul-on-the-bowline", "la-paloma"):
        template = json.loads((SONGS / f"{song}.json").read_text())
        line = next(start for name, _, start in LINES[::-1] if name == song)
        f.go("/", "document.querySelector('#app header')")
        draft = f.js(f"""(async () => {{
            const {{ copyOf }} = await import('/js/creator.js');
            const {{ newDraft }} = await import('/js/views/create.js');
            const {{ saveDraft }} = await import('/js/stores/templates.js');
            const draft = newDraft('copy', copyOf({json.dumps(template)}, 'A copy'));
            await saveDraft(draft);
            return draft.id;
        }})()""")
        f.go(f"/create/{draft}", "document.querySelector('[data-note]')")
        f.click_t("create.edit.staff")
        f.wait("document.querySelector('[data-staff] [data-staff-note]')", what="the editor's staff")
        if line:  # the line with the triplets: its first note picked in the lane
            at = next(i for i, n in enumerate(template["parts"][0]["guide"]["notes"]) if n["beat"] >= line - 1e-6)
            f.click_t("create.edit.lane")
            f.wait(f"document.querySelectorAll('[data-note]').length > {at}", what="the lane")
            f.run(f"document.querySelectorAll('[data-note]')[{at}].dispatchEvent(new PointerEvent('pointerdown', {{ bubbles: true }}))")
            if f.size != "desktop":
                f.wait("document.querySelector('[role=dialog]')", what="the note's sheet")
                f.click_t("common.close")
            f.click_t("create.edit.staff")
            f.wait("document.querySelector('[data-staff] [data-staff-note]')", what="the editor's staff")
        f.run("document.querySelector('[data-staff]').scrollIntoView({ block: 'center' }); await new Promise((r) => setTimeout(r, 300))")
        f.shot(f"editor-{song}")
        check(f, f"the editor, {song}", smallest=0)


def check(f, what, smallest=9):
    got = f.js(CHECK)
    print(f"    {what} at {f.size}: {got['count']} shown, the smallest 3 {got['smallest']:.1f} px high")
    assert got["count"] >= 1, f"{what}: no 3"
    assert not got["on"], f"{what}: a bracket is on {got['on']}"
    assert got["smallest"] >= smallest, f"{what}: a 3 only {got['smallest']:.1f} px high"


if __name__ == "__main__":
    run("staff_triplets", journey, sizes=("phone", "desktop"))
