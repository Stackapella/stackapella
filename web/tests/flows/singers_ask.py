"""Asking anyone to record (Hillel, 2026-12-07: "I should be able to ask anyone through the app"). On Admin > Singers: what's
left to record by session, from the content; Ask a singer, of someone here (with the message to send them) or of someone new
by a link, with the session as their first job; taking it back; and why nobody can be asked to speak yet, then can. On the
singer's phone: a whole session one clip after another, a spoken one's words to read, each easy to sing again.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
CONTRACT = Path(__file__).resolve().parents[3] / "contract"
SENT = "(globalThis.mockBodies ?? []).filter((c) => c.operation === '%s').map((c) => c.body)"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def answers(f, patches, path):
    """The mock's answers, changed: {operation: JavaScript that edits `json`}; then `path` opened with them."""
    cases = "".join(f"if (init.operation === {json.dumps(op)}) {{ {js} }}\n" for op, js in patches.items())
    f.run(f"""const api = await import('/js/api.js'); const {{ mockFetch }} = await import('/js/api-mock.js');
        globalThis.deleted = [];
        api.useTransport(async (url, init = {{}}) => {{
            if (init.operation === 'admin.beta.assignments.delete') globalThis.deleted.push(decodeURIComponent(String(url).split('?')[0].split('/').at(-1)));
            const answer = await mockFetch(url, init);
            if (!{json.dumps(list(patches))}.includes(init.operation)) return answer;
            const json = await answer.json();
            {cases}
            return new Response(JSON.stringify(json), {{ status: answer.status, headers: {{ 'Content-Type': 'application/json' }} }});
        }});
        globalThis.mockBodies = [];
        const {{ navigate }} = await import('/js/router.js'); navigate('/settings'); await new Promise((r) => setTimeout(r, 300)); navigate({json.dumps(path)});""")


PEOPLE = """
    const one = json.data[0];
    const part = (clipId, status) => ({ id: clipId + status, kind: 'clip', templateId: null, templateTitle: null, partKey: null, clipId, minutes: 10, status });
    json.data = [
        { ...structuredClone(one), id: 'Aa1', name: 'Ana Ruiz', email: null, note: null, link: 'accepted', credit: { mode: 'name', name: 'Ana Ruiz' }, assignments: [part('vibrato.wobble', 'to_record'), part('vibrato.natural', 'guide')] },
        { ...structuredClone(one), id: 'Bb2', name: 'Kim Lee', email: null, note: null, link: 'accepted', volunteer: true, credit: { mode: 'name', name: 'Kim Lee' }, assignments: [] },
        { ...structuredClone(one), id: 'Cc3', name: 'Lou Park', email: null, note: null, link: 'expired', credit: { mode: null, name: null }, assignments: [] },
    ];"""


def choose(f, selector, value):
    f.run(f"const s = document.querySelector({json.dumps(selector)}); s.value = {json.dumps(value)}; s.dispatchEvent(new Event('change'));")


def admin(f):
    f.go("/admin/singers?api=mock&scenario=&as=admin", "document.querySelector('main')")
    answers(f, {"admin.beta.singers.list": PEOPLE}, "/admin/singers")
    f.wait("document.querySelector('[data-session=vibrato] [data-take-back]')", what="what's left to record, and who has it")
    # How far each session is, from the content's own list; why nobody can speak yet, in plain words.
    assert f.js("document.querySelector('[data-session=vibrato] [data-session-count]').textContent") == t(f, "admin.singers.sessions.recorded", {"recorded": 1, "count": 3})
    assert f.js("document.querySelector('[data-session=welcome] [data-session-count]').textContent") == t(f, "admin.singers.sessions.recorded", {"recorded": 0, "count": 2})
    assert f.js("document.querySelector('[data-no-speech]').innerText").strip() == t(f, "admin.singers.sessions.noSpeech")
    # The agreement still has blanks: said before anyone's invited.
    assert f.js("document.querySelector('[data-agreement-blanks]').innerText").strip() == t(f, "admin.singers.blanks", {"count": 7})
    f.no_sideways("the sessions")
    f.shot("sessions")

    # Someone here: only what nobody has, or all of it again; the spoken line waits. Then what to send them.
    f.run("document.querySelector('[data-ask=welcome]').click()")
    f.wait("document.querySelector('[data-ask-singer]')", what="Ask a singer")
    assert f.js("document.querySelector('[data-speech-waits]').innerText").strip() == t(f, "admin.singers.ask.speechWaits", {"count": 1})
    names = f.js("[...document.querySelectorAll('[data-ask-who] option')].map((o) => o.textContent.trim())")
    assert names[1] == "Ana Ruiz" and names[2].startswith("Kim Lee (") and names[-1] == t(f, "admin.singers.ask.someoneNew"), names
    choose(f, "[data-ask-who]", "Bb2")
    f.shot("ask")
    f.run("document.querySelector('[data-ask-singer]').requestSubmit()")
    f.wait("document.querySelector('[data-asked-message]')", what="what to send them")
    assert f.js(SENT % "admin.beta.assignments.create") == [{"clipId": "stackapella-course.vowels", "minutes": 30}], f.js(SENT % "admin.beta.assignments.create")
    message = f.js("document.querySelector('[data-asked-message]').value")
    assert "Kim" in message and f.js("location.origin") + "/beta" in message, message
    f.wait_text(t(f, "admin.singers.ask.volunteerHelp"))  # a volunteer accepts the singers' agreement first
    f.shot("asked")
    f.run("document.querySelector('[role=dialog] button[aria-label]')?.click()")
    f.wait("!document.querySelector('[data-asked]')", what="closed")

    # All of a session again, to replace what's there: asked for whoever has it.
    f.run("globalThis.mockBodies = []; document.querySelector('[data-ask=vibrato]').click()")
    f.wait("document.querySelector('[data-ask-singer] input[value=all]')", what="which clips")
    f.run("document.querySelector('[data-ask-singer] input[value=all]').click()")
    choose(f, "[data-ask-who]", "Cc3")
    f.run("document.querySelector('[data-ask-singer]').requestSubmit()")
    # Someone who never opened their link needs one to send.
    f.wait("document.querySelector('[data-asked]') && !document.querySelector('[data-asked-message]')", what="a link to make")
    assert [b["clipId"] for b in f.js(SENT % "admin.beta.assignments.create")] == ["vibrato.straight", "vibrato.natural", "vibrato.wobble"], "in the session's order"
    f.run("document.querySelector('[role=dialog] button[aria-label]')?.click()")
    f.wait("!document.querySelector('[data-asked]')", what="closed")

    # Someone new: the invite, with the session already their first job, then the link, shown once.
    f.run("globalThis.mockBodies = []; document.querySelector('[data-ask=welcome]').click()")
    f.wait("document.querySelector('[data-ask-singer]')", what="Ask a singer")
    choose(f, "[data-ask-who]", "new")
    f.run("document.querySelector('[data-ask-singer]').requestSubmit()")
    f.wait("document.querySelector('[data-invite-job]')", what="the invite, with the session as their first job")
    f.type("[role=dialog] form input[required]", "Sam Green")
    f.shot("invite")
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait("document.getElementById('singer-link')", what="the link")
    body = f.js(SENT % "admin.beta.singers.create")[0]
    assert body["parts"] == [] and body["clips"] == [{"clipId": "stackapella-course.vowels", "minutes": 30}], body
    f.run("document.querySelector('[role=dialog] button[aria-label]')?.click()")
    f.wait("!document.getElementById('singer-link')", what="closed")

    # They didn't get to it: taken back, what they haven't sent.
    f.run("globalThis.mockBodies = []; document.querySelector('[data-session=vibrato] [data-take-back]').click()")
    f.wait_text(t(f, "admin.singers.sessions.takeBackTitle", {"name": "Ana Ruiz"}))
    f.shot("take-back")
    f.run("const form = document.querySelector('[role=dialog] form'); if (form) form.requestSubmit(); else document.querySelector('[role=dialog] .btn-primary').click();")
    f.wait_text(t(f, "admin.singers.sessions.takenBack"))
    assert f.js("globalThis.deleted") == ["vibrato.wobbleto_record"], "only what they hadn't sent"

    # Once the agreement covers speech, the spoken line is asked for with the rest.
    answers(f, {"admin.beta.singers.list": PEOPLE, "admin.beta.clips.list": "json.speech = true;"}, "/admin/singers")
    f.wait("document.querySelector('[data-ask=welcome]') && !document.querySelector('[data-no-speech]')", what="speech open")
    f.run("document.querySelector('[data-ask=welcome]').click()")
    f.wait("document.querySelector('[data-ask-singer]')", what="Ask a singer")
    choose(f, "[data-ask-who]", "Aa1")
    f.run("document.querySelector('[data-ask-singer]').requestSubmit()")
    f.wait("document.querySelector('[data-asked]')", what="asked")
    assert [b["clipId"] for b in f.js(SENT % "admin.beta.assignments.create")] == ["stackapella-course.hello", "stackapella-course.vowels"]


SESSION = """
    const one = json.data.find((x) => x.kind === 'clip');
    const clip = (id, more) => ({ ...structuredClone(one), id, clip: { ...structuredClone(one.clip), courseId: 'stackapella-course', courseTitle: 'Learn to sing harmony', style: null, ...more } });
    json.data = [
        clip('Say1', { id: 'stackapella-course.hello', say: "Hi! Everyone has a note that's easy to sing. Here's mine: ooo. Now let's find yours.", sing: 'Warm and easy, like greeting a friend.', language: 'en', check: 'level', pitch: null, seconds: 2 }),
        clip('Sing2', { id: 'stackapella-course.vowels', sing: '"Oo", "oh", "ah" on one note.', seconds: 2 }),
        clip('Sing3', { id: 'stackapella-course.hold', sing: 'An easy "oo", held.', seconds: 2 }),
    ];
    for (const id of globalThis.sentClips ?? []) Object.assign(json.data.find((x) => x.id === id), { status: 'submitted' });"""


def singer(f):
    f.go("/beta?api=mock&scenario=&as=singer", "document.querySelector('main h1')")
    # Calm, with a script to read, unless they chose game mode; and the app's own look again on the way out.
    f.run("localStorage.removeItem('stackapella.appearance'); document.cookie = 'sa_theme=; path=/; max-age=0'; window.stackapellaTheme.apply();")
    f.wait("document.documentElement.dataset.skin === 'serious'", what="My parts calm")
    # A light or dark picked there is calm's, the look showing, and no choice of game mode's.
    f.run("window.stackapellaTheme.choose({ mode: 'light' })")
    f.wait("document.documentElement.dataset.theme.endsWith('-light') && document.documentElement.dataset.skin === 'serious'", what="My parts calm and light")
    assert f.js("window.stackapellaTheme.chosen().gameMode") is None, "game mode's own light or dark untouched"
    f.run("window.stackapellaTheme.choose({ skin: 'game' })")
    f.wait("document.documentElement.dataset.skin === 'game'", what="game mode, chosen")
    f.run("localStorage.removeItem('stackapella.appearance'); document.cookie = 'sa_theme=; path=/; max-age=0'; window.stackapellaTheme.apply(); (await import('/js/router.js')).navigate('/');")
    f.wait("document.documentElement.dataset.skin === 'game'", what="the app's own look after My parts")
    f.run("(await import('/js/router.js')).navigate('/beta')")
    f.wait("document.documentElement.dataset.skin === 'serious'", what="calm again")
    f.mic_checked()
    answers(f, {"beta.parts.list": SESSION}, "/beta")
    f.wait("document.querySelector('[data-clip-sit]')", what="Record all 3")
    assert f.js("document.querySelector('[data-clip-sit]').innerText").strip() == t(f, "beta.clips.sitting.start", {"count": 3})
    f.no_sideways("the clips")
    f.shot("singer-clips")
    f.run("document.querySelector('[data-clip-sit]').click()")
    f.wait("document.querySelector('[data-clip-sitting] [data-clip-say]')", what="the first, spoken")
    f.wait_text(t(f, "beta.clips.sitting.at", {"at": 1, "count": 3}))
    assert not f.js(f"document.querySelector('[data-clip-sitting]').innerText.includes({json.dumps(t(f, 'beta.clips.hearNote'))})"), "no note to match when speaking"
    f.no_sideways("a spoken clip")
    f.shot("singer-say")
    # Said: it runs past its 2 seconds to leave time to finish, and Done ends it; nothing about pitch or how long it was sung.
    f.click_t("beta.clips.record")
    f.wait_text(t(f, "beta.clips.sayNow"), timeout=10)
    f.run("await new Promise((r) => setTimeout(r, 4200))")
    assert f.js(f"document.body.innerText.includes({json.dumps(t(f, 'beta.clips.sayNow'))})"), "cut off before they'd finished speaking"
    f.click_t("beta.clips.done")
    f.wait_text(t(f, "beta.clips.sayAgain"))
    assert not f.js(f"document.body.innerText.includes({json.dumps(t(f, 'beta.clips.short'))})"), "speech isn't checked for singing"
    f.shot("singer-said")
    # On to the next, sung; back again, where the one before can be done again; then on past them all.
    f.run("document.querySelector('[data-sitting-next]').click()")
    f.wait_text(t(f, "beta.clips.sitting.at", {"at": 2, "count": 3}))
    f.shot("singer-sing")
    f.run("document.querySelector('[data-sitting-back]').click()")
    f.wait("document.querySelector('[data-clip-sitting] [data-clip-say]')", what="back to the first")
    for _ in range(3):
        f.run("document.querySelector('[data-sitting-next]').click()")
    f.wait_text(t(f, "beta.clips.sitting.done"))
    f.shot("singer-done")
    # One sent already can be sung again until it's heard.
    f.run("globalThis.sentClips = ['Sing2']")
    f.click_t("beta.clips.sitting.leave")
    answers(f, {"beta.parts.list": SESSION}, "/beta")
    f.wait("document.querySelector('[data-clip-sit]')", what="the list, one sent")
    assert f.js("document.querySelector('[data-clip-sit]').innerText").strip() == t(f, "beta.clips.sitting.start", {"count": 2})


def journey(f):
    admin(f)
    singer(f)


if __name__ == "__main__":
    run("singers_ask", journey)
