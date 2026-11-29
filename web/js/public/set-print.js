// The handout's Print button (/set/<code>/print; site/set-print.blade.php): the browser's print, the page's own print
// styles making it plain black on white, A4 or Letter.
document.querySelector('[data-set-print-now]')?.addEventListener('click', () => window.print());
