"""Plus (M5), against the mock: the shelf marks the song of the month free; the Plus page from an
upgrade moment says what led there, shows the yearly price as a monthly one (no free trial), and
Checkout opens Stripe's page (caught here); Export offers MP3 and each part with Plus, and leads a
free account to Plus; on Plus, the page shows the plan as it stands, with Manage.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
PLAN = "(await import('/js/stores/plan.js'))"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    # The shelf: every song open to an account, with no Plus tag (Hillel, 2026-11-07: Plus is for singing with others).
    f.go("/?api=mock&as=member", "document.querySelector('#band-songs')")
    # Whichever songs are first that day: the carols go from the shelf after Christmas.
    f.wait("document.querySelector('section[aria-labelledby=band-songs] li button:not([data-make])')", what="the songs on the shelf")
    assert not f.js("[...document.querySelectorAll('#band-songs [data-ui=tag]')].some((t) => /plus/i.test(t.textContent))"), "no song says Plus"

    # The Plus page: while the plus_teams switch is off (the mock's auth.config), singing together is among what's free;
    # switched on, it leads (docs/pricing-plan.md, top).
    f.go("/plus?api=mock&as=member&from=invite_friend", "document.querySelector('h1')")
    # The site's own words (ai-marketing), Hillel's design: the headline in two lines, one sentence, each tile a label, a line and a fact.
    f.wait_text(t(f, "plus.page.headline"))
    points = lambda: f.js("[...document.querySelectorAll('[data-plus-point]')].map((li) => li.dataset.plusPoint)")
    assert "together" not in points(), "Sing together isn't sold while the switch is off"
    # Unlimited parts (part_limit) may already lead if auth.config has loaded; the rest keep their order.
    assert [p for p in points() if p != "parts"][:2] == ["video", "storage"], points()
    f.run("await (await import('/js/stores/account.js')).loadAuthConfig(); (await import('/js/teams.js')).teams.on = true")
    f.wait("document.querySelector('[data-plus-point=together]')", what="Start choir groups, switched on")
    # With auth.config read, the parts limit (on, as in production) puts unlimited parts among the points.
    f.wait("document.querySelector('[data-plus-point=parts]')", what="unlimited parts, while part_limit is on")
    # The AI choir joins while own_choir is on, and the private arrangements point gives way (three or four, never five). They
    # came to invite a friend, so singing together still leads (tests/flows/plus_pay.py has every way in).
    f.run("(await import('/js/stores/account.js')).account.config.ownChoir = true; (await import('/js/teams.js')).teams.private = true")
    f.wait("document.querySelector('[data-plus-point=choir]')", what="your own AI choir")
    assert points()[0] == "together", points()
    assert "private" not in points() and len(points()) <= 4, points()
    f.wait_text(t(f, "plus.page.headlineMore"))
    assert "AI" not in f.js("document.querySelector('[data-plus-lede]').textContent"), "the sentence names the AI choir with learning tracks not sold"
    assert f.js("document.body.innerText").count(t(f, "plus.page.togetherFact")) == 1, "joins free said more than once"
    f.shot("plus-points")
    f.wait_text(t(f, "plus.moment.inviteFriend"))
    groups = f.js("[...document.querySelectorAll('table tbody th[colspan], table caption, h3')].map((e) => e.textContent.trim())")
    print(f"    the table's groups: {groups}")
    f.wait_text(t(f, "plus.yearly"))
    f.run("const s = document.querySelector('select'); s.value = 'usd'; s.dispatchEvent(new Event('change'));")
    f.wait_text("$3.33")
    # No free trial (Hillel, 2026-11-21): the button names the plan and its price.
    f.wait(f"document.body.innerText.includes({I18N}.t('plus.getYearly', {{ price: '$39.99' }})) || document.body.innerText.includes({I18N}.t('plus.subscribe'))", what="the button")
    assert "trial" not in f.js("document.querySelector('[aria-labelledby=price-heading]')?.innerText ?? ''").lower(), "a trial offered on the price card"
    f.shot("plus-page")
    f.run(f"const p = {PLAN}; window.opened = null; p.stripe.open = (url) => (window.opened = url);")
    f.run("document.querySelector('button.btn-lg').click()")
    f.wait("window.opened && window.opened.startsWith('https://checkout.stripe.com/')", what="Checkout opened")

    # Export: a mix past the 3 free downloads is Plus for a free account, with the way there.
    f.go("/?api=mock&as=member", "document.querySelector('#app header')")
    f.run("sessionStorage.setItem('stackapella.mockMixes', JSON.stringify({ used: 3, limit: 3, projects: ['a', 'b', 'c'] }))")
    project_id = f.js("""(async () => {
        const store = await import('/js/stores/projects.js');
        const { peaks } = await import('/js/dsp.js');
        const project = await store.createProject({ title: 'Plus test', bpm: 120 });
        const samples = new Float32Array(48000).map((_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / 48000));
        await store.savePart({ id: crypto.randomUUID(), projectId: project.id, name: 'Lead', color: '#f2a06b', order: 0, volume: 1, pan: 0, muted: false, solo: false, createdAt: Date.now(),
            offsetSeconds: 0, nudgeSeconds: 0, sampleRate: 48000, frames: samples.length, framesPerPeak: 512, peaks: peaks(samples, 512) }, samples);
        return project.id;
    })()""")
    f.go(f"/p/{project_id}?api=mock&as=member", "document.querySelector('#app')")
    f.wait("(await import('/js/stores/session.js')).session.parts.length === 1 && document.querySelector('header')", what="the studio")
    # Sing together before the song is on the account (106.png): Save and invite, first.
    if f.size == "desktop":
        f.run(f"const db = await import('/js/db.js'); const p = await db.get('projects', '{project_id}'); p.version = 0; await db.put('projects', p);")
        f.click_t("studio.inviteSingers")
        f.wait("document.querySelector('[data-save-first]')", what="Save and invite")
        f.shot("save-first")
        # The mock keeps cloud save off, so the save can't go through here: it says so, and stays.
        f.click_t("together.saveAndInvite")
        f.wait_text(t(f, "together.notSavedYet"))
        f.press("Escape")
        f.wait("!document.querySelector('[role=dialog]')", what="the sheet closed")
    if f.size == "phone":
        f.run("document.querySelector('header details').open = true")
    f.click_t("studio.export")
    f.wait("[...document.querySelectorAll('[role=dialog] [role=radio]')].some((b) => b.textContent.includes('MP3'))", what="the format choice")
    f.run("[...document.querySelectorAll('[role=dialog] [role=radio]')].find((b) => b.textContent.includes('MP3')).click()")
    f.wait_text(t(f, "plus.moment.mixDownload"))
    f.shot("export-locked")
    f.run("sessionStorage.removeItem('stackapella.mockMixes')")

    # On Plus: the plan as it stands.
    f.go("/plus?api=mock&as=plus", "document.querySelector('h1')")
    f.wait_text(t(f, "plus.yours"))
    f.wait_text(t(f, "plus.manage"))
    f.shot("on-plus")

    # On Plus, MP3 export: lamejs from the CDN encodes the mix.
    f.go(f"/p/{project_id}?api=mock&as=plus", "document.querySelector('#app')")
    f.wait("(await import('/js/stores/session.js')).session.parts.length === 1 && document.querySelector('header')", what="the studio")
    f.wait("(await import('/js/stores/account.js')).account.me?.plan === 'plus'", what="on Plus")
    f.run("window.downloads = []; HTMLAnchorElement.prototype.click = function () { if (this.download) window.downloads.push([this.download, this.href]); };")
    if f.size == "phone":
        f.run("document.querySelector('header details').open = true")
    f.click_t("studio.export")
    f.wait("[...document.querySelectorAll('[role=dialog] [role=radio]')].some((b) => b.textContent.includes('MP3'))", what="the format choice")
    f.run("[...document.querySelectorAll('[role=dialog] [role=radio]')].find((b) => b.textContent.includes('MP3')).click()")
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait("window.downloads.length === 1", timeout=60, what="the MP3")
    head = f.js("(async () => { const [name, url] = window.downloads[0]; const b = new Uint8Array(await (await fetch(url)).arrayBuffer()); return [name, b.length, b[0], b[1]]; })()")
    assert head[0].endswith(".mp3") and head[1] > 5000 and head[2] == 0xFF and (head[3] & 0xE0) == 0xE0, f"an MP3: {head}"


if __name__ == "__main__":
    run("plus", journey)
