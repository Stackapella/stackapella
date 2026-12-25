"""Initials on the leaderboards (docs/game-server-spec.md, section 2): in Settings, beside Show my best scores worldwide; turning them
on with none chosen asks for the three letters first; a combination the server refuses says so and stays open; saved, the
leaderboards show you by them. Under 18 the switch is on and can't be turned off. With stars and badges off, neither row shows.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from eight_themes import dark, every_theme, light  # noqa: E402
from help_shots import t  # noqa: E402

ROW = "document.querySelector('[data-boards-initials]')"
SWITCH = f"{ROW}.querySelector('[role=switch]')"
YOURS = "document.querySelector('[data-initials-yours]')"
SETTINGS = "/settings?api=mock&scenario=&as=member"

BOARD = """const { createApp, h } = await import('vue');
    const { t } = await import('/js/i18n.js');
    const { PartBoard } = await import('/js/components/boards.js');
    document.querySelector('#board-test')?.remove();
    const box = Object.assign(document.createElement('div'), { id: 'board-test', className: 'card m-4 p-4' });
    document.querySelector('#app').prepend(box);
    const app = createApp({ render: () => h(PartBoard, { templateId: 'amazing-grace', partKey: 'alto', partName: 'Alto' }) });
    app.config.globalProperties.t = t;
    app.mount(box);"""


def pick(f, letters):
    f.run(f"const i = {YOURS}.querySelector('input'); i.value = {json.dumps(letters)}; i.dispatchEvent(new Event('input'));")
    f.run("document.querySelector('[data-initials-save]').click()")


def journey(f):
    f.go(SETTINGS, "document.querySelector('#app main')")
    f.run("sessionStorage.removeItem('stackapella.mockInitials')")
    f.go(SETTINGS, "document.querySelector('#app main')")
    f.run("const { account, loadAccount } = await import('/js/stores/account.js'); await loadAccount(); account.me.isAdult = true;")  # an adult (the example gives no birth date)
    f.wait(ROW, what="the initials row")
    assert f.js("!!document.querySelector('[data-boards-global]')"), "beside the worldwide switch"
    assert f.js(f"{SWITCH}.getAttribute('aria-checked')") == "false", "your name on the leaderboards until you choose"
    # Turning it on with no initials asks for them first, the box focused.
    f.run(f"{SWITCH}.click()")
    f.wait(YOURS, what="your three letters")
    f.wait(f"document.activeElement === {YOURS}.querySelector('input')", what="the box focused")
    f.run(f"{ROW}.scrollIntoView({{ block: 'center' }})")
    f.no_sideways("your initials")
    f.shot("letters")
    every_theme(f, "your initials")
    light(f)
    f.shot("letters-light")
    dark(f)
    # A refused combination says so and stays open.
    pick(f, "XXX")
    f.wait(f"{YOURS}.querySelector('[role=alert]')", what="the server's no")
    pick(f, "ada")
    f.wait(f"{SWITCH}.getAttribute('aria-checked') === 'true'", what="initials on the leaderboards")
    f.wait("(await import('/js/stores/account.js')).account.me.initials === 'ADA'", what="kept, in capitals")
    f.shot("initials-set")
    # A leaderboard shows someone by their initials.
    f.run(BOARD)
    f.run("document.querySelector('#board-test button')?.click()")
    f.wait("document.querySelector('#board-test [data-initials]')", what="an entry by initials")
    f.shot("board-initials")
    # Under 18: initials only, the switch on and fixed.
    f.go("/settings?api=mock&scenario=&as=young", "document.querySelector('#app main')")
    f.wait(ROW, what="the young account's row")
    assert f.js(f"{SWITCH}.getAttribute('aria-checked')") == "true" and f.js(f"{SWITCH}.disabled"), "under 18: always initials"
    assert t(f, "boards.initials.young") in f.js(f"{ROW}.innerText"), "says why"
    assert f.js("!document.querySelector('[data-boards-global]')"), "and never the worldwide switch"
    # Stars and badges off: no leaderboard rows.
    f.run("await (await import('/js/stores/appearance.js')).setRewards(false)")
    f.wait(f"!{ROW}", what="no leaderboard rows with stars and badges off")
    f.run("sessionStorage.removeItem('stackapella.mockInitials'); sessionStorage.removeItem('stackapella.mockAppearance'); localStorage.removeItem('stackapella.rewards')")


if __name__ == "__main__":
    run("board_initials", journey)
