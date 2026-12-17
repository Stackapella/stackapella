"""American spelling in every word a person reads (Hillel, 2026-12-17: "change to american spelling everywhere"):
color, center, theater, meter, program, catalog, practice (the verb too), license, gray, canceled, labeled, enroll,
analyze, -ize and -ization, and the American note names (quarter note, not crotchet). docs/conventions.md has the rule.

The same file runs in the app (web/tool/test.sh) and the content repo (CI): it finds which by what's there, reads the
shown words of each file (word values, not keys; text, not code), and fails on a British spelling. Kept as written:
quotations (in quotes, or a story's verse blocks and > lines), titles in *italics*, web addresses, identifiers (a value
that is one slug or id), and the ALLOW list of proper names and titles (a venue, a book, a hymn's own title). With
--fix it writes the American spelling in place. Python standard library only.
"""
import os
import re
import sys
from pathlib import Path


STEMS_ISE = """harmon organ recogn memor personal real apolog summar normal synthes custom priorit minim maxim optim emphas
categor visual final util special critic author popular capital standard stabil monet anonym sanit penal familiar
symbol character modern mobil initial local central neutral equal global ideal energ dramat public social sympath
theor agon fantas jeopard patron satir scrutin tantal verbal victim western colon rational polar natur
legal immortal formal fertil extern econom crystall commercial canon apolog accessor solm vocal-NO
improv-NO advert-NO exerc-NO compr-NO surpr-NO enterpr-NO superv-NO telev-NO dev-NO rev-NO prec-NO conc-NO
famil-NO glamor-NO human individual american digit person-NO prior-NO subsid synchron euphem hypothes metabol
mesmer pasteur plagiar polar homogen general special-NO desensit sensit trivial vandal vapor-NO
""".split()
STEMS = [s for s in STEMS_ISE if not s.endswith('-NO')]

BASE = {
    # -our
    **{w: w.replace('our', 'or') for w in """colour colours coloured colouring colourful colourless colourway colourways
    favour favours favoured favouring favourite favourites favourable favourably honour honours honoured honouring
    honourable neighbour neighbours neighbouring neighbourhood neighbourhoods harbour harbours behaviour behaviours
    behavioural flavour flavours flavoured humour humours humoured labour labours laboured rumour rumours vapour
    savour savours savoured savoury endeavour endeavours endeavoured armour clamour glamour-NO odour odours parlour
    splendour vigour valour""".split() if not w.endswith('-NO')},
    # -re
    'centre': 'center', 'centres': 'centers', 'centred': 'centered', 'centring': 'centering', 'centrepiece': 'centerpiece',
    'theatre': 'theater', 'theatres': 'theaters', 'theatregoers': 'theatergoers',
    'metre': 'meter', 'metres': 'meters', 'kilometre': 'kilometer', 'kilometres': 'kilometers',
    'centimetre': 'centimeter', 'centimetres': 'centimeters', 'millimetre': 'millimeter', 'millimetres': 'millimeters', 'fibre': 'fiber', 'fibres': 'fibers', 'litre': 'liter', 'litres': 'liters',
    'calibre': 'caliber', 'sombre': 'somber', 'spectre': 'specter', 'lustre': 'luster', 'meagre': 'meager',
    # assorted
    'programme': 'program', 'programmes': 'programs', 'catalogue': 'catalog', 'catalogues': 'catalogs',
    'catalogued': 'cataloged', 'cataloguer': 'cataloger', 'cataloguers': 'catalogers', 'cataloguing': 'cataloging',
    'practise': 'practice', 'practises': 'practices', 'practised': 'practiced', 'practising': 'practicing',
    'licence': 'license', 'licences': 'licenses', 'licenced': 'licensed', 'licencing': 'licensing',
    'defence': 'defense', 'offence': 'offense', 'offences': 'offenses', 'pretence': 'pretense',
    'grey': 'gray', 'greys': 'grays', 'greyed': 'grayed', 'greyish': 'grayish', 'greying': 'graying',
    'enrol': 'enroll', 'enrols': 'enrolls', 'enrolment': 'enrollment', 'enrolments': 'enrollments',
    'fulfil': 'fulfill', 'fulfils': 'fulfills', 'fulfilment': 'fulfillment', 'instalment': 'installment',
    'instalments': 'installments', 'skilful': 'skillful', 'skilfully': 'skillfully', 'wilful': 'willful',
    'judgement': 'judgment', 'judgements': 'judgments', 'acknowledgement': 'acknowledgment',
    'ageing': 'aging', 'sceptical': 'skeptical', 'sceptic': 'skeptic', 'jewellery': 'jewelry', 'artefact': 'artifact',
    'artefacts': 'artifacts', 'learnt': 'learned', 'spelt': 'spelled', 'manoeuvre': 'maneuver', 'tyre': 'tire',
    'aluminium': 'aluminum', 'aeroplane': 'airplane', 'cheque': 'check', 'mould': 'mold', 'plough': 'plow',
    'orientated': 'oriented', 'storey': 'story', 'storeys': 'stories', 'cosy': 'cozy', 'pyjamas': 'pajamas',
    'analyse': 'analyze', 'analyses-NO': '', 'analysed': 'analyzed', 'analysing': 'analyzing', 'analyser': 'analyzer',
    'paralyse': 'paralyze', 'paralysed': 'paralyzed', 'catalyse': 'catalyze',
    'marvellous': 'marvelous', 'woollen': 'woolen',
    'stave': 'staff',
}
BASE = {k: v for k, v in BASE.items() if not k.endswith('-NO')}
for l in 'travel cancel label model level signal fuel counsel marshal channel tunnel funnel dial duel jewel shovel total-NO'.split():
    if l.endswith('-NO'):
        continue
    for suf in ('ed', 'ing', 'er', 'ers'):
        BASE[l + 'l' + suf] = l + suf
for s in STEMS:
    for suf in ('ise', 'ised', 'ises', 'ising', 'isation', 'isations', 'iser', 'isers'):
        BASE[s + suf] = s + suf.replace('is', 'iz', 1)
BASE['solmisation'] = 'solmization'

# Music terms: longest phrases first. "X rest" says the American rest; a dotted one stays dotted.
NOTES = {'demisemiquaver': 'thirty-second', 'semiquaver': 'sixteenth', 'quaver': 'eighth', 'crotchet': 'quarter',
         'minim': 'half', 'semibreve': 'whole', 'breve-NO': ''}
PHRASES = []
for b, a in NOTES.items():
    if b.endswith('-NO'):
        continue
    PHRASES += [(b + ' rests', a + ' rests'), (b + ' rest', a + ' rest'), (b + ' notes', a + ' notes'),
                (b + ' note', a + ' note'), (b + 's', a + ' notes'), (b, a + ' note')]


def _case(src, rep):
    if src.isupper() and len(src) > 1:
        return rep.upper()
    if src[0].isupper():
        return rep[0].upper() + rep[1:]
    return rep


# A word counts only on its own: not part of an identifier (letters, digits, _ . / or camelCase around it).
_WORD_ANY = re.compile(r'(?<![\w./$#@:{-])([A-Za-z]+(?:-[A-Za-z]+)*)(?![\w/]|\.\w)')


class _Words:
    # Each run of letters (with its hyphens) on its own, and each hyphen-joined piece of it: dictionary lookups, not one
    # huge alternation (fast on big files).
    def finditer(self, text):
        for m in _WORD_ANY.finditer(text):
            pos = m.start(1)
            for piece in m.group(1).split('-'):
                if piece.lower() in BASE:
                    yield _Hit(piece, pos)
                pos += len(piece) + 1

    def sub(self, fn, text):
        out, last = [], 0
        for h in self.finditer(text):
            out.append(text[last:h.start()]); out.append(fn(h)); last = h.end()
        out.append(text[last:])
        return ''.join(out)


class _Hit:
    def __init__(self, word, pos):
        self.word, self.pos = word, pos

    def group(self, i=0):
        return self.word

    def start(self):
        return self.pos

    def end(self):
        return self.pos + len(self.word)


_WORD = _Words()
_PHRASE = re.compile(r'(?<![\w./$#@:{])(' + '|'.join(re.escape(b) for b, _ in PHRASES) + r')(?![\w/]|\.\w)', re.I)
_PH = {b: a for b, a in PHRASES}


# Kept as written: proper names, titles and quotations (ALLOW), web addresses, and (keep_quotes) quoted words.
ALLOW = [
    # Proper names and titles
    'All Glory, Laud and Honour', 'laud-and-honour', 'Savoy Theatre', 'Fifth Avenue Theatre', 'Royal Bijou Theatre',
    'polyphony centre', 'Choralia MP3 catalogue', 'Authorised Daily Prayer Book', 'Authorised 1611',
    'Catalogue of Copyright Entries', 'Catalogue of Title Entries', 'English Catalogue of Books', 'Census-Catalogue',
    'National Defence', 'Songs of Sea Labour', 'Organised Sound', 'Music Research Centre', 'Language Centre',
    'Anglican Book Centre', 'Adelphi Theatre', 'Old Cheque-Book', 'Psalter in Metre', 'Who Plough the Sea',
    'The Centre likens', "the Centre's page", 'Stave One',
]
# A value that is one identifier (a slug, an id, a key): never a sentence.
IDENT = re.compile(r'^[a-z0-9][a-z0-9_.-]*$')
_URL = r'https?://[^\s\'"<>)\]]+|www\.[^\s\'"<>)]+'
_QUOTE = r'\u201c[^\u201d]*\u201d|\\"(?:[^"\\]|\\[^"])*\\"|"[^"\n]*"'


MD_ITALIC = False


def _protected(keep_quotes):
    parts = [_URL] + [re.escape(a) for a in sorted(ALLOW, key=len, reverse=True)]
    if MD_ITALIC:
        parts.append(r'(?<![*\w])\*(?!\s)[^*\n]+?(?<!\s)\*(?![*\w])')
    if keep_quotes:
        parts.append(_QUOTE)
    return re.compile('|'.join(parts))


def _plain(text):
    low = text.lower()
    if any(n in low for n in NOTES):
        text = _PHRASE.sub(lambda m: _case(m.group(1), _PH[m.group(1).lower()]), text)
    return _WORD.sub(lambda m: _case(m.group(1), BASE[m.group(1).lower()]), text)


def americanize(text, keep_quotes=False):
    if IDENT.match(text):
        return text
    out, last = [], 0
    for m in _protected(keep_quotes).finditer(text):
        out.append(_plain(text[last:m.start()]))
        out.append(m.group(0))
        last = m.end()
    out.append(_plain(text[last:]))
    return ''.join(out)


def british(text, keep_quotes=False):
    """The British words in text, as found, outside what's kept as written."""
    text = _protected(keep_quotes).sub(' ', text)
    return [m.group(1) for m in _PHRASE.finditer(text)] + [m.group(1) for m in _WORD.finditer(text)]


def _am(text):
    return americanize(text, keep_quotes=True)

JSTR = re.compile(r'"((?:[^"\\\n]|\\.)*)"(\s*:)?')
PSTR = re.compile(r"'((?:[^'\\\n]|\\.)*)'(\s*=>)?|\"((?:[^\"\\\n]|\\.)*)\"(\s*=>)?")


def json_values(t):
    return JSTR.sub(lambda m: m.group(0) if m.group(2) else '"' + _am(m.group(1)) + '"', t)


def json_keys(t):
    return JSTR.sub(lambda m: '"' + _am(m.group(1)) + '"' + m.group(2) if m.group(2) else m.group(0), t)


def php_values(t):
    def one(m):
        if m.group(1) is not None:
            return m.group(0) if m.group(2) else "'" + _am(m.group(1)) + "'"
        return m.group(0) if m.group(4) else '"' + _am(m.group(3)) + '"'
    return PSTR.sub(one, t)


SHOWN = re.compile(r'(\b(?:title|alt|aria-label|placeholder|content|value|label|data-tip)\s*=\s*")([^"]*)(")')
LIT = re.compile(r"(__\(\s*|trans_choice\(\s*|@lang\(\s*)('(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\")")
TAG = re.compile(r'<[^<>]*>', re.S)
CODE = re.compile(r'\{\{.*?\}\}|\{!!.*?!!\}|@\w+\s*\((?:[^()]|\([^()]*\))*\)|<\?php.*?\?>', re.S)
BLOCK = re.compile(r'(<(script|style)\b[^>]*>)(.*?)(</\2>)', re.S | re.I)


def lits(s):
    return LIT.sub(lambda m: m.group(1) + m.group(2)[0] + _am(m.group(2)[1:-1]) + m.group(2)[-1], s)


def _code_spans(s):
    """Spans of Blade code in s: comments, echoes, @php blocks and @directive(...) with balanced parentheses."""
    spans, i, n = [], 0, len(s)
    while i < n:
        if s.startswith('{{--', i):
            j = s.find('--}}', i); j = n if j < 0 else j + 4
        elif s.startswith('{{', i):
            j = s.find('}}', i); j = n if j < 0 else j + 2
        elif s.startswith('{!!', i):
            j = s.find('!!}', i); j = n if j < 0 else j + 3
        elif s.startswith('@php', i) and not s.startswith('@php(', i) and not s.startswith('@php (', i):
            j = s.find('@endphp', i); j = n if j < 0 else j + 7
        elif s[i] == '@' and i + 1 < n and s[i + 1].isalpha() and (i == 0 or not s[i - 1].isalnum()):
            j = i + 1
            while j < n and (s[j].isalnum() or s[j] == '_'):
                j += 1
            k = j
            while k < n and s[k] in ' \t':
                k += 1
            if k < n and s[k] == '(':
                depth, k2, q = 0, k, None
                while k2 < n:
                    c = s[k2]
                    if q:
                        if c == '\\':
                            k2 += 1
                        elif c == q:
                            q = None
                    elif c in '\'"':
                        q = c
                    elif c == '(':
                        depth += 1
                    elif c == ')':
                        depth -= 1
                        if depth == 0:
                            break
                    k2 += 1
                j = k2 + 1
        else:
            i += 1
            continue
        spans.append((i, j)); i = j
    return spans


def text_part(s):
    # Plain text: americanize it; Blade code only in its __() words (comments untouched).
    out, last = [], 0
    for a, b in _code_spans(s):
        out.append(_am(s[last:a]))
        code = s[a:b]
        out.append(code if code.startswith('{{--') else lits(code))
        last = b
    out.append(_am(s[last:]))
    return ''.join(out)


def tag_part(s):
    s = SHOWN.sub(lambda m: m.group(1) + text_part(m.group(2)) + m.group(3), s)
    return lits(s)


def blade(t):
    # script/style blocks: only __() words.
    pieces, last = [], 0
    for m in BLOCK.finditer(t):
        pieces.append(('h', t[last:m.start()])); pieces.append(('c', m.group(0))); last = m.end()
    pieces.append(('h', t[last:]))
    out = []
    for kind, s in pieces:
        if kind == 'c':
            out.append(lits(s)); continue
        res, last = [], 0
        for m in TAG.finditer(s):
            res.append(text_part(s[last:m.start()])); res.append(tag_part(m.group(0))); last = m.end()
        res.append(text_part(s[last:]))
        out.append(''.join(res))
    return ''.join(out)


MODES = {'all': americanize, 'json-values': json_values, 'json-keys': json_keys, 'php-values': php_values, 'blade': blade}
def py_strings(t):
    """Python: string literals that aren't dict keys or subscripts (comments and names untouched)."""
    import io, tokenize
    toks = list(tokenize.generate_tokens(io.StringIO(t).readline))
    lines = t.splitlines(keepends=True)
    offs = [0]
    for l in lines:
        offs.append(offs[-1] + len(l))
    edits = []
    sig = [k for k in toks if k.type not in (tokenize.NL, tokenize.NEWLINE, tokenize.COMMENT, tokenize.INDENT, tokenize.DEDENT)]
    for i, k in enumerate(sig):
        if k.type not in (tokenize.STRING, getattr(tokenize, 'FSTRING_MIDDLE', -1)):
            continue
        nxt = sig[i + 1] if i + 1 < len(sig) else None
        prv = sig[i - 1] if i else None
        if k.type == tokenize.STRING and ((nxt and nxt.string == ':' and prv and prv.string in '{,') or (prv and prv.string == '[' and nxt and nxt.string == ']')):
            continue
        a = offs[k.start[0] - 1] + k.start[1]
        b = offs[k.end[0] - 1] + k.end[1]
        new = _am(t[a:b]) if k.type != tokenize.STRING else _string_tok(t[a:b])
        if new != t[a:b]:
            edits.append((a, b, new))
    for a, b, new in reversed(edits):
        t = t[:a] + new + t[b:]
    return t


def _string_tok(s):
    import re as _re
    m = _re.match(r'([rRbBuUfF]*)(\'\'\'|"""|\'|")(.*)(\2)$', s, _re.S)
    if not m or 'b' in m.group(1).lower():
        return s
    return m.group(1) + m.group(2) + _am(m.group(3)) + m.group(4)


MODES['py'] = py_strings


def json_fields(t, fields=('description',)):
    """Only these string fields (one-line "field": "...") and a genre list."""
    import re as _re
    for f in fields:
        t = _re.sub(r'("' + f + r'"\s*:\s*")((?:[^"\\]|\\.)*)(")', lambda m: m.group(1) + _am(m.group(2)) + m.group(3), t)
    t = _re.sub(r'("genre"\s*:\s*\[)([^\]]*)(\])', lambda m: m.group(1) + json_values(m.group(2)) + m.group(3), t)
    return t


MODES['template'] = json_fields
MODES['media'] = lambda t: __import__('re').sub(r'("(?:alt|caption)"\s*:\s*\{[^{}]*?"en"\s*:\s*")((?:[^"\\]|\\.)*)(")', lambda m: m.group(1) + _am(m.group(2)) + m.group(3), t)


def md(t):
    """Markdown story: verse blocks (a line that is only **bold**, through the next blank line) and > lines stay."""
    out, keep, fm = [], False, 0
    for line in t.splitlines(keepends=True):
        s = line.strip()
        if s == '---' and fm < 2 and (fm == 1 or not out):
            fm += 1
            out.append(line)
            continue
        if fm == 1 and re.match(r'(title|alsoKnownAs|quote|quoteSource|searches|original|words|tune|earliestPrinting\w*|wikidata|origin)\s*:', s):
            out.append(line)
            continue
        if re.fullmatch(r'\*\*[^*]+\*\*', s):
            keep = True
        elif not s:
            keep = False
        out.append(line if keep or s.startswith('>') else _am(line))
    return ''.join(out)


MODES['md'] = md



ROOT = Path(__file__).resolve().parent.parent
if (ROOT / 'web' / 'locales').is_dir():
    pass
elif (ROOT.parent / 'web' / 'locales').is_dir() and (ROOT.parent / 'server' / 'lang').is_dir():
    ROOT = ROOT.parent


def _files(pattern, skip=()):
    return [p for p in sorted(ROOT.glob(pattern)) if not any(s in str(p.relative_to(ROOT)) for s in skip)]


if (ROOT / 'server' / 'lang' / 'en').is_dir():
    MD_ITALIC_FILES = ()
    SETS = [
        (json_values, _files('web/locales/en.json') + _files('web/locales/*/en.json') + _files('web/locales/*.source.json')
         + _files('web/locales/*/*.source.json') + _files('server/resources/whats-new/en.json')),
        (php_values, _files('server/lang/en/*.php')),
        (_am, _files('server/resources/guides/en/*.md') + _files('server/resources/legal/en/*.md')),
    ]
else:
    SETS = [
        (json_values, _files('course/**/*.json')),
        (json_fields, [p for p in _files('templates/library/*.json')]),
        (md, [p for p in _files('templates/library/stories/*.md')]),
        (MODES['media'], _files('templates/library/stories/media/*/media.json')),
    ]


def main(argv):
    global MD_ITALIC
    fix = '--fix' in argv
    problems = 0
    for transform, files in SETS:
        MD_ITALIC = transform is md
        for path in files:
            text = path.read_text(encoding='utf-8')
            new = transform(text)
            if new == text:
                continue
            if fix:
                path.write_text(new, encoding='utf-8')
                print(f'fixed {path.relative_to(ROOT)}')
                continue
            for n, (a, b) in enumerate(zip(text.splitlines(), new.splitlines()), 1):
                if a != b:
                    words = sorted({w for w in british(a, True)})
                    print(f'{path.relative_to(ROOT)}:{n}: British spelling: {", ".join(words) or "a music term"}')
                    problems += 1
    if problems:
        print(f'{problems} lines with British spelling. American spelling everywhere (docs/conventions.md); '
              'a proper name or title goes in ALLOW, a quotation in quotes. python3 -I tool/spelling_check.py --fix '
              'writes the American.')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
