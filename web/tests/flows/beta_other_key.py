"""A part asked for in another key, and the singer's own earlier part heard while they sing the next (Hillel, 2026-12-22).
In Admin, Amazing Grace's alto is asked for in E, three half steps under its own G. On My parts it says E; the studio opens
in E, scores in E and sends E. Then the soprano, in E too, opens with the alto just recorded in place of the alto's guide,
named as theirs and muted like any row, and what's sent is the soprano alone. In Admin's review, a take in E is kept to
download and says it's never published.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
AUDIO = "(await import('/js/audio.js'))"
SESSION = "(await import('/js/stores/session.js'))"
STEPS = -3


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def answers(f, patches, path):
    """The mock's answers, changed: {operation: JavaScript that edits `json`}; what's sent is kept in `sentTakes`."""
    cases = "".join(f"if (init.operation === {json.dumps(op)}) {{ {js} }}\n" for op, js in patches.items())
    f.run(f"""const api = await import('/js/api.js'); const {{ mockFetch }} = await import('/js/api-mock.js');
        globalThis.sentTakes = []; globalThis.asked = [];
        api.useTransport(async (url, init = {{}}) => {{
            if (init.operation === 'beta.submissions.create') globalThis.sentTakes.push(JSON.parse(init.body));
            if (init.operation === 'admin.beta.assignments.create') globalThis.asked.push(JSON.parse(init.body));
            const answer = await mockFetch(url, init);
            if (!{json.dumps(list(patches))}.includes(init.operation) || !answer.ok) return answer;
            const json = await answer.json();
            {cases}
            return new Response(JSON.stringify(json), {{ status: answer.status, headers: {{ 'Content-Type': 'application/json' }} }});
        }});
        const {{ navigate }} = await import('/js/router.js'); navigate('/settings'); await new Promise((r) => setTimeout(r, 300)); navigate({json.dumps(path)});""")


# Amazing Grace's alto and soprano, both in E and not sung yet; a part's card changes once its take is sent.
PARTS = f"""
    const grace = json.data.find((p) => p.template?.id === 'amazing-grace');
    const inE = (id, partKey) => {{
        const sent = globalThis.sentTakes.some((s) => s.assignmentId === id);
        const take = {{ ...structuredClone(grace.latestSubmission), id: 'Tk' + id, status: 'submitted', adminNote: null, adminNoteBeat: null, adminNoteAt: null, templateVersion: grace.template.version }};
        return {{ ...structuredClone(grace), id, partKey, transpose: {STEPS}, key: 'E', guides: [], status: sent ? 'submitted' : 'to_record', latestSubmission: sent ? take : null }};
    }};
    json.data = [inE('Al7En2', 'alto'), inE('So7En2', 'soprano')];"""

# One take in E, waiting for a decision and then accepted.
REVIEW = f"const inE = (s) => {{ s.transpose = {STEPS}; s.template.key = 'E'; s.publish = 'none'; }}; // as the server answers\n"


def choose(f, selector, value):
    f.run(f"const s = document.querySelector({json.dumps(selector)}); s.value = {json.dumps(value)}; s.dispatchEvent(new Event('change'));")


def admin(f):
    f.go("/admin/singers?api=mock&scenario=&as=admin", "document.querySelector('main')")
    answers(f, {}, "/admin/singers")
    f.wait_text("Sarah Kim")
    f.wait("!document.querySelector('main .btn-primary').disabled", what="the songs for invites")
    # Invite: a key beside each part.
    f.click_t("admin.singers.invite")
    f.wait("document.querySelector('[role=dialog] [data-invite-part] [data-part-key]')", what="a key for each part of an invite")
    f.run("document.querySelector('[data-invite-part]').scrollIntoView({ block: 'center' })")
    f.no_sideways("the invite sheet")
    f.shot("invite-key")
    f.run("document.querySelector('[role=dialog] header button').click()")
    f.wait("!document.querySelector('[role=dialog]')", what="the invite closed")
    # Add a part: the song, the part, and E, three half steps under the song's own key.
    f.click_t("admin.singers.addPart")
    f.wait("document.querySelector('[role=dialog] [data-part-key]')", what="the key")
    song = "[...document.querySelectorAll('[role=dialog] select')].find((s) => [...s.options].some((o) => o.value === 'amazing-grace'))"
    f.run(f"const s = {song}; s.value = 'amazing-grace'; s.dispatchEvent(new Event('change'));")
    f.wait("document.querySelector('[role=dialog] [data-part-key]').options.length === 15", what="fifteen keys")
    names = f.js("[...document.querySelector('[role=dialog] [data-part-key]').options].map((o) => o.textContent)")
    assert names[0] == t(f, "admin.singers.ownKey", {"key": "G"}), names
    assert "E, 3 half steps lower" in names, names
    f.run("const p = [...document.querySelectorAll('[role=dialog] select')].find((s) => [...s.options].some((o) => o.value === 'alto')); p.value = 'alto'; p.dispatchEvent(new Event('change'));")
    f.run(f"const k = document.querySelector('[role=dialog] [data-part-key]'); k.selectedIndex = [...k.options].findIndex((o) => o.textContent.startsWith('E, 3')); k.dispatchEvent(new Event('change'));")
    f.wait_text(t(f, "admin.singers.keyHelp"))
    f.no_sideways("the add a part sheet")
    f.shot("ask-in-e")
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait("globalThis.asked.length === 1", what="the part asked for")
    asked = f.js("globalThis.asked[0]")
    assert (asked["templateId"], asked["partKey"], asked["transpose"]) == ("amazing-grace", "alto", STEPS), asked


def card(f, part):
    return f"[...document.querySelectorAll('li.card')].find((li) => li.textContent.includes('Amazing Grace') && li.textContent.includes({json.dumps(part)} + ' ·'))"


def record(f, part, key, first):
    """Opens a part from My parts, records it over the test's mic, then puts a well-sung take in its place."""
    f.run(f"{card(f, part)}.querySelector('.btn-primary').click()")
    f.wait("location.pathname.startsWith('/p/') && document.querySelectorAll('canvas').length > 3", what=f"the studio for the {key}")
    f.wait(f"document.querySelector('[data-recording-for]')?.textContent === {json.dumps(t(f, 'beta.studio.recordingForKey', {'part': part, 'song': 'Amazing Grace', 'key': 'E'}))}", what="the banner says E")
    assert f.js(f"{SESSION}.session.project.transpose") == STEPS
    f.js(f"{AUDIO}.unlock()")


def take(f, key):
    """A good take in E by the test's singer, lined up as a recorded one is; what it's made of is kept to compare."""
    f.run(f"""const {{ sing }} = await import('/tests/fixtures.js'); const s = await import('/js/stores/session.js');
        const part = s.session.parts.find((p) => p.templatePartKey === {json.dumps(key)});
        const notes = s.templatePart(part).guide.notes.map((n) => ({{ ...n, pitch: n.pitch + ({STEPS}) }}));
        const samples = sing(48000, {{ notes, bpm: s.session.project.bpm, vibrato: {{ hz: 5.5, cents: 14 }} }});
        await s.storeTake(part, {{ frames: samples.length, sampleRate: 48000, offsetSeconds: 0, nudgeSeconds: 0, takeId: crypto.randomUUID(), recordedAt: Date.now(), peaks: s.session.parts.find((p) => p.guidePeaks)?.guidePeaks.slice() ?? [], framesPerPeak: s.FRAMES_PER_PEAK }}, samples);
        const {{ encodeWav }} = await import('/js/wav.js');
        const hash = await crypto.subtle.digest('SHA-256', await encodeWav([samples], 48000).arrayBuffer());
        globalThis.aloneHash = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');""")


def send(f, key, count):
    f.click_t("beta.studio.checkAndSend")
    f.wait("document.querySelector('[data-verdict]')", timeout=40, what="the verdict")
    verdict = f.js("document.querySelector('[data-verdict]').dataset.verdictIs")
    assert verdict == "ready", f"a good {key} in E is {verdict}: {f.js('document.querySelector(`[role=dialog]`).innerText')[:300]}"
    f.wait_text(t(f, "beta.report.hearTogether"))
    f.shot(f"report-{key}")
    f.click_t("beta.report.send")
    f.wait("location.pathname === '/record'", what="back to My parts")
    f.wait(f"globalThis.sentTakes.length === {count}", timeout=20, what=f"the {key} sent")
    sent = f.js("globalThis.sentTakes.at(-1)")
    assert sent["key"] == "E", f"sent in {sent['key']}"
    assert sent["sha256"] == f.js("globalThis.aloneHash"), f"what was sent isn't the {key} alone"
    f.wait("(await (await import('/js/db.js')).all('betaTakes')).length === 0", timeout=20, what="gone from the outbox")


def singer(f):
    f.go("/record?api=mock&scenario=&as=singer", "document.querySelector('main h1')")
    f.mic_checked()
    answers(f, {"beta.parts.list": PARTS}, "/record")
    alto, soprano = t(f, "parts.alto"), t(f, "parts.soprano")
    f.wait(f"!!{card(f, alto)}", what="the alto's card")
    assert t(f, "beta.parts.detailsKey", {"key": "E"}) in f.js(f"{card(f, alto)}.textContent"), "the card doesn't say E"
    assert not f.js("document.querySelector('[data-with-yours]')"), "an earlier take promised before there is one"
    f.no_sideways("My parts")
    f.shot("my-parts")
    record(f, alto, "alto", True)
    take(f, "alto")
    f.shot("studio-alto")
    send(f, "alto", 1)

    # The soprano's card says the alto will be heard; the studio plays it in the alto's place.
    f.wait(f"{card(f, soprano)}?.querySelector('[data-with-yours]')?.textContent === {json.dumps(t(f, 'beta.parts.withYours', {'parts': alto}))}", what="the soprano's card says the alto is heard")
    f.shot("my-parts-with-yours")
    record(f, soprano, "soprano", False)
    slot = f"{SESSION}.session.parts.find((p) => p.templatePartKey === 'alto')"
    f.wait(f"{SESSION}.session.guideVoices[{slot}.id]?.kind === 'own'", what="their alto in the alto's place")
    f.wait(f"document.querySelector('[data-tracks]').innerText.includes({json.dumps(t(f, 'studio.badge.yourTake'))})", what="the alto's row says it's their take")
    assert not f.js("/\\bGuide\\b/i.test([...document.querySelectorAll('[data-tracks] > *')].find((r) => r.innerText.includes('Alto')).innerText)"), "their own take is labeled a guide"
    f.no_sideways("the studio in E")
    f.shot("studio-soprano")
    heard = f"{AUDIO}.engine.parts.get({slot}.id + ':guide')"
    f.js(f"{AUDIO}.engine.setLoopback(false)")
    f.run(f"await {SESSION}.togglePlay()")
    f.wait(f"{AUDIO}.engine.playing && {SESSION}.levels().get({slot}.id + ':guide').audible && {heard}", what="the alto heard")
    f.run(f"await {SESSION}.stopPlayback()")
    # Muted like any other row.
    f.run(f"{SESSION}.updatePart({slot}, {{ muted: true }})")
    assert not f.js(f"{SESSION}.levels().get({slot}.id + ':guide').audible"), "a muted earlier take is heard"
    f.run(f"{SESSION}.updatePart({slot}, {{ muted: false }})")
    take(f, "soprano")
    send(f, "soprano", 2)


# Another singer's part in E, with the first singer's alto and soprano accepted (Hillel, 2026-12-22: "to sing with").
DUET = f"""
    const grace = json.data.find((p) => p.template?.id === 'amazing-grace');
    json.data = [{{ ...structuredClone(grace), id: 'Te7En2', partKey: 'tenor', transpose: {STEPS}, key: 'E', guides: [], status: 'to_record', latestSubmission: null,
        others: ['soprano', 'alto'].map((partKey) => ({{ partKey, id: 'ot' + partKey, url: location.origin + '/another-singer/' + partKey + '.wav' }})) }}];"""


def duet(f):
    f.go("/record?api=mock&scenario=&as=singer", "document.querySelector('main h1')")
    f.mic_checked()
    f.run("""const { encodeWav } = await import('/js/wav.js'); const real = window.fetch;
        const wav = await encodeWav([Float32Array.from({ length: 44100 * 4 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 330 * i) / 44100))], 44100).arrayBuffer();
        window.fetch = (input, init) => String(input?.url ?? input).includes('/another-singer/') ? Promise.resolve(new Response(wav.slice(0))) : real.call(window, input, init);""")
    answers(f, {"beta.parts.list": DUET}, "/record")
    tenor, both = t(f, "parts.tenor"), f.js(f"{I18N}.formatList([{I18N}.t('parts.soprano'), {I18N}.t('parts.alto')])")
    f.wait(f"{card(f, tenor)}?.querySelector('[data-with-others]')?.textContent === {json.dumps(t(f, 'beta.parts.withOthers', {'parts': both}))}", what="the card says whose parts they'll hear")
    f.no_sideways("My recordings with another singer's parts")
    f.shot("my-parts-with-another")
    record(f, tenor, "tenor", False)
    slot = f"{SESSION}.session.parts.find((p) => p.templatePartKey === 'alto')"
    f.wait(f"{SESSION}.session.guideVoices[{slot}.id]?.kind === 'other'", what="the other singer's alto in the alto's place")
    row = "[...document.querySelectorAll('[data-tracks] > *')].find((r) => r.innerText.includes('Alto')).innerText"
    f.wait(f"{row}.includes({json.dumps(t(f, 'studio.badge.otherTake'))})", what="the alto's row says it's another singer's")
    assert not f.js(f"/\\bGuide\\b/i.test({row})"), "another singer's take is labeled a guide"
    f.no_sideways("the studio with another singer's parts")
    f.shot("studio-with-another")
    take(f, "tenor")
    send(f, "tenor", 1)


def review(f):
    f.go("/admin/sources?api=mock&as=admin", "document.querySelector('h1')")
    ops = {op: REVIEW + ("json.data.forEach(inE);" if op.endswith("list") else "inE(json.data);") for op in ("admin.beta.submissions.list", "admin.beta.submissions.show", "admin.beta.submissions.open", "admin.beta.submissions.accept", "admin.beta.submissions.flight.remove")}
    ops["admin.beta.submissions.flight.use"] = REVIEW + "inE(json.data); json.data.publish = 'published';"
    ops["admin.beta.submissions.show"] += " json.otherParts = [];"
    answers(f, ops, "/admin/review/Tz4Kq8")
    f.wait(f"document.querySelector('main').textContent.includes({json.dumps(t(f, 'admin.singers.inKey', {'name': 'Amazing Grace, ' + t(f, 'parts.alto'), 'key': 'E'}))})", what="the take's title says E")
    f.click_t("admin.review.accept")
    f.wait("document.querySelector('[data-accept-kept]')", what="accepting says it's kept, never published")
    f.shot("accept-in-e")
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait("document.querySelector('[data-kept]') && document.querySelector('[data-download-take]')", what="kept, with its download")
    assert t(f, "admin.review.publish.pending") not in f.js("document.querySelector('main').innerText"), "a kept take says it's publishing"
    f.run("document.querySelector('[data-kept]').scrollIntoView({ block: 'center' })")
    f.shot("kept-in-e")
    # Fly the Song may have it, by a press, and give it back by another.
    f.click_t("admin.review.useInFlight")
    f.wait(f"document.querySelector('[data-kept]')?.textContent.trim() === {json.dumps(t(f, 'admin.review.inFlight', {'key': 'E'}))}", what="heard in the game, and only there")
    # The page itself: its strip of phrases is meant to scroll, with its bar in sight.
    assert f.js("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), "the take in the game scrolls sideways"
    f.shot("in-fly-the-song")
    f.click_t("admin.review.removeFromFlight")
    f.wait("document.querySelector('[data-use-in-flight]')", what="out again, and could go back")


def journey(f):
    admin(f)
    singer(f)
    duet(f)
    review(f)


if __name__ == "__main__":
    run("beta_other_key", journey, sizes=("phone", "desktop"))
