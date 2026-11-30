"""A group from a director's set (docs/director-path-v2.md fix 3), against the mock: the set page's "Start a choir group"
link (/groups?start=1&from=set&set=<code>). Signed out, the account wall keeps the whole address, set included. Signed in,
the start sheet says what the group starts with ("Your group starts with this song" and the set's song titles, read
with sets.show for=group), and Make the group sends the set's code with groups.create. A code that isn't a set: the
sheet as before, nothing said, the group made empty (the server adds nothing).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

CODE = "Xk4pQ9tB"  # the contract example's set (one song, Silent Night)


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    # Signed out: the wall, keeping the set in the address it comes back to.
    f.go(f"/groups?api=mock&as=signedOut&start=1&from=set&set={CODE}", "document.querySelector('[data-account-wall]')")
    sign_up = f.js("document.querySelector('[data-wall-sign-up]').getAttribute('href')")
    assert f"set%3D{CODE}" in sign_up, f"the wall keeps the set: {sign_up}"

    # Signed in, an adult (the mock's account has a birth date but says nothing of being 18, as groups.py sets it): the sheet
    # says what the group starts with, and Make the group sends the set.
    f.go("/groups?api=mock&scenario=&as=member", "document.querySelector('h1')")
    f.run("sessionStorage.setItem('stackapella.mockAccount', JSON.stringify({ isAdult: true }))")
    f.go(f"/groups?api=mock&as=member&start=1&from=set&set={CODE}", "document.querySelector('[role=dialog] input')")
    f.wait("document.querySelector('[data-set-songs]')", what="the set's songs, on the start sheet")
    assert f.js("document.querySelector('[data-set-songs] p').textContent.trim()") == t(f, "groups.setStart", {"n": 1})
    assert "Silent Night" in f.js("document.querySelector('[data-set-songs]').textContent"), "the set's song named"
    f.no_sideways("the start sheet with a set")
    f.shot("set-sheet")
    f.type("[role=dialog] input:not([type=checkbox])", "Riverside Chorus")
    f.run("const box = document.querySelector('[role=dialog] input[type=checkbox]'); if (box && !box.checked) box.click();")
    f.run("window.mockBodies = [];")
    f.click(t(f, "groups.make"), "[role=dialog] button")
    f.wait(f"window.mockBodies.some((b) => b.operation === 'groups.create' && b.body?.set === {json.dumps(CODE)})", what="the group made with the set")

    # Not a set: nothing said, the group made as before (the server adds nothing).
    f.go("/groups?api=mock&as=member&scenario=sets.show:not_found&start=1&from=set&set=nope", "document.querySelector('[role=dialog] input')")
    f.wait("document.querySelector('[role=dialog] form')", what="the start sheet")
    assert not f.js("document.querySelector('[data-set-songs]')"), "a set's songs for a code that isn't one"
    f.run("sessionStorage.removeItem('stackapella.mockAccount')")


if __name__ == "__main__":
    run("set_group", journey)
