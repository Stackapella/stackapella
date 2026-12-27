// A song just started in the creator (js/views/create.js) is saved, then named in the address. What's changed on it meanwhile stays: the page
// once read the draft from the device again when its address came, and put it over the one being edited.
import { createApp, h, nextTick, ref } from 'vue';
import { formatDate, formatNumber, t, timeAgo } from '/js/i18n.js';
import * as db from '/js/db.js';
import { loadDraft } from '/js/stores/templates.js';
import { navigate } from '/js/router.js';
import { paint, paintInk, paintText } from '/js/colors.js';
import { CreateView } from '/js/views/create.js';
import { assert, test } from './harness.js';

const until = async (ready, what) => {
    for (const end = performance.now() + 15000; !(await ready());) {
        assert(performance.now() < end, `waited for ${what}`);
        await new Promise((done) => setTimeout(done, 10));
    }
};

/** The creator opened at `/create` + `query`, its address then given to it as the app does; `body(view, name)`, `name()` giving it. */
async function creator(query, body) {
    const [was, state] = [location.href, history.state];
    history.replaceState(null, '', `/create${query}`);
    const box = document.body.appendChild(document.createElement('div'));
    const draftId = ref(null);
    const view = ref(null);
    const app = createApp({ render: () => h(CreateView, { ref: view, draftId: draftId.value }) });
    Object.assign(app.config.globalProperties, { t, formatNumber, formatDate, timeAgo, paint, paintInk, paintText }); // as main.js gives them
    app.mount(box);
    let id = null;
    try {
        await until(() => view.value?.draft, 'the draft');
        id = view.value.draft.id;
        await body(view.value, async () => {
            await until(() => location.pathname === `/create/${id}`, 'its address');
            draftId.value = id;
            await nextTick();
        });
    } finally {
        app.unmount();
        box.remove();
        navigate(was.replace(location.origin, ''), { replace: true });
        history.replaceState(state, '', was);
        await new Promise((done) => setTimeout(done, 50)); // the save on leaving
        if (id) await db.remove('templateDrafts', id);
    }
}

test('create: a note moved as a copy opens stays moved once the copy has its address', () => creator('?copy=amazing-grace', async (view, name) => {
    const up = (template) => ({ ...template, parts: template.parts.map((part, i) => (i ? part : { ...part, guide: { ...part.guide, notes: part.guide.notes.map((n) => ({ ...n, pitch: n.pitch + 2 })) } })) });
    const first = () => view.draft.template.parts[0].guide.notes[0].pitch;
    const before = first();
    await until(() => loadDraft(view.draft.id), 'the first save');
    view.setTemplate(up(view.draft.template));
    await name();
    await new Promise((done) => setTimeout(done, 300)); // long enough to read it again
    assert(first() === before + 2, `it went back to ${first()}, from ${before + 2}`);
    await until(async () => (await loadDraft(view.draft.id)).template.parts[0].guide.notes[0].pitch === before + 2, 'the change saved');
}));

test('create: another draft\'s address still opens that draft', () => creator('?copy=amazing-grace', async (view, name) => {
    await name();
    const other = { ...JSON.parse(JSON.stringify(view.draft)), id: crypto.randomUUID(), copiedFrom: 'another' };
    await db.put('templateDrafts', other);
    try {
        const opened = { draft: view.draft, draftId: other.id, failed: null };
        await CreateView.methods.open.call(opened);
        assert(opened.draft.id === other.id && opened.draft.copiedFrom === 'another', 'the other draft');
    } finally {
        await db.remove('templateDrafts', other.id);
    }
}));
