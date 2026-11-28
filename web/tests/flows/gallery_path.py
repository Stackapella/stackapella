"""The way from a finished AI choir song to Admin's gallery review (docs/choir-gallery-plan.md; ai-voice, 2026-11-28: make
"Add to the gallery" an easy, clearly consented step from the share-done screen). Against the mock, the gallery on:
the ready Silent Night's page, Share, the link made, and on that done screen one switch, Add to the gallery, whose consent
opens in place (never a sheet over the sheet): what goes public, the label, whose voice, a listen first, removing, and
the rules. Its button adds the link just made (that share's id, the consent's version, the words' hash) and the row says
it waits for a listen; the choir page's own row reads the same. Admin's review lists it first, with its checklist and
its mix, and Approve takes it off the waiting list. Run in both skins (FLOW_SKINS=game,serious).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects  # noqa: E402

PAGE = "/t/silent-night/choir"
DIALOG = "document.querySelector('[role=dialog]')"
ROW = "document.querySelector('[role=dialog] [data-choir-gallery]')"


def t(f, key, params=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(params or {})})")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('h1')")
    f.run("""sessionStorage.setItem('stackapella.mockOwnChoir', '1'); sessionStorage.setItem('stackapella.mockChoirGallery', '1');
        for (const k of ['stackapella.mockChoir', 'stackapella.mockChoirState', 'stackapella.mockGalleryAiOff', 'stackapella.mockTogether']) sessionStorage.removeItem(k);""")
    clear_projects(f)

    # The finished choir song, and Share.
    f.go(PAGE, "document.querySelector('[data-choir-share]')")
    f.shot("choir-ready")
    f.run("document.querySelector('[data-choir-share]').click()")
    f.wait("/^\\/p\\/[^/]+$/.test(location.pathname)", timeout=30, what="the choir song in the studio")
    project = f.js("location.pathname.split('/')[2]")
    # The mock has no account to save to: the project as the account would have it (a version), so sharing goes on.
    f.run(f"const db = await import('/js/db.js'); const p = await db.get('projects', {json.dumps(project)}); await db.put('projects', {{ ...p, version: Math.max(1, p.version || 0), notSaved: false }});")
    f.go(f"/p/{project}?sheet=share", "document.querySelector('form[data-share]')")
    f.run("globalThis.mockShareBody = null")
    f.click_t("share.createLink")
    f.wait("document.querySelector('[data-share-done]') || document.querySelector('[role=dialog] [role=alert]')", timeout=60, what="the link, or why not")
    assert f.js("!!document.querySelector('[data-share-done]')"), f.js(f"{DIALOG}.innerText")

    # The done screen: the link, and Add to the gallery as one switch, off.
    f.wait(f"{ROW}", what="Add to the gallery on the done screen")
    assert f.js(f"{ROW}.dataset.galleryStatus") == "none", f.js(f"{ROW}.dataset.galleryStatus")
    assert t(f, "ownChoir.gallery.row") in f.js(f"{ROW}.textContent"), "the row's label"
    assert f.js(f"{ROW}.querySelector('[role=switch]').getAttribute('aria-checked')") == "false", "the switch on before a tap"
    f.run(f"{ROW}.scrollIntoView({{ block: 'center' }})")
    f.no_sideways("the done screen with the gallery")
    f.shot("done")

    # One tap: the consent in place, focused, with every line and the rules; no second sheet.
    f.run(f"{ROW}.querySelector('[role=switch]').click()")
    f.wait("document.querySelector('[data-gallery-inline] [data-gallery-sheet]')", what="the consent in place")
    assert f.js("document.querySelectorAll('[role=dialog]').length") == 1, "a sheet over the share sheet"
    assert f.js("document.activeElement === document.querySelector('[data-gallery-inline]')"), "focus on the consent"
    consent = f.js("document.querySelector('[data-gallery-inline]').textContent")
    for key in ["sheet.shown", "sheet.label", "sheet.whose", "sheet.next", "sheet.remove", "sheet.confirm"]:
        assert t(f, "ownChoir.gallery." + key) in consent, key
    assert t(f, "ownChoir.gallery.sheet.title", {"song": "Silent Night"}) in consent, "the title names the song"
    heights = f.js("[...document.querySelectorAll('[data-gallery-inline] button')].map((b) => b.getBoundingClientRect().height)")
    assert all(h >= 44 for h in heights), heights
    f.run("document.querySelector('[data-gallery-inline]').scrollIntoView({ block: 'center' })")
    f.no_sideways("the consent in place")
    f.shot("consent")
    # Cancel leaves nothing; the switch again, then the button.
    f.run("document.querySelector('[data-gallery-cancel]').click()")
    f.wait("!document.querySelector('[data-gallery-inline]')", what="the consent closed")
    assert f.js("globalThis.mockGalleryAdd === undefined"), "a cancel added it"
    assert f.js("!!document.querySelector('[data-share-done]')"), "Cancel closed the share sheet"
    f.run(f"{ROW}.querySelector('[role=switch]').click()")
    f.wait("document.querySelector('[data-gallery-confirm]')", what="the consent again")
    f.run("document.querySelector('[data-gallery-confirm]').click()")
    f.wait(f"{ROW}?.dataset.galleryStatus === 'pending' || document.querySelector('[data-gallery-error]')", timeout=30, what="the add's answer")
    assert f.js(f"{ROW}.dataset.galleryStatus") == "pending", f.js("document.querySelector('[data-gallery-error]')?.textContent")
    sent = f.js("globalThis.mockGalleryAdd")
    assert sent["harmonyId"] and sent["harmonyId"] != "hMockGallery" and sent["consentVersion"] == 1 and sent["ownVoice"] is True and len(sent["wordsHash"]) == 64, sent
    assert f.js("document.querySelector('[role=dialog] [data-gallery-line]').textContent.trim()") == t(f, "ownChoir.gallery.status.pending"), "the pending line"
    f.shot("pending")
    # The same words as the choir page's own row: the hash is the one the page's sheet would send.
    page_hash = f.js("(async () => { const g = await import('/js/choir-gallery.js'); return g.wordsHash(g.sheetWords('Silent Night')); })()")
    assert sent["wordsHash"] == page_hash, "the consent's words differ from the choir page's"
    f.press("Escape")

    # The choir page's row says the same.
    f.go(PAGE, "document.querySelector('[data-choir-gallery]')")
    f.wait("document.querySelector('[data-choir-gallery]').dataset.galleryStatus === 'pending'", what="the choir page's row waiting for a listen too")

    # Admin's review: the song first on the waiting list, its checklist and mix, and Approve.
    f.go("/admin/choir-gallery?api=mock&scenario=&as=admin", "document.querySelector('[data-gallery-item]')")
    assert "Silent Night" in f.js("document.querySelector('[data-gallery-item]').textContent"), "the singer's song first"
    assert f.js("document.querySelectorAll('[data-gallery-item]').length") == 2, "the singer's song and the example's"
    assert f.js("document.querySelectorAll('[data-gallery-checklist] li').length") == 4, "the checklist"
    assert f.js("!!document.querySelector('[data-gallery-item] [data-gallery-audio]').getAttribute('src')"), "the mix to hear"
    f.no_sideways("the gallery review")
    f.shot("admin")
    f.run("document.querySelector('[data-gallery-item] [data-gallery-approve]').click()")
    f.wait("document.querySelectorAll('[data-gallery-item]').length === 1", what="the approved song off the waiting list")
    assert f.js("globalThis.mockGalleryDecision.decision") == "approve", f.js("JSON.stringify(globalThis.mockGalleryDecision)")
    f.run("for (const k of ['stackapella.mockOwnChoir', 'stackapella.mockChoirGallery', 'stackapella.mockChoir']) sessionStorage.removeItem(k);")
    clear_projects(f)


if __name__ == "__main__":
    run("gallery_path", journey)
