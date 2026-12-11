// Tabs on the site (Who it's for's audiences; Hillel's 2026-12 redesign): a row of links to the panels below
// (`[data-tabs]` holding `a[href="#<panel id>"]`), which becomes a tab list showing one panel at a time. Without this
// script every panel shows and each link jumps to its own. An address with a panel's #id opens that panel. Arrow keys,
// Home and End move between tabs, as a tab list's should.

for (const list of document.querySelectorAll('[data-tabs]')) {
    const tabs = [...list.querySelectorAll('a[href^="#"]')];
    const panels = tabs.map((tab) => document.getElementById(tab.hash.slice(1)));
    if (!tabs.length || panels.some((panel) => !panel)) continue;

    list.setAttribute('role', 'tablist');
    tabs.forEach((tab, i) => {
        tab.setAttribute('role', 'tab');
        tab.id ||= `${panels[i].id}-tab`;
        tab.setAttribute('aria-controls', panels[i].id);
        panels[i].setAttribute('role', 'tabpanel');
        panels[i].setAttribute('aria-labelledby', tab.id);
    });

    const show = (index, focus = false) => {
        tabs.forEach((tab, i) => {
            const on = i === index;
            tab.setAttribute('aria-selected', on ? 'true' : 'false');
            tab.tabIndex = on ? 0 : -1;
            panels[i].hidden = !on;
        });
        if (focus) tabs[index].focus();
    };

    tabs.forEach((tab, i) => {
        tab.addEventListener('click', (event) => {
            event.preventDefault();
            show(i);
            history.replaceState(null, '', tab.hash);
        });
        tab.addEventListener('keydown', (event) => {
            const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
            if (to === undefined) return;
            event.preventDefault();
            show((to + tabs.length) % tabs.length, true);
        });
    });

    const asked = panels.findIndex((panel) => `#${panel.id}` === location.hash);
    show(asked >= 0 ? asked : 0);
}
