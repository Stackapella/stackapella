// The deployed image serves our scripts without their comments (server/app/Support/Http/CommentFree.php). Whether each one it
// takes out really is a comment is asked here of the browser's own parser, which shares nothing with the code that chose it.
import { assert, test } from './harness.js';

/** Whether the browser reads this text as a module, without running it: its last import can't be found, so it never starts. */
async function reads(text) {
    const url = URL.createObjectURL(new Blob([text, "\nimport 'no-such-module-on-purpose';\n"], { type: 'text/javascript' }));
    try {
        await import(url);
    } catch (error) {
        if (error instanceof SyntaxError) return false;
        if (error instanceof TypeError) return true;
        throw error;
    } finally {
        URL.revokeObjectURL(url);
    }
    throw new Error('a module that must never start did');
}

// In a comment's place this is another comment. Anywhere else it breaks the script: in a string or a regular expression its
// line ends, in a template its backtick ends the text, and @ is nothing JavaScript can start a token with.
const PROBE = '/*`@\n*/';

/** What's wrong with taking these pieces ([first byte, the byte after it]) out of a script as comments, or null. */
async function wrongWith(bytes, gone) {
    const text = (from, to) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes.subarray(from, to));
    const probed = [];
    const blank = [];
    let from = 0;
    for (const [at, end] of gone) {
        const piece = text(at, end);
        const line = text(end, end + 1);
        const whole = piece.startsWith('//') ? !/[\n\r\u2028\u2029]/.test(piece) && (line === '\n' || line === '') : piece.startsWith('/*') && piece.indexOf('*/', 2) === piece.length - 2;
        if (at < from || !whole) return { why: `not one whole comment: ${piece.slice(0, 60)}` };
        const code = text(from, at);
        probed.push(code, PROBE);
        // As it should be served: spaces, and none at a line's end that the comment ended.
        blank.push(code, piece.replace(/[^\n]/g, '\u0001') + (line === '\n' || line === '' ? '\u0002' : ''));
        from = end;
    }
    const rest = text(from, bytes.length);
    if (!(await reads(probed.join('') + rest))) return { why: 'the browser says one of them is not a comment' };
    const served = (blank.join('') + rest).replace(/[ \t\u0001]*\u0002/g, '').replace(/[ \t\u0001]*\u0001(?=\n)/g, '').replace(/\u0001/g, ' ');
    return { why: null, served };
}

const bytesOf = (text) => new TextEncoder().encode(text);

test('comment-free: the check itself catches a piece that is no comment', async () => {
    const said = async (code, piece) => (await wrongWith(bytesOf(code), [[code.indexOf(piece), code.indexOf(piece) + piece.length]])).why;
    assert((await said('const a = 1; // one\nexport default a;', '// one')) === null, 'a comment is one');
    assert((await said('const a = /* one */ 1;', '/* one */')) === null, 'one inside a line is one');
    assert((await said('const a = `x${1 /* one */}`;', '/* one */')) === null, 'one in a template\'s ${} is one');
    const no = {
        "const a = 'http://x.y';\n": "//x.y';",
        'const a = "a /* b */ c";': '/* b */',
        'const a = `a // b\n`;': '// b',
        'const a = [f(`a /* b */ c`)];': '/* b */',
        'const a = /[/*]b*/;\n': '/*]b*/',
        'const a = /[//]/.test(b);\n': '//]/.test(b);',
        'const a = 1; // one\nconst b = 2;': '// one\nconst b = 2;',
        'const a = 1; /* a */ const b = 2; /* c */': '/* a */ const b = 2; /* c */',
    };
    for (const [code, piece] of Object.entries(no)) {
        assert((await said(code, piece)) !== null, `taken for a comment: ${piece} in ${code}`);
    }
});

test('comment-free: every script the image serves differs from ours by its comments alone', async () => {
    const wrong = [];
    let scripts = 0;
    let comments = 0;
    for (let part = 0; part < 16; part++) {
        const list = await (await fetch(`/tests/comment-free.json?part=${part}`)).json();
        await Promise.all(list.map(async ({ name, doubt, gone, served }) => {
            scripts++;
            comments += gone.length;
            // A script left as it is still works; it only weighs more, so somebody should know.
            if (doubt) return wrong.push(`${name} would be served with its comments: ${doubt}`);
            const bytes = new Uint8Array(await (await fetch(name, { cache: 'no-store' })).arrayBuffer());
            const found = await wrongWith(bytes, gone);
            if (found.why) return wrong.push(`${name}: ${found.why}`);
            const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytesOf(found.served)));
            if ([...hash].map((b) => b.toString(16).padStart(2, '0')).join('') !== served) wrong.push(`${name}: something else changed too`);
        }));
    }
    assert(wrong.length === 0, wrong.join('\n'));
    assert(scripts > 800 && comments > 10000, `too few read: ${scripts} scripts, ${comments} comments`);
});
