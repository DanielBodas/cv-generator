/**
 * Languages: nombre + badge código + barra. Colapsa de abajo hacia arriba.
 */

function init(data, cfg, el) {
    el.querySelectorAll('.skill-fill').forEach(bar => {
        const pct = bar.getAttribute('data-pct');
        if (pct) bar.style.width = `${pct}%`;
    });

}

function onOverflow(el, cfg) {
    const items = Array.from(el.querySelectorAll('.lang-item'));

    const isOver = () => !el.__measuring && window.cvSectionContentHeight(el) > el.clientHeight + 1;
    const hasRoom = () => !el.__measuring && window.cvSectionContentHeight(el) < el.clientHeight - 3;

    items.forEach(item => item.classList.remove('is-minimized'));
    el.classList.remove('mode-compact');

    let gap = 10, nameFz = 10;
    const update = () => {
        el.style.setProperty('--lang-gap', `${gap}px`);
        el.style.setProperty('--lang-name-fz', `${nameFz}px`);
    };
    update();

    for (let i = items.length - 1; i > 0; i--) {
        if (!isOver()) break;
        items[i].classList.add('is-minimized');
    }

    let safety = 0;
    while (isOver() && safety < 30) {
        if (gap > 6)      gap    -= 0.5;
        if (nameFz > 9.0) nameFz -= 0.08;
        update(); safety++;
    }

    if (isOver()) {
        el.classList.add('mode-compact');
        items[0].classList.add('is-minimized');
    }

    safety = 0;
    while (hasRoom() && gap < 16 && safety < 40) {
        gap += 0.5; update();
        if (isOver()) { gap -= 0.5; update(); break; }
        safety++;
    }
}

export { init, onOverflow };