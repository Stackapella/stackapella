"""Sharing in plain sight (Hillel's dad, 2026-11-23: on a phone he recorded a song but couldn't find how to share it). A
first-time singer's take review offers Share in its footer (one tap to the share sheet), and the studio shows Share on a
phone without opening the More menu. Signed in, Share there makes a first link that comes back ready to copy.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, SESSION, clear_projects, new_song, t  # noqa: E402


def journey(f):
    f.go("/voice", "document.querySelector('#app header, #app main')")
    f.mic_checked()
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.run("sessionStorage.setItem('stackapella.headphones', '1')")
    f.run(f"""const a = {AUDIO}; await a.openMic();
        for (const route of ['speakers', 'wired', 'bluetooth']) localStorage.setItem(`stackapella.latency.${{a.audio.mic?.label ?? 'default'}}.${{route}}.${{a.engine.sampleRate}}`, '0');
        a.chooseRoute('wired');""")
    clear_projects(f)
    song = new_song(f, "are-you-sleeping")
    f.go(f"/p/{song}/sing", "document.querySelector('#app header')")
    f.wait(f"{SESSION}.session.parts.length > 3", what="the parts")
    f.run(f"""const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), way: 'whole', fitSaid: true, keyChosen: true }};
        s.practise(s.session.parts.find((p) => p.templatePartKey === 'soprano')); s.savePractice();""")
    f.wait("!document.body.innerText.includes(" + repr(t(f, "sing.chooser.yourPart")) + ")", what="past the chooser")
    f.press("r")
    f.wait(f"{AUDIO}.engine.playing?.recording && {AUDIO}.engine.ctx.currentTime > {AUDIO}.engine.playing.startTime + 3", timeout=30, what="3 s sung")
    f.press("Escape")
    f.wait("document.querySelector('[data-take-review]')", timeout=30, what="the take review")
    # One tap from the finished take: Share, in the footer, labelled.
    f.wait("document.querySelector('[data-review-share]')", what="Share in the take review")
    assert f.js("document.querySelector('[data-review-share]').textContent.trim()") == t(f, "share.title")
    f.shot("take-review-share")
    f.run("document.querySelector('[data-review-share]').click()")
    # The share sheet (a guest's asks them to sign in first; an account's makes the link).
    words = [t(f, "share.createLink"), t(f, "share.signIn")]
    f.wait("(() => { const d = document.querySelector('[role=dialog]')?.innerText ?? ''; return " + repr(words) + ".some((w) => d.includes(w)); })()", what="the share sheet, one tap away")
    f.shot("share-sheet")
    f.press("Escape")
    # The studio: Share on the header itself, never only in More.
    f.go(f"/p/{song}", "document.querySelectorAll('canvas').length > 3")
    if f.size == "phone":
        f.wait("document.querySelector('[data-studio-share]')?.getClientRects().length", what="Share on a phone's studio header")
        f.shot("studio-share")
    # Signed in, a first link made from there (share_update proves the mix sent; this, that the link comes back to copy).
    f.go(f"/p/{song}?api=mock&scenario=&as=member", "document.querySelectorAll('canvas').length > 3")
    f.wait("(async () => !!(await import('/js/stores/account.js')).account.me)()", what="signed in")
    # The mock has no account to save to: the project as the account would have it (a version), so sharing goes on.
    f.run(f"const db = await import('/js/db.js'); const p = await db.get('projects', {json.dumps(song)}); await db.put('projects', {{ ...p, version: Math.max(1, p.version || 0), notSaved: false }});")
    f.go(f"/p/{song}", "document.querySelectorAll('canvas').length > 3")
    f.run(f"{SESSION}.session.project.title = 'Twinkle, Twinkle, Little Star';")  # longer than a phone's field
    if f.size == "phone":
        f.wait("document.querySelector('[data-studio-share]')?.getClientRects().length", what="Share on the header")
        f.run("document.querySelector('[data-studio-share]').click()")
    else:
        label = json.dumps(t(f, "share.title"))
        f.wait(f"[...document.querySelectorAll('#app header button')].some((b) => b.getClientRects().length && b.textContent.trim().endsWith({label}))", what="Share")
        f.run(f"[...document.querySelectorAll('#app header button')].find((b) => b.getClientRects().length && b.textContent.trim().endsWith({label})).click()")
    f.wait("document.querySelector('form[data-share]')", what="the share form")
    # The window opens on the name, and a long one is read from its start (it showed "winkle, Little Star" on a phone, 2026-12-23).
    # Focused here as a flight's window focuses it on opening: a browser then puts the caret where it was, the end unless it was set.
    f.run("document.querySelector('#share-title').focus(); await new Promise((r) => setTimeout(r, 300))")
    name = f.js("(() => { const n = document.querySelector('#share-title'); return { value: n.value, from: n.scrollLeft, caret: n.selectionStart, over: n.scrollWidth - n.clientWidth }; })()")
    assert name["value"] == "Twinkle, Twinkle, Little Star" and name["from"] == 0 and name["caret"] == 0, f"the name's start is out of sight: {name}"
    assert f.size != "phone" or name["over"] > 0, f"the name fits, so this tries nothing: {name}"
    f.shot("long-name")
    f.run("globalThis.mockShareBody = null; const name = document.querySelector('#share-title'); name.value = 'My first link'; name.dispatchEvent(new Event('input'));")
    f.click_t("share.createLink")
    f.wait("document.querySelector('[data-share-done]') || document.querySelector('[role=dialog] [role=alert], [role=dialog] .notice')", timeout=60, what="the link, or why not")
    assert f.js("!!document.querySelector('[data-share-done]')"), f.js("document.querySelector('[role=dialog]').innerText")
    body = f.js("globalThis.mockShareBody")
    assert not body.get("replaces") and body.get("title") == "My first link", body
    url = f.js(f"document.querySelector('[data-share-done] input[aria-label={json.dumps(t(f, 'share.link'))}]')?.value ?? ''")
    assert url.startswith("http"), f"no link to copy: {url!r}"
    f.no_sideways("the link made")
    f.shot("first-link")
    clear_projects(f)


run("share_mobile", journey)
