"""The leaderboards end to end, against the real server (API=http://127.0.0.1:8000 tool/flows.sh boards_integration): a new adult finds
the server's own pick for today, with yesterday's taken in its `days`; a score goes on a part's leaderboard by a tap and comes off
by one; their best this month is on a part's This month board; then initials, chosen in Settings, show there. Any console error
but sign-in's own fails it, so a 500 on the day's board or a 404 for a ghost not kept yet shows here before it reaches the live site.
"""
import json
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from accounts_integration import LOG, PASSWORD, sign_in  # noqa: E402
from boards import MOUNT, checked_timing  # noqa: E402

SERVER = LOG.parents[2]
BOARD = """const { createApp, h } = await import('vue');
    const { t } = await import('/js/i18n.js');
    const { PartBoard } = await import('/js/components/boards.js');
    const box = Object.assign(document.createElement('div'), { id: 'board-test', className: 'card m-4 p-4' });
    document.querySelector('#app').prepend(box);
    const app = createApp({ render: () => h(PartBoard, { templateId: 'amazing-grace', partKey: 'alto', partName: 'Alto' }) });
    app.config.globalProperties.t = t;
    app.mount(box);
    box.querySelector('button').click();"""
ROW = "document.querySelector('[data-boards-initials]')"


def journey(f):
    f.expected_errors += ["401 (Unauthorized) http://127.0.0.1", "419 (Unknown Status Code) http://127.0.0.1"]  # signed out, then a first CSRF token
    email = f"boards-{f.size}-{int(time.time())}@example.com"
    make = f'$u = App\\Models\\User::factory()->create(["email" => "{email}", "password" => bcrypt("{PASSWORD}"), "birth_month" => 5, "birth_year" => 1990, "adult_confirmed_at" => now()]); echo $u->id;'  # an adult, as sign-up makes one
    made = subprocess.run(["php", "artisan", "tinker", "--execute", make], cwd=SERVER, check=True, capture_output=True, text=True)
    user_id = int(made.stdout.strip().splitlines()[-1])
    yesterday = time.strftime("%Y-%m-%d", time.gmtime(time.time() - 86400))
    # The server counts a day only while the part score behind it is on the part board: both.
    seed = (f'$d = App\\Models\\DailyScore::factory()->create(["user_id" => {user_id}, "date" => "{yesterday}"]); '
            f'App\\Models\\PartScore::factory()->create(["user_id" => {user_id}, "template_id" => $d->template_id, "template_version_id" => $d->template_version_id, "part_key" => $d->part_key, "scoring_version" => $d->scoring_version]);')
    subprocess.run(["php", "artisan", "tinker", "--execute", seed], cwd=SERVER, check=True, capture_output=True)
    sign_in(f, email, PASSWORD)
    f.wait(f"(await import('/js/stores/account.js')).account.me?.email === {json.dumps(email)}", timeout=20, what="signed in")
    f.mic_checked()

    # Today's pick, the server's own, with yesterday's taken (a score on its board).
    f.go("/?api=real", "document.querySelector('#app header')")
    f.run("const p = await import('/js/daily-pick.js'); p.dailyPick.today = null; p.dailyPick.asked = null; await p.loadPick();")
    pick = f.js("JSON.parse(JSON.stringify((await import('/js/daily-pick.js')).dailyPick.today))")
    assert pick["date"] == f.js("new Date().toISOString().slice(0, 10)"), f"today's date: {pick['date']}"
    assert yesterday in pick["days"], f"the server's days: {pick['days']}"
    assert "cup" in pick, "this week's cup, from the server"

    # A take of a part: offered, nothing on the leaderboard before the tap; on by it; off by Take it off.
    f.go("/?api=real", "document.querySelector('#app header')")
    checked_timing(f)
    f.run("await (await import('/js/stores/account.js')).loadAccount()")
    version = f.js("(await import('/js/templates.js')).loadTemplate('amazing-grace').then((s) => s.version)")
    mine = f'echo App\\Models\\PartScore::query()->where("user_id", {user_id})->where("part_key", "bass")->count();'
    kept = lambda: int(subprocess.run(["php", "artisan", "tinker", "--execute", mine], cwd=SERVER, check=True, capture_output=True, text=True).stdout.strip().splitlines()[-1])  # noqa: E731
    f.run(MOUNT.replace("templateVersion: 3", f"templateVersion: {version}").replace("'alto'", "'bass'"))
    step = "document.querySelector('#best-test [data-take-best]')?.dataset.step"
    f.wait(f"{step} === 'offer'", timeout=15, what="the offer")
    assert kept() == 0, "a score kept before the tap"
    f.run("document.querySelector('#best-test [data-add-to-board]').click()")
    f.wait(f"{step} === 'added'", timeout=15, what="on the leaderboard")
    assert kept() == 1, "kept by the tap"
    f.shot("added")
    f.run("document.querySelector('#best-test [data-take-off]').click()")
    f.wait(f"{step} === 'offer'", timeout=15, what="taken off")
    assert kept() == 0, "still there after Take it off"
    f.run("document.querySelector('#best-test').remove()")

    # This month: a best set this month on Amazing Grace's alto shows on that part's This month board.
    month_seed = (f'$t = App\\Models\\Template::where("slug", "amazing-grace")->firstOrFail(); App\\Models\\User::whereKey({user_id})->update(["board_global_at" => now()]); '
                  f'App\\Models\\PartScore::factory()->create(["user_id" => {user_id}, "template_id" => $t->id, "template_version_id" => $t->current_version_id, "part_key" => "alto", "score" => 83]); '
                  f'App\\Models\\MonthlyScore::factory()->create(["user_id" => {user_id}, "template_version_id" => $t->current_version_id, "part_key" => "alto", "score" => 83]);')
    subprocess.run(["php", "artisan", "tinker", "--execute", month_seed], cwd=SERVER, check=True, capture_output=True)
    f.go("/?api=real", "document.querySelector('#app header')")
    f.run(BOARD)
    f.wait("document.querySelector('#board-test [data-board-scope=month]')", timeout=15, what="This month in the board's switch")
    f.run("document.querySelector('#board-test [data-board-scope=month]').click()")
    f.wait("document.querySelector('#board-test [data-board-scope=month]').getAttribute('aria-checked') === 'true' && document.querySelector('#board-test [data-board-entry]')", timeout=15, what="this month's board, from the server")
    # Your row in the top ten, or (behind earlier runs' seeded singers) your place under it.
    mine = f.js("[...document.querySelectorAll('#board-test [data-board-entry]')].find((li) => li.hasAttribute('data-you'))?.innerText ?? document.querySelector('#board-test section').innerText")
    assert "83" in mine, f"your best this month on the board: {mine!r}"
    f.shot("this-month")
    f.run("document.querySelector('#board-test').remove()")

    # Initials on the boards, saved to the account.
    f.go("/settings?api=real", "document.querySelector('#app main')")
    f.wait(ROW, timeout=15, what="the initials row")
    f.run(f"{ROW}.querySelector('[role=switch]').click()")
    f.wait("document.querySelector('[data-initials-yours] input')", what="your three letters")
    f.run("const i = document.querySelector('[data-initials-yours] input'); i.value = 'ADA'; i.dispatchEvent(new Event('input'));")
    f.run("document.querySelector('[data-initials-save]').click()")
    f.wait("(await import('/js/stores/account.js')).account.me?.initials === 'ADA'", timeout=15, what="saved")
    me = f.js("JSON.parse(JSON.stringify((await import('/js/stores/account.js')).account.me))")
    assert me["initials"] == "ADA" and me["boardsName"] == "initials", f"kept: {me.get('initials')} {me.get('boardsName')}"
    f.shot("initials")
    assert not [e for e in f.chrome.errors if not any(x in e for x in f.expected_errors)], f"console errors: {f.chrome.errors[-3:]}"


if __name__ == "__main__":
    run("boards_integration", journey)
