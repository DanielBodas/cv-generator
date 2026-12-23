/**
 * Education overflow: compacta desde abajo en filas ultra-compactas
 * de una línea, liberando espacio para los items importantes.
 */

function init(data, cfg, el) {
    const tagContainers = el.querySelectorAll('.edu-tags-container');
    tagContainers.forEach(container => {
        const tagsString = container.getAttribute('data-tags');
        if (!tagsString || tagsString.trim() === '') return;

        container.innerHTML = '';
        const tags = tagsString.split(',').map(t => t.trim()).filter(Boolean);
        tags.forEach(tag => {
            const pill = document.createElement('li');
            pill.className = 'edu-tag-pill';
            pill.innerText = tag;
            container.appendChild(pill);
        });
    });


}

function onOverflow(el, cfg) {
    const items = Array.from(el.querySelectorAll('.edu-item'));

    const isOver = () => !el.__measuring && window.cvSectionContentHeight(el) > el.clientHeight + 1;

    const hasRoom = () => !el.__measuring && window.cvSectionContentHeight(el) < el.clientHeight - 3;

    let gap = 22;
    let degreeFz = 12.4;
    let schoolFz = 10.6;
    let yearFz = 8.6;
    let itemPadLeft = 10;
    let miniGap = 4;

    const update = () => {
        el.style.setProperty('--edu-gap', `${gap}px`);
        el.style.setProperty('--edu-degree-fz', `${degreeFz}px`);
        el.style.setProperty('--edu-school-fz', `${schoolFz}px`);
        el.style.setProperty('--edu-year-fz', `${yearFz}px`);
        el.style.setProperty('--edu-item-pad-left', `${itemPadLeft}px`);
        el.style.setProperty('--edu-mini-gap', `${miniGap}px`);
    };

    // Reset
    items.forEach(item => item.classList.remove('is-minimized', 'is-micro'));
    el.classList.remove('mode-compact', 'mode-tight');
    if (cfg.mode === 'compact') el.classList.add('mode-compact');
    update();

    // Compactar los márgenes antes de ocultar información de las titulaciones.
    let safety = 0;
    while (isOver() && safety < 35) {
        if (gap > 12) gap -= 0.5;
        if (degreeFz > 11.2) degreeFz -= 0.08;
        if (schoolFz > 9.6) schoolFz -= 0.07;
        if (yearFz > 8.0) yearFz -= 0.05;
        if (itemPadLeft > 8) itemPadLeft -= 0.2;
        update(); safety++;
    }
    for (let i = items.length - 1; i > 0 && isOver(); i--) items[i].classList.add('is-minimized');
    if (isOver()) el.classList.add('mode-compact');

    // PASO 4: Último recurso — colapsar el primero
    if (isOver() && items.length > 0) {
        items[0].classList.add('is-minimized');
    }

    // PASO 5: Si sobra, abrir aire
    safety = 0;
    while (hasRoom() && gap < 26 && safety < 35) {
        gap      += 0.4;
        degreeFz += 0.04;
        schoolFz += 0.04;
        yearFz   += 0.02;
        update();

        if (isOver()) {
            gap      -= 0.4;
            degreeFz -= 0.04;
            schoolFz -= 0.04;
            yearFz   -= 0.02;
            update();
            break;
        }
        safety++;
    }
}

export { init, onOverflow };