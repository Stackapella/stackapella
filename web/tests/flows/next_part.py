"""The next part of your song (docs/build-plan-2026-11-23.md, section 4; behind next_part), against the mock: Amazing Grace
with its soprano sung, and a range the alto fits, gives the song's Home card one line, "Next: the Alto, in your range".
It opens Sing on the alto, part by part from its first phrase, with the intro "Your Alto, over the part you've sung";
Hear it first plays the soprano take and the alto's guide, and nothing else. Without a range, the line names the first
part not sung, plainly. Switched off, no line.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
HOME = "/?api=mock&scenario=&as=member"
LINE = "document.querySelector('[data-next-part]')"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def range_kept(f, low, high):
    f.run(f"""const db = await import('/js/db.js'); const {{ emptyProgress }} = await import('/js/course.js');
        const kept = (await db.get('learning', 'progress')) ?? emptyProgress();
        await db.put('learning', {{ ...kept, range: {json.dumps({"low": low, "high": high}) if low else 'null'} }}, 'progress');""")


def journey(f):
    f.go(HOME, "document.querySelector('#app header')")
    f.run("sessionStorage.setItem('stackapella.mockNextPart', '1')")
    # Amazing Grace, its soprano sung: a take on that part only.
    f.run("""(async () => {
        const s = await import('/js/stores/projects.js'); const { loadTemplate } = await import('/js/templates.js'); const db = await import('/js/db.js');
        const p = await s.startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4, keyChosen: true });
        const soprano = (await db.allBy('parts', 'projectId', p.id)).find((x) => x.templatePartKey === 'soprano');
        await s.savePart({ ...soprano, frames: 48000, sampleRate: 48000, peaks: [0.2, 0.4, 0.3], offsetSeconds: 0 }, new Float32Array(48000).fill(0.05));
        window.songId = p.id; })()""")
    f.wait("window.songId", what="a song with the soprano sung")
    song = f.js("window.songId")
    range_kept(f, 57, 72)
    f.go(HOME, f"document.querySelector('[data-next-part]')")
    assert f.js(f"{LINE}.dataset.nextPart") == "alto", f.js(f"{LINE}.dataset.nextPart")
    assert f.js(f"{LINE}.textContent.trim()") == t(f, "nextPart.homeFits", {"part": "Alto"}), f.js(f"{LINE}.textContent.trim()")
    assert f.js("document.querySelectorAll('[data-next-part]').length") == 1, "one card at a time"
    f.run(f"{LINE}.scrollIntoView({{ block: 'center' }})")
    f.shot("home")
    # Sing, on the alto, over the soprano sung.
    f.run(f"{LINE}.click()")
    f.wait(f"location.pathname === '/p/{song}/sing' && document.querySelector('[data-next-intro]')", what="Sing, with the next part's intro")
    assert f.js("location.search") == "", "the address made plain"
    assert f.js("document.querySelector('[data-next-intro] p').textContent.trim()") == t(f, "nextPart.intro", {"part": "Alto", "count": 1})
    focus = "(await import('/js/stores/session.js')).session"
    assert f.js(f"(async () => {{ const s = {focus}; return s.parts.find((p) => p.id === s.practice.focus)?.templatePartKey; }})()") == "alto", "Sing on the alto"
    f.shot("sing")
    f.run("document.querySelector('[data-next-hear]').click()")
    f.wait("!document.querySelector('[data-next-intro]')", what="heard: the intro steps aside")
    off = f.js(f"(async () => {{ const s = {focus}; return s.parts.filter((p) => s.hearing.off.includes(p.id)).map((p) => p.templatePartKey).sort().join(','); }})()")
    assert off == "bass,tenor", f"Hear it first plays the soprano and the alto only (off: {off})"
    # Without a range: the first part not sung, said plainly.
    range_kept(f, None, None)
    f.go(HOME, "document.querySelector('[data-next-part]')")
    assert f.js(f"{LINE}.textContent.trim()") == t(f, "nextPart.home", {"part": "Alto"}), f.js(f"{LINE}.textContent.trim()")
    # Switched off: no line.
    f.run("sessionStorage.removeItem('stackapella.mockNextPart')")
    f.go(HOME, "document.querySelector('#app main')")
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js(f"!!{LINE}"), "the line with next_part off"


if __name__ == "__main__":
    run("next_part", journey)
