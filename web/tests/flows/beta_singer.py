"""M2 (with accounts, Hillel's decision 83e64a4), the beta singer's way in on the mock: the invite
link opens its page and leaves the address bar; Make my account carries the invite through the
sign-up; the email's link verifies the account and accepts the invite; the welcome, then consent
with the agreement, a credit from the profile name and "18 or over"; My parts with every status
worded and Hillel's note on a retake; Tell Hillel refusing an empty note; a link that's unknown;
an account that isn't a singer; signed out.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from pseudo_language import UNTRANSLATED  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
CONTRACT = Path(__file__).resolve().parents[3] / "contract"
ACCOUNT = "(await import('/js/stores/account.js')).account"


def t(f, key, values=None):
    import json
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    f.go("/record/demo-token?api=mock&scenario=&as=signedOut", "document.querySelector('main h1')")
    f.wait("location.pathname === '/record'", what="the token gone from the address bar")
    f.wait_text(t(f, "beta.welcome.title", {"name": "Sarah Kim"}))
    f.shot("invite")
    f.click_t("beta.invite.makeAccount")
    f.wait("location.pathname === '/signin'", what="the sign-up")
    f.wait_text(t(f, "auth.inviteIntro"))
    f.type("input[autocomplete=name]", "Sarah Kim")
    f.type("input[type=email]", "sarah@example.com")
    f.type("input[autocomplete=new-password]", "a long enough password")
    f.run("const [m, y] = document.querySelectorAll('form fieldset select'); m.value = '4'; m.dispatchEvent(new Event('change')); y.value = '1990'; y.dispatchEvent(new Event('change'));")
    f.shot("sign-up")
    f.click_t("auth.createAccount")
    f.wait_text(t(f, "auth.sent.title"))
    f.shot("check-email")
    # The link in the email: verified, and the invite accepted on the way.
    f.go("/verify?token=demo-verify-token&api=mock", "document.querySelector('h1')")
    f.wait_text(t(f, "auth.verified.title"))
    f.wait("!location.search.includes('token')", what="the token gone from the address bar")
    f.click_t("auth.continue")
    f.wait("location.pathname === '/record'", what="back to the beta")
    f.wait_text(t(f, "beta.welcome.asked"))
    f.shot("welcome")
    f.click_t("beta.welcome.continue")
    f.wait("document.querySelector('form [type=checkbox]')", what="consent")
    f.wait_text(t(f, "beta.credit.fromProfile"))
    f.shot("consent")
    f.run("document.querySelector('form [type=checkbox]').click()")
    f.click_t("beta.consent.accept")
    f.wait_text(t(f, "beta.parts.title"))
    # Hillel's 91.png: counted at the top, sorted by what needs you, Hillel's note as a note, one
    # status a card (a song not checked yet says so, with no email promised), and one credit card.
    for status in ("guide", "retake", "accepted", "notOpen"):
        f.wait_text(t(f, f"beta.status.{status}"))
    # The headings are capitals on screen (innerText says so): read their words as written.
    for heading in ("needsYou", "comingUp", "library", "creditTitle"):
        f.wait(f"[...document.querySelectorAll('main h2')].some((h) => h.textContent.trim() === {t(f, 'beta.parts.' + heading)!r})", what=heading)
    f.wait_text(t(f, "beta.parts.count.retake", {"count": 1}))
    f.wait_text("Lovely tone.")
    f.wait_text(t(f, "beta.parts.notOpen"))
    f.wait_text(t(f, "beta.parts.hearLastTake"))
    f.wait_text(t(f, "beta.parts.style.straight"))  # how to sing it, from the part's style
    f.wait("[...document.querySelectorAll('main button')].some((b) => /Practice phrase \\d/.test(b.textContent))", what="Practice phrase N")
    order = f.js("[...document.querySelectorAll('main section[aria-labelledby^=parts-] h2')].map((h) => h.id).join()")
    assert order.startswith("parts-needs,parts-coming,parts-library"), order
    assert "email" not in f.js("document.querySelector('main').innerText.toLowerCase()"), "no email promised"
    f.shot("my-parts")
    # A course clip (the example's first item): a line under Course clips, opening a screen of its own with the
    # brief, the note to start on and the recorder. Recorded
    # over the test's mic, it runs till they stop it, then says
    # whether it's ready (the device's check, js/beta-clip.js; tests/beta-clip.test.js has its cases).
    clip = json.loads((CONTRACT / "examples/beta.parts.list.200.json").read_text())["data"][0]["clip"]
    f.wait("document.getElementById('clips-heading')", what="Course clips")
    f.wait_text(clip["sing"][:40])
    f.mic_checked()
    f.run("document.querySelector('[data-clip-row]').click()")
    f.wait("document.querySelector('[data-clip-screen] [data-clip-note]')", what="the clip, with its first note")
    # The lesson it plays in, linked in a new tab (the host, 2026-12-18): only a lesson this account can open (the mock
    # member's account doesn't see the Plus courses), and opening it waives that lesson's lock on this device.
    assert not f.js("document.querySelector('[data-clip-lesson]')"), "a lesson linked that this account can't open"
    f.run(f"{ACCOUNT}.me.plusCourses = true")
    link = f"document.querySelector('[data-clip-lesson={clip['lessonId']}]')"
    f.wait(f"{link}?.target === '_blank' && {link}.getAttribute('href') === '/learn/{clip['lessonId']}'", what="the link to its lesson, in a new tab")
    title = f.js(f"(await import('/js/i18n.js')).localized((await import('/js/stores/learning.js')).findLesson({clip['lessonId']!r}).lesson.title)")
    assert title in f.js(f"{link}.textContent"), "the link names the lesson"
    f.shot("course-clip-lesson")
    f.run(f"addEventListener('click', (e) => e.preventDefault(), {{ once: true }}); {link}.click()")
    assert f.js(f"(await import('/js/clip-lessons.js')).clipLesson({clip['lessonId']!r})"), "the link grants its lesson"
    f.run("await new Promise((r) => setTimeout(r, 800)); document.querySelector('[data-clip-record]').click()")
    f.wait_text(t(f, "beta.clips.singNow"), timeout=10)
    assert not f.js("document.querySelector('[data-clip-lesson]')"), "the lesson's link stays out of the way while it's recorded"
    f.run("await new Promise((r) => setTimeout(r, 1500)); document.querySelector('[data-clip-done]').click()")
    f.wait(f"[...document.querySelectorAll('main button')].some((b) => b.textContent.includes({t(f, 'beta.clips.hearBack')!r}))", timeout=clip["seconds"] + 10, what="the clip's check")
    f.shot("course-clip")
    f.run("document.querySelector('[data-clip-list]').click()")
    # The credit's link to a public profile: off while profiles are closed (the example), offered once
    # they're open and the profile is public, and never for an anonymous credit.
    linked = json.loads((CONTRACT / "examples/beta.me.show.200.json").read_text())
    linked["data"].update(creditLinksProfile=True, hasPublicProfile=True, profilesOpen=True)
    f.run(f"""const api = await import('/js/api.js'); const {{ mockFetch }} = await import('/js/api-mock.js');
        api.useTransport(async (url, init = {{}}) => init.operation === 'beta.credit.update'
            ? new Response({json.dumps(json.dumps(linked))}, {{ status: 200, headers: {{ 'Content-Type': 'application/json' }} }})
            : mockFetch(url, init));""")
    f.click_t("beta.parts.editCredit")
    f.wait("document.querySelector('[data-credit-link] [role=switch]')?.disabled", what="the link switch, off while profiles are closed")
    f.wait_text(t(f, "beta.credit.linkClosed"))
    f.run("document.querySelector('[role=dialog] input[value=anonymous]').click()")
    f.wait("!document.querySelector('[data-credit-link]')", what="no link for an anonymous credit")
    f.run("document.querySelector('[role=dialog] input[value=name]').click()")
    f.click_t("common.save")
    f.wait_text(t(f, "beta.parts.creditLinked"))
    f.click_t("beta.parts.editCredit")
    f.wait("document.querySelector('[data-credit-link] [role=switch]')?.getAttribute('aria-checked') === 'true' && !document.querySelector('[data-credit-link] [role=switch]').disabled", what="the link switch, on")
    f.wait_text(t(f, "beta.credit.linkHint"))
    f.shot("credit-link")
    f.click_t("common.cancel")
    f.click_t("beta.tell.button")
    f.wait("document.querySelector('[role=dialog] textarea')", what="Tell Hillel")
    f.click_t("common.send")
    f.wait_text(t(f, "beta.tell.empty"))
    f.type("[role=dialog] textarea", "The timing check failed twice")
    f.click_t("common.send")
    f.wait_text(t(f, "beta.tell.sent"))
    # A lesson a clip card opened: a Plus course's lesson two units ahead of this singer opens (js/clip-lessons.js), where
    # without the card's link it's locked.
    f.go("/record?api=mock&scenario=&as=singer", "document.querySelector('main h1')")
    f.wait(f"!!{ACCOUNT}.me", what="the singer's account")
    f.run(f"{ACCOUNT}.me.plusCourses = true; localStorage.removeItem('stackapella.clipLessons'); (await import('/js/router.js')).navigate('/learn/folk-3-flick')")
    f.wait_text(t(f, "course.lockedSerious").rstrip("."))
    f.run("(await import('/js/clip-lessons.js')).grantClipLesson('folk-3-flick')")
    f.wait(f"!document.querySelector('main').textContent.includes({t(f, 'course.lockedSerious').rstrip('.')!r})", what="the lesson, open")
    f.wait_text(f.js("(await import('/js/i18n.js')).localized((await import('/js/stores/learning.js')).findLesson('folk-3-flick').lesson.title)"))
    f.shot("clip-lesson-open")
    f.run("localStorage.removeItem('stackapella.clipLessons')")
    # The same pages in the pseudo-language.
    f.go("/record?api=mock&scenario=&as=singer&lang=pseudo", "document.querySelector('main h1')")
    f.wait("document.querySelector('main ul li')", what="My parts")
    left = f.js(UNTRANSLATED)
    assert not left, f"My parts: not translated: {left}"
    # A link that's unknown; an account that isn't a singer; signed out.
    f.go("/record/old-token?api=mock&scenario=beta.invite.show:invite_not_found&as=signedOut&lang=en", "document.querySelector('main h1')")
    f.wait_text(t(f, "beta.ended.not_found"))
    f.shot("not-found")
    f.go("/record?api=mock&scenario=&as=member", "document.querySelector('main h1')")
    f.wait_text(t(f, "beta.notSinger.title"))
    f.go("/record?api=mock&scenario=&as=signedOut", "document.querySelector('main h1')")
    f.wait_text(t(f, "beta.signIn.title"))
    f.click_t("auth.signIn")
    f.wait("location.pathname === '/signin' && location.search.includes('next')", what="the sign-in, coming back to the beta")

    # Hillel's rule: a singer never sees money (rates, what's owed or paid) or the minutes paid per
    # part, and their pages never call the admin's operations.
    f.go("/record?api=mock&scenario=&as=singer", "document.querySelector('main h1')")
    f.wait("document.querySelector('main ul li')", what="My parts again")
    # Asked again for a changed part: Hillel's note in place of the last take's, until a new take is sent.
    f.run("""const api = await import('/js/api.js'); const { mockFetch } = await import('/js/api-mock.js');
        api.useTransport(async (url, init = {}) => {
            const answer = await mockFetch(url, init);
            if (init.operation !== 'beta.parts.list') return answer;
            const json = await answer.json();
            const part = json.data.find((p) => p.status === 'retake');
            part.askedAgain = { note: 'The tune moved in bar 3.', at: new Date().toISOString() };
            // An accepted take that's live, asked for again (Admin's Ask for a new take): it stays live meanwhile.
            const live = json.data.find((p) => p.status === 'guide');
            Object.assign(live, { status: 'retake', askedAgain: { note: 'Hillel asked for a new take of this part.', at: new Date().toISOString() } });
            return new Response(JSON.stringify(json), { status: 200, headers: { 'Content-Type': 'application/json' } });
        });
        const { navigate } = await import('/js/router.js'); navigate('/settings'); await new Promise((r) => setTimeout(r, 300)); navigate('/record');""")
    tune_moved = "[...document.querySelectorAll('[data-asked-again]')].find((e) => e.textContent.includes('The tune moved in bar 3.'))"
    f.wait(f"!!{tune_moved}", what="the asked-again note")
    assert "Lovely tone." not in f.js(f"{tune_moved}.textContent"), "the take's note shown with the asked-again one"
    f.wait("document.querySelectorAll('[data-new-take-welcome]').length === 1", what="a new take welcome, on the part whose take is live")
    assert f.js("document.querySelector('[data-new-take-welcome]').textContent.trim()") == t(f, "beta.parts.newTakeWelcome")
    f.shot("my-parts-asked-again")
    f.run("(await import('/js/api.js')).useTransport((await import('/js/api-mock.js')).mockFetch)")

    # Open is the server's one rule, `recordable`: a song's staged next version (recordable, never reviewed by design)
    # is ready to record and opens the recorder; a part that isn't recordable stays Not open yet, and its chip says why.
    f.run("""const api = await import('/js/api.js'); const { mockFetch } = await import('/js/api-mock.js');
        api.useTransport(async (url, init = {}) => {
            const answer = await mockFetch(url, init);
            if (init.operation !== 'beta.parts.list') return answer;
            const json = await answer.json();
            const staged = json.data.find((p) => p.id === 'Ef5Gh2');
            const closed = { ...structuredClone(staged), id: 'Zz9Yy8' };
            // Staged: an arrangement the mock can open (Amazing Grace's, as the retake part has it), not reviewed.
            const ag = json.data.find((p) => p.id === 'Ab3Cd9');
            Object.assign(staged, { recordable: true, status: 'to_record', latestSubmission: null, partKey: ag.partKey, template: { ...structuredClone(ag.template), reviewed: false } });
            json.data.push(closed);
            return new Response(JSON.stringify(json), { status: 200, headers: { 'Content-Type': 'application/json' } });
        });
        const { navigate } = await import('/js/router.js'); navigate('/settings'); await new Promise((r) => setTimeout(r, 300)); navigate('/record');""")
    staged = "document.querySelector('[data-beta-part=Ef5Gh2]')"
    closed = "document.querySelector('[data-beta-part=Zz9Yy8]')"
    f.wait(f"{staged} && {closed}", what="the staged part and the closed one")
    assert t(f, "beta.parts.readyToRecord") in f.js(f"{staged}.innerText"), "the staged part isn't ready to record"
    assert not f.js(f"{staged}.querySelector('[data-not-open]')"), "the staged part says Not open yet"
    assert t(f, "beta.parts.notOpen") in f.js(f"{closed}.innerText"), "the closed part doesn't say why"
    f.run(f"{closed}.querySelector('[data-not-open]').click()")
    f.wait(f"document.querySelector('[data-toasts]')?.textContent.includes({json.dumps(t(f, 'beta.parts.notOpen'))})", what="the chip's explanation")
    f.shot("my-parts-staged")
    labels = json.dumps([t(f, "beta.parts.learnAndRecord"), t(f, "beta.parts.recordAgain")])
    f.run(f"[...{staged}.querySelectorAll('button')].find((b) => {labels}.includes(b.textContent.trim())).click()")
    f.wait("location.pathname !== '/record'", timeout=30, what="the staged part's recorder")
    f.go("/record?api=mock&scenario=&as=singer", "document.querySelector('main h1')")
    f.run("(await import('/js/api.js')).useTransport((await import('/js/api-mock.js')).mockFetch)")
    for path in ("/record", "/settings"):
        if path != "/record":
            f.go(f"{path}?api=mock&scenario=&as=singer", "document.querySelector('#app *')")
            f.wait("document.querySelector('form') || document.querySelector('main')", what=path)
        money = f.js(r"(document.body.innerText.match(/[$€£₪¥]\s?\d|\d[.,]\d\d\s?(USD|EUR|GBP|ILS)|\b(USD|EUR|GBP|ILS)\b/) || [null])[0]")
        assert money is None, f"{path} shows money to a singer: {money}"
        # Voice care's own setting ("a note after 20 and 40 minutes of singing") is about singing time, not paid minutes.
        minutes = f.js(r"""(() => { const care = [...document.querySelectorAll('[data-voice-notes]')]; care.forEach((e) => (e.style.display = 'none'));
            const found = (document.body.innerText.match(/\bminutes?\b|\bmin\b/i) || [null])[0]; care.forEach((e) => (e.style.display = '')); return found; })()""")
        assert minutes is None, f"{path} shows the minutes per part to a singer: {minutes}"
        admin = f.js("(globalThis.mockCalls ?? []).filter((op) => op.startsWith('admin.'))")
        assert not admin, f"{path} called the admin's operations: {admin}"


if __name__ == "__main__":
    run("beta_singer", journey)