// A name means one thing in a component, its mixins' names included. Sing's list of parts and RecordSetup's third-part
// notice were both `partSheet` (2026-12-21): the empty notice won, and Your part opened with no parts to pick, silently.
import { SingView } from '/js/views/sing.js';
import { StudioView } from '/js/views/studio.js';
import { assert, test } from './harness.js';

/** The names a component (or a mixin) declares of its own, by kind; data that needs a live component is left out. */
function names(options) {
    let data = {};
    try {
        data = options.data?.call({}) ?? {};
    } catch {
        data = {};
    }
    const props = Array.isArray(options.props) ? options.props : Object.keys(options.props ?? {});
    return { data: Object.keys(data), props, computed: Object.keys(options.computed ?? {}), methods: Object.keys(options.methods ?? {}) };
}

/** The names a component gives two kinds of thing, itself or by its mixins (a method over a mixin's method is meant). */
function clashes(component) {
    const kinds = new Map();
    for (const options of [...(component.mixins ?? []), component]) {
        for (const [kind, list] of Object.entries(names(options))) {
            for (const name of list) kinds.set(name, (kinds.get(name) ?? new Set()).add(kind));
        }
    }
    return [...kinds].filter(([, set]) => set.size > 1).map(([name, set]) => `${name} (${[...set].join(', ')})`);
}

test('view names: a clash with a mixin\'s name is found', () => {
    const mixin = { data: () => ({ sheet: null }), methods: { go() {} } };
    assert(clashes({ mixins: [mixin], computed: { sheet: () => [] } }).join() === 'sheet (data, computed)', 'data over a computed');
    assert(clashes({ mixins: [mixin], computed: { rows: () => [] }, methods: { go() {} } }).length === 0, 'a method over a method is meant');
});

test('view names: in Sing, the studio and everything in them, no name means two things', () => {
    const seen = new Set();
    const found = [];
    const visit = (name, component) => {
        if (!component || typeof component !== 'object' || seen.has(component)) return;
        seen.add(component);
        for (const clash of clashes(component)) found.push(`${name}: ${clash}`);
        for (const [child, options] of Object.entries(component.components ?? {})) visit(child, options);
    };
    visit('SingView', SingView);
    visit('StudioView', StudioView);
    assert(seen.size > 40, `looked at ${seen.size} components`);
    assert(names(SingView.mixins[0]).data.includes('partSheet'), 'the mixin\'s data is read');
    assert(found.length === 0, found.join('; '));
});
