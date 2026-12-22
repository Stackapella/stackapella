// The machine-readable marking for a file holding an AI-made voice (EU AI Act Article 50): the one wording, from
// auth.config's `aiMark` ({ text, generator, digitalSourceType }), so the app never words it itself. Null until the
// settings say it (the server marks what it serves either way).

import { account } from './stores/account.js';

const XMP_BOX = [0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8, 0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac]; // where an MP4 keeps its XMP
const xml = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The marking as a box to go at the end of an MP4 made here: XMP, with the text, the generator and IPTC's digital source type. */
export function mp4Mark(mark) {
    const rdf = `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmp:CreatorTool="${xml(mark.generator)}"${mark.digitalSourceType ? ` Iptc4xmpExt:DigitalSourceType="${xml(mark.digitalSourceType)}"` : ''}><dc:description><rdf:Alt><rdf:li xml:lang="x-default">${xml(mark.text)}</rdf:li></rdf:Alt></dc:description></rdf:Description>`;
    const body = new TextEncoder().encode(`<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">${rdf}</rdf:RDF></x:xmpmeta><?xpacket end="r"?>`);
    const box = new Uint8Array(24 + body.length);
    new DataView(box.buffer).setUint32(0, box.length);
    box.set([0x75, 0x75, 0x69, 0x64, ...XMP_BOX], 4); // 'uuid'
    box.set(body, 24);
    return box;
}

/** The marking to write into an export that holds an AI voice, or null. */
export function aiMark() {
    const mark = account.config?.aiMark;
    return mark?.text ? { text: mark.text, generator: mark.generator ?? 'Stackapella', digitalSourceType: mark.digitalSourceType ?? null } : null;
}
