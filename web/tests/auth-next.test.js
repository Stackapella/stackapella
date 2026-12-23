// Where sign-up goes after the email's link (js/auth-next.js): a path in this app only, the tab's own next first, else
// the one the server kept with the link (the email opened in a new tab), and never another site.
import { afterVerify, codeDigits, intendedField, safeNext } from '/js/auth-next.js';
import { assert, test } from './harness.js';

const HOSTILE = ['//evil.example/learn', 'https://evil.example', 'http:/evil.example', 'javascript:alert(1)', '/\\evil.example', '\\\\evil.example',
    '/learn/1-match\n', '/learn/<x>', '/api/account', '/api', '/auth/google', '/auth?x=1', '/dev/login', 'learn/1-match', '', null, undefined, 42, { path: '/' }, `/${'a'.repeat(2000)}`];

test('safeNext: an app path passes as it is; anything else is Home', () => {
    for (const path of ['/', '/learn/1-match', '/learn/1-match?ref=welcome', '/t/silent-night/choir', '/songs?for=choir&x=%20', '/apis', '/authors', '/developer']) {
        assert(safeNext(path) === path, `kept: ${path}`);
    }
    for (const value of HOSTILE) assert(safeNext(value) === '/', `refused: ${String(value).slice(0, 40)}`);
});

test('intendedField: a sign-up sends its next unless it is only Home, and never anything but an app path', () => {
    assert(JSON.stringify(intendedField('/learn/1-match')) === '{"intended":"/learn/1-match"}', 'the wall\'s lesson');
    assert(JSON.stringify(intendedField('/')) === '{}', 'Home: left out');
    for (const value of HOSTILE) assert(JSON.stringify(intendedField(value)) === '{}', `left out: ${String(value).slice(0, 40)}`);
});

test('afterVerify: the tab\'s own next first, else the path kept with the link, checked again', () => {
    assert(afterVerify('/learn/1-match', '/learn/2-hold') === '/learn/1-match', 'the sign-up\'s own tab keeps its next');
    assert(afterVerify('/', '/learn/1-match') === '/learn/1-match', 'a new tab: the kept path');
    assert(afterVerify(null, '/learn/1-match') === '/learn/1-match', 'no next at all: the kept path');
    assert(afterVerify('/', undefined) === '/', 'an older server, nothing kept: Home as before');
    assert(afterVerify('/', '/') === '/', 'nothing given at sign-up: Home');
    for (const value of HOSTILE) assert(afterVerify('/', value) === '/', `a kept value that isn't an app path goes Home: ${String(value).slice(0, 40)}`);
    assert(afterVerify('//evil.example', '/learn/1-match') === '/learn/1-match', 'a bad tab next never wins');
});

test('codeDigits: the six digits of what was typed or pasted, and nothing else', () => {
    for (const [text, digits] of [['123456', '123456'], ['123 456', '123456'], [' 123-456\n', '123456'], ['012345 is your Stackapella code', '012345'], ['12a3', '123'], ['12345678', '123456'], ['', ''], [null, ''], [undefined, '']]) {
        assert(codeDigits(text) === digits, `${text}: ${codeDigits(text)}`);
    }
});
