"""Usage (admin.counts.show): the anonymous daily counts as each moment's total (signed in and
guests) by area, the Plus courses by course and the free course by lesson, one moment day by day
and week by week, and the top countries; Today so far (near live: refreshed while in view, with
when it was updated and Refresh), or over 7, 30 or 90 days. Against the mock (its example), then
counts made up for today and a week ago.
"""
import base64
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run, SHOTS  # noqa: E402

# Today and a week ago (UTC, as the server keeps them), some of each area's moments.
FAKE = """const { api } = await import('/js/api.js');
    const day = (back) => new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() - back)).toISOString().slice(0, 10);
    const rows = [['app_open', 40, 22], ['open_game', 12, 9], ['open_serious', 28, 13], ['game_on', 2, 1], ['sharpen_up', 0, 4], ['then_now', 0, 3],
        ['fact_source', 1, 2], ['hum_start', 6, 5], ['hum_tap', 2, 1], ['take_use', 0, 3], ['track_add', 2, 4], ['exp_stems', 0, 1], ['share_note', 3, 2],
        ['su_progress', 0, 2], ['card_day2', 0, 5], ['sug_melody', 7, 2], ['sug_switch', 1, 0],
        // Fly the Song: every number here is made up. `flight_link` waits for its first count, and the others that do have none.
        ['home_fly_shown', 60, 40], ['home_fly_tap', 21, 14], ['flight_open', 30, 20], ['flight_mic', 24, 16], ['kite_start', 33, 27], ['kite_end', 25, 20], ['flight_again', 9, 8],
        ['kite_share', 5, 9], ['flight_link', 0, 6], ['flight_video', 0, 3], ['flight_watched', 11, 0], ['flight_with', 1, 2], ['flight_own', 2, 3], ['flight_sign_up', 0, 4], ['plus_sheet_shown:video_flight', 0, 2],
        ['fly_s:silent-night', 25, 15], ['fly_d:silent-night', 19, 12], ['fly_s:amazing-grace', 8, 12], ['fly_d:amazing-grace', 6, 8],
        ['pl_s:pitch', 0, 6], ['pl_d:pitch', 0, 4], ['pl_s:vibrato', 0, 2], ['fl_s:1-comfortable', 9, 3], ['fl_d:1-comfortable', 8, 3]];
    const days = [0, 7].flatMap((back) => rows.map(([kind, guest, account]) => ({ date: day(back), kind, guest, account })));
    api.admin.counts.show = async (q) => { window.countsQuery = q; return { data: { days, totals: [], countries: [{ country: 'CA', count: 50 }, { country: null, count: 4 }] } }; };"""


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def total(f, kind):
    return f.js(f"document.querySelector('[data-kind={kind}] span:last-child').firstChild.textContent.trim()")


def area(f, key):
    """One area whole, however tall: the page's own height, with nothing over it."""
    box = f.js(f"(() => {{ document.querySelector('header').style.visibility = 'hidden'; const r = document.querySelector('[data-usage-area={key}]').getBoundingClientRect(); return [r.x + scrollX, r.y + scrollY, r.width, r.height]; }})()")
    taken = f.chrome.send("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": True, "clip": {"x": max(0, box[0] - 16), "y": box[1] - 16, "width": box[2] + 32, "height": box[3] + 32, "scale": 1}})
    (SHOTS / f"{f.name}-{f.size}-{key}-area.png").write_bytes(base64.b64decode(taken["data"]))
    f.run("document.querySelector('header').style.visibility = ''")


def journey(f):
    # Today so far opens first (the mock's example is from other days: nothing yet today), with when it was updated.
    f.go("/admin/usage?api=mock&as=admin", "document.querySelector('[data-usage-updated]')")
    f.wait_text(t(f, "admin.usage.noneToday"))
    updated = t(f, "admin.usage.updated", {"when": "~"}).split("~")[0]  # "Updated ", then how long ago
    f.wait(f"document.querySelector('[data-usage-updated]').textContent.trim().startsWith({json.dumps(updated)})", what="when it was updated")

    # Refresh asks again for today (days=1), quietly: made-up counts for today and a week ago.
    f.run(FAKE)
    f.click(t(f, "admin.usage.refresh"), "[data-usage-updated] button")
    f.wait("window.countsQuery?.days === 1 && document.querySelector('[data-kind=open_game]')", what="today's counts")
    assert total(f, "open_game") == "21", total(f, "open_game")
    assert f.js("!document.querySelector('[data-usage-days]')"), "today: no day by day"
    f.wait("document.querySelector('[data-usage-countries] li')", what="today's countries")
    f.shot("today")

    f.click(t(f, "admin.usage.days", {"count": 7}), "[role=radiogroup] button")
    f.wait("window.countsQuery?.days === 7 && document.querySelectorAll('[data-usage-days] > div').length === 7", what="a week")
    f.wait("document.querySelectorAll('[data-usage-weeks] li').length === 1", what="one week's total")
    f.click(t(f, "admin.usage.days", {"count": 30}), "[role=radiogroup] button")
    f.wait("window.countsQuery?.days === 30 && document.querySelector('[data-detail-id=pitch]')", what="the Plus courses by course")
    f.wait("document.querySelectorAll('[data-usage-area]').length === 9", what="every area")
    assert total(f, "open_game") == "42", total(f, "open_game")
    pitch = f.js("document.querySelector('[data-detail-id=pitch]').innerText.replace(/\\s+/g, ' ').trim()")
    assert pitch.endswith("12 8"), pitch
    assert f.js("!!document.querySelector('[data-usage-detail=free] [data-detail-id=\"1-comfortable\"]')"), "the free course's first lesson"
    assert f.js("document.querySelectorAll('[data-usage-detail=free] [data-detail-id]').length === 1"), "a lesson with no counts is left out"
    f.shot("usage")
    f.run("document.querySelector('[data-usage-area=plus]').scrollIntoView()")
    f.shot("courses")
    # Fly the Song, in the order a person meets it, from its card on Home: only a true share is said as one, a moment not
    # counted yet has no row, and the songs flown are by name, the most flown first.
    rows = f.js("[...document.querySelectorAll('[data-usage-area=fly] [data-kind]')].map((row) => row.dataset.kind)")
    assert rows[:6] == ["home_fly_shown", "home_fly_tap", "flight_open", "flight_mic", "kite_start", "kite_end"], rows
    assert "flight_link" in rows and "flight_keep_shown" not in rows and not [k for k in rows if "news" in k] and "plus_bought:video_flight" not in rows, rows
    shares = f.js("Object.fromEntries([...document.querySelectorAll('[data-share-of]')].map((el) => [el.closest('[data-kind]').dataset.kind, el.textContent.trim()]))")
    assert shares == {"home_fly_tap": t(f, "admin.usage.shareOf.shown", {"percent": "35%"}), "flight_mic": t(f, "admin.usage.shareOf.opened", {"percent": "80%"}), "kite_end": t(f, "admin.usage.shareOf.started", {"percent": "75%"})}, shares
    songs = f.js("[...document.querySelectorAll('[data-usage-detail=fly] [data-detail-id]')].map((row) => row.innerText.replace(/\\s+/g, ' ').trim())")
    assert len(songs) == 2 and songs[0].endswith("80 62") and songs[1].endswith("40 28"), songs
    assert "Silent Night" in songs[0] and "Amazing Grace" in songs[1], songs
    assert f.js("document.querySelector('[data-usage-staff]').textContent.trim()") == t(f, "admin.usage.staff")
    f.run("document.querySelector('[data-usage-area=fly]').scrollIntoView(); window.scrollBy(0, -140)")
    f.shot("fly")
    area(f, "fly")
    f.run("window.scrollTo(0, 0)")

    # A refresh that fails keeps the numbers and says so.
    f.run("const { api } = await import('/js/api.js'); api.admin.counts.show = async () => { throw new Error('offline'); };")
    f.click(t(f, "admin.usage.refresh"), "[data-usage-updated] button")
    f.wait("document.querySelector('[data-usage-updated]').textContent.includes(" + json.dumps(t(f, "admin.usage.notUpdated", {"when": "~"}).split("~")[0]) + ")", what="couldn't update")
    assert total(f, "open_game") == "42", "the numbers stay"

    # A moment's name picks it for day by day.
    f.run("document.querySelector('[data-kind=hum_start] button').click()")
    f.wait_text(t(f, "admin.usage.dayByDay", {"kind": t(f, "admin.usage.kind.hum_start")}))


if __name__ == "__main__":
    run("admin_usage", journey, sizes=("desktop", "phone"))
