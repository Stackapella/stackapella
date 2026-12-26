"""Taking the arcade look's rules out (tool/one_look_css.py) changes nothing anyone sees: on the app's screens (the mock) and the
public pages (the server's), in light and dark, at a phone's and a computer's width, every element's whole computed style, its
::before's and its ::after's, is the same with this checkout's stylesheets as with the ones before (each swapped into the same
page, in its own place). An element that differs between two readings of the same sheets (something of its own moves) is left out,
and counted. Off unless asked for, as it needs a commit to compare with:

    ONE_LOOK_BEFORE=<commit> PORT=8790 tool/flows.sh one_look_exact                                  # the app
    ONE_LOOK_BEFORE=<commit> python3 -I tests/flows/one_look_exact.py http://127.0.0.1:8000 site     # the site, from a server
    ONE_LOOK_ONLY="light phone"    # one of the four, or one page (/learn), or both
"""
import os
import re
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import Flow, once_more_if_chrome_dies  # noqa: E402

WEB = Path(__file__).resolve().parents[2]
BEFORE = os.environ.get("ONE_LOOK_BEFORE", "")
ONLY = os.environ.get("ONE_LOOK_ONLY", "").split()
APP = [
    ("/", "member"), ("/", "signedOut"), ("/learn", "member"), ("/learn", "signedOut"), ("/learn/1-comfortable", "member"), ("/learn/1-match", "member"),
    ("/learn/already", "member"), ("/learn/c/vibrato", "admin"), ("/learn/c/sight-singing/lines", "admin"), ("/learn/s/amazing-grace", "admin"), ("/voice", "member"),
    ("/voice/test", "member"), ("/voice/test/how", "member"), ("/workout", "member"), ("/warmup", "member"), ("/cooldown", "member"), ("/t/amazing-grace", "member"),
    ("/t/amazing-grace", "signedOut"), ("/t/amazing-grace/choir", "admin"), ("/t/amazing-grace/sheet", "member"), ("/rehearse/amazing-grace/a", "member"),
    ("/settings", "member"), ("/settings/reminders", "member"), ("/settings/classes", "admin"), ("/storage", "member"), ("/plus", "member"), ("/plus", "signedOut"),
    ("/signin", "signedOut"), ("/signin?mode=signup", "signedOut"), ("/create", "admin"), ("/groups", "admin"), ("/away", "admin"), ("/ideas", "member"),
    ("/requests", "member"), ("/contact", "member"), ("/notices", "member"), ("/voices", "member"), ("/record", "admin"), ("/invite/Pq4Rt7Vb2Nx9", "signedOut"),
    ("/fly-the-song", "signedOut"), ("/challenge/abcDEF123456", "signedOut"), ("/styleguide", "admin"), ("/admin/growth", "admin"), ("/nowhere-at-all", "signedOut"),
]
# Every property of every element, read with nothing moving and every section laid out (as course_css_exact.py's SNAP). White space
# counts for nothing: HomeCss sends its sheets without their indents.
READ = """window.__read = () => {
    for (const a of document.getAnimations()) a.cancel();
    if (!document.getElementById('cv-all')) document.head.append(Object.assign(document.createElement('style'), { id: 'cv-all', textContent: '*{content-visibility:visible!important}' }));
    document.body.getBoundingClientRect();
    const out = new Map();
    for (const e of document.querySelectorAll('html, body, body *')) {
        if (e.closest('svg') && e.tagName !== 'svg' && !e.classList.length) continue;
        for (const part of ['', '::before', '::after']) {
            const c = getComputedStyle(e, part || null);
            if (part && ['none', 'normal'].includes(c.content)) { out.set(`${window.__id(e)}${part}`, [e, part, '']); continue; }
            let s = ''; for (const p of c) s += p + ':' + c.getPropertyValue(p).replace(/\\s+/g, ' ').trim() + '\\n';
            out.set(`${window.__id(e)}${part}`, [e, part, s]);
        }
    }
    return out;
};
window.__ids = new WeakMap(); let next = 0; window.__id = (e) => { if (!window.__ids.has(e)) window.__ids.set(e, ++next); return window.__ids.get(e); };"""
# Every linked sheet that `to` maps, changed for its other in its own place: added beside it first, so the page is never bare.
# Then the fonts: a sheet that comes back asks for them again, and words are wider or narrower until they are here.
SWAP = """window.__swap = async (to) => {
    const links = [...document.querySelectorAll('link[rel=stylesheet]')]; const old = [];
    for (const l of links) { const path = new URL(l.href).pathname; const href = to(path, l); if (!href) continue;
        const n = document.createElement('link'); n.rel = 'stylesheet'; n.media = l.media; n.dataset.was = l.dataset.was ?? l.getAttribute('href'); n.href = href;
        await new Promise((ok, no) => { n.onload = ok; n.onerror = () => no(new Error('no sheet at ' + href)); l.after(n); }); old.push(l); }
    for (const l of old) l.remove();
    document.body.getBoundingClientRect(); await document.fonts.ready;
    await new Promise((r) => setTimeout(r, 250));
    return old.map((l) => new URL(l.href).pathname);
};"""
COMPARE = """(async () => {
    const before = %s, home = %s;
    const again = (path, l) => (l.dataset.was ?? l.getAttribute('href')).split('?')[0] + '?read=' + Math.random();
    const old = (path) => { const at = (n) => '/css/.before-' + n + '.css';
        if (path.startsWith('/course-css/')) return at('courses');
        const family = /^\\/site-css\\/([a-z-]+)\\.css$/.exec(path)?.[1];
        if (family) return at(home.includes(family) ? 'sheet-' + family : 'site');
        const name = /^\\/css\\/([\\w-]+)\\.css$/.exec(path)?.[1];
        return name && before.includes(name) ? at(name) : null; };
    const swapped = await window.__swap(again); const a = window.__read();
    await window.__swap(old); const b = window.__read();
    await window.__swap(again); const c = window.__read();
    const wrong = []; let moving = 0, same = 0;
    for (const [id, [e, part, now]] of a) {
        const was = b.get(id)?.[2], then = c.get(id)?.[2];
        if (now === then && now === was) { same++; continue; }
        if (now !== then) { moving++; continue; }
        const x = now.split('\\n'), y = (was ?? '').split('\\n');
        wrong.push(`${e.tagName.toLowerCase()}.${String(e.getAttribute('class') ?? '').slice(0, 80)}${part}: ` + (was === undefined ? 'not there' : x.filter((l, i) => l !== y[i]).slice(0, 3).map((l) => { const p = l.slice(0, l.indexOf(':')); return `${l} (before ${y.find((o) => o.startsWith(p + ':'))?.slice(p.length + 1)})`; }).join('; ')));
    }
    return { sheets: swapped, same, moving, wrong: wrong.length, first: wrong.slice(0, 6) };
})()"""


def sheets_before():
    """The stylesheets of BEFORE, written where a server serves them (css/.before-*.css, git-ignored): their names, and the names
    of the sheets the server puts together itself (App\\Support\\Site\\HomeCss)."""
    show = lambda path: subprocess.run(["git", "-C", str(WEB), "show", f"{BEFORE}:{path}"], capture_output=True, text=True, check=True).stdout  # noqa: E731
    names = [Path(p).stem for p in subprocess.run(["git", "-C", str(WEB), "ls-tree", "--name-only", BEFORE, "css/"], capture_output=True, text=True, check=True).stdout.split() if p.endswith(".css")]
    text = {name: show(f"web/css/{name}.css") for name in names}
    home = {name: re.findall(r"/css/([\w-]+)\.css", files) for name, files in re.findall(r"'([a-z-]+)' => \[([^\]]*)\]", show("server/app/Support/Site/HomeCss.php"))}
    text |= {f"sheet-{name}": "\n".join(text[f] for f in files) for name, files in home.items()}
    for name, css in text.items():
        (WEB / "css" / f".before-{name}.css").write_text(css, encoding="utf-8")
    return names, sorted(home)


def wanted(mode, size, path):
    pages = [o for o in ONLY if o.startswith("/")]
    return (not pages or path in pages) and all(o in (mode, size) for o in ONLY if not o.startswith("/"))


def main():
    if not BEFORE:
        print("skip one_look_exact (needs ONE_LOOK_BEFORE, a commit to compare with)")
        return
    base, part = sys.argv[1].rstrip("/"), (sys.argv[2:] or ["app"])[0]
    if part == "site":
        from site_css_exact import EXTRA
        from site_integration import PAGES
        pages = [(p, None) for p in dict.fromkeys(PAGES + EXTRA)]
    else:
        pages = APP
    names, home = sheets_before()
    compare = COMPARE % (names, home)
    failed, views, same, moving, sheets, sizes = [], 0, 0, 0, set(), []
    try:
        for colour, mode in (("warm", "light"), ("graphite", "dark")):
            for size, width in (("phone", 390), ("desktop", 1440)):
                todo = [p for p in pages if wanted(mode, size, p[0].split("?")[0])]

                def each():
                    found = []
                    f = Flow(base, size, "one-look-exact")
                    try:
                        f.scheme(mode)
                        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900, "deviceScaleFactor": 1, "mobile": width < 768})
                        for path, who in todo:
                            f.go(path + (f"{'&' if '?' in path else '?'}api=mock&scenario=&as={who}" if who else ""), "document.querySelector('main, #app h1, #app h2, body > *')")
                            time.sleep(1.5)
                            f.run(f"window.stackapellaTheme?.choose({{ colour: '{colour}', mode: '{mode}' }})")
                            time.sleep(0.5)
                            f.run(READ + SWAP)
                            found.append((path, who, f.js(compare)))
                    finally:
                        f.chrome.close()
                    return found

                for path, who, r in once_more_if_chrome_dies(f"{mode} {size}", each) if todo else []:
                    views, same, moving = views + 1, same + r["same"], moving + r["moving"]
                    sheets.update(r["sheets"])
                    sizes.append((r["same"], f"{path} {who or ''}".strip()))
                    if not r["sheets"]:
                        failed.append(f"{mode} {size} {path} {who or ''}: no stylesheet of ours on it")
                    if r["wrong"]:
                        failed.append(f"{mode} {size} {path} {who or ''}: {r['wrong']} differ, " + " | ".join(r["first"]))
                print(f"{mode} {size}: {len(todo)} pages read, {len(failed)} wrong so far", flush=True)
    finally:
        for old in (WEB / "css").glob(".before-*.css"):
            old.unlink()
    if failed:
        print("\n".join(failed[:60]))
        raise SystemExit(f"FAIL one_look_exact: {len(failed)} of {views} page views look different from {BEFORE}")
    print(f"ok   one_look_exact ({part}): {views} page views, {same} styles the same as at {BEFORE}, none different; {moving} left out, as they move on their own (sheets: {', '.join(sorted(sheets))}; the barest pages: {', '.join(f'{p} {n}' for n, p in sorted(sizes)[:8])})")


if __name__ == "__main__":
    main()
