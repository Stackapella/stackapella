"""Home's one question (Hillel's option 1a, 2026-12-06; js/home-question.js, components/home-question.js): the plan's
featured band asks one question, with a box, Send and Not now.

Each state, at 1440 and 900 px or 390 and 360, in English and Spanish: waiting, typing (signed in, and signed out with an
optional email), a send that fails (the words stay), sent (thanked for the visit), and Not now (the band's usual content
back). A phone's short Home, which has no band: a card. And each rule of when it asks, on a real Home: the rules themselves
are unit-tested (tests/home-question.test.js).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import SIZES, run  # noqa: E402
from home_plan import OVER, OVERLAP, UNIT1  # noqa: E402

Q = "document.querySelector('[data-home-question]')"
BOX = "document.querySelector('[data-question-answer]')"
NOTE = "JSON.parse(localStorage.getItem('stackapella.homeQuestion') || 'null')"
LEDGER = "JSON.parse(localStorage.getItem('stackapella.asks') || '{}')"
SENT = "(globalThis.mockBodies ?? []).filter((b) => b.operation === 'support.create')"
# The plan's own band, drawn: never the loading skeleton's, whose panels carry no data-loading of their own.
SETTLED = "document.querySelector('[data-plan] [data-plan-featured][data-featured]:not([data-loading])')"
# A song of theirs sung this week, kept on the device: a phone's Home is then its short form.
SUNG = """await db.put('projects', { id: 'flow-sung', title: 'Flow song', bpm: 90, key: 'C', timeSignature: '4/4', createdAt: Date.now(), updatedAt: Date.now() });
    await db.put('parts', { id: 'flow-part', projectId: 'flow-sung', name: 'Alto', order: 0, frames: 48000, sampleRate: 48000, offsetSeconds: 0 });"""
WORDS = "I can never find the song I sang last time. Maybe keep it at the top?"


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def person(f, as_="member", first=30, away=1, sung=(0, 3, 9), note=None, asks=None, extra="", lang="en"):
    """Home for someone: `first` days since their first day, `away` since the last visit, practice on the days `sung` ago."""
    f.go(f"/settings?api=mock&scenario=&as={as_}&lang={lang}", "document.querySelector('main')")
    f.run(f"""const {{ emptyProgress, dayOf }} = await import('/js/course.js'); const db = await import('/js/db.js');
        const ago = (n) => Date.now() - n * 86400000;
        const lessons = Object.fromEntries({json.dumps(UNIT1)}.map((id, i) => [id, {{ stars: 2, bestPercent: 80, at: ago({first}) + i * 60000 }}]));
        const practice = Object.fromEntries({json.dumps(list(sung))}.map((n) => [dayOf(ago(n)), 240]));
        await db.put('learning', {{ ...emptyProgress(), startedAt: ago({first}), home: 57, range: {{ low: 50, high: 67 }}, lessons, practice, xp: {{ total: 300, days: {{}} }} }}, 'progress');
        await db.get('learning', 'progress');
        localStorage.setItem('stackapella.funnel', JSON.stringify({{ ...JSON.parse(localStorage.getItem('stackapella.funnel') || '{{}}'), arrived: dayOf(ago({first})) }}));
        localStorage.setItem('stackapella.lastVisit', dayOf(ago({away}))); sessionStorage.removeItem('stackapella.daysAway'); sessionStorage.removeItem('stackapella.typed');
        localStorage.setItem('stackapella.weekSongAsked', '1');
        const at = (o) => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'object' && v && 'ago' in v ? (v.as === 'day' ? dayOf(ago(v.ago)) : v.as === 'date' ? new Date(ago(v.ago)).toDateString() : ago(v.ago)) : v]));
        const note = at({json.dumps(note)}), asks = at({json.dumps(asks)});
        note ? localStorage.setItem('stackapella.homeQuestion', JSON.stringify(note)) : localStorage.removeItem('stackapella.homeQuestion');
        localStorage.setItem('stackapella.asks', JSON.stringify({{ day: null, today: null, nots: 0, notAt: 0, accountAt: 0, riskAt: 0, seenAt: {{}}, stopped: ['install', 'remind', 'plus_high'], ...(asks ?? {{}}) }}));
        sessionStorage.setItem('stackapella.mockFeedback2', '1'); sessionStorage.removeItem('stackapella.mockOwnChoir'); sessionStorage.removeItem('stackapella.mockAiFeatures');
        {extra}""")
    f.go(f"/?api=mock&scenario=&as={as_}&lang={lang}", "document.querySelector('[data-lead]')")


def asked(f):
    """The question Home asks, or None, once the band is in."""
    f.wait(SETTLED, timeout=20, what="the band settled")
    return f.js(f"{Q}?.dataset.question ?? null")


def fits(f, where):
    f.no_sideways(where)
    # OVER, but for the hidden box only bots fill in.
    out = f.js(OVER.replace("el) => { if (!el.getClientRects().length) return false;", "el) => { if (!el.getClientRects().length || el.closest('[data-home-question] [aria-hidden=true]')) return false;"))
    assert not out, f"{where}: out of its panel: {out}"
    hits = [h for h in f.js(OVERLAP) if "Send" in h or "Not now" in h or "question" in h.lower()]
    assert not hits, f"{where}: overlapping: {hits}"
    small = f.js(f"[...document.querySelectorAll('[data-home-question] button, [data-question-answer]')].filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.outerHTML.slice(0, 80))")
    assert not small, f"{where}: under 44 px: {small}"


def see(f, sel="[data-home-question]"):
    f.run(f"document.querySelector({sel!r}).scrollIntoView({{ block: 'center' }})")


def type_in(f, words):
    f.run(f"const b = {BOX}; b.focus(); b.value = {json.dumps(words)}; b.dispatchEvent(new Event('input'));")


def states(f):
    width, height, mobile = SIZES[f.size]
    for w, lang in ((390, "en"), (360, "es"), (360, "en")) if f.size == "phone" else ((700, "en"), (1440, "en"), (900, "es"), (900, "en"), (1440, "es")):
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": w, "height": 900, "deviceScaleFactor": 2 if mobile else 1, "mobile": mobile})
        at = f"w{w}-{lang}"
        person(f, lang=lang)
        assert asked(f) == "regular", f"{at}: {f.js(f'{SETTLED}.dataset.featured')}"
        assert f.js(f"{SETTLED}.dataset.featured") == "question"
        assert t(f, "home.question.regular") in f.js(f"{Q}.textContent")
        assert f.js("document.querySelectorAll('[data-lead] .btn-primary').length") <= 1 and not f.js(f"!!{Q}.querySelector('.btn-primary')"), "a second primary"
        assert f.js("document.querySelector('[data-question-send]').disabled"), "Send with nothing typed"
        if f.size == "phone":
            # Below the fold it hasn't been asked: no try, no ask, no count.
            assert f.js(NOTE) is None and f.js(f"{LEDGER}.today") is None, f"counted unseen: {f.js(NOTE)}"
        see(f)
        f.wait(f"{NOTE}?.tries === 1 && {LEDGER}.today === 'home_question'", what="seen: one try, the day's one ask")
        fits(f, f"waiting {at}")
        f.shot(f"{at}-1-waiting")
        type_in(f, WORDS)
        f.wait(f"{Q}.hasAttribute('data-open') && !document.querySelector('[data-question-send]').disabled", what="open")
        assert f.js("document.querySelector('[data-question-goes]').textContent.trim()") == t(f, "home.question.goesMember")
        assert not f.js("!!document.querySelector('[data-question-email]')"), "an email asked of an account"
        see(f)
        fits(f, f"typing {at}")
        f.shot(f"{at}-2-typing")
    # Leaving Home keeps what's typed; a reload is still today's one try.
    f.run("(await import('/js/router.js')).navigate('/settings')")
    f.wait("location.pathname === '/settings'", what="away")
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait(f"{BOX}?.value === {json.dumps(WORDS)}", what="the words kept")
    # A send that fails says so, and keeps them.
    f.run("""const { api, ApiError } = await import('/js/api.js'); globalThis.realSend = api.support.create;
        api.support.create = async () => { throw new ApiError({ status: 0, code: 'offline', operation: 'support.create' }); };""")
    f.run("document.querySelector('[data-question-send]').click()")
    f.wait("document.querySelector('[data-question-refused]')", what="it says it didn't send")
    assert f.js(f"{BOX}.value") == WORDS and not f.js(f"{NOTE}.restAt"), "the words lost, or taken as sent"
    see(f)
    fits(f, "failed")
    f.shot("3-failed")
    # Sent: the answer and the question, nothing else.
    f.run("const { api } = await import('/js/api.js'); api.support.create = globalThis.realSend; globalThis.mockBodies = [];")
    f.run("document.querySelector('[data-question-send]').click()")
    f.wait(f"{Q}?.dataset.homeQuestion === 'sent'", what="thanked")
    assert f.js(f"{SENT}.map((b) => b.body)") == [{"message": WORDS, "moment": "home", "question": "regular", "website": ""}], f.js(SENT)
    assert f.js(f"document.activeElement === {Q}"), "focus lost"
    assert t(f, "home.question.thanks") in f.js(f"{Q}.textContent") and f.js("!!document.querySelector('[data-question-reply]')"), f.js(f"{Q}.textContent")
    assert f.js(f"{NOTE}.answered") == ["regular"]
    f.shot("4-sent")
    f.run("(await import('/js/router.js')).navigate('/settings')")
    f.wait("location.pathname === '/settings'", what="away")
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait(f"{Q}?.dataset.homeQuestion === 'sent'", what="still thanked, this visit")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-lead]')")
    assert asked(f) is None and not f.js(f"!!{Q}"), "asked again after an answer"

    # Not now: the usual band back, focus with it; the other asks' Not nows untouched, and none of them takes its place today.
    person(f)
    assert asked(f) == "regular"
    f.run("document.querySelector('[data-question-later]').click()")
    f.wait(f"!{Q} && {SETTLED} && {SETTLED}.dataset.featured !== 'question'", what="the usual band")
    f.wait(f"document.activeElement === {SETTLED}", what="focus in the band")
    assert f.js(f"{LEDGER}.nots") == 0 and not f.js(f"{LEDGER}.notAt"), "its Not now counted against the other asks"
    assert f.js("(await import('/js/asks.js')).askDue('account')") is False, "another ask the same day"
    f.shot("5-not-now")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-lead]')")
    assert asked(f) is None, "asked again after Not now"

    # Signed out: an optional email, checked; what goes doesn't name an account.
    # The server's switches arriving after the rest (they say a guest's email is optional) don't lose the question.
    person(f, as_="signedOut", away=9, extra="sessionStorage.setItem('stackapella.mockSlow', JSON.stringify({ 'auth.config': 1200 }));")
    assert asked(f) == "away", f"a guest, the switches late: {f.js(f'{SETTLED}.dataset.featured')}"
    f.run("sessionStorage.removeItem('stackapella.mockSlow')")
    type_in(f, WORDS)
    f.wait("document.querySelector('[data-question-email] input')", what="the guest's email")
    assert f.js("document.querySelector('[data-question-goes]').textContent.trim()") == t(f, "home.question.goesGuest")
    f.run("const e = document.querySelector('[data-question-email] input'); e.value = 'ada@'; e.dispatchEvent(new Event('input'));")
    f.run("globalThis.mockBodies = []; document.querySelector('[data-question-send]').click()")
    f.wait("document.querySelector('[data-question-email] [role=alert]')", what="the email checked")
    assert not f.js(f"{SENT}.length"), "sent with a bad email"
    see(f)
    fits(f, "signed out")
    f.shot("6-signed-out")
    f.run("const e = document.querySelector('[data-question-email] input'); e.value = ''; e.dispatchEvent(new Event('input'));")
    f.run("document.querySelector('[data-question-send]').click()")
    f.wait(f"{Q}?.dataset.homeQuestion === 'sent'", what="sent with no email")
    assert f.js(f"{SENT}.map((b) => b.body)") == [{"message": WORDS, "moment": "home", "question": "away", "website": ""}], f.js(SENT)
    assert not f.js("!!document.querySelector('[data-question-reply]')"), "a reply promised with no email"
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2 if mobile else 1, "mobile": mobile})


def rules(f):
    """When it asks, on a real Home: (what, who, the question or None)."""
    shown = {"key": "regular", "tries": 1, "restAt": 0, "answered": []}
    for what, who, want in (
        ("a first day", {"first": 0, "sung": (0,)}, None),
        ("back in the first week", {"first": 3, "sung": (0, 1, 2)}, "firstWeek"),
        ("back in the first week, another ask had today", {"first": 3, "sung": (0, 1, 2), "asks": {"day": {"ago": 0, "as": "date"}, "today": "remind"}}, None),
        ("a guest back in the first week: the account is what's asked", {"as_": "signedOut", "first": 3, "sung": (0, 1, 2)}, None),
        ("back after 9 days, past week one", {"away": 9, "sung": (9,)}, "away"),
        ("two days of practice", {"sung": (0, 3)}, None),
        ("nothing sung today", {"sung": (1, 3, 9)}, None),
        ("another ask had today", {"asks": {"day": {"ago": 0, "as": "date"}, "today": "install"}}, None),
        ("a Not now to another, 13 days ago", {"asks": {"nots": 1, "notAt": {"ago": 13}}}, None),
        ("a Not now to another, 15 days ago", {"asks": {"nots": 1, "notAt": {"ago": 15}}}, "regular"),
        ("left unanswered 3 days ago", {"note": {**shown, "at": {"ago": 3}, "day": {"ago": 3, "as": "day"}}}, None),
        ("left unanswered 8 days ago", {"note": {**shown, "at": {"ago": 8}, "day": {"ago": 8, "as": "day"}}}, "regular"),
        ("three tries, 20 days ago", {"note": {**shown, "tries": 3, "at": {"ago": 20}, "day": {"ago": 20, "as": "day"}}}, None),
        ("put off 80 days ago", {"note": {**shown, "at": {"ago": 80}, "restAt": {"ago": 80}}}, None),
        ("put off 91 days ago", {"note": {**shown, "at": {"ago": 91}, "restAt": {"ago": 91}}}, "regular"),
        ("answered 91 days ago", {"note": {**shown, "at": {"ago": 91}, "restAt": {"ago": 91}, "answered": ["regular"]}}, None),
        ("answered that one, back after 9 days", {"away": 9, "note": {**shown, "at": {"ago": 91}, "restAt": {"ago": 91}, "answered": ["regular"]}}, "away"),
    ):
        person(f, **who)
        got = asked(f)
        assert got == want, f"{what}: asked {got}, not {want}"
    # Never over an AI choir song that's ready; over its other news, yes.
    ai = "sessionStorage.setItem('stackapella.mockOwnChoir', '1'); sessionStorage.setItem('stackapella.mockAiFeatures', '1');"
    person(f, extra=ai)
    f.wait("document.querySelector('[data-choir-panel-state=ready]')", timeout=20, what="the AI choir's ready song")
    assert asked(f) is None, "over the ready song"
    # Its plain offer (no song yet): the question has its place, and the offer waits for another visit.
    person(f, extra=ai + "sessionStorage.removeItem('stackapella.mockChoir'); sessionStorage.setItem('stackapella.mockChoirState', 'fresh');")
    got = asked(f)
    assert got == "regular" and not f.js("!!document.querySelector('[data-choir-panel]')"), f"the offer kept its place: {got}, {f.js('document.querySelector(`[data-choir-panel]`)?.dataset.choirPanelState')}, {f.js(LEDGER)}"
    f.run("sessionStorage.removeItem('stackapella.mockChoirState')")


def short_home(f):
    """A phone's short Home (a song of theirs sung this week): no plan, so the question is a card under the lesson's."""
    for lang in ("en", "es"):
        person(f, lang=lang, extra=SUNG)
        f.wait(f"document.querySelector('[data-lead-title-compact]') && document.querySelector('[data-home-question-card]:not([data-loading]) [data-home-question=ask]')", what="the question's card on a short Home")
        assert f.js("document.querySelectorAll('[data-home-question]').length") == 1, "asked twice"
        see(f, "[data-home-question-card]")
        f.no_sideways("the short Home")
        f.shot(f"7-short-{lang}")
    type_in(f, WORDS)
    f.wait("document.querySelector('[data-question-goes]')", what="open")
    f.shot("7-short-typing")
    f.run("document.querySelector('[data-question-later]').click()")
    f.wait("!document.querySelector('[data-home-question-card]')", what="the card gone")
    f.run("const db = await import('/js/db.js'); await db.remove('parts', 'flow-part'); await db.remove('projects', 'flow-sung');")


def with_courses(f):
    """The question open and every course on one page (both landed together), on the narrowest phones: nothing out of line."""
    width, height, mobile = SIZES[f.size]
    for lang in ("en", "es"):
        for w in (320, 360, 390):
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": w, "height": 900, "deviceScaleFactor": 2, "mobile": mobile})
            at = f"courses-w{w}-{lang}"
            person(f, lang=lang)
            assert asked(f) == "regular", f"{at}: not asked"
            f.wait("document.querySelector('[data-all-courses]')", what="the courses")
            f.run("document.querySelector('[data-all-courses]').click()")
            f.wait("document.querySelectorAll('#home-courses-list [data-course-heading]').length === 3", what="the courses by group")
            type_in(f, WORDS)
            f.wait(f"innerWidth === {w} && {Q}.hasAttribute('data-open')", what="both open")
            see(f)
            fits(f, at)
            f.shot(f"8-{at}-question")
            f.js("document.querySelector('#home-courses-list [data-course-heading]').scrollIntoView({ block: 'start' })")
            f.no_sideways(at)
            wide = f.js("[...document.querySelectorAll('#home-courses-list, #home-courses-list *')].filter((e) => e.getClientRects().length && !e.closest('.sr-only') && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.outerHTML.slice(0, 80))")
            assert not wide, f"{at}: past the edge: {wide[:3]}"
            f.shot(f"8-{at}-list")
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2 if mobile else 1, "mobile": mobile})


def journey(f):
    f.path_offered()  # past week one, without the plan (js/one-path.js)
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    states(f)
    if f.size == "phone":
        short_home(f)
        with_courses(f)
    rules(f)


if __name__ == "__main__":
    run("home_question", journey)
