"""A shared song's page with the Plus badge, against the real server (API=http://127.0.0.1:8000 tool/flows.sh
share_page_integration): a Plus singer's page (/h/<id>) shows the badge right after their name, and not once they turn it
off (docs/plus-value-plan.md, feature 11). In English, in both a dark and a light theme. The share is made in the database
(no mix, no queue worker); the badge's other rules are PlusBadgeTest's.
"""
import json
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from accounts_integration import LOG  # noqa: E402

SERVER = LOG.parents[2]
BADGE = "document.querySelector('.s-sung [data-plus-badge]')"


def tinker(code):
    done = subprocess.run(["php", "artisan", "tinker", "--execute", code], cwd=SERVER, check=True, capture_output=True, text=True)
    return done.stdout.strip().splitlines()[-1].strip()


def journey(f):
    email = f"share-page-{f.size}-{int(time.time())}@example.com"
    sound = json.dumps(str(SERVER.parent / "web/tests/fixtures/guide-48000.m4a"))
    share = tinker(f"""
        $u = App\\Models\\User::factory()->create(['email' => '{email}', 'name' => 'Ana Ruiz', 'plan' => 'plus', 'adult_confirmed_at' => now(), 'birth_month' => 5, 'birth_year' => 1990]);
        $h = App\\Models\\Harmony::factory()->create(['project_id' => null, 'user_id' => $u->id]);
        Illuminate\\Support\\Facades\\Storage::disk('private')->put($h->audio_key, file_get_contents({sound}));
        Illuminate\\Support\\Facades\\Storage::disk('private')->put($h->card_key, 'jpg');
        app(App\\Support\\Sharing\\HarmonyFiles::class)->sync($h);
        echo $h->public_id;""")
    try:
        f.go(f"/h/{share}", "document.querySelector('.s-sung')")
        f.wait(BADGE, what="the Plus badge")
        assert f.js(f"{BADGE}.previousSibling.textContent.trim().endsWith('Ana Ruiz')"), "the badge isn't right after their name"
        box = json.loads(f.js(f"JSON.stringify((() => {{ const b = {BADGE}.getBoundingClientRect(), r = {BADGE}.closest('.s-sung').getBoundingClientRect(); return {{ w: b.width, h: b.height, inside: b.left >= r.left && b.right <= r.right + 1 }}; }})())"))
        assert box["w"] > 24 and box["h"] < 30 and box["inside"], f"the badge isn't a small mark in the line: {box}"
        assert f.js(f"getComputedStyle({BADGE}).borderTopWidth") == "1px", "no style: is css/site.css rebuilt?"
        f.no_sideways("the shared song's page")
        f.shot("badge")
        f.run("document.documentElement.dataset.theme = 'warm-light'")
        f.shot("badge-light")
        tinker(f"App\\Models\\User::query()->where('email', '{email}')->update(['show_plus_badge' => false]); echo 'off';")
        f.go(f"/h/{share}?again=1", "document.querySelector('.s-sung')")
        assert not f.js(f"!!{BADGE}"), "the badge shows after it was turned off"
        assert "Ana Ruiz" in f.js("document.querySelector('.s-sung').innerText"), "the name went with the badge"
    finally:
        tinker(f"App\\Models\\User::query()->where('email', '{email}')->first()?->delete(); echo 'gone';")


if __name__ == "__main__":
    run("share_page_integration", journey)
