/**
 * Iniciatives overflow: colapsa de abajo hacia arriba (igual que experience).
 * Las cards normales muestran role + org completos con word-wrap.
 * Las minimizadas muestran solo el role en altura mínima.
 */

function init(data, cfg, el) {

}

function onOverflow(el, cfg) {
    const items = Array.from(el.querySelectorAll('.iniciatives-card'));

    const isOver = () => !el.__measuring && window.cvSectionContentHeight(el) > el.clientHeight + 1;

    const hasRoom = () => !el.__measuring && window.cvSectionContentHeight(el) < el.clientHeight - 3;

    // Reset
    items.forEach(item => item.classList.remove('is-minimized'));
    el.classList.remove('mode-ultra-compact-init');

    let roleFz   = 9.8;
    let orgFz    = 8.3;
    let padH     = 10;
    let padV     = 8;
    let gap      = 9;
    let iconSize = 24;

    const update = () => {
        el.style.setProperty('--init-role-fz',   `${roleFz}px`);
        el.style.setProperty('--init-org-fz',    `${orgFz}px`);
        el.style.setProperty('--init-padding',   `${padV}px ${padH}px`);
        el.style.setProperty('--init-gap',       `${gap}px`);
        el.style.setProperty('--init-icon-size', `${iconSize}px`);
    };

    update();

    // Priorizar las tarjetas completas; reducir el padding antes de minimizarlas.
    let safety = 0;
    while (isOver() && safety < 40) {
        if (roleFz > 9.1) { roleFz -= 0.07; orgFz -= 0.045; }
        if (padH > 6) padH -= 0.25;
        if (padV > 4) padV -= 0.25;
        if (gap > 5) gap -= 0.25;
        if (iconSize > 18) iconSize -= 0.5;
        update(); safety++;
    }
    for (let i = items.length - 1; i > 0 && isOver(); i--) items[i].classList.add('is-minimized');

    // PASO 3: Último recurso — colapsar el primero también
    if (isOver()) {
        el.classList.add('mode-ultra-compact-init');
        items[0].classList.add('is-minimized');
    }

    // PASO 4: Expansión si sobra espacio
    safety = 0;
    while (hasRoom() && gap < 14 && safety < 60) {
        gap  += 0.5;
        padV += 0.12;
        if (roleFz < 10.5) roleFz += 0.04;
        update();
        if (isOver()) {
            gap  -= 0.5;
            padV -= 0.12;
            roleFz -= 0.04;
            update();
            break;
        }
        safety++;
    }
}

export { init, onOverflow };