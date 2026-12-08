"""A singer we asked may also choose songs (Hillel, 2026-12-08): the plain /beta link opens, signed in on a phone, on exactly
what they were asked for; one quiet line there leads to the volunteers' list, which says it's unpaid and takes its own yes,
leaving how they're credited alone; a part we asked them for is recorded in My parts. Against the mock.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from singers_ask import SESSION  # noqa: E402

I18N = "(await import('/js/i18n.js'))"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def transport(f):
    """The mock, with a singer credited as anonymous, asked for three clips, who hasn't chosen anything yet; signing in is as them."""
    songs = SESSION.replace("json.data = [", "const songs = json.data.filter((x) => x.kind !== 'clip').map((x, i) => ({ ...x, chosen: i === 0 })); json.data = [") + " json.data.push(...songs);"
    f.run(f"""const api = await import('/js/api.js'); const {{ mockFetch }} = await import('/js/api-mock.js');
        globalThis.lends = false; globalThis.joined = [];
        const reply = (status, json) => new Response(JSON.stringify(json), {{ status, headers: {{ 'Content-Type': 'application/json' }} }});
        api.useTransport(async (url, init = {{}}) => {{
            const op = init.operation;
            if (op === 'voices.join') {{ globalThis.joined.push(JSON.parse(init.body)); globalThis.lends = true; }}
            if (op === 'auth.signin') sessionStorage.setItem('stackapella.mockAs', 'singer');
            const answer = await mockFetch(url, init);
            if (op === 'voices.join') sessionStorage.removeItem('stackapella.mockVolunteer');
            if (!['beta.me.show', 'beta.parts.list'].includes(op) || answer.status !== 200) return answer;
            const json = await answer.json();
            if (op === 'beta.parts.list') {{ {songs} }}
            else Object.assign(json.data, {{ lends: globalThis.lends, volunteer: false, credit: {{ mode: 'anonymous', name: null }} }});
            return reply(200, json);
        }});""")


def journey(f):
    f.expected_errors.append("401")
    # The link in the message, signed out: sign in, and straight to what they were asked for.
    f.go("/settings?api=mock&scenario=&as=signedOut", "document.querySelector('main')")
    f.run("sessionStorage.setItem('stackapella.mockLendVoice', '1'); sessionStorage.removeItem('stackapella.mockVolunteer');")
    f.go("/beta", "document.querySelector('main h1')")
    transport(f)
    f.wait_text(t(f, "beta.signIn.title"))
    f.click_t("auth.signIn")
    f.wait("location.pathname === '/signin' && document.querySelector('input[type=email]')", what="the sign-in")
    f.type("input[type=email]", "sarah@example.com")
    f.run("document.querySelector('form').requestSubmit()")
    f.wait("document.querySelector('input[autocomplete=current-password]')", what="the password")
    f.type("input[autocomplete=current-password]", "a long enough password")
    f.run("document.querySelector('form').requestSubmit()")
    f.wait("location.pathname === '/beta' && document.querySelector('[data-clip-sit]')", timeout=20, what="back on what they were asked for")
    assert f.js("document.querySelector('[data-clip-sit]').innerText").strip() == t(f, "beta.clips.sitting.start", {"count": 3})
    # What was just asked for is above the songs that are coming up or already live.
    order = f.js("[...document.querySelectorAll('main section[aria-labelledby]')].map((s) => s.getAttribute('aria-labelledby')).filter((id) => id.startsWith('parts-') || id === 'clips-heading')")
    assert "parts-library" in order and order.index("clips-heading") < order.index("parts-library") and order.index("clips-heading") <= 1, order
    f.run("window.scrollTo(0, 0)")
    f.no_sideways("My parts")
    f.shot("asked")

    # One quiet line to the list; one they chose says it's unpaid.
    f.wait("document.querySelector('[data-choose-song] a')", what="Choose any song")
    assert f.js("document.querySelectorAll('[data-chosen]').length") == 1, "the one they chose"
    f.run("document.querySelector('[data-choose-song]').scrollIntoView({ block: 'center' })")
    f.shot("choose")
    f.run("document.querySelector('[data-choose-song] a').click()")
    f.wait("location.pathname === '/voices' && document.querySelector('[data-voices-join] [role=region]')", what="the volunteers' agreement")
    assert f.js("document.querySelector('[data-voices-invited]').innerText").strip() == t(f, "voices.invited")
    assert f.js("!document.querySelector('[data-voices-join] input[type=radio]') && !!document.querySelector('[data-voices-credit-stays]')"), "how they're credited stays"
    f.no_sideways("the agreement")
    f.shot("agree")
    f.run("document.querySelector('[data-voices-agree]').click()")
    f.wait("document.querySelector('[data-voices-wanted] [data-wanted]')", what="the list")
    assert f.js("globalThis.joined[0].credit") == "anonymous", f.js("globalThis.joined")
    assert f.js("document.querySelector('[data-voices-unpaid]').innerText").strip() == t(f, "voices.invited")
    f.no_sideways("the list")
    f.shot("list")

    # The share sheet: their credit stays, and a part we asked for points to My parts.
    f.run("""const { createApp, h } = await import('vue'); const { ShareVoice } = await import('/js/components/share-voice.js'); const i18n = await import('/js/i18n.js');
        const box = document.body.appendChild(document.createElement('div')); box.id = 'share-test';
        const app = createApp({ render: () => h(ShareVoice, { part: 'alto', song: 'Amazing Grace', partKey: 'alto', saved: true, send: async (sent) => { globalThis.offered = sent; throw Object.assign(new Error('x'), { code: 'asked_for' }); }, onClose: () => {} }) });
        app.config.globalProperties.t = i18n.t; app.mount(box);""")
    f.wait("document.querySelector('[data-share-voice-stays]')", what="their credit stays")
    f.run("document.querySelector('[data-share-voice-adult]').click()")
    f.wait("!document.querySelector('[data-share-voice-send]').disabled", what="ready to offer")
    f.run("document.querySelector('[data-share-voice-send]').click()")
    f.wait("document.querySelector('[data-share-voice-beta]')", what="asked for: My parts")
    assert t(f, "voices.be.askedFor") in f.js("document.querySelector('[data-share-voice-beta]').innerText")
    assert f.js("globalThis.offered.credit") == "anonymous"


if __name__ == "__main__":
    run("sing_anything", journey)
