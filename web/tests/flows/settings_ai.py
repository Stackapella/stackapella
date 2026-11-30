"""Settings' AI voices, drawn (ai-voice, 2026-11-30: a doubled quote in its section, `class=""scroll-mt-6`, broke Settings
for everyone who saw it, while every flow opened Settings with the section hidden). The section shows only with a row in
it (settings.js aiShown): a saved voice, Lend your voice, or AI as a choice (aiOptional). Each is opened here, and each
time the section is drawn with its heading and that row, the side nav has its stop, and nothing on the page fails; with
none of them, neither the section nor its stop. Both skins (FLOW_SKINS=game,serious), phone and desktop.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

AI = "document.querySelector('#ai[data-group=ai]')"
STOP = "document.querySelector('nav a[href=\"#ai\"]')"
FLAGS = ("stackapella.mockOwnChoir", "stackapella.mockLendVoice", "stackapella.mockAiOptional", "stackapella.mockChoirState", "stackapella.mockNoVoice")
# Each way the section shows: the session switch that turns it on, and the row it then has.
WAYS = (
    ("a saved voice", {"stackapella.mockOwnChoir": "1"}, "[data-saved-voice]"),
    ("Lend your voice", {"stackapella.mockLendVoice": "1"}, "[data-lend-voice]"),
    ("AI as a choice", {"stackapella.mockAiOptional": "1"}, "[data-ai-features]"),
)


def settings(f, flags):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    clear = "; ".join(f"sessionStorage.removeItem('{k}')" for k in FLAGS)
    sets = "; ".join(f"sessionStorage.setItem('{k}', '{v}')" for k, v in flags.items())
    f.run(f"{clear}; {sets}")
    f.go("/settings?api=mock&scenario=&as=member", "document.querySelector('[data-group=learning]')")


def journey(f):
    for name, flags, row in WAYS:
        settings(f, flags)
        f.wait(f"!!{AI} && !!{AI}.querySelector('#ai-heading')", what=f"AI voices drawn, with {name}")
        f.wait(f"!!{AI}.querySelector('{row}')", what=f"{name}'s row in AI voices")
        assert f.js(f"getComputedStyle({AI}).display") != "none", f"AI voices hidden with {name}"
        if f.size == "desktop":
            assert f.js(f"!!{STOP}"), f"no AI voices stop in the side nav with {name}"
        f.no_sideways(f"Settings with {name}")
        f.run(f"{AI}.scrollIntoView({{ block: 'start' }})")
        f.shot(name.lower().replace(" ", "-"))
    # None of them: no AI voices section, and no stop for it.
    settings(f, {})
    f.wait("!!document.querySelector('[data-group=choir]')", what="Settings drawn")
    assert not f.js(f"!!{AI}"), "AI voices shown with no row in it"
    assert not f.js(f"!!{STOP}"), "an AI voices stop with no section"


if __name__ == "__main__":
    run("settings_ai", journey)
