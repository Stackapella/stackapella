"""The studio with a template project, end to end: play, a part's Sing (practising is Sing's: the
studio's practice bar is gone) and the studio mixing every part whatever Sing's mode, recording the
next part over loopback (with Undo), a new key, fewer singers, and the state surviving a reload.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from game_frames import every_theme  # noqa: E402
from words_check import text_of, words_contrast, words_readable  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
GUIDE_AUDIBLE = "[...{a}.engine.parts.entries()].filter(([id, p]) => id.endsWith(':guide') && p.mix.audible).length".format(a=AUDIO)


def parts_in_db(f, project):
    return f.js(f"(await (await import('/js/db.js')).allBy('parts', 'projectId', '{project}')).sort((a, b) => a.order - b.order).map((p) => ({{ key: p.templatePartKey, frames: p.frames }}))")


def project_in_db(f, project):
    return f.js(f"(await (await import('/js/db.js')).get('projects', '{project}'))")


def journey(f):
    f.go("/", "document.querySelector('h1')")
    f.mic_checked()  # the mic check (5.1) has its own journeys
    project = f.js("""(async () => {
        const { startFromTemplate } = await import('/js/stores/projects.js');
        const { loadTemplate } = await import('/js/templates.js');
        return (await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 })).id;
    })()""")
    f.go(f"/p/{project}", "document.querySelectorAll('canvas').length > 3")
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")

    # Play, then pause where it is.
    f.click_t("studio.play")
    f.wait(f"{AUDIO}.engine.positionInfo()?.position > 1", what="playback past 1 s")
    f.wait(f"{GUIDE_AUDIBLE} === 4", what="all four guides heard with no part in focus")
    f.click_t("studio.pause")
    f.wait(f"!{AUDIO}.engine.playing", what="paused")
    f.shot("played")

    # Practising a part is Sing's: the row opens in place, and Learn it in Sing opens it, focused.
    soprano = f.js("(await import('/js/i18n.js')).t('parts.soprano')")
    f.run(f"[...document.querySelectorAll('section[aria-labelledby] button[aria-expanded]')].find((b) => b.textContent.includes({soprano!r})).click()")
    f.wait("document.querySelector('button[aria-expanded=true]')", what="the soprano's row open")
    f.shot("row-open")
    f.click_t("studio.row.learn")
    f.wait(f"location.pathname === '/p/{project}/sing' && (await import('/js/stores/session.js')).session.focusPart?.templatePartKey === 'soprano'", what="Sing, on the soprano")
    # Sing's "On your own" doesn't follow into the studio: the studio plays every part.
    f.run("const s = await import('/js/stores/session.js'); s.setMode('own');")
    f.wait(f"(await (await import('/js/db.js')).get('projects', '{project}')).practice.mode === 'own'", what="Sing's mode saved")
    f.run("history.back()")
    f.wait(f"location.pathname === '/p/{project}' && document.querySelector('footer')", what="back in the studio")
    f.click_t("studio.play")
    f.wait(f"{AUDIO}.engine.playing && {GUIDE_AUDIBLE} === 4", what="the studio mixes every part")
    f.click_t("studio.pause")
    # Export's Piano chords underneath adds the song's chords itself, with Sing's chords off (31's catch).
    if f.size == "desktop":
        energy = f.js("""(async () => {
            const s = await import('/js/stores/session.js');
            s.session.practice.chords = false;
            const sum = (r) => r.channels[0].reduce((total, v) => total + v * v, 0);
            const [a, b] = [await s.renderMix({ chords: false }), await s.renderMix({ chords: true })];
            if (a.channels[0].length !== b.channels[0].length) throw new Error(`the renders differ in length: ${a.channels[0].length} and ${b.channels[0].length}`);
            // The piano alone: what the chords add, sample by sample (a sum of the whole mix also counts
            // how the piano happens to line up with the voices, which moves whenever a note does).
            return [sum(a), b.channels[0].reduce((total, v, i) => total + (v - (a.channels[0][i] ?? 0)) ** 2, 0)];
        })()""")
        # The piano sits under the voices (CHORDS_UNDER): its own energy at least 0.2% of theirs (0.59% for Amazing Grace today).
        assert energy[1] > energy[0] * 0.002, f"the chords added nothing: {energy}"

    # The line at the playhead, read in full, before Record (docs/studio-words-plan.md); the lane is the map.
    words_readable(f, "[data-now-words]", "the line at the playhead, stopped")
    if f.size == "phone":
        assert f.js("!document.querySelector('[data-lyrics-lane]').offsetWidth && !!document.querySelector('[data-studio-words]').previousElementSibling.querySelector('[data-line-bar]').offsetWidth"), "a phone's lane is the line bar"
    else:
        assert f.js("parseFloat(getComputedStyle(document.querySelector('[data-lyrics-lane] button')).fontSize)") >= 12, "the lane's words under 12 px"
    if f.skin == "game":
        # The arcade pass (the game agent's): square segments filling in your accent, the words at AA in all eight themes.
        if f.size == "phone":
            assert f.js("getComputedStyle(document.querySelector('[data-line-bar] span[aria-hidden]')).borderRadius") == "0px", "the line bar's segments are square"
        every_theme(f, "the studio with its words")
    words_box = "JSON.stringify((({ top, height }) => [Math.round(top), Math.round(height)])(document.querySelector('[data-studio-words]').getBoundingClientRect()))"
    before = f.js(words_box)
    # Record: a song's next part without a take (the soprano) over loopback, then undo it.
    f.click_t("studio.recordNamed", {"name": soprano})
    f.wait("document.querySelector('[data-headphones]')", what="the headphones question (102.png)")
    f.shot("headphones")
    f.click_t("headphones.start")
    # No timing check first: the first take records with the estimate, the check offered after it (Hillel, 2026-11-15).
    f.wait(f"{AUDIO}.engine.playing?.recording", what="recording")
    assert not f.js("!!document.querySelector('[data-timing]')"), "the timing check before the first take"
    assert f.js(f"{AUDIO}.audio.latencyEstimated"), "the first take without the estimate"
    f.wait(f"{AUDIO}.engine.ctx.currentTime > {AUDIO}.engine.playing.startTime + 2", what="2 s recorded")
    # While singing: the same line, in place (Record moved nothing), the soprano's own words.
    words_readable(f, "[data-now-words]", "the line at the playhead, recording")
    assert "grace" in text_of(f, "[data-now-words]").lower(), text_of(f, "[data-now-words]")
    # The row keeps its height (on a phone the page scrolls the recorded row under it, so only its place on screen moves).
    page = f.js("!!document.querySelector('[data-page-scroll]')")
    now = json.loads(f.js(words_box))
    assert (now[1] == json.loads(before)[1]) if page else (f.js(words_box) == before), f"the words moved at Record: {before} then {now}"
    assert f.js("document.querySelector('[data-studio-words]').getAttribute('aria-hidden')") == "true", "a screen reader talks over the take"
    words_contrast(f, "[data-next-words], [data-now-words] span.text-cream", "the line at the playhead")
    f.shot("recording-words")
    f.click_t("studio.stopRecording")
    next_name = f.js("(await import('/js/i18n.js')).t('parts.bass')")
    # The toast names the next part, and why when your range put it first; Undo only, as the Record button names the part.
    rest = f.js("(async () => { const i = await import('/js/i18n.js'); return i.formatList([i.t('parts.alto'), i.t('parts.tenor')]); })()")
    said = [f.js(f"(await import('/js/i18n.js')).t('studio.{key}', {{ name: '{soprano}', next: '{next_name}', rest: '{rest}' }})") for key in ("recordedNext", "recordedNextFit", "recordedNextThen")]
    f.wait(f"{json.dumps(said)}.some((s) => document.body.innerText.includes(s))", what="the toast naming the next part")
    f.wait(f"(await (await import('/js/db.js')).allBy('parts', 'projectId', '{project}')).some((p) => p.templatePartKey === 'soprano' && p.frames > 0)", what="the soprano take saved")
    f.shot("recorded")
    f.click_t("common.undo")
    f.wait(f"(await (await import('/js/db.js')).allBy('parts', 'projectId', '{project}')).every((p) => p.frames === 0)", what="the take undone")

    # A new key, then two singers.
    f.js("document.querySelector('#song-name').nextElementSibling.click()")
    f.wait("document.querySelector('[role=dialog] form')", what="project settings")
    f.click_t("project.upSemitone")
    f.click(f.js("(await import('/js/i18n.js')).t('common.save')"))
    f.wait(f"(await (await import('/js/db.js')).get('projects', '{project}')).key === 'Ab'", what="the key saved as Ab")
    f.js("document.querySelector('#song-name').nextElementSibling.click()")
    f.wait("document.querySelector('[role=dialog] form')", what="project settings")
    f.js("[...document.querySelectorAll('[role=dialog] [role=radio]')].find((b) => b.textContent.trim() === '2').click()")
    f.click(f.js("(await import('/js/i18n.js')).t('common.save')"))
    f.wait(f"(await (await import('/js/db.js')).allBy('parts', 'projectId', '{project}')).length === 2", what="two parts left")
    f.shot("two-singers")

    # The settings, and Sing's practice state, come back after a reload.
    f.go(f"/p/{project}", "document.querySelectorAll('canvas').length > 1")
    saved = project_in_db(f, project)
    assert saved["practice"]["focus"] and saved["singers"] == 2 and saved["transpose"] == 1, saved["practice"]
    f.js(f"(async () => {{ const s = await import('/js/stores/projects.js'); await s.loadProjects(); await s.deleteProject('{project}'); }})()")


if __name__ == "__main__":
    run("studio_template", journey)
