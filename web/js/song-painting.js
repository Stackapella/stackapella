// A song's own watercolor, the one its page on the site shows, for the app's pages (views/template.js; Hillel, 2026-12-25: a song's page shows the
// song's painting, never the game's plane or rings). Which file each song has is Fly the Song's to know (js/fly-song-painting.js): sent for once,
// by the first page that asks.

let coming = null;

/** A song's painting, `{ src(size), focus, wide, credit }` (js/fly-song-painting.js), or null: it has none, or it can't be known now. */
export async function paintingOf(id) {
    const paper = window.stackapellaPaper;
    if (paper && !paper.paintingOf) {
        coming ??= new Promise((done) => {
            const script = Object.assign(document.createElement('script'), { src: '/js/fly-song-painting.js', async: true, onload: done });
            script.onerror = () => {
                coming = null; // offline now: the next page asks again
                script.remove();
                done();
            };
            document.head.append(script);
        });
        await coming;
    }
    return paper?.paintingOf?.(id) ?? null;
}

/** What an <img> shows of a painting: its wide one where it has one. A country painted for the game (`tall`: it has one for a phone too) has no 960. */
export function paintedImage(painting) {
    if (painting.tall) return { src: painting.src(480), srcset: `${painting.src(480)} 480w, ${painting.src(1440)} 1440w`, focus: painting.focus };
    if (painting.wide) return { src: painting.src('wide-960'), srcset: null, focus: painting.wide };
    return { src: painting.src(960), srcset: `${painting.src(480)} 480w, ${painting.src(960)} 960w`, focus: painting.focus };
}
