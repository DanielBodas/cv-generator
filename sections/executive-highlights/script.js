/**
 * Executive Highlights - comportamiento visual original,
 * con ajuste local de overflow en la propia seccion.
 */

function init(data, cfg, el) {

}

function onOverflow(el, cfg) {

    const isOver = () => !el.__measuring && window.cvSectionContentHeight(el) > el.clientHeight + 1;

    // Base estilo original
    let fzLabel = 9;
    let fzText = 8.5;
    let pad = 10;
    let gap = 10;

    const update = () => {
        el.style.setProperty('--card-label-fz', `${fzLabel}px`);
        el.style.setProperty('--card-text-fz', `${fzText}px`);
        el.style.setProperty('--card-padding', `${pad}px 8px`);
        el.style.setProperty('--grid-gap', `${gap}px`);
    };

    el.classList.remove('mode-ultra-compact');
    update();

    // Compresion simple, como comportamiento previo
    let safety = 0;
    while (isOver() && safety < 50) {
        if (fzText > 7.5) {
            fzText -= 0.2;
            fzLabel -= 0.1;
        }
        if (pad > 4) pad -= 0.5;
        if (gap > 4) gap -= 0.5;
        update();
        if (!isOver()) break;
        safety++;
    }

    if (isOver()) {
        el.classList.add('mode-ultra-compact');
    }
}

export { init, onOverflow };