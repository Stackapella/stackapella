"""Asking anyone to record (Hillel, 2026-12-07: "I should be able to ask anyone through the app"). On Admin > Singers: what's
left to record by session, from the content; Ask a singer, of someone here (with the message to send them) or of someone new
by a link, with the session as their first job, spoken lines with the sung; and taking it back. On the singer's phone: a whole session one clip after another, a spoken one's words to read, each easy to sing again.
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
    # How far each session is, from the content's own list.
    assert f.js("document.querySelector('[data-session=vibrato] [data-session-count]').textContent") == t(f, "admin.singers.sessions.recorded", {"recorded": 1, "count": 3})
    assert f.js("document.querySelector('[data-session=welcome] [data-session-count]').textContent") == t(f, "admin.singers.sessions.recorded", {"recorded": 0, "count": 2})
    # The agreement has no blanks: nothing to say about it.
    assert not f.js("!!document.querySelector('[data-agreement-blanks]')"), "an agreement with nothing left to fill in"
    f.no_sideways("the sessions")
    f.shot("sessions")

    # Someone here: only what nobody has, or all of it again, the spoken line with the rest. Then what to send them.
    f.run("document.querySelector('[data-ask=welcome]').click()")
    f.wait("document.querySelector('[data-ask-singer]')", what="Ask a singer")
    names = f.js("[...document.querySelectorAll('[data-ask-who] option')].map((o) => o.textContent.trim())")
    assert names[1] == "Ana Ruiz" and names[2].startswith("Kim Lee (") and names[-1] == t(f, "admin.singers.ask.someoneNew"), names
    choose(f, "[data-ask-who]", "Bb2")
    assert f.js("document.querySelector('[data-ask-summary]').innerText").strip() == t(f, "admin.singers.ask.summaryKinds", {"said": t(f, "admin.singers.ask.summary", {"name": "Kim Lee", "count": 2}), "spoken": 1, "sung": 1})
    f.shot("ask")
    f.run("document.querySelector('[data-ask-singer]').requestSubmit()")
    f.wait("document.querySelector('[data-asked-message]')", what="what to send them")
    assert f.js(SENT % "admin.beta.assignments.create") == [{"clipId": "stackapella-course.hello", "minutes": 15}, {"clipId": "stackapella-course.vowels", "minutes": 15}], f.js(SENT % "admin.beta.assignments.create")
    message = f.js("document.querySelector('[data-asked-message]').value")
    assert "Kim" in message and f.js("location.origin") + "/record" in message, message
    f.wait_text(t(f, "admin.singers.ask.volunteerHelp"))  # a volunteer accepts the singers' agreement first
    f.shot("asked")
    f.run("document.querySelector('[role=dialog] button[aria-label]')?.click()")
    f.wait("!document.querySelector('[data-asked]')", what="closed")

    # All of a session again, to replace what's there: asked for whoever has it. What needs a special voice is said.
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
    assert body["parts"] == [] and body["clips"] == [{"clipId": "stackapella-course.hello", "minutes": 15}, {"clipId": "stackapella-course.vowels", "minutes": 15}], body
    f.run("document.querySelector('[role=dialog] button[aria-label]')?.click()")
    f.wait("!document.getElementById('singer-link')", what="closed")

    # They didn't get to it: taken back, what they haven't sent.
    f.run("globalThis.mockBodies = []; document.querySelector('[data-session=vibrato] [data-take-back]').click()")
    f.wait_text(t(f, "admin.singers.sessions.takeBackTitle", {"name": "Ana Ruiz"}))
    f.shot("take-back")
    f.run("const form = document.querySelector('[role=dialog] form'); if (form) form.requestSubmit(); else document.querySelector('[role=dialog] .btn-primary').click();")
    f.wait_text(t(f, "admin.singers.sessions.takenBack"))
    assert f.js("globalThis.deleted") == ["vibrato.wobbleto_record"], "only what they hadn't sent"

    # An agreement with blanks again would say so before anyone's invited.
    answers(f, {"admin.beta.singers.list": PEOPLE, "admin.beta.clips.list": "json.agreementBlanks = 2;"}, "/admin/singers")
    f.wait("document.querySelector('[data-agreement-blanks]')", what="the blanks")
    assert f.js("document.querySelector('[data-agreement-blanks]').innerText").strip() == t(f, "admin.singers.blanks", {"count": 2})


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
    f.go("/record?api=mock&scenario=&as=singer", "document.querySelector('main h1')")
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
    # The app's own look with nothing chosen is calm too (the calm default, 2026-12-14).
    f.wait("document.documentElement.dataset.skin === 'serious'", what="the app's own look after My parts")
    f.run("(await import('/js/router.js')).navigate('/record')")
    f.wait("document.documentElement.dataset.skin === 'serious'", what="calm again")
    f.mic_checked()
    answers(f, {"beta.parts.list": SESSION}, "/record")
    # What they recorded on another run goes, and a note they chose.
    f.run("const d = await import('/js/beta-drafts.js'); await d.loadDrafts(); for (const x of [...d.drafts.list]) await d.dropDraft(x.id); for (const k of Object.keys(localStorage)) if (k.startsWith('stackapella.recordNote:')) localStorage.removeItem(k); (await import('/js/components/beta-clip.js')).loadNote();")
    f.wait("document.querySelector('[data-clip-sit]')", what="Start recording")
    assert f.js("document.querySelector('[data-clip-sit]').innerText").strip() == t(f, "beta.clips.start")
    assert f.js("document.querySelector('#clip-start-title').textContent").strip() == t(f, "beta.clips.progress", {"sent": 0, "count": 3})
    f.no_sideways("the clips")
    f.shot("singer-clips")
    f.run("document.querySelector('[data-clip-sit]').click()")
    f.wait("document.querySelector('[data-clip-screen][data-clip=Say1] [data-clip-say]')", what="the first, spoken")
    assert not f.js("!!document.querySelector('[data-clip-note]')"), "no note to match when speaking"
    # Record is in view, whatever the words' length, on a phone with its browser's bars showing.
    assert f.js("(() => { const r = document.querySelector('[data-clip-record]').getBoundingClientRect(); return r.top > 0 && r.bottom <= innerHeight; })()"), "Record is out of view"
    f.no_sideways("a spoken clip")
    f.shot("singer-say")
    # Skipped, the next is sung: it starts on middle C, with nothing to find first; theirs to change, and kept for their recording alone.
    f.run("document.querySelector('[data-clip-skip]').click()")
    f.wait("document.querySelector('[data-clip-screen][data-clip=Sing2] [data-clip-note]')", what="the second, sung, with its note")
    f.shot("singer-sing")
    lessons = f.js("(await import('/js/stores/learning.js')).learning.progress?.home ?? null")
    f.run("document.querySelector('[data-clip-change-note]').click()")
    f.wait("document.querySelector('[data-clip-note-name]')", what="Your note")
    assert f.js("document.querySelector('[data-clip-note-name]').textContent") == "C4", "not middle C"
    f.run("document.querySelector('[data-clip-note-higher]').click(); document.querySelector('[data-clip-note-higher]').click()")
    f.wait("document.querySelector('[data-clip-note-name]').textContent === 'D4'", what="D, two steps up")
    f.no_sideways("their note")
    f.shot("singer-note")
    f.run("document.querySelector('[data-clip-note-use]').click()")
    f.wait("document.querySelector('[data-clip-screen][data-clip=Sing2]')", what="back to the clip")
    assert f.js("(await import('/js/components/beta-clip.js')).firstNote({ pitch: { low: -5, high: 4 } })") == 57, "Amazing Grace starts five below their note"
    assert f.js("(await import('/js/components/beta-clip.js')).firstNote({ say: 'Hey.', pitch: null })") is None and f.js("(await import('/js/components/beta-clip.js')).firstNote({ say: 'Hey. Ooo.', pitch: { step: 0 } })") == 62, "a spoken one has a note only if it sings one"
    assert f.js("(await import('/js/stores/learning.js')).learning.progress?.home ?? null") == lessons, "their lessons' note changed with it"
    # Skipped to the end: thanked for what they sent, none, and what's left said plainly, with a way back to it.
    f.run("document.querySelector('[data-clip-skip]').click()")
    f.wait("document.querySelector('[data-clip-screen][data-clip=Sing3]')", what="the third")
    f.run("document.querySelector('[data-clip-skip]').click()")
    f.wait("document.querySelector('[data-clip-end]')", what="the end")
    f.wait_text(t(f, "beta.clips.endSome", {"sent": 0, "count": 3}))
    f.wait_text(t(f, "beta.clips.endSomeBody", {"count": 3}))
    f.no_sideways("the end")
    f.shot("singer-end")
    f.run("document.querySelector('[data-clip-skipped]').click()")
    f.wait("document.querySelector('[data-clip-screen][data-clip=Say1]')", what="the ones skipped")
    # One sent already: counted, marked, and theirs to do again until it's accepted.
    f.run("globalThis.sentClips = ['Sing2']; document.querySelector('[data-clip-list]').click()")
    answers(f, {"beta.parts.list": SESSION}, "/record")
    f.wait("document.querySelector('[data-clip-sit]')", what="the list, one sent")
    assert f.js("document.querySelector('[data-clip-sit]').innerText").strip() == t(f, "beta.clips.carryOn", {"count": 2})
    assert f.js("document.querySelector('[data-clip-row=Sing2]').dataset.state") == "submitted"
    f.no_sideways("the list")
    f.shot("singer-list")
    f.run("document.querySelector('[data-clip-row=Sing2]').click()")
    f.wait("document.querySelector('[data-clip-have]') && document.querySelector('[data-clip-record]') && document.querySelector('[data-clip-next]')", what="we have it, and it can be sung again")
    f.shot("singer-again")
    # Another take asked for: first in line, with why.
    answers(f, {"beta.parts.list": SESSION + "Object.assign(json.data[2], { status: 'retake', latestSubmission: { id: 'x', assignmentId: 'Sing3', status: 'retake', failure: null, templateVersion: null, durationSeconds: 2, adminNote: 'Lovely. A touch slower?', adminNoteBeat: null, adminNoteAt: null, url: null, createdAt: '2026-12-08T10:00:00Z' } });"}, "/record")
    f.wait("document.querySelector('[data-clip-retakes]')", what="another take, please")
    f.run("document.querySelector('[data-clip-sit]').click()")
    f.wait("document.querySelector('[data-clip-screen][data-clip=Sing3] [data-clip-asked-note]')?.textContent === 'Lovely. A touch slower?'", what="the retake first, with the review's note")
    f.shot("singer-retake")
    # Asked again from Admin (Ask for a new take): that note is what to do better, before the take's own.
    answers(f, {"beta.parts.list": SESSION + "Object.assign(json.data[2], { status: 'retake', askedAgain: { note: 'Let the wobble come in late.', at: '2026-12-15T09:00:00Z' }, latestSubmission: { id: 'x', assignmentId: 'Sing3', status: 'accepted', failure: null, templateVersion: null, durationSeconds: 2, adminNote: 'Lovely tone.', adminNoteBeat: null, adminNoteAt: null, url: null, createdAt: '2026-12-08T10:00:00Z' } });"}, "/record")
    f.wait("document.querySelector('[data-clip-retakes]')", what="asked again")
    f.run("document.querySelector('[data-clip-sit]').click()")
    f.wait("document.querySelector('[data-clip-screen][data-clip=Sing3] [data-clip-asked-note]')?.textContent === 'Let the wobble come in late.'", what="Ask again's note on the clip")
    f.shot("singer-asked-again")


def agree_again(f):
    """The agreement changed while a singer was here (version 2, 2026-12-08): their takes are kept, what they're recording
    isn't lost, how they're credited stays, and what waited goes once they say yes."""
    f.go("/record?api=mock&scenario=&as=singer", "document.querySelector('main h1')")
    f.expected_errors.append("A take could not be sent")
    f.mic_checked()
    # What they recorded above and didn't send is still theirs: cleared, to begin again.
    f.run("const d = await import('/js/beta-drafts.js'); await d.loadDrafts(); for (const x of [...d.drafts.list]) await d.dropDraft(x.id);")
    f.run(f"""const api = await import('/js/api.js'); const {{ mockFetch }} = await import('/js/api-mock.js');
        globalThis.agreed = false; globalThis.sentTakes = []; globalThis.mockBodies = []; globalThis.sentClips = [];
        const reply = (status, json) => new Response(JSON.stringify(json), {{ status, headers: {{ 'Content-Type': 'application/json' }} }});
        api.useTransport(async (url, init = {{}}) => {{
            const op = init.operation;
            if (op === 'beta.submissions.create' && !globalThis.agreed) return reply(403, {{ message: 'consent_required', code: 'consent_required' }});
            if (op === 'beta.submissions.create') globalThis.sentTakes.push(JSON.parse(init.body).assignmentId);
            const answer = await mockFetch(url, init);
            if (!['beta.parts.list', 'beta.me.show', 'beta.consent.create'].includes(op)) return answer;
            const json = await answer.json();
            if (op === 'beta.parts.list') {{ {SESSION} }}
            else json.data.credit = {{ mode: 'anonymous', name: null }};
            if (op === 'beta.consent.create') globalThis.agreed = true;
            return reply(answer.status, json);
        }});
        const {{ navigate }} = await import('/js/router.js'); navigate('/settings'); await new Promise((r) => setTimeout(r, 300)); navigate('/record');""")
    f.wait("document.querySelector('[data-clip-sit]')", what="the clips")
    f.run("document.querySelector('[data-clip-sit]').click()")
    f.wait("document.querySelector('[data-clip-screen] [data-clip-say]')", what="the first, spoken")
    # One sent, refused for the new agreement, while the next is being recorded: it's kept, and nothing cuts in.
    f.run("await new Promise((r) => setTimeout(r, 800)); document.querySelector('[data-clip-record]').click()")
    f.wait_text(t(f, "beta.clips.sayNow"), timeout=10)
    f.run("""const box = await import('/js/beta-outbox.js');
        await box.enqueue({ assignmentId: 'Sing2', templateId: null, partKey: null, samples: new Float32Array(48000).fill(0.1), sampleRate: 48000, latencyFrames: 0, device: 'x', mic: '', scores: { verdict: 'ready' }, note: null });
        await box.sendAll();""")
    f.wait(f"document.querySelector('[data-clip-going]')?.textContent === {json.dumps(t(f, 'beta.outbox.agree'))}", what="told why it's waiting")
    assert f.js("(await (await import('/js/db.js')).all('betaTakes')).length") == 1, "the take is kept"
    assert not f.js("!!document.querySelector('[data-read-agreement]')") and t(f, "beta.clips.sayNow") in f.js("document.body.innerText"), "still recording, with nothing to press that would lose it"
    f.no_sideways("told why")
    f.shot("agree-recording")
    # Done: now the agreement, with why, and their own credit still chosen.
    f.run("document.querySelector('[data-clip-done]').click()")
    f.wait("document.querySelector('[data-read-agreement]')", what="Read the agreement")
    f.run("document.querySelector('[data-read-agreement]').click()")
    f.wait("document.querySelector('[data-agree-again]')", what="the agreement, and why again")
    assert f.js("document.querySelector('form input[type=radio]:checked').value") == "anonymous", "agreeing again never changes the credit"
    f.no_sideways("the agreement")
    f.shot("agree-again")
    f.run("document.querySelector('form [type=checkbox]').click()")
    f.run("globalThis.mockBodies = []")
    f.click_t("beta.consent.accept")
    # Back where they were, and what waited has gone by itself.
    f.wait("globalThis.sentTakes.join() === 'Sing2'", timeout=20, what="the take that waited, sent")
    f.wait("(await (await import('/js/db.js')).all('betaTakes')).length === 0 && !document.querySelector('[data-must-agree]')", timeout=20, what="nothing left waiting")
    assert f.js("document.querySelector('[data-clip-sitting]') !== null"), "back in their sitting"
    assert f.js(SENT % "beta.consent.create")[0]["creditMode"] == "anonymous", "credited as they chose"


def journey(f):
    admin(f)
    singer(f)
    agree_again(f)


if __name__ == "__main__":
    run("singers_ask", journey)
