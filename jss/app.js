/**
 * CV Modular Engine - PROACTIVE LAYOUT EDITION
 * Adaptado para soportar configuración en tiempo real y persistencia local.
 */

// Inicialización global del estado del CV
window.CVConfig = null;
window.CVSectionsData = {};

document.addEventListener('DOMContentLoaded', initCVStart);

async function initCVStart() {
    console.group('%c🚀 CV Engine: Iniciando carga inteligente...', 'color: #1d3557; font-weight: bold; font-size: 14px;');
    try {
        // La base de datos es la única fuente de datos. No hay fallback a JSON público
        // ni a versiones locales que puedan sobrescribir el CV migrado.
        const draft = await window.CVCloud.open();
        window.CVConfig = draft.masterConfig;
        window.CVSectionsData = draft.sectionsData;
        if (window.CVConfig.layout) window.CVConfig.layout.debugLayout = 0;

        // 2. Ejecutar renderizado
        await renderAllCV();
        window.CVCloud.ready();

        // Notificar que el CV se ha cargado inicializado (por si el panel de control está escuchando)
        document.dispatchEvent(new CustomEvent('cv-loaded'));

    } catch (err) {
        console.error('Error de inicio del CV', err.message);
        window.CVCloud?.showStartupError(err.message);
        const loadingScreen = document.getElementById('loading-screen');
        if (loadingScreen) {
            loadingScreen.innerHTML = `
                <div style="color: #ef4444; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; text-align: center; padding: 30px 20px; max-width: 600px; margin: 40px auto; border: 1px solid #fee2e2; background-color: #fef2f2; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
                    <h3 style="margin: 0 0 10px 0; font-size: 18px; font-weight: 600;">❌ Error crítico de inicialización</h3>
                    <p style="font-size: 14px; margin: 0 0 15px 0; color: #991b1b; line-height: 1.5;">Ocurrió un error inesperado al intentar construir o cargar tu CV:</p>
                    <pre style="background: #ffffff; color: #b91c1c; padding: 12px; border: 1px solid #fca5a5; border-radius: 6px; font-size: 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; text-align: left; overflow-x: auto; max-height: 250px; margin-bottom: 15px;">${err.stack || err.message || err}</pre>
                    <p style="font-size: 12px; color: #7f1d1d; margin: 0; line-height: 1.5; opacity: 0.85;">No se han modificado los datos. Recarga la página para volver a intentar la conexión.</p>
                </div>
            `;
        }
    } finally {
        console.groupEnd();
    }
}

/** Only count records actually omitted; education always advertises its limit. */
function sectionOverflowLabel(id,key,count,strategy){
    if(count<=0||!(strategy==='indicator'||id==='education'&&key==='education'))return '';
    const unit=id==='education'?(count===1?'more qualification':'more qualifications'):id==='experience'?(count===1?'additional role':'additional professional roles'):'additional elements';
    return '+'+count+' '+unit;
}

/**
 * Renderiza todo el CV a partir de window.CVConfig y window.CVSectionsData
 */
async function renderAllCV() {
    const config = window.CVConfig;
    if (!config) return;

    applyTheme(config.theme, config.layout);
    document.getElementById('cv-page').dataset.visualStyle=window.CVInfographic?.enabled(config.layout)?'infographic':'classic';
    if(window.CVATS?.isActive()){await window.CVATS.render();return;}
    await renderVisualPaper(document.getElementById('cv-page'),config,window.CVSectionsData);

    if (document.getElementById('loading-screen')) {
        document.getElementById('loading-screen').remove();
    }

    // Autoajustar escalado de la página A4
    setTimeout(() => {
        if (typeof window.adjustCVScale === 'function') {
            window.adjustCVScale();
        }
    }, 50);
}

/** Shared visual render: preview uses its own paper/config, never the active
 * workspace, autosave, active zoom, or document lifecycle. */
async function renderVisualPaper(page,config,sectionsData,preview=false,forceSectionId=null){
    page.dataset.visualStyle=window.CVInfographic?.enabled(config.layout)?'infographic':'classic';
    const plan = window.CVLayouts.resolveLayout(config);
    setupGrid(plan,page);

    // Guardar pantalla de carga si existe, si no, limpiar todo
    const loadingScreen = preview?null:document.getElementById('loading-screen');
    page.innerHTML = '';
    if (loadingScreen) {
        page.appendChild(loadingScreen);
    }

    const debugLvl = config.layout.debugLayout || 0;
    if (debugLvl > 0) {
        page.className = preview?'page-a4 cv-display-preview-paper':'page-a4';
        page.classList.add(`debug-level-${debugLvl}`);
    } else {
        page.className = preview?'page-a4 cv-display-preview-paper':'page-a4';
    }

    // Identificar áreas de grid activas según la configuración
    const areas = plan.areas;
    const areaEls = {};
    const areaWeights = {};

    areas.forEach(({id:name,tone}) => {
        const div = document.createElement('div');
        div.className = `area-container area-${name}`;
        div.style.gridArea = name;
        div.dataset.area = name;
        div.dataset.tone = tone;
        page.appendChild(div);
        areaEls[name] = div;
        areaWeights[name] = 0;
    });

    // Calcular pesos de secciones por área
    plan.sections.forEach(({section:sec,area}) => {
        if (sec.disabled||(sec.id!==forceSectionId&&window.CVVisibility.allSectionItemsHidden(sec,sectionsData[sec.id]))) return; // Omitir secciones deshabilitadas o vacías por selección
        const w = sec.weight;
        if (typeof w === 'number' && w > 0 && areaWeights[area] !== undefined) {
            areaWeights[area] += w;
        }
    });

    // 1. Crear de forma síncrona los "caparazones" (shells) de las secciones para renderizar el layout primero.
    const activeShells = [];
    plan.sections.forEach(({section:sec,area}) => {
        if (sec.disabled||(sec.id!==forceSectionId&&window.CVVisibility.allSectionItemsHidden(sec,sectionsData[sec.id]))) return;
        const target = areaEls[area];
        if (target) {
            const el = createSectionShell(sec, target, preview?'preview-section-':'section-');
            activeShells.push({ cfg: {...sec,area}, el });
        }
    });

    // 2. Cargar y renderizar cada sección individualmente y en paralelo.
    const renderPromises = activeShells.map(({ cfg, el }) => populateSection(cfg,el,areaWeights,config,sectionsData,preview));
    await Promise.all(renderPromises);
    await document.fonts.ready;
    await Promise.race([Promise.all([...page.querySelectorAll('img')].map(img=>img.decode?.().catch(()=>{}))),new Promise(resolve=>setTimeout(resolve,400))]);
    // Let late font/image geometry settle before measuring the paper, especially on mobile.
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(!page.isConnected)return false;
    fitDocumentSections(page,config);
    return true;

}

window.renderCVFormatPreview=async function(page,sectionId,format){
    if(!window.CVConfig||!window.CVSectionsData)return false;
    const config=structuredClone(window.CVConfig);
    const section=config.sections.find(s=>s.id===sectionId);
    if(!section)return false;
    if(format==='auto')delete section.display;
    else section.display=format;
    // A hidden section can still be inspected, without changing its visibility.
    section.disabled=false;config.layout.atsMode=false;config.layout.debugLayout=0;
    return renderVisualPaper(page,config,structuredClone(window.CVSectionsData),true,sectionId);
};

// One entry point per section; the editor itself contains the three tabs.
function sectionEditorToolbar(sectionId) {
    return `<div class="inline-toolbar hide-on-print">
        <button type="button" class="toolbar-btn btn-edit-section" data-section="${sectionId}" title="Editar sección" aria-label="Editar sección">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
        </button>
    </div>`;
}

/**
 * Crea el caparazón HTML de una sección en el área de layout correspondiente de forma síncrona.
 */
function createSectionShell(cfg, container,prefix='section-') {
    const el = document.createElement('section');
    el.id = prefix+cfg.id;el.dataset.sectionId=cfg.id;
    el.className = `cv-section section-${cfg.id} mode-${cfg.mode || 'detailed'}`;
    el.style.position = 'relative';

    const w = cfg.weight;
    if (typeof w === 'number' && w > 0) {
        el.style.flex = `${w} 1 0%`;
    } else if (w === true) {
        el.style.flex = '0 1 auto'; // Flexible pero puede encoger
    } else {
        el.style.flex = '0 0 auto'; // Fijo
    }

    container.appendChild(el);
    return el;
}

/**
 * Carga de forma asíncrona la plantilla, datos, estilos y scripts de una sección concreta y la renderiza.
 */
async function populateSection(cfg,el,areaWeights=null,config=window.CVConfig,sectionsData=window.CVSectionsData,preview=false) {
    if (!el) return;
    const sectionId = cfg.id;
    const renderer=window.CVSections.sectionRenderer(cfg);
    if(!renderer)return;
    const templatePath=renderer.path;
    el.__fitContent=null;el.__measureMinimum=null;el.style.removeProperty('--sd-fit');delete el.dataset.fitCondensed;

    try {
        const htmlRes = await fetch(`${templatePath}/template.html`);
        if (!htmlRes.ok) throw new Error(`Error al cargar plantilla de ${sectionId}`);
        let tpl = await htmlRes.text();

        // Renderizar sin alterar los datos originales almacenados.
        let data = window.CVVisibility.visibleSectionData(cfg,sectionsData[sectionId] || {});
        if (sectionId === 'profile') {
            data = { ...data, photo: /^\.?\/?sections\/profile\/photo\.svg$/.test(data.photo || '') ? '/api/photo' : data.photo,
                photo_fallback: './sections/profile/base_photo.svg' };
        }

        await injectStyles(sectionId, templatePath);

        // Soporte básico para condicionales {{#if key}} ... {{/if}}
        tpl = tpl.replace(/{{\s*#if\s+(\w+)\s*}}([\s\S]*?){{\s*\/if\s*}}/g, (_, key, sub) => {
            return data[key] ? sub : '';
        });

        // Procesar bucles y variables
        tpl = tpl.replace(/{{#(\w+)}}([\s\S]*?){{\/\1}}/g, (_, key, sub) => {
            const list = data[key];
            if (!Array.isArray(list)) return '';
            let items = cfg.maxItems ? list.slice(0, cfg.maxItems) : list;
            const rendered = items.map(item => {
                let t = sub;
                // Soporte para arrays simples de strings con {{.}}
                if (typeof item !== 'object' || item === null) {
                    return t.replaceAll('{{.}}', String(item));
                }
                Object.entries(item).forEach(([k, v]) => {
                    t = t.replaceAll(`{{${k}}}`, String(v));
                });
                return t;
            }).join('');
            const hiddenLabel=sectionOverflowLabel(cfg.id,key,list.length-items.length,cfg.overflowStrategy);
            if(hiddenLabel) {

                return rendered + `
                    <div class="overflow-indicator">
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
                        <span>${hiddenLabel}</span>
                    </div>`;
            }
            return rendered;
        });

        Object.entries(data).forEach(([k, v]) => {
            if (typeof v !== 'object') tpl = tpl.replaceAll(`{{${k}}}`, String(v));
        });

        // Asegurar clases del caparazón
        el.className = `cv-section section-${cfg.id} mode-${cfg.mode || 'detailed'}`;
        el.dataset.density=cfg.mode==='compact'?'compact':'standard';
        const w = cfg.weight;
        if (typeof w === 'number' && w > 0) {
            el.style.flex = `${w} 1 0%`;
        } else if (w === true) {
            el.style.flex = '0 1 auto';
        } else {
            el.style.flex = '0 0 auto';
        }

        el.innerHTML = (preview?'':sectionEditorToolbar(cfg.id)) + tpl;

        // Solo intentar cargar script.js si está marcado explícitamente
        const explicit=window.CVDisplays?.apply(el,cfg,data,config.layout);
        if(!explicit){
            if (renderer.script) await loadSectionScript(cfg.id, templatePath, data, cfg, el);
            if(window.CVInfographic?.enabled(config.layout))window.CVInfographic.decorate(sectionId,el,data,cfg);
        }

        if(preview)el.querySelectorAll('[id]').forEach(n=>n.id='preview-'+n.id);
        const debugLvl = config.layout.debugLayout || 0;
        if (debugLvl > 0) {
            // Eliminar debug previa si existía
            const oldTag = el.querySelector('.debug-section-tag');
            if (oldTag) oldTag.remove();

            const tag = document.createElement('div');
            tag.className = 'debug-section-tag';
            const w = cfg.weight;

            let totalW = 0;
            if (areaWeights && areaWeights[cfg.area] !== undefined) {
                totalW = areaWeights[cfg.area];
            } else {
                window.CVLayouts.resolveLayout(config).sections.forEach(({section:sec,area}) => {
                    if (sec.disabled) return;
                    const sw = sec.weight;
                    if (area === cfg.area && typeof sw === 'number' && sw > 0) {
                        totalW += sw;
                    }
                });
            }

            if (w === true || w === 0 || !w) {
                tag.innerText = `ID: ${cfg.id} | W: AUTO`;
            } else if (typeof w === 'number') {
                const pct = totalW > 0 ? Math.round((w / totalW) * 100) : 0;
                tag.innerText = `ID: ${cfg.id} | W: ${w}/${totalW} (${pct}%)`;
            }
            el.prepend(tag);
        }

        return el;
    } catch (e) {
        console.warn(`[CV] ${cfg.id} omitido o error de renderizado:`, e.message);
    }
}

/**
 * Función global expuesta para volver a renderizar el CV completo.
 */
let renderQueue = Promise.resolve();
function enqueueRender(work) {
    const run = renderQueue.catch(()=>{}).then(work);
    renderQueue = run;
    return run;
}
window.refreshCV = function() {
    return enqueueRender(async()=>{
        await renderAllCV();
        document.dispatchEvent(new CustomEvent('cv-refreshed'));
    });
};
window.refreshSection = function(sectionId) {
    return enqueueRender(async()=>{
        if(window.CVATS?.isActive()){await renderAllCV();document.dispatchEvent(new CustomEvent('cv-refreshed'));return;}
        const sec = window.CVConfig?.sections.find(s=>s.id===sectionId);
        const el = document.getElementById('section-'+sectionId);
        if(sec&&!sec.disabled&&(window.CVVisibility.allSectionItemsHidden(sec,window.CVSectionsData[sectionId])||!el)){
            await renderAllCV();
        }else if(sec&&!sec.disabled&&el) {
            await populateSection({...sec,area:el.closest('.area-container')?.dataset.area||sec.area},el);
            fitDocumentSections();
        }
        document.dispatchEvent(new CustomEvent('cv-refreshed'));
    });
};

function applyTheme(theme, layout) {
    const r = document.documentElement;
    if (theme.primaryColor) r.style.setProperty('--primary', theme.primaryColor);
    if (theme.secondaryColor) r.style.setProperty('--accent', theme.secondaryColor);
    if (theme.sidebarColor) r.style.setProperty('--sidebar-bg', theme.sidebarColor);
    if (theme.textColor) r.style.setProperty('--text', theme.textColor);
    if (theme.backgroundColor) r.style.setProperty('--main-bg', theme.backgroundColor);
    if (theme.fontFamily) r.style.setProperty('--font', theme.fontFamily);
    const sectionGap=layout?.visualStyle==='infographic'&&!layout.atsMode?layout.infographicSectionGap||layout.sectionGap:layout?.sectionGap;
    if(sectionGap)r.style.setProperty('--section-gap',sectionGap);
}

function setupGrid(plan,page=document.getElementById('cv-page')) {
    page.dataset.layout = plan.variant.id;
    page.style.gridTemplateColumns = plan.columns;
    page.style.gridTemplateRows = plan.rows;
    page.style.gridTemplateAreas = plan.gridAreas.map(r => `"${r}"`).join(' ');
}

function injectStyles(sectionId, path) {
    return new Promise((resolve) => {
        // Usar la ruta completa como id para distinguir componentes distintos
        const styleId = `style-${path.replace(/[^a-z0-9]/gi, '-')}`;

        // Si ya existe este estilo concreto, no hace falta recargarlo
        if (document.getElementById(styleId)) {
            return resolve();
        }

        // Eliminar el estilo previo de esta sección si existía con otra ruta (cambio de componente)
        const oldStyle = document.querySelector(`link[id^="style-"][id*="${sectionId}"]`);
        if (oldStyle && oldStyle.id !== styleId) {
            oldStyle.remove();
        }

        const l = document.createElement('link');
        l.id = styleId;
        l.rel = 'stylesheet'; 
        l.href = `${path}/style.css`;
        l.onload = () => resolve();
        l.onerror = () => resolve();
        document.head.appendChild(l);
    });
}

async function loadSectionScript(id, path, data, cfg, el) {
    try {
        // A real ES module works under Vercel's CSP without unsafe-eval.
        const url = new URL(path + '/script.js', document.baseURI).href;
        const result = await import(url);
        if (typeof result.init === 'function') result.init(data, cfg, el);
        el.__fitContent = typeof result.onOverflow === 'function' ? () => result.onOverflow(el, cfg) : null;
    } catch (e) {
        console.error(`[Script] Error en ${id}:`, e);
    }
}


/** Measure normal-flow content only: floating edit/debug controls do not occupy paper. */
window.cvSectionContentHeight = function(el) {
    const children = [...el.children].filter(child => {
        const style = getComputedStyle(child);
        return style.display !== 'none' && style.position !== 'absolute' && style.position !== 'fixed';
    });
    const style = getComputedStyle(el);
    return Math.max(0, ...children.map(child => child.offsetTop + child.offsetHeight +
        (parseFloat(getComputedStyle(child).marginBottom) || 0))) + (parseFloat(style.paddingBottom) || 0);
};

/** Measure the paper in layout pixels, independently of screen zoom. A
 * scrollHeight can exceed a grid area solely because it includes unused bottom
 * padding. Warn only if normal-flow content actually crosses a clipping edge. */
window.cvVisualOverflow=function(paper=document.getElementById('cv-page')){
    if(!paper||paper.hidden)return false;
    const scale=paper.getBoundingClientRect().width/Math.max(1,paper.offsetWidth);
    const tolerance=Math.max(.5,scale*2);
    return [...paper.querySelectorAll('.area-container')].some(area=>{
        const bounds=area.getBoundingClientRect();
        return [...area.querySelectorAll(':scope > .cv-section')].some(section=>{
            if(getComputedStyle(section).position==='absolute')return false;
            const r=section.getBoundingClientRect();
            const bottom=r.top+window.cvSectionContentHeight(section)*scale;
            if(r.top<bounds.top-tolerance||
                r.left<bounds.left-tolerance||r.right>bounds.right+tolerance||
                bottom>Math.min(r.bottom,bounds.bottom)+tolerance)return true;
            return [...section.children].some(child=>{
                const style=getComputedStyle(child);
                if(style.display==='none'||style.position==='absolute'||style.position==='fixed')return false;
                return child.scrollWidth>child.clientWidth+3&&child.getBoundingClientRect().right>=r.right-tolerance;
            });
        });
    });
};
/** A configured editorial header is a minimum, not a crop boundary. Refit
 * its actual measured contents before distributing the rest of the A4. */
function fitEditorialHeader(page,config){
    const plan=window.CVLayouts.resolveLayout(config),top=page.querySelector('.area-top');
    if(!top)return;
    page.style.gridTemplateRows=plan.rows;
    top.style.rowGap='0px';
    const sections=[...top.querySelectorAll(':scope > .cv-section')];
    const natural=sections.reduce((sum,el)=>{
        el.style.flex='0 0 auto';el.style.removeProperty('height');el.__measuring=true;
        el.__fitContent?.();el.__measuring=false;
        const css=getComputedStyle(el);
        return sum+Math.ceil(Math.max(el.offsetHeight,window.cvSectionContentHeight(el)))+
            (parseFloat(css.marginTop)||0)+(parseFloat(css.marginBottom)||0);
    },0);
    const css=getComputedStyle(top),padding=(parseFloat(css.paddingTop)||0)+(parseFloat(css.paddingBottom)||0);
    // Keep an actual small breathing margin after the top band. Preserve
    // the configured height if sufficient; do not alter the persisted layout.
    const wanted=Math.max(plan.topHeight,Math.ceil(natural+padding+12));
    const height=Math.min(Math.max(plan.topHeight,page.clientHeight-260),wanted);
    page.style.gridTemplateRows=height+'px minmax(0,1fr)';
}
/** First reserve actual content needs, then share remaining space by configured priority. */
function distributeSectionSpace(entries, available) {
    const budgets = entries.map(e => e.minimum);
    let remaining = Math.max(0, available - budgets.reduce((a,b) => a+b, 0));
    // Water-fill up to natural content height; small sections cannot hoard a large share.
    for (let pass = 0; pass <= entries.length && remaining > .1; pass++) {
        const active = entries.map((e,i) => ({...e,i})).filter(e => budgets[e.i] + .1 < e.natural);
        if (!active.length) break;
        const total = active.reduce((sum,e) => sum + e.weight, 0);
        const pool = remaining;
        active.forEach(e => {
            const amount = Math.min(e.natural - budgets[e.i], pool * e.weight / total);
            budgets[e.i] += amount; remaining -= amount;
        });
    }
    const expandable = entries.map((e,i) => ({...e,i})).filter(e => e.expandable);
    if (expandable.length && remaining > 0) {
        const total = expandable.reduce((sum,e) => sum + e.weight, 0);
        expandable.forEach(e => { budgets[e.i] += remaining * e.weight / total; });
    }
    return budgets;
}

/** Enlarge readable type and row spacing only when actual sidebar content fits.
 * Bounded search avoids oversized cards when a profile contains very little. */
function chooseSidebarComfort(available,measure,max=6){
    if(measure(0)>available)return 0;
    if(measure(max)<=available)return max;
    let low=0,high=max;
    for(let i=0;i<8;i++){
        const mid=(low+high)/2;
        if(measure(mid)<=available)low=mid;else high=mid;
    }
    return Math.floor(low*100)/100;
}

/** Measure the existing section renderer at its tightest settings without
 * retaining that state. Legacy skill lists do not have a 40px "minimum":
 * their real text has to stay visible just like the new formats. */
function measureLegacySectionMinimum(entry){
    const el=entry.el;
    el.style.flex='0 0 1px';
    el.__fitContent?.();
    el.style.flex='0 0 auto';
    const min=Math.ceil(Math.max(el.offsetHeight,window.cvSectionContentHeight(el)))+2;
    el.__measuring=true;el.__fitContent?.();el.__measuring=false;
    return Math.min(entry.natural,min);
}

function fitDocumentSections(page=document.getElementById('cv-page'),config=window.CVConfig) {
    if(page?.id==='cv-page'&&window.CVATS?.isActive()){window.CVATS.fit();return;}
    if (!page||!config) return;
    const editorial=config.layout.visualStyle==='infographic'&&page?.dataset.layout==='header';
    const adaptive=!!window.CVDisplays&&config.sections.some(sec=>!sec.disabled&&window.CVDisplays.mode(sec)!=='auto');
    // Reset measured spacing before measuring the next document fit.
    page.querySelectorAll('.cv-section').forEach(el=>el.style.removeProperty('margin-top'));
    if(editorial)fitEditorialHeader(page,config);
    page.querySelectorAll('.area-container').forEach(area => {
        area.style.rowGap = '0px';
        area.style.removeProperty('--info-sidebar-comfort');
        area.style.removeProperty('--sd-comfort');
        const sections = [...area.querySelectorAll(':scope > .cv-section')].filter(el => getComputedStyle(el).position !== 'absolute');
        const entries = sections.map(el => {
            const cfg = config.sections.find(sec => sec.id===el.dataset.sectionId||el.id==='section-'+sec.id);
            el.style.flex = '0 0 auto';
            el.style.removeProperty('height');
            el.__measuring = true;
            el.__fitContent?.(); // reset any prior compression to measure content demand
            el.__measuring = false;
            const natural = Math.ceil(Math.max(el.offsetHeight, window.cvSectionContentHeight(el)));
            const weight = typeof cfg?.weight === 'number' && cfg.weight > 0 ? cfg.weight : 1;
            return {el, natural, weight, fixed: !cfg?.weight || !el.__fitContent,
                expandable: Boolean(cfg?.weight && el.__fitContent && !editorial)};
        });
        const style = getComputedStyle(area);
        const vertical = (parseFloat(style.paddingTop)||0) + (parseFloat(style.paddingBottom)||0);
        const margins = sections.reduce((total,el) => {
            const css = getComputedStyle(el);
            return total + (parseFloat(css.marginTop)||0) + (parseFloat(css.marginBottom)||0);
        }, 0);
        const safety = config.layout.visualStyle==='infographic'?8:2;
        let available = Math.max(0, area.clientHeight - vertical - margins - safety);
        if(adaptive&&entries.reduce((sum,e)=>sum+e.natural,0)>available&&sections.length>1){
            let released=0;
            sections.slice(1).forEach(el=>{
                const previous=parseFloat(getComputedStyle(el).marginTop)||0;
                const next=Math.min(previous,10);released+=previous-next;el.style.marginTop=next+'px';
            });
            available+=released;
        }
        if(editorial&&area.classList.contains('area-sidebar')){
            const measure=comfort=>{
                area.style.setProperty('--info-sidebar-comfort',comfort+'px');
                return entries.reduce((sum,e)=>sum+Math.ceil(Math.max(e.el.offsetHeight,window.cvSectionContentHeight(e.el))),0);
            };
            const comfort=chooseSidebarComfort(available,measure);
            measure(comfort);
            entries.forEach(e=>{e.natural=Math.ceil(Math.max(e.el.offsetHeight,window.cvSectionContentHeight(e.el)));});
        }
        // Explicit formats share spare paper space through bounded legibility
        // scaling, rather than stretching empty cards or inventing content.
        if(!area.classList.contains('area-top')&&entries.some(e=>e.el.classList.contains('sd-section'))){
            const measure=comfort=>{
                area.style.setProperty('--sd-comfort',String(1+comfort));
                return entries.reduce((sum,e)=>sum+Math.ceil(Math.max(e.el.offsetHeight,window.cvSectionContentHeight(e.el))),0);
            };
            const comfort=chooseSidebarComfort(available,measure,.26);
            measure(comfort);
            entries.forEach(e=>{e.natural=Math.ceil(Math.max(e.el.offsetHeight,window.cvSectionContentHeight(e.el)));});
        }
        // Fixed sections retain their full natural height whenever possible.
        // On shortage, content-aware formats (even fixed) can condense instead
        // of pushing the last section beyond A4.
        if(adaptive&&entries.reduce((sum,e)=>sum+e.natural,0)>available){
            entries.forEach(e=>{if(e.el.__fitContent&&e.el.classList.contains('sd-section'))e.fixed=false;});
        }
        const fixed = entries.filter(e => e.fixed);
        const flexible = entries.filter(e => !e.fixed);
        const budget = Math.max(0, available - fixed.reduce((sum,e) => sum+e.natural,0));
        const totalNatural = flexible.reduce((sum,e)=>sum+e.natural,0);
        // A small content floor protects headings; explicit weights govern the rest.
        const floors = flexible.map(e => {
            if(totalNatural<=budget)return e.natural;
            if(!adaptive)return Math.min(e.natural, Math.max(40, Math.min(80, e.natural*.35)));
            if(e.natural<=180)return e.natural;
            if(e.el.__measureMinimum)return Math.min(e.natural,e.el.__measureMinimum());
            return measureLegacySectionMinimum(e);
        });
        const floorTotal = floors.reduce((sum,n)=>sum+n,0);
        flexible.forEach((e,i) => {e.minimum = totalNatural <= budget ? e.natural :
            floors[i]*Math.min(1,budget/Math.max(1,floorTotal));});
        const sizes = distributeSectionSpace(flexible,budget);
        flexible.forEach((e,i)=>{e.el.style.flex = '0 0 '+Math.floor(sizes[i])+'px';});
        flexible.forEach(e=>e.el.__fitContent?.());
        // A visible clipping deficit beats aesthetic expansion or a summarized older item.
        // Transfer free pixels first to actual overflow, then to compressed sections.
        for(let pass=0;pass<4;pass++){
            const clipped=flexible.filter(e=>window.cvSectionContentHeight(e.el)>e.el.clientHeight+1);
            const needy=clipped.length?clipped:flexible.filter(e=>e.el.querySelector('.is-minimized,.is-micro'));
            if(!needy.length)break;
            let freed=0;
            flexible.filter(e=>!needy.includes(e)).forEach(e=>{
                const used=Math.ceil(window.cvSectionContentHeight(e.el))+2;
                const current=e.el.clientHeight;
                if(current>used+3){e.el.style.flex='0 0 '+used+'px';freed+=current-used;}
            });
            if(freed<=0)break;
            const demand=e=>clipped.length?Math.max(1,window.cvSectionContentHeight(e.el)-e.el.clientHeight+2):e.weight;
            const total=needy.reduce((sum,e)=>sum+demand(e),0);
            const grants=needy.map(e=>({e,size:Math.floor(e.el.clientHeight+freed*demand(e)/total)}));
            grants.forEach(({e,size})=>{e.el.style.flex='0 0 '+size+'px';});
            needy.forEach(e=>e.el.__fitContent?.());
            if(!clipped.length)break;
        }
        // Keep any residual space as balanced gaps between sections, not empty boxes.
        const used=sections.reduce((sum,el)=>sum+el.offsetHeight,0);
        const leftover=available-used;
        if(leftover>4 && sections.length>1){
            area.style.rowGap=Math.min(8,Math.floor(leftover/(sections.length-1)))+'px';
        }else area.style.rowGap='0px';
    });
}
window.fitDocumentSections = fitDocumentSections;

/**
 * Zoom is screen-only. A null scale is fit mode; manual scale and pan do not
 * modify the A4 layout, CV settings, data, or PDF output.
 */
const cvZoom = {scale:null, x:0, y:0, layout:null};
const CV_MAX_ZOOM = 3;
function clamp(value, min, max) {return Math.min(max,Math.max(min,value));}
function computeCVZoomLayout(width,height,availableWidth,availableHeight,scale,x,y) {
    const fit = Math.min(1,availableWidth/width,availableHeight/height);
    const zoom = scale === null ? fit : clamp(scale,fit,CV_MAX_ZOOM);
    const w=width*zoom,h=height*zoom;
    // Pan is always available, including the free margins when the page fits.
    const maxX=Math.abs(w-availableWidth)/2;
    const maxY=Math.abs(h-availableHeight)/2;
    return {fit,scale:zoom,w,h,maxX,maxY,x:maxX===0?0:clamp(x,-maxX,maxX),y:maxY===0?0:clamp(y,-maxY,maxY)};
}
/** Find the usable fit height when controls float over the canvas. An open
 * dock never intersects the sheet; a collapsed button may use only blank
 * margin beside/below the document. All values are CSS viewport pixels. */
function computeDockSafeHeight(width,height,aw,ah,dock,inkBottom=height){
    if(!dock||!(dock.top>=0&&dock.top<ah))return ah;
    const full=computeCVZoomLayout(width,height,aw,ah,null,0,0);
    const left=(aw-full.w)/2,right=left+full.w;
    if(dock.right<=left||dock.left>=right)return ah;
    const cap=Math.max(1,dock.top-6),ink=Math.max(0,Math.min(height,inkBottom));
    if(ink===0)return ah;
    const centeredTop=(ah-full.h)/2;
    const contentBottom=centeredTop+ink*full.scale;
    if(contentBottom<=cap)return ah;
    const shift=contentBottom-cap;
    // Shift into the free space above the paper before reducing the scale.
    if(shift<=centeredTop)return Math.max(full.h,ah-2*shift);
    // For a collapsed dock, only the real remaining paper margin can sit
    // beneath the button. An open dock passes the full page as inkBottom.
    return Math.max(1,Math.min(ah,height*cap/Math.max(1,ink)));
}
function mobileDockFitHeight(page,viewport,aw,ah){
    if(!matchMedia('(max-width:1023px)').matches)return ah;
    const shell=document.querySelector('.cv-tool-shell');
    if(!shell||!shell.offsetHeight)return ah;
    const v=viewport.getBoundingClientRect(),d=shell.getBoundingClientRect();
    const size=shell.offsetHeight,edge=7,openWidth=Math.min(320,aw-2*edge);
    // Reserve the entire open pill during its animation. Only release the
    // extra canvas after it is actually a circle, never underneath a moving bar.
    const hidden=document.body.classList.contains('cv-tools-hidden')&&shell.offsetWidth<=size+2;
    const dock={top:d.top-v.top,left:hidden?(document.body.dataset.dockSide==='left'?edge:aw-size-edge):(aw-openWidth)/2,
        right:hidden?(document.body.dataset.dockSide==='left'?edge+size:aw-edge):(aw+openWidth)/2};
    let ink=page.offsetHeight;
    if(hidden){
        const full=computeCVZoomLayout(page.offsetWidth,page.offsetHeight,aw,ah,null,0,0);
        const box=page.getBoundingClientRect(),scale=box.width/Math.max(1,page.offsetWidth);
        if(scale>0){
            const left=(aw-full.w)/2;
            // Collapsed circle may occupy blank footer at its chosen edge,
            // but never any text or section content.
            const items=[...page.querySelectorAll(page.id==='cv-page'&&!page.classList.contains('cv-ats-page')?'.cv-section':'.ats-content,.cv-letter-content')];
            const hits=items.map(e=>{
                const r=e.getBoundingClientRect(),x=left+(r.left-box.left)/scale*full.scale,
                    right=left+(r.right-box.left)/scale*full.scale;
                const end=(r.top-box.top)/scale+(e.classList.contains('cv-section')?window.cvSectionContentHeight(e):r.height/scale);
                return {x,right,end};
            }).filter(e=>e.right>dock.left&&e.x<dock.right);
            if(items.length)ink=Math.min(page.offsetHeight,Math.max(0,...hits.map(e=>e.end)));
        }
    }
    return computeDockSafeHeight(page.offsetWidth,page.offsetHeight,aw,ah,dock,ink);
}
function zoomPanAt(x,y,anchorX,anchorY,oldScale,newScale) {
    const ratio = newScale/oldScale;
    return {x:anchorX-(anchorX-x)*ratio,y:anchorY-(anchorY-y)*ratio};
}

window.adjustCVScale = function() {
    const page=document.querySelector('#cv-wrapper .page-a4:not([hidden])'),wrapper=document.getElementById('cv-wrapper');
    const viewport=wrapper?.parentElement;
    if (!page || !viewport || window.matchMedia('print').matches) return;
    const width=page.offsetWidth,height=page.offsetHeight,aw=viewport.clientWidth,fullHeight=viewport.clientHeight;
    const ah=mobileDockFitHeight(page,viewport,aw,fullHeight);
    if (!(width>0&&height>0&&aw>0&&ah>0)) return;
    const layout=computeCVZoomLayout(width,height,aw,ah,cvZoom.scale,cvZoom.x,cvZoom.y);
    layout.viewportHeight=ah;cvZoom.layout=layout;cvZoom.x=layout.x;cvZoom.y=layout.y;
    if(cvZoom.scale!==null)cvZoom.scale=layout.scale;
    wrapper.style.width=layout.w+'px';wrapper.style.height=layout.h+'px';
    wrapper.style.left=((aw-layout.w)/2+layout.x)+'px';wrapper.style.top=((ah-layout.h)/2+layout.y)+'px';
    page.style.transform='scale('+layout.scale+')';
    viewport.classList.toggle('is-pannable',layout.maxX>0.5||layout.maxY>0.5);
    const fitButton=document.getElementById('cv-zoom-fit');
    const fitted=cvZoom.scale===null&&Math.abs(cvZoom.x)<.5&&Math.abs(cvZoom.y)<.5;
    fitButton.classList.toggle('is-fit',fitted);
    fitButton.title=fitted?'Documento encajado':'Encajar documento';

};

function fitCV() {cvZoom.scale=null;cvZoom.x=0;cvZoom.y=0;window.adjustCVScale();}
function zoomCV(next,clientX,clientY) {
    const layout=cvZoom.layout,viewport=document.querySelector('.cv-paper-window');
    if(!layout||!viewport)return;
    const scale=clamp(next,layout.fit,CV_MAX_ZOOM);
    if(scale<=layout.fit+.001){fitCV();return;}
    const rect=viewport.getBoundingClientRect();
    const ax=clientX==null?0:clientX-rect.left-rect.width/2;
    const ay=clientY==null?0:clientY-rect.top-(layout.viewportHeight||rect.height)/2;
    const pan=zoomPanAt(cvZoom.x,cvZoom.y,ax,ay,layout.scale,scale);
    cvZoom.scale=scale;cvZoom.x=pan.x;cvZoom.y=pan.y;window.adjustCVScale();
}
function panCV(dx,dy) {cvZoom.x+=dx;cvZoom.y+=dy;window.adjustCVScale();}

function setupCanvasZoom() {
    const viewport=document.querySelector('.cv-paper-window');
    // Safari can emit native gesture events even when the canvas uses pointer
    // events. Scope suppression to the document, not the rest of the app.
    for(const event of ['gesturestart','gesturechange','gestureend'])viewport.addEventListener(event,e=>e.preventDefault(),{passive:false});
    document.getElementById('cv-zoom-fit').addEventListener('click',fitCV);
    viewport.addEventListener('wheel',event=>{
        if(!cvZoom.layout||event.target.closest('button,input,select,textarea'))return;
        event.preventDefault();
        const unit=event.deltaMode===1?16:event.deltaMode===2?100:1;
        if(!event.ctrlKey&&!event.metaKey&&(event.shiftKey||Math.abs(event.deltaX)>Math.abs(event.deltaY))){
            panCV(-(event.deltaX||(event.shiftKey?event.deltaY:0))*unit,-(event.shiftKey?0:event.deltaY)*unit);return;
        }
        const delta=event.deltaY*unit;
        zoomCV(cvZoom.layout.scale*Math.exp(clamp(-delta*.002,-.5,.5)),event.clientX,event.clientY);
    },{passive:false});
    viewport.addEventListener('dblclick',event=>{
        if(event.target.closest('button,a,input,select,textarea'))return;
        if(cvZoom.scale===null)zoomCV(Math.max(1.25,cvZoom.layout.scale*1.8),event.clientX,event.clientY);
        else fitCV();
    });
    viewport.addEventListener('keydown',event=>{
        if(event.target!==viewport||!cvZoom.layout)return;
        const key=event.key;
        if(key==='+'||key==='=')zoomCV(cvZoom.layout.scale*1.25);
        else if(key==='-')zoomCV(cvZoom.layout.scale/1.25);
        else if(key==='0'||key==='Home')fitCV();
        else if(key==='ArrowLeft')panCV(60,0);
        else if(key==='ArrowRight')panCV(-60,0);
        else if(key==='ArrowUp')panCV(0,60);
        else if(key==='ArrowDown')panCV(0,-60);
        else return;
        event.preventDefault();
    });
    const pointers=new Map();
    let dragged=false;
    const interactive='button,a,input,select,textarea,[contenteditable=true]';
    const point=e=>({x:e.clientX,y:e.clientY});
    const capture=id=>{try{viewport.setPointerCapture(id);}catch{}};
    viewport.addEventListener('pointerdown',event=>{
        if(event.button!==0||event.target.closest(interactive))return;
        if(!pointers.size)dragged=false;
        pointers.set(event.pointerId,{...point(event),startX:event.clientX,startY:event.clientY});
        if(viewport.classList.contains('is-pannable')){viewport.focus({preventScroll:true});capture(event.pointerId);event.preventDefault();}
        if(pointers.size===2){
            dragged=true;for(const id of pointers.keys())capture(id);
        }
    });
    viewport.addEventListener('pointermove',event=>{
        if(!pointers.has(event.pointerId)||!cvZoom.layout)return;
        const old=pointers.get(event.pointerId),next=point(event);
        if(pointers.size===2){
            const other=[...pointers.entries()].find(([id])=>id!==event.pointerId)[1];
            const before=Math.hypot(old.x-other.x,old.y-other.y),after=Math.hypot(next.x-other.x,next.y-other.y);
            if(before>1&&after>1){
                zoomCV(cvZoom.layout.scale*after/before,(old.x+other.x)/2,(old.y+other.y)/2);
                panCV((next.x-old.x)/2,(next.y-old.y)/2);
            }
            dragged=true;
        }else if(viewport.classList.contains('is-pannable')){
            if(!dragged&&Math.hypot(next.x-old.startX,next.y-old.startY)>4){dragged=true;capture(event.pointerId);}
            if(dragged)panCV(next.x-old.x,next.y-old.y);
        }
        pointers.set(event.pointerId,{...old,...next});
        if(dragged){viewport.classList.add('is-dragging');event.preventDefault();}
    });
    const end=event=>{
        pointers.delete(event.pointerId);
        if(!pointers.size){viewport.classList.remove('is-dragging');setTimeout(()=>{if(!pointers.size)dragged=false;},0);}
    };
    viewport.addEventListener('pointerup',end);viewport.addEventListener('pointercancel',end);
    viewport.addEventListener('lostpointercapture',event=>{if(pointers.has(event.pointerId))end(event);});
    viewport.addEventListener('pointerleave',event=>{if(!viewport.hasPointerCapture(event.pointerId))end(event);});
    viewport.addEventListener('click',event=>{if(dragged){event.preventDefault();event.stopPropagation();}},true);
    viewport.addEventListener('dragstart',event=>{if(viewport.classList.contains('is-pannable'))event.preventDefault();});
    new ResizeObserver(window.adjustCVScale).observe(viewport);
}

document.addEventListener('DOMContentLoaded',()=>{
    const toggle=document.getElementById('cv-dock-toggle'),leftToggle=document.getElementById('cv-dock-toggle-left'),tools=document.getElementById('cv-tools');
    const mobileDock=matchMedia('(max-width:1023px)');
    function updateDockLabels(hidden){
        for(const [button,side] of [[leftToggle,'izquierda'],[toggle,'derecha']]){
            const label=hidden?'Mostrar herramientas':mobileDock.matches?'Recoger herramientas a la '+side:'Ocultar herramientas';
            button.setAttribute('aria-expanded',String(!hidden));
            button.setAttribute('aria-label',label);
            button.title=label;
            button.querySelector('span').textContent=label;
        }
    }
    function retractDock(side){
        const hidden=!document.body.classList.contains('cv-tools-hidden');
        // Choose the edge only when closing. Reopening retains the same shell.
        if(hidden)document.body.dataset.dockSide=side;
        tools.inert=hidden;
        tools.setAttribute('aria-hidden',String(hidden));
        document.body.classList.toggle('cv-tools-hidden',hidden);
        updateDockLabels(hidden);
        requestAnimationFrame(window.adjustCVScale);
    }
    leftToggle.addEventListener('click',()=>retractDock('left'));
    toggle.addEventListener('click',()=>retractDock('right'));
    mobileDock.addEventListener('change',()=>{updateDockLabels(document.body.classList.contains('cv-tools-hidden'));window.adjustCVScale();});
    const shell=document.querySelector('.cv-tool-shell');
    shell?.addEventListener('transitionend',event=>{if(event.propertyName==='width'||event.propertyName==='right')window.adjustCVScale();});
    // WebKit can delay CSS transitions in low-power mode. Observe the actual
    // collapsed width rather than assuming a timeout means the pill is gone.
    if(shell&&typeof ResizeObserver==='function'){
        let settled=null;
        new ResizeObserver(()=>{
            const next=document.body.classList.contains('cv-tools-hidden')&&shell.offsetWidth<=shell.offsetHeight+2;
            if(next!==settled){settled=next;window.adjustCVScale();}
        }).observe(shell);
    }
    updateDockLabels(false);
    setupCanvasZoom();
    window.adjustCVScale();
});
let paperFitFrame=null;
function schedulePaperRefit(){
    if(!window.CVConfig||document.visibilityState==='hidden'||document.body.classList.contains('cv-locked')||document.querySelector('#cv-page #loading-screen'))return;
    if(paperFitFrame!==null)cancelAnimationFrame(paperFitFrame);
    paperFitFrame=requestAnimationFrame(()=>{
        paperFitFrame=null;
        if(!document.getElementById('cv-page')?.hidden)fitDocumentSections();
        window.adjustCVScale();
        window.CVCloud?.checkFit();
    });
}
document.fonts?.addEventListener?.('loadingdone',schedulePaperRefit);
document.addEventListener('visibilitychange',schedulePaperRefit);
window.addEventListener('orientationchange',schedulePaperRefit);
window.addEventListener('resize',window.adjustCVScale);
window.visualViewport?.addEventListener('resize',window.adjustCVScale);
window.addEventListener('afterprint',window.adjustCVScale);
