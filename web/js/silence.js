// How long a request may say nothing (docs/decisions.md, 2026-12-27, "no endless waits"). A phone's line can be
// "connected" and dead: a server that took the request and never answers held a screen, Play, or the cloud save for ever.
// So a request ends once it has been silent for its time: counted from when it was really sent, and again from each
// piece of its answer, the body too, so a slow answer that's still coming is never cut off. js/api.js has it for the
// API; fetchFile and sendFile below are the same for the files (a voice, a song, a take).

/**
 * ms of silence. `question`: a GET, or a file. `save`: a change the app sends again by itself, the same twice as once (api.js). `outside`: a question our server
 * itself asks others for (Event Schedule, Stripe), or an admin's long read: longer than the server ever takes, as its nginx ends a request at 60 s. The tests shorten them. */
export const QUIET = { question: 15_000, outside: 65_000, save: 60_000 };
/** A file going up is given time for its size at a slow line, 100 kbit/s, on top of `save`: 12.5 bytes a ms. */
const SLOW_LINE = 12.5;
/** What the browser may have said went up while it's still in its own buffer: at most about half a megabyte. */
const BUFFER = 512 * 1024;
/** A timer this late: the phone slept, and the answer may be waiting to be read. */
const LATE_MS = 5_000;

/** Headers the browser writes itself: fetch() passes over them in silence, XMLHttpRequest complains in the console. */
const BROWSERS_OWN = /^(content-length|host)$/i;

const notUp = () => new TypeError('the file did not go up');

/** How long an upload of `bytes` may take where the browser doesn't tell how far it is. */
export const uploadTime = (bytes) => QUIET.save + (bytes || 0) / SLOW_LINE;

/**
 * A watch over one request: `begin()` as it's sent, `heard()` at each sign of life, `over()` once it's done. Silent for
 * `ms` (Infinity: as long as it takes), `out` is true, its `signal` ends the request, and what `within` waits for fails.
 */
export function silence(ms) {
    const stop = new AbortController(); // not AbortSignal.timeout: Chrome 96 to 102 don't have it
    let timer = null;
    let slept = false;
    let done = false;
    let fail;
    const gone = new Promise((_, reject) => (fail = reject));
    gone.catch(() => {}); // whoever waits hears of it from `within`
    const watch = {
        out: false,
        signal: stop.signal,
        /** Another signal that ends it (a sign-out that can't wait, a run that was ended). */
        follow(other) {
            if (other?.aborted) stop.abort();
            else other?.addEventListener('abort', () => stop.abort(), { once: true });
            return watch;
        },
        begin(length = ms) {
            clearTimeout(timer);
            if (done || !Number.isFinite(length)) return;
            const due = Date.now() + length;
            timer = setTimeout(() => {
                if (!slept && Date.now() - due > LATE_MS) { // once: a hidden tab's timers are always late
                    slept = true;
                    watch.begin(length);
                    return;
                }
                watch.out = done = true;
                fail(Object.assign(new TypeError('no answer'), { noAnswer: true })); // a TypeError, as fetch() has for a line that fails
                stop.abort(); // after it: whoever waits hears why, not that it was ended
            }, length);
        },
        /** `ms`: the time from here on, where it's another than at first. */
        heard: (length = ms) => watch.begin(length),
        over: () => {
            done = true;
            clearTimeout(timer);
        },
        within: (promise) => Promise.race([promise, gone]), // not only the signal: a worker or a test's transport may not heed it
    };
    return watch;
}

/** A response's whole body, `heard(bytes)` at each piece of it. */
export async function bodyOf(response, heard = () => {}) {
    if (!response.body?.getReader) return new Uint8Array(await response.arrayBuffer());
    const reader = response.body.getReader();
    const pieces = [];
    let length = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        heard(value.length);
        pieces.push(value);
        length += value.length;
    }
    if (pieces.length === 1) return pieces[0];
    const whole = new Uint8Array(length);
    let at = 0;
    for (const piece of pieces) {
        whole.set(piece, at);
        at += piece.length;
    }
    return whole;
}

/** fetch() for a file: resolves with its response once the whole of it is here, and fails when it goes silent. `heard`, `signal`: for a run (js/one-run.js). */
export async function fetchFile(url, init = {}, { heard = null, signal = null } = {}) {
    const quiet = silence(QUIET.question).follow(signal).follow(init.signal);
    const alive = () => (quiet.heard(), heard?.());
    quiet.begin();
    try {
        const response = await quiet.within(fetch(url, { ...init, signal: quiet.signal }));
        alive();
        const body = await quiet.within(bodyOf(response, alive));
        return new Response([204, 205, 304].includes(response.status) ? null : body, { status: response.status, statusText: response.statusText, headers: response.headers });
    } finally {
        quiet.over();
    }
}

/**
 * Sends a file to its presigned address: resolves with `{ ok, status }`. By XMLHttpRequest, the one way a browser tells
 * how far an upload is: while it moves it's never ended, however slow. Until it has told, the file's size decides.
 */
export async function sendFile(url, { method = 'PUT', headers = {}, body, credentials = 'omit' }, { heard = null, signal = null } = {}) {
    const bytes = body?.size ?? body?.byteLength ?? 0;
    const quiet = silence(uploadTime(bytes)).follow(signal);
    const request = new XMLHttpRequest();
    const answered = new Promise((resolve, reject) => {
        request.open(method, url);
        request.withCredentials = credentials === 'include';
        for (const [name, value] of Object.entries(headers)) if (!BROWSERS_OWN.test(name)) request.setRequestHeader(name, value);
        request.upload.onprogress = ({ loaded }) => {
            if (!loaded) return;
            quiet.heard(QUIET.save + Math.min(bytes, BUFFER) / SLOW_LINE);
            heard?.();
        };
        request.onload = () => resolve({ ok: request.status >= 200 && request.status < 300, status: request.status });
        request.onerror = request.onabort = () => reject(notUp());
    });
    answered.catch(() => {}); // told below, or already given up on
    quiet.signal.addEventListener('abort', () => request.abort());
    try {
        if (quiet.signal.aborted) throw notUp();
        quiet.begin();
        request.send(body);
        return await quiet.within(answered);
    } finally {
        quiet.over();
    }
}
