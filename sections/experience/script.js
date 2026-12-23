/**
 * Experience overflow: prioriza aire entre puestos importantes
 * y colapsa los secundarios en filas ultra-compactas de una línea.
 */

function init(data, cfg, el) {
    const journeyContainer = el.querySelector('#journey-timeline');
    if (journeyContainer) {
        if (cfg.showJourney !== false && data.experience) {
            renderJourneyTimeline(data.experience, journeyContainer);
            journeyContainer.style.display = 'flex';
        } else {
            journeyContainer.style.display = 'none';
        }
    }

    const tagContainers = el.querySelectorAll('.exp-tags-container');
    tagContainers.forEach((container) => {
        const tagsString = container.getAttribute('data-tags');
        if (!tagsString || tagsString.trim() === '') {
            container.style.display = 'none';
            return;
        }
        container.innerHTML = '';
        const tags = tagsString.split(',').map(t => t.trim()).filter(Boolean);
        tags.forEach(tag => {
            const pill = document.createElement('li');
            pill.className = 'exp-tag-pill';
            pill.innerText = tag;
            container.appendChild(pill);
        });
    });


}

function renderJourneyTimeline(items, container) {
    container.innerHTML = '';
    const timelineData = items.map(item => {
        const parts = item.dates.split('–').map(s => s.trim());
        const start = parseInt(parts[0]);
        let end = parts[1] === 'Present' ? new Date().getFullYear() : parseInt(parts[1]);
        if (isNaN(end)) end = start;
        return { start, end, role: item.role.split(/[–|]/)[0].trim() };
    });

    const minYear = Math.min(...timelineData.map(y => y.start));
    const maxYear = Math.max(...timelineData.map(y => y.end));
    const range = maxYear - minYear || 1;

    timelineData.sort((a, b) => a.start - b.start).forEach((y, index) => {
        const pct = ((y.start - minYear) / range) * 100;
        const point = document.createElement('div');
        point.className = `journey-point ${index === timelineData.length - 1 ? ' active' : ''}`;
        point.style.left = `${pct}%`;

        const yearLabel = document.createElement('span');
        yearLabel.className = 'journey-year';
        yearLabel.innerText = y.start;

        const roleLabel = document.createElement('span');
        roleLabel.className = 'journey-role';
        roleLabel.innerText = y.role.length > 15 ? y.role.substring(0, 13) + '..' : y.role;

        point.appendChild(yearLabel);
        point.appendChild(roleLabel);
        container.appendChild(point);
    });
}

function onOverflow(el, cfg) {
    const items = Array.from(el.querySelectorAll('.exp-item'));

    const isOver = () => !el.__measuring && window.cvSectionContentHeight(el) > el.clientHeight + 1;

    const hasRoom = () => !el.__measuring && window.cvSectionContentHeight(el) < el.clientHeight - 3;

    // Reset completo
    items.forEach(item => item.classList.remove('is-minimized', 'is-micro'));
    el.classList.remove('mode-compact', 'mode-tight');
    if (cfg.mode === 'compact') el.classList.add('mode-compact');

    let gap = 24;
    let roleFz = 12.2;
    let descLh = 1.56;
    let itemPad = 2;
    // Gap específico entre minimizados (mucho más ajustado)
    let miniGap = 4;

    const update = () => {
        el.style.setProperty('--exp-gap', `${gap}px`);
        el.style.setProperty('--exp-role-fz', `${roleFz}px`);
        el.style.setProperty('--exp-desc-line-height', `${descLh}`);
        el.style.setProperty('--exp-item-pad-bottom', `${itemPad}px`);
        el.style.setProperty('--exp-mini-gap', `${miniGap}px`);
    };

    update();

    // Reducir primero el aire vertical, conservando el contenido de cada puesto.
    let safety = 0;
    while (isOver() && safety < 35) {
        if (gap > 12) gap -= 0.5;
        if (roleFz > 11.2) roleFz -= 0.05;
        if (descLh > 1.34) descLh -= 0.01;
        update(); safety++;
    }
    for (let i = items.length - 1; i > 0 && isOver(); i--) items[i].classList.add('is-minimized');
    if (isOver()) el.classList.add('mode-compact');

    // PASO 4: Último recurso — colapsar también el primero
    if (isOver() && items.length > 0) {
        items[0].classList.add('is-minimized');
    }

    // PASO 5: Si sobra espacio, abrir aire en los detallados
    safety = 0;
    while (hasRoom() && gap < 28 && safety < 40) {
        gap += 0.4;
        roleFz += 0.03;
        descLh += 0.005;
        update();
        if (isOver()) {
            gap -= 0.4;
            roleFz -= 0.03;
            descLh -= 0.005;
            update();
            break;
        }
        safety++;
    }
}

export { init, onOverflow };