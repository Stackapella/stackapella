"""Your first song's screens (docs/first-song-plan.md, task 6; js/components/song-bars.js, song-end.js, and the wall's
yourSong), mounted as the lanes will: day 1's end for a guest and signed in, a part's end, all four (to hear, then heard),
Home's card and the account wall. The bars are Stackapella's mark, at its lengths; each screen has one primary, in view on
a phone; keeping the part is now, the tune is tomorrow, in that order. Both skins, English and Spanish, every theme.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from first_week_a11y import checked  # noqa: E402
from flow import run  # noqa: E402

PHONE_FOLD = 664  # an iPhone's page with Safari's bars showing
BAR = '<header class="border-b border-line"><div class="app-bar px-4"><p class="text-[17px] font-semibold text-cream">Amazing Grace</p></div></header>'
MOUNT = """const {{ createApp, h }} = await import('vue'); const {{ t }} = await import('/js/i18n.js');
    const end = await import('/js/components/song-end.js'); const {{ CourseWall }} = await import('/js/components/course-wall.js');
    window.songApp?.unmount(); document.querySelector('#song-test')?.remove(); document.querySelector('#app').hidden = true;
    const box = Object.assign(document.createElement('div'), {{ id: 'song-test', className: 'min-h-dvh bg-ink' }}); box.dataset.ui = 'screen';
    box.innerHTML = {bar} + '<div id="song-in" class="mx-auto w-full {width} px-4 pb-16 pt-3 min-[900px]:px-10 min-[900px]:pt-10"></div>'; document.body.append(box); box.querySelector('header').hidden = {bare};
    window.said = []; const on = (name) => (value) => window.said.push(name + (typeof value === 'string' ? ':' + value : ''));
    const events = Object.fromEntries(['keep', 'next', 'sing', 'hear', 'again', 'email', 'whole', 'back', 'tune'].map((n) => ['on' + n[0].toUpperCase() + n.slice(1), on(n)]));
    const share = () => h('button', {{ type: 'button', class: 'btn-secondary' }}, t('results.share.button'));
    const app = createApp({{ render: () => h({component}, {{ ...{props}, ...events }}, {slots}) }}); app.config.globalProperties.t = t; app.mount('#song-in'); window.songApp = app;
    window.scrollTo(0, 0); await new Promise((r) => setTimeout(r, 1300));"""
SONG = {"song": "Amazing Grace"}
NEXT = {"number": 2, "title": {"en": "Match a note", "es": "Iguala una nota"}, "minutes": 3}
DAY1 = {**SONG, "sung": ["held"], "just": "held", "place": {"place": 1, "total": 5}, "note": 57, "range": {"low": 53, "high": 64, "guess": True}, "stars": 3, "fresh": True}
TWO = {**SONG, "sung": ["held", "tune"], "just": "tune"}
ALL = {**SONG, "sung": ["held", "tune", "low", "high"], "just": "high"}
PART = {"s": "Soprano", "s2": "Soprano 2", "m": "Mezzo-soprano 2", "a": "Alto", "a2": "Contralto", "t": "Tenor", "b": "Baritone", "b2": "Bass"}


def another(keys, sung, then):
    """Another song's card: its parts by their keys (PART), those sung, and the one to sing next."""
    colours = ["#f47b31", "#ffea6b", "#45eca4", "#968dfd", "#4cc9f0", "#f72585", "#8ac926", "#d56a9f"]
    return {"song": "The Lanterns Along the Harbor Wall", "sung": sung, "next": then, "parts": [{"key": k, "name": PART[k], "color": c} for k, c in zip(keys, colours)]}


SCREENS = [
    ("day1-guest", "end.SongEnd", {**DAY1, "guest": True}, "{}", "keep"),
    ("day1-signed-in", "end.SongEnd", {**DAY1, "next": NEXT, "email": "offer"}, "{}", "next"),
    ("day2", "end.SongEnd", {**TWO, "next": NEXT, "email": "on"}, "{}", "next"),
    ("day4", "end.SongEnd", ALL, "{ share }", "hear"),
    ("day4-heard", "end.SongEnd", {**ALL, "just": None, "heard": True}, "{ share }", "whole"),
    ("home-card", "end.SongCard", {**SONG, "sung": ["held"]}, "{}", "sing:tune"),
    ("card-2-parts", "end.SongCard", another(["a", "t"], ["a"], "t"), "{}", "sing:t"),
    ("card-4-parts", "end.SongCard", another(["s", "a", "t", "b2"], [], "a"), "{}", "sing:a"),
    ("card-8-parts", "end.SongCard", another(list(PART), ["a", "t", "b2"], "m"), "{}", "sing:m"),
    ("wall", "CourseWall", {"lessonId": "1-match", "place": "lesson", "home": "/learn", "yourSong": {"song": "Amazing Grace", "sung": ["held"], "tune": True}}, "{}", None),
]


def mount(f, component, props, slots, wide=True, bare=False):
    f.run(MOUNT.format(bar=json.dumps(BAR), width="max-w-[67.5rem]" if wide else "max-w-[38rem]", bare=json.dumps(bare), component=component, props=json.dumps(props), slots=slots))


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def screens(f, language):
    for label, component, props, slots, says in SCREENS:
        mount(f, component, props, slots, wide=component != "CourseWall")
        where = f"{label} {language}"
        f.no_sideways(where)
        clipped = f.js("""[...document.querySelectorAll('[data-song-bars] > li')].filter((li) => { const [name, word] = li.querySelectorAll('[data-bar-name], [data-bar-you], [data-bar-soon]'); const a = name.getBoundingClientRect(), b = word?.getBoundingClientRect(), bar = li.getBoundingClientRect();
            return a.right > bar.right - 4 || (b && (b.left < a.right + 2 || b.right > li.parentElement.getBoundingClientRect().right + 1)); }).map((li) => li.innerText)""")
        assert not clipped, f"{where}: words past their bar or over each other: {clipped}"
        if says:
            primary = "[...document.querySelectorAll('#song-test .btn-primary')]"
            assert f.js(f"{primary}.length") == 1, f"{where}: {f.js(primary + '.map((b) => b.textContent.trim())')}"
            if f.size == "phone":
                bottom = f.js(f"Math.round({primary}[0].getBoundingClientRect().bottom)")
                assert bottom <= PHONE_FOLD, f"{where}: the primary ends at {bottom} px"
        f.shot(label if language == "en" else f"{language}-{label}")
        if says:
            f.run("document.querySelector('#song-test .btn-primary').click()")
            assert f.js("window.said") == [says], f"{where}: {f.js('window.said')}"


def journey(f):
    f.go("/learn?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.run("await (await import('/js/stores/learning.js')).loadLearning()")
    screens(f, "en")
    # The bars are the mark's: its lengths, from one left edge.
    mount(f, "end.SongEnd", ALL, "{}")
    lengths = f.js("[...document.querySelectorAll('[data-song-bars] > li')].map((li) => li.getBoundingClientRect()).map((r) => [Math.round(r.left), r.width])")
    assert len({left for left, _ in lengths}) == 1, f"one left edge: {lengths}"
    mark = f.js("[...(await import('/js/logo-mark.js')).LOGO_MARK.matchAll(/width='([0-9.]+)' height='29/g)].map((m) => +m[1])")
    drawn = [round(w / lengths[0][1], 2) for _, w in lengths]
    assert all(abs(a - b / mark[0]) < 0.02 for a, b in zip(drawn, mark)), f"{drawn} is not the mark's {mark}"
    # While it plays, the voices not heard yet are dim.
    mount(f, "end.SongEnd", {**ALL, "playing": True, "sounding": ["held", "tune"]}, "{ share }")
    assert f.js("document.querySelectorAll('[data-song-bars] > [data-quiet]').length") == 2, "two voices not in yet"
    f.shot("day4-playing")
    # A guest keeps the part now; tomorrow comes after the button that does it.
    mount(f, "end.SongEnd", {**DAY1, "guest": True}, "{}")
    assert f.js("!!(document.querySelector('[data-song-keep]').compareDocumentPosition(document.querySelector('[data-song-tomorrow]')) & Node.DOCUMENT_POSITION_FOLLOWING)"), "Tomorrow is read before Keep my part"
    # The wall, in the song's words, with the tune first under Not now (song_thread taps it: it goes to the song's part 2).
    mount(f, *SCREENS[-1][1:4], wide=False)
    f.run("document.querySelector('[data-wall-not-now]').click(); await new Promise((r) => setTimeout(r, 300));")
    assert f.js("document.querySelector('[data-wall-tune]')?.textContent.trim()") == t(f, "yourSong.wall.tuneFirst"), "no tune first under Not now"
    f.shot("wall-not-now")
    # Accessible in every theme, the last one light.
    for label, component, props, slots, _ in (SCREENS[0], SCREENS[4], SCREENS[5], SCREENS[8]):
        mount(f, component, props, slots)
        f.run("if (!document.querySelector('#song-test h1')) { const h = document.createElement('h1'); h.className = 'sr-only'; h.textContent = 'Home'; document.querySelector('#song-test').prepend(h); }")
        checked(f, label)
        f.run("window.scrollTo(0, 0); document.activeElement?.blur()")
        f.shot(f"light-{label}")
    f.run("window.stackapellaTheme.choose({ mode: 'dark', colour: 'graphite', accent: null, customAccent: null }); await (await import('/js/i18n.js')).chooseLanguage('es'); await new Promise((r) => setTimeout(r, 800));")
    screens(f, "es")


if __name__ == "__main__":
    run("song_screens", journey)
