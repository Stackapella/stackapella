// Copy buttons on the site (Press's "In a sentence" and "In a paragraph"; Hillel's 2026-12 redesign): a button with
// `data-copy="<id>"` puts that element's words on the clipboard and says `data-copied` until it loses focus (no timers).
// Where the clipboard can't be written, the words are selected instead, ready to copy by hand.

for (const button of document.querySelectorAll('[data-copy]')) {
    const words = button.textContent;
    button.addEventListener('click', async () => {
        const source = document.getElementById(button.dataset.copy);
        if (!source) return;
        try {
            await navigator.clipboard.writeText(source.textContent.trim());
            button.textContent = button.dataset.copied ?? words;
        } catch (error) {
            console.warn('Not copied; the words are selected instead', error);
            const range = document.createRange();
            range.selectNodeContents(source);
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(range);
        }
    });
    button.addEventListener('blur', () => {
        button.textContent = words;
    });
}
