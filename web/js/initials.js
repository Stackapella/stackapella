// A person's letters, for a disc where they have no picture: the first of their first and last names ("Ana Ruiz" is AR).

export function initials(name) {
    const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
    const letters = (words.length > 1 ? [words[0], words.at(-1)] : words).map((w) => [...w][0]);
    return letters.join('').toLocaleUpperCase() || '?';
}
