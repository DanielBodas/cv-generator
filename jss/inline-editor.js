document.addEventListener('DOMContentLoaded', () => {
    // Bindear botones del Dock (estáticos en el HTML, se bindean una sola vez)
    document.getElementById('btn-general-settings')?.addEventListener('click', () => openGeneralSettingsModal());
    document.getElementById('btn-structure')?.addEventListener('click', () => window.CVDocuments?.isLetter()?window.CVDocuments.showLetterPanel('recipient','btn-structure'):openStructureModal());

    // EVENT DELEGATION para toolbar inline (evita duplicados en cada re-render)
    // Un solo listener en el document captura todos los clics en botones de toolbar
    document.addEventListener('click', (e) => {
        const editBtn = e.target.closest('.btn-edit-section');
        if (editBtn) {
            e.stopPropagation();
            openDataEditorModal(editBtn.dataset.section);
            return;
        }
    });

    // Event listener para el import de archivo (una sola vez)
    document.getElementById('import-config-file')?.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        inputImport(file);
        e.target.value = '';

    });
});

const sectionNames = {
    profile: "Perfil Profesional",
    header: "Cabecera alternativa",
    iniciatives: "Iniciativas",
    "methods-tools": "Tecnologías y Métodos",
    languages: "Idiomas",
    references: "Referencias",
    about: "Sobre Mí",
    "executive-highlights": "Hitos Ejecutivos",
    experience: "Experiencia Profesional",
    education: "Educación"
};

function triggerSaveAnimation() {
    console.log("Sincronizado");
}

/* ==========================================
   GESTOR DEL MODAL ÚNICO (PREMIUM LIGHT MODE)
   ========================================== */
function getGenericModal() {
    let modal = document.getElementById('general-settings-modal');
    let overlay = document.querySelector('.modal-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.className = 'modal-overlay hide-on-print';
        overlay.onclick = closeModal;
        document.body.appendChild(overlay);
    }
    return { modal, overlay };
}

const desktopEditor = window.matchMedia('(min-width: 1024px)');
let modalTransitionTimer, panelReturnFocus, panelOpen=false, panelBaseline=0;
function syncPanelViewport(){
    const modal=document.getElementById('general-settings-modal');
    if(!modal||desktopEditor.matches)return;
    const viewport=window.visualViewport;
    const height=viewport?.height||innerHeight,focused=modal.contains(document.activeElement)&&document.activeElement?.matches('input:not([type=checkbox]):not([type=range]):not([type=color]),textarea,select');
    panelBaseline=Math.max(panelBaseline,height);
    const was=modal.hasAttribute('data-keyboard'),keyboard=Boolean((focused||was)&&panelBaseline-height>120);
    modal.style.setProperty('--editor-view-height',height+'px');
    modal.style.setProperty('--editor-view-top',(viewport?.offsetTop||0)+'px');
    modal.toggleAttribute('data-keyboard',keyboard);
    if(keyboard&&!was)requestAnimationFrame(()=>document.activeElement?.scrollIntoView({block:'nearest'}));
}
window.visualViewport?.addEventListener('resize',syncPanelViewport);
window.visualViewport?.addEventListener('scroll',syncPanelViewport);
window.addEventListener('resize',syncPanelViewport);
window.addEventListener('orientationchange',()=>{panelBaseline=0;setTimeout(syncPanelViewport,200);});
document.addEventListener('focusin',()=>requestAnimationFrame(syncPanelViewport));
document.addEventListener('focusout',()=>requestAnimationFrame(syncPanelViewport));
function setBackgroundInert(inert){
    for(const node of document.querySelectorAll('.cv-app-header,.cv-stage,.cv-tool-shell'))node.inert=inert;
}
function updatePanelMode() {
    const modal = document.getElementById('general-settings-modal');
    if (!modal) return;
    if (desktopEditor.matches) {
        modal.setAttribute('role','region');
        modal.removeAttribute('aria-modal');
    } else {
        modal.setAttribute('role','dialog');
        modal.setAttribute('aria-modal','true');
    }
    if(panelOpen)modal.style.display='flex';
    setBackgroundInert(panelOpen&&!desktopEditor.matches);
    syncPanelViewport();
}
desktopEditor.addEventListener('change', updatePanelMode);

function setActiveEditorPanel(panel) {
    document.querySelectorAll('#cv-tools .dock-btn').forEach(button => {
        button.classList.toggle('is-active', button.id === panel);
        button.setAttribute('aria-pressed',String(button.id === panel));
    });
}
function revealEditorCard(card){
    if(!card)return;
    const scroller=card.closest('.cv-panel-scroll');
    if(!scroller)return;
    const viewport=scroller.getBoundingClientRect(),r=card.getBoundingClientRect();
    if(r.bottom>viewport.bottom||r.top<viewport.top)scroller.scrollTo({top:scroller.scrollTop+r.top-viewport.top-4,behavior:'auto'});
}
function editorTabs(tabs,active){
    return '<nav class="cv-panel-nav" aria-label="Secciones de configuración">'+tabs.map(([id,label])=>
        '<button type="button" class="cv-panel-tab" data-panel-tab="'+id+'" aria-pressed="'+(id===active)+'">'+label+'</button>').join('')+'</nav>';
}
function setEditorTab(id){
    const modal=document.getElementById('general-settings-modal');
    if(!modal?.querySelector('[data-panel-tab="'+id+'"]'))return;
    modal.querySelectorAll('[data-panel-tab]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.panelTab===id)));
    modal.querySelectorAll('[data-panel-page]').forEach(page=>page.hidden=page.dataset.panelPage!==id);
    const scroll=modal.querySelector('.cv-panel-scroll');if(scroll)scroll.scrollTop=0;
}
function showModal(contentHtml, panel = '', options={}) {
    window.CVFormatPreview?.close();
    const { modal, overlay } = getGenericModal();
    clearTimeout(modalTransitionTimer);
    if (!panelOpen){panelReturnFocus=document.activeElement;panelBaseline=window.visualViewport?.height||innerHeight;}
    if(modal.contains(document.activeElement))document.activeElement?.blur();
    if (desktopEditor.matches && document.body.classList.contains('cv-tools-hidden')) {
        document.getElementById('cv-dock-toggle')?.click();
    }
    modal.className = 'modal hide-on-print';modal.removeAttribute('data-keyboard');
    modal.innerHTML = contentHtml;
    modal.scrollTop = 0;
    const header=modal.querySelector('.modal-header');
    const heading=header?.querySelector('h2');
    if(heading){heading.id='cv-editor-panel-heading';modal.setAttribute('aria-labelledby',heading.id);}
    const close=header?.querySelector('.btn-close');if(close){close.type='button';close.setAttribute('aria-label','Cerrar panel');}
    if(options.back&&header){
        const back=document.createElement('button');back.type='button';back.className='cv-panel-back';
        back.setAttribute('aria-label',options.backLabel||'Volver');back.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>';
        back.onclick=options.back;header.prepend(back);
    }
    // One scroll surface, not nested scrolling boxes. Header/navigation/footer stay fixed.
    const scroller=document.createElement('div');scroller.className='cv-panel-scroll';
    const footer=Array.from(modal.children).find(el=>el.classList.contains('modal-footer'));
    for(const node of [...modal.children]){
        if(node===header||node===footer||(node.classList.contains('cv-panel-nav')||node.classList.contains('cv-design-family')))continue;
        scroller.appendChild(node);
    }
    modal.insertBefore(scroller,footer||null);
    if(options.footer&&!footer){const f=document.createElement('div');f.className='modal-footer cv-panel-footer';f.innerHTML=options.footer;modal.append(f);}
    modal.querySelectorAll('[data-panel-tab]').forEach(button=>button.onclick=()=>setEditorTab(button.dataset.panelTab));
    panelOpen=true;
    updatePanelMode();
    setActiveEditorPanel(panel);
    document.body.classList.add('cv-panel-open');
    overlay.style.display='block';
    modal.style.display='flex';
    modalTransitionTimer=setTimeout(()=>{overlay.classList.add('show');modal.classList.add('show');},10);
    if(!desktopEditor.matches&&close)close.focus({preventScroll:true});
}

window.closeModal = function () {
    window.CVFormatPreview?.close();
    const modal=document.getElementById('general-settings-modal'),overlay=document.querySelector('.modal-overlay');
    clearTimeout(modalTransitionTimer);
    if(modal?.contains(document.activeElement))document.activeElement?.blur();
    modal?.classList.remove('show');overlay?.classList.remove('show');
    setActiveEditorPanel('');
    const hide=()=>{
        if(modal){modal.style.display='none';modal.removeAttribute('data-keyboard');}if(overlay)overlay.style.display='none';
        panelOpen=false;setBackgroundInert(false);
        document.body.classList.remove('cv-panel-open');
        if(!desktopEditor.matches&&panelReturnFocus?.isConnected)panelReturnFocus.focus({preventScroll:true});
    };
    if(desktopEditor.matches)hide();else modalTransitionTimer=setTimeout(hide,160);
};
document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&panelOpen)window.closeModal();
    if(event.key==='Tab'&&panelOpen&&!desktopEditor.matches){
        const modal=document.getElementById('general-settings-modal');
        const items=[...modal.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,a[href]')].filter(el=>el.getClientRects().length&&!el.closest('[hidden]'));
        if(!items.length)return;
        if(event.shiftKey&&document.activeElement===items[0]){event.preventDefault();items.at(-1).focus();}
        else if(!event.shiftKey&&document.activeElement===items.at(-1)){event.preventDefault();items[0].focus();}
    }
});

/* ==========================================
   MODAL 1: AJUSTES GENERALES
   ========================================== */
// CV family and its selected template are independent, persisted design choices.
// Switching back to Complete restores every visual setting; returning to ATS
// restores its last template rather than silently selecting a new one.
function cvDesignFamily(layout){return layout.atsMode===true?'ats':'complete';}
function atsTemplate(layout){return layout.atsPresentation==='editorial'?'editorial':'linear';}
function selectCVDesign(layout,family,template){
    if(!['complete','ats'].includes(family)||template!==undefined&&(family!=='ats'||!['linear','editorial'].includes(template)))return false;
    if(cvDesignFamily(layout)===family&&(template===undefined||atsTemplate(layout)===template))return false;
    layout.atsMode=family==='ats';
    if(template!==undefined)layout.atsPresentation=template;
    return true;
}
function designHeading(id,label,help=''){
    const target='cv-design-info-'+id;
    return `<div class="cv-editor-section-label cv-design-heading"><span>${label}</span>${help?`<button type="button" class="cv-design-info-button" data-design-info="${target}" aria-label="Información sobre ${label}" aria-expanded="false" aria-controls="${target}">${designIcon('info')}</button>`:''}</div>${help?`<div id="${target}" class="cv-design-info-box" hidden>${help}</div>`:''}`;
}
function bindDesignInfo(modal){
    modal.querySelectorAll('[data-design-info]').forEach(button=>button.onclick=()=>{
        const box=document.getElementById(button.dataset.designInfo);if(!box)return;
        const opening=box.hidden;
        for(const other of modal.querySelectorAll('[data-design-info]')){const panel=document.getElementById(other.dataset.designInfo);if(panel)panel.hidden=true;other.setAttribute('aria-expanded','false');}
        if(opening){box.hidden=false;button.setAttribute('aria-expanded','true');}
    });
}
function cvDesignFamilySelector(layout){
    const family=cvDesignFamily(layout);
    return `<div class="cv-design-family">${designHeading('family','Tipo de CV','<b>Completo:</b> presentación visual personalizable.<br><b>ATS:</b> texto estructurado para candidaturas online. Ningún modelo garantiza el resultado de todos los extractores.') }<div class="cv-design-types" role="group" aria-label="Tipo de CV">
      <button type="button" data-cv-family="complete" aria-pressed="${family==='complete'}"><strong>Completo</strong></button>
      <button type="button" data-cv-family="ats" aria-pressed="${family==='ats'}"><strong>ATS</strong></button>
    </div></div>`;
}
function atsTemplateGallery(layout){
    const current=atsTemplate(layout);
    return `${designHeading('models','Modelo','<b>Lineal:</b> una columna, preferible para el autocompletado.<br><b>Editorial:</b> dos columnas y distribución equilibrada.') }<div class="cv-layout-gallery cv-ats-templates" role="group" aria-label="Modelo">${[
        ['linear','Lineal','<i></i><i></i>'],
        ['editorial','Editorial','<i></i><i></i><i></i>']
    ].map(([id,name,shape])=>`<button type="button" class="cv-layout-choice" data-ats-template="${id}" aria-pressed="${current===id}"><span class="cv-layout-mini" data-design="ats-${id}" aria-hidden="true">${shape}</span><span class="cv-design-model-copy"><strong>${name}</strong></span><span class="cv-design-check" aria-hidden="true"></span></button>`).join('')}</div>`;
}
const designIcons={
    appearance:'<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.4-3.4 1.4 1.4 0 0 1 1-2.4H18a3 3 0 0 0 3-3A9 9 0 0 0 12 3Z"/><path d="M7 10h.01M10 7h.01M15 7h.01M18 10h.01"/>',
    spacing:'<path d="M4 5h16M4 19h16M12 8v8m-3-3 3 3 3-3m-6-2 3-3 3 3"/>',
    structure:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M10 4v16M10 11h10"/>',
    content:'<path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/>',
    experience:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M3 12h18M10 12v2h4v-2"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
    eye:'<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="3"/>'
};
function designIcon(name){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${designIcons[name]||''}</svg>`;}
function designRow(id,name,icon){return `<button type="button" class="cv-design-setting" data-design-page="${id}"><span class="cv-design-setting-icon">${designIcon(icon)}</span><span class="cv-design-setting-copy"><strong>${name}</strong></span><span class="cv-design-chevron" aria-hidden="true">›</span></button>`;}
function designHomeSettings(){return `${designHeading('settings','Ajustes','<b>Presentación:</b> aspecto, espacio y orden.<br><b>Contenido:</b> datos y ajustes de lo que aparece en el CV. Cada tipo ofrece las opciones compatibles con su modelo.') }<div class="cv-design-settings">${designRow('presentation','Presentación','appearance')}${designRow('content','Contenido','content')}</div>`;}
function designHeader(title){return `<div class="modal-header"><h2>${title}</h2><button class="btn-close" onclick="closeModal()">×</button></div>`;}
function designContentRow(){return designRow('edit-content','Editar datos','content');}
function designFooter(letter=false){return `<div class="modal-footer cv-panel-footer cv-design-footer"><button type="button" class="cv-design-preview-btn" data-design-preview>${designIcon('eye')}<span>Vista previa</span></button><button type="button" class="modal-btn" onclick="closeModal()">${letter?'Ver carta':'Listo'}</button></div>`;}
function bindCVDesign(modal){
    const marker=modal.querySelector('[data-cv-family]');
    const change=async(family,template)=>{
        if(!selectCVDesign(window.CVConfig.layout,family,template))return;
        window.CVCloud.queueSave();
        await window.refreshCV();
        // Do not reopen a different panel if the user closed or left Design
        // while the paper was refreshing.
        if(marker?.isConnected&&panelOpen&&cvDesignFamily(window.CVConfig.layout)===family&&(template===undefined||atsTemplate(window.CVConfig.layout)===template))openGeneralSettingsModal('layout');
    };
    modal.querySelectorAll('[data-cv-family]').forEach(button=>button.onclick=()=>change(button.dataset.cvFamily));
    modal.querySelectorAll('[data-ats-template]').forEach(button=>button.onclick=()=>change('ats',button.dataset.atsTemplate));
    modal.querySelectorAll('[data-design-page]').forEach(button=>button.onclick=()=>{
        const page=button.dataset.designPage;
        if(page==='structure')openStructureModal('presentation');
        else if(page==='experience')openDataEditorModal('experience','data',null,0,true);
        else if(page==='edit-content')window.CVCloud.showContent(true);
        else openGeneralSettingsModal(page);
    });
    modal.querySelectorAll('[data-design-preview]').forEach(button=>button.onclick=()=>window.CVFormatPreview?.openCurrent(button));
    bindDesignInfo(modal);modal.classList.add('cv-design-panel');
}
function updateATSFeedback(){
    const size=document.getElementById('cv-ats-font-size'),warning=document.getElementById('cv-ats-warning'),info=window.CVATS?.info();
    if(!size||!warning||!info)return;
    size.textContent=info.pointSize.toLocaleString('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1})+' pt';
    warning.hidden=!info.small;
    warning.textContent=info.small?'El CV cabe en una página, pero la letra es pequeña para leerla a simple vista.': '';
}
function openATSDesign(tab='layout'){
    if(tab==='settings')tab='content';
    if(!['layout','presentation','content'].includes(tab))tab='layout';
    const roles=window.CVSectionsData?.experience?.experience;
    const count=Array.isArray(roles)?roles.length:0;
    const mode=window.CVATS.experienceDetail(),scope=window.CVATS.settings().scope,editorial=window.CVATS.settings().editorial===true;
    const options=[['brief','Breve'],['full','Completa'],['none','Sin texto']];
    showModal(`${designHeader(tab==='presentation'?'Presentación':tab==='content'?'Contenido':'Diseño del CV')}
        ${tab==='layout'?cvDesignFamilySelector(window.CVConfig.layout):''}
        <div class="modal-body" data-panel-page="layout" ${tab==='layout'?'':'hidden'}>
          ${atsTemplateGallery(window.CVConfig.layout)}
          <p id="cv-ats-warning" class="cv-ats-warning" role="status" hidden></p>
          ${designHomeSettings()}
        </div>
        <div class="modal-body" data-panel-page="presentation" ${tab==='presentation'?'':'hidden'}>
          ${designHeading('fit','Ajuste automático','El modelo mantiene una página A4, ajustando la tipografía y los espacios. Tamaño de letra de la vista actual: <b id="cv-ats-font-size">—</b>. Los estilos son fijos para facilitar la extracción.')}
          <div class="cv-design-settings">${designRow('structure','Orden de lectura','structure')}</div>
        </div>
        <div class="modal-body" data-panel-page="content" ${tab==='content'?'':'hidden'}>
          ${editorial?designHeading('editorial-content','Contenido automático','Editorial incluye todos los datos visibles y ajusta automáticamente ambas columnas. No modifica los datos originales.'):''}
          <div ${editorial?'hidden':''}>
          ${designHeading('ats-mode','Modo de contenido','<b>Automático:</b> todo el contenido visible. <b>Personalizado:</b> permite elegir apartados y extensión de los puestos.')}
          <div class="cv-design-types cv-ats-content-modes" role="group" aria-label="Modo de contenido">
            <button type="button" data-ats-content-mode="auto" aria-pressed="${window.CVATS.settings().application}"><strong>Automático</strong></button>
            <button type="button" data-ats-content-mode="custom" aria-pressed="${!window.CVATS.settings().application}"><strong>Personalizado</strong></button>
          </div>
          <div id="cv-ats-custom-settings" ${window.CVATS.settings().application?'hidden':''}>
          ${designHeading('scope','Apartados','<p id="cv-ats-scope-hint"></p>')}
          <div class="cv-ats-scope-options" role="group" aria-label="Apartados ATS">
            <button type="button" class="cv-ats-mode" data-ats-scope="essential" aria-pressed="${scope==='essential'}"><span>Esencial</span></button>
            <button type="button" class="cv-ats-mode" data-ats-scope="complete" aria-pressed="${scope==='complete'}"><span>Todos</span></button>
          </div>
          <label class="cv-editor-check cv-ats-initiative-check" id="cv-ats-initiative-row"><input type="checkbox" id="cv-ats-show-initiatives"> Incluir iniciativas y premios</label>
          ${designHeading('detail','Descripción de los puestos','<p id="cv-ats-detail-hint"></p>')}
          <div class="cv-ats-detail-options" role="group" aria-label="Descripción de los puestos">
            ${options.map(([id,label])=>`<button type="button" class="cv-ats-mode" data-ats-detail="${id}" aria-pressed="${mode===id}"><span>${label}</span></button>`).join('')}
          </div>
          </div></div>
          <div class="cv-design-settings">${designRow('experience','Campos de experiencia','experience')}${designContentRow()}</div>
        </div>${designFooter()}`,'btn-general-settings',tab!=='layout'?{back:()=>openATSDesign(),backLabel:'Volver a Diseño'}:{});
    const modal=document.getElementById('general-settings-modal');
    bindCVDesign(modal);updateATSFeedback();
    const hint=modal.querySelector('#cv-ats-detail-hint');
    const updateMode=()=>{
        const selected=window.CVATS.experienceDetail(),settings=window.CVATS.settings(),essential=settings.scope==='essential';
        modal.querySelectorAll('[data-ats-content-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.atsContentMode===(settings.application?'auto':'custom'))));
        modal.querySelector('#cv-ats-custom-settings').hidden=settings.application;
        modal.querySelectorAll('[data-ats-detail]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.atsDetail===selected)));
        modal.querySelectorAll('[data-ats-scope]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.atsScope===(settings.application?'auto':settings.scope))));
        modal.querySelector('#cv-ats-scope-hint').textContent=settings.application?'Incluye automáticamente todo el contenido visible, con campos de experiencia y formación separados.':essential?(selected==='none'?'Todos los puestos y títulos; resumen, logros y formación concisos.':'Todos los puestos y títulos. Se describen los '+Math.min(count,window.CVATS.recentRoleLimit)+' primeros y los anteriores con texto ATS propio.'):'Incluye todos los apartados, según el modo de descripciones que elijas.';
        modal.querySelector('#cv-ats-initiative-row').hidden=!essential;
        modal.querySelector('#cv-ats-show-initiatives').checked=settings.showInitiatives;
        hint.textContent=settings.application?'Modo automático: texto íntegro de los puestos visibles. Puedes personalizarlo si prefieres un CV más breve.':{brief:'Usa tu resumen ATS o una frase del original.',full:'Incluye el texto original de los puestos seleccionados.',none:'Solo puesto, empresa y fechas; conserva las competencias y logros.'}[selected];
    };
    modal.querySelectorAll('[data-ats-content-mode]').forEach(button=>button.onclick=async()=>{
        const layout=window.CVConfig.layout;layout.atsApplicationMode=button.dataset.atsContentMode==='auto';window.CVCloud.queueSave();updateMode();await window.refreshCV();updateATSFeedback();
    });
    modal.querySelectorAll('[data-ats-scope]').forEach(button=>button.onclick=async()=>{
        const layout=window.CVConfig.layout;const scope=button.dataset.atsScope;layout.atsApplicationMode=scope==='auto';if(scope!=='auto')layout.atsScope=scope;window.CVCloud.queueSave();updateMode();await window.refreshCV();updateATSFeedback();
    });
    modal.querySelector('#cv-ats-show-initiatives').onchange=async e=>{
        window.CVConfig.layout.atsShowInitiatives=e.target.checked;window.CVCloud.queueSave();await window.refreshCV();updateATSFeedback();
    };
    modal.querySelectorAll('[data-ats-detail]').forEach(button=>button.onclick=async()=>{
        const layout=window.CVConfig.layout;if(window.CVATS.settings().application){layout.atsScope='complete';layout.atsApplicationMode=false;}layout.atsExperienceDetail=button.dataset.atsDetail;
        window.CVCloud.queueSave();updateMode();await window.refreshCV();updateATSFeedback();
    });
    updateMode();
}
document.addEventListener('cv-ats-fitted',updateATSFeedback);

function openGeneralSettingsModal(tab='layout') {
    const letterMode=window.CVDocuments?.isLetter();
    if(letterMode)tab='style';else window.CVDocuments?.showCV();
    if(!letterMode&&window.CVATS?.isActive()){openATSDesign(tab);return;}
    if(!['layout','presentation','content','size','style'].includes(tab))tab='layout';
    const config = window.CVConfig;
    const debugLevel = config.layout?.debugLayout || 0;
    const plan = window.CVLayouts.resolveLayout(config);
    const gallery = window.CVLayouts.designs.map(d=>{
        const shapes={original:'<b></b><i></i>',right:'<i></i><b></b>',header:'<b></b><i></i><b></b>',single:'<i></i>'};
        return `<button type="button" class="cv-layout-choice" aria-pressed="${d.id===plan.variant.id}" data-design-choice="${d.id}">
            <span class="cv-layout-mini" data-design="${d.id}" aria-hidden="true">${shapes[d.id]}</span>
            <span class="cv-design-model-copy"><strong>${d.name}</strong></span><span class="cv-design-check" aria-hidden="true"></span></button>`;
    }).join('');
    const dimension=(id,label,value,min,max)=>`<label>${label}<input type="number" id="cv-dim-${id}" min="${min}" max="${max}" step="1" value="${value}" aria-label="${label}"><input type="range" min="${min}" max="${max}" step="1" value="${value}" id="cv-range-${id}" aria-label="${label}"></label>`;
    const dimensions=(plan.areaNames.includes('sidebar')?dimension('width','Ancho lateral (px)',plan.width,160,320):'')+(plan.variant.id==='header'?dimension('topHeight','Altura cabecera (px)',plan.topHeight,115,340):'');
    const gap=parseFloat(window.CVInfographic?.enabled(config.layout)?config.layout.infographicSectionGap||config.layout.sectionGap:config.layout.sectionGap)||18;
    const html = `
        <div class="modal-header">
            <h2>${letterMode?'Estilo de la carta':tab==='presentation'?'Presentación':tab==='content'?'Contenido':tab==='size'?'Distribución y espacio':tab==='style'?'Colores y tipografía':'Diseño del CV'}</h2>
            <button class="btn-close" onclick="closeModal()">×</button>
        </div>
        ${letterMode||tab!=='layout'?'':cvDesignFamilySelector(config.layout)}
        <div class="modal-body" data-panel-page="layout" ${tab==='layout'?'':'hidden'}>
            ${designHeading('models','Modelo','<b>Original:</b> lateral izquierda.<br><b>Lateral derecha:</b> experiencia primero.<br><b>Cabecera superior:</b> perfil a todo el ancho.<br><b>Una columna:</b> sin lateral.<p id="cv-layout-fit-info" hidden></p>')}
            <div class="cv-layout-gallery" role="group" aria-label="Modelo">${gallery}</div>
            <p id="cv-layout-fit" class="modal-help-text cv-layout-fit" hidden aria-live="polite"></p>
            ${designHomeSettings()}
        </div>
        <div class="modal-body" data-panel-page="presentation" ${tab==='presentation'?'':'hidden'}>
            ${designHeading('visual-style','Estilo visual','<b>Clásico:</b> tipografía y tarjetas. <b>Infográfico:</b> métricas y gráficos derivados de los datos.')}
            <div class="cv-visual-styles" role="group" aria-label="Estilo visual"><button type="button" class="cv-ats-mode" data-visual-style="classic" aria-pressed="${config.layout.visualStyle!=='infographic'}"><span>Clásico</span></button><button type="button" class="cv-ats-mode" data-visual-style="infographic" aria-pressed="${config.layout.visualStyle==='infographic'}"><span>Infográfico</span></button></div>
            <div class="cv-design-settings">${designRow('style','Colores y tipografía','appearance')}${designRow('size','Distribución y espacio','spacing')}${designRow('structure','Organizar secciones','structure')}</div>
        </div>
        <div class="modal-body" data-panel-page="content" ${tab==='content'?'':'hidden'}>
            <div class="cv-design-settings">${designContentRow()}</div>
        </div>
        <div class="modal-body" data-panel-page="size" ${tab==='size'?'':'hidden'}>
            ${designHeading('dimensions','Tamaño de las zonas','Ajusta el espacio disponible, sin cambiar el tamaño A4 del PDF.')}
            <div class="cv-layout-dimensions">${dimensions}
                ${dimension('gap','Separación entre secciones',gap,4,24)}
            </div>
        </div>
        <div class="modal-body" data-panel-page="style" ${tab==='style'?'':'hidden'}>
            ${letterMode?designHeading('letter-style','Estilo compartido','La carta y el CV comparten colores y tipografía.'):''}
            <div class="cv-editor-section-label">Colores</div>
            <div class="form-group-grid">
                <div class="form-group-row">
                    <label for="inline-theme-primary">Principal</label>
                    <div class="color-picker-wrapper">
                        <input type="color" id="inline-theme-primary" value="${config.theme.primaryColor || '#1d3557'}">
                    </div>
                </div>
                <div class="form-group-row">
                    <label for="inline-theme-sidebar">Lateral</label>
                    <div class="color-picker-wrapper">
                        <input type="color" id="inline-theme-sidebar" value="${config.theme.sidebarColor || '#1d3557'}">
                    </div>
                </div>
                <div class="form-group-row">
                    <label for="inline-theme-bg">Fondo</label>
                    <div class="color-picker-wrapper">
                        <input type="color" id="inline-theme-bg" value="${config.theme.backgroundColor || '#ffffff'}">
                    </div>
                </div>
                <div class="form-group-row">
                    <label for="inline-theme-text">Texto</label>
                    <div class="color-picker-wrapper">
                        <input type="color" id="inline-theme-text" value="${config.theme.textColor || '#1e293b'}">
                    </div>
                </div>
            </div>

            <div class="cv-editor-section-label">Tipografía</div>
            <div class="form-group-single">
                <label for="inline-theme-font">Fuente del currículum</label>
                <select id="inline-theme-font" class="dynamic-select">
                    <option value="'Inter', sans-serif" ${(config.theme.fontFamily || '').includes('Inter') ? 'selected' : ''}>Inter</option>
                    <option value="'Roboto', sans-serif" ${(config.theme.fontFamily || '').includes('Roboto') ? 'selected' : ''}>Roboto</option>
                    <option value="system-ui, sans-serif" ${(config.theme.fontFamily || '').includes('system-ui') ? 'selected' : ''}>Predeterminada del Sistema</option>
                </select>
            </div>

            <details class="cv-layout-advanced" ${letterMode?'hidden':''}><summary>Ajustes técnicos</summary>
            <div class="form-group-single">
                <label>Modo de visualización técnica</label>
                <div class="debug-toggle-group" id="debug-toggle-group">
                    <button class="debug-toggle-btn ${debugLevel === 0 ? 'active' : ''}" data-level="0" onclick="setDebugLevel(0)">Desactivado</button>
                    <button class="debug-toggle-btn ${debugLevel === 1 ? 'active' : ''}" data-level="1" onclick="setDebugLevel(1)">Nivel 1</button>
                    <button class="debug-toggle-btn ${debugLevel === 2 ? 'active' : ''}" data-level="2" onclick="setDebugLevel(2)">Nivel 2</button>
                </div>
            </div>
            ${designHeading('debug-info','Visualización técnica','Muestra las cajas de grid, áreas y márgenes. Se restablece automáticamente al recargar la página.')}
            </details>
        </div>
        ${letterMode?'<div class="modal-footer cv-panel-footer"><button type="button" class="modal-btn" onclick="closeModal()">Ver carta</button></div>':designFooter()}
    `;
    showModal(html, 'btn-general-settings',!letterMode&&tab!=='layout'?{back:()=>openGeneralSettingsModal(['style','size'].includes(tab)?'presentation':'layout'),backLabel:['style','size'].includes(tab)?'Volver a Presentación':'Volver a Diseño'}:{});
    const modal=document.getElementById('general-settings-modal');
    updateLayoutFitFeedback();
    bindCVDesign(modal);
    modal.querySelectorAll('[data-visual-style]').forEach(button=>button.onclick=()=>{if(config.layout.visualStyle===button.dataset.visualStyle)return;config.layout.visualStyle=button.dataset.visualStyle;saveConfig();openGeneralSettingsModal('presentation');});
    modal.querySelectorAll('[data-design-choice]').forEach(button=>button.addEventListener('click',()=>{
        if(window.CVLayouts.selectDesign(config,button.dataset.designChoice)) {
            saveConfig();
            openGeneralSettingsModal();
        }
    }));
    const themes={primary:'primaryColor',sidebar:'sidebarColor',bg:'backgroundColor',text:'textColor',font:'fontFamily'};
    for(const [id,key] of Object.entries(themes)){
        const control=document.getElementById('inline-theme-'+id);
        control.addEventListener('change',()=>{config.theme[key]=control.value;saveConfig();});
    }
    for(const key of ['width','topHeight','gap']){
        const input=document.getElementById('cv-dim-'+key),range=document.getElementById('cv-range-'+key);
        if(!input||!range)continue;
        range.oninput=()=>{input.value=range.value;};
        const apply=source=>{
            if(key==='gap'){const gap=Math.min(24,Math.max(4,Math.round(Number(source.value)||12)));config.layout[window.CVInfographic?.enabled(config.layout)?'infographicSectionGap':'sectionGap']=gap+'px';input.value=range.value=gap;}
            else {window.CVLayouts.setDimension(config,key,source.value);const resolved=window.CVLayouts.resolveLayout(config);input.value=range.value=resolved[key];}
            saveConfig();
        };
        range.onchange=()=>apply(range);input.onchange=()=>apply(input);
    }
}


function updateLayoutFitFeedback(){
    const label=document.getElementById('cv-layout-fit');if(!label)return;
    const page=document.getElementById('cv-page');
    const summarized=page.querySelectorAll('.is-minimized,.is-micro,.overflow-indicator').length;
    const overflow=window.cvVisualOverflow?.()||false;
    label.hidden=!overflow;
    label.textContent=overflow?'Hay secciones que necesitan más espacio. Ajusta la distribución antes de exportar.':'';
    const info=document.getElementById('cv-layout-fit-info');
    if(info){info.hidden=!summarized;info.textContent=summarized?('Se han resumido '+summarized+(summarized===1?' elemento':' elementos')+' para encajar. No se eliminan datos.'):'';}
}
document.addEventListener('cv-refreshed',updateLayoutFitFeedback);

window.setDebugLevel = function(level) {
    document.querySelectorAll('.debug-toggle-btn').forEach(b=>b.classList.toggle('active',Number(b.dataset.level)===level));
    window.CVConfig.layout.debugLayout=level;
    window.refreshCV();
};

/* ==========================================
   MODAL 2: ESTRUCTURA (CON TABS DE ZONAS EN PARALELO)
   ========================================== */
window.activeStructureZone = null;
let expandedSection=null;
function weightMode(sec){return sec.weight===true?'auto':typeof sec.weight==='number'&&sec.weight>0?'proportional':'fixed';}
function weightSummary(sec){return weightMode(sec)==='fixed'?'Fijo':weightMode(sec)==='auto'?'Flexible':'Peso '+sec.weight;}
function weightControl(sec,onChange=()=>{}) {
    const wrap=document.createElement('div');wrap.className='cv-weight-control';
    const title=document.createElement('div');title.className='cv-control-label';title.textContent='Espacio';
    const modes=document.createElement('div');modes.className='cv-weight-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','Distribución de espacio');
    const hints={fixed:'Solo el espacio necesario.',auto:'Se adapta al espacio disponible.',proportional:'Más peso = más prioridad de espacio.'};
    const hint=document.createElement('p');hint.className='cv-control-hint';
    const stepper=document.createElement('div');stepper.className='cv-weight-number';
    const minus=document.createElement('button'),plus=document.createElement('button'),input=document.createElement('input');
    minus.type=plus.type='button';minus.textContent='−';plus.textContent='+';
    minus.setAttribute('aria-label','Reducir peso');plus.setAttribute('aria-label','Aumentar peso');
    input.type='number';input.inputMode='numeric';input.min=1;input.max=99;input.step=1;input.setAttribute('aria-label','Peso de la sección');
    input.value=weightMode(sec)==='proportional'?sec.weight:1;
    const clamp=n=>Math.min(99,Math.max(1,Math.round(Number(n)||1)));
    function update(){
        const mode=weightMode(sec);
        modes.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
        stepper.hidden=mode!=='proportional';hint.textContent=hints[mode];
    }
    function apply(value){sec.weight=value;if(typeof value==='number'&&value>0)input.value=value;update();saveConfig();onChange();}
    for(const [mode,label] of [['fixed','Fijo'],['auto','Flexible'],['proportional','Peso']]){
        const b=document.createElement('button');b.type='button';b.dataset.mode=mode;b.textContent=label;
        b.onclick=()=>apply(mode==='fixed'?0:mode==='auto'?true:clamp(input.value));modes.append(b);
    }
    minus.onclick=()=>apply(clamp(Number(input.value)-1));plus.onclick=()=>apply(clamp(Number(input.value)+1));
    input.onchange=()=>apply(clamp(input.value));
    stepper.append(minus,input,plus);wrap.append(title,modes,stepper,hint);update();return wrap;
}
window.setStructureZone = function(zone){
    window.activeStructureZone=zone;expandedSection=null;
    document.querySelectorAll('[data-structure-zone]').forEach(button=>{
        button.classList.toggle('active',button.dataset.structureZone===zone);
        button.setAttribute('aria-pressed',String(button.dataset.structureZone===zone));
    });
    renderStructureList();
};
function openStructureModal(fromDesign=false) {
    window.CVDocuments?.showCV();
    if(window.CVATS?.isActive()){
        const order=['Perfil y contacto',...window.CVATS.readingOrder()];
        showModal(`<div class="modal-header"><h2>Estructura ATS</h2><button class="btn-close" onclick="closeModal()">×</button></div>
        <div class="modal-body">${designHeading('reading','Orden de lectura',window.CVATS.settings().editorial?'Lectura de la cabecera, columna principal y columna secundaria. Los datos ocultos no se incluyen.':'Lectura de arriba abajo. Los datos ocultos no se incluyen.') }
        <div class="cv-ats-order">${order.map((label,i)=>`<div><span>${i+1}</span>${String(label).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</div>`).join('')}</div>
        <button type="button" class="cv-editor-link" onclick="window.CVCloud.showContent()"><span><strong>Editar contenido</strong></span><span aria-hidden="true">›</span></button></div>
        <div class="modal-footer cv-panel-footer"><button type="button" class="modal-btn" onclick="closeModal()">Ver CV</button></div>`,'btn-structure',fromDesign?{back:()=>openGeneralSettingsModal(typeof fromDesign==='string'?fromDesign:'layout'),backLabel:'Volver a '+(fromDesign==='presentation'?'Presentación':'Diseño')}:{});
        bindDesignInfo(document.getElementById('general-settings-modal'));return;
    }
    const plan=window.CVLayouts.resolveLayout(window.CVConfig);
    if(!plan.areaNames.includes(window.activeStructureZone))window.activeStructureZone=plan.areaNames[0];
    expandedSection=null;
    const short={top:'Cabecera',sidebar:'Lateral',main:'Principal'};
    const html=`
        <div class="modal-header"><h2>Estructura</h2><button class="btn-close" onclick="closeModal()">×</button></div>
        <nav class="cv-panel-nav cv-zone-nav" aria-label="Zonas del CV">
            ${plan.areas.map(zone=>`<button type="button" class="cv-panel-tab zone-tab-btn" data-structure-zone="${zone.id}" aria-pressed="${zone.id===window.activeStructureZone}">${short[zone.id]||zone.label}<small data-zone-count="${zone.id}"></small></button>`).join('')}
        </nav>
        <div class="modal-body cv-structure-panel">
            <div class="cv-editor-section-label"><span>${plan.variant.name}</span></div>
            <div id="structure-sections-list" class="cv-structure-list"></div>
        </div>
        <div class="modal-footer cv-panel-footer"><span class="cv-panel-autosave">Guardado automático</span><button type="button" class="modal-btn" onclick="closeModal()">Ver CV</button></div>`;
    showModal(html,'btn-structure',fromDesign?{back:()=>openGeneralSettingsModal(typeof fromDesign==='string'?fromDesign:'layout'),backLabel:'Volver a '+(fromDesign==='presentation'?'Presentación':'Diseño')}:{});
    document.querySelectorAll('[data-structure-zone]').forEach(button=>button.onclick=()=>window.setStructureZone(button.dataset.structureZone));
    renderStructureList();
}
function renderStructureList(){
    const list=document.getElementById('structure-sections-list');if(!list)return;
    const config=window.CVConfig,plan=window.CVLayouts.resolveLayout(config),activeZone=window.activeStructureZone||plan.areaNames[0];
    const sections=plan.sections.filter(e=>e.area===activeZone).map(e=>e.section);
    for(const area of plan.areas){
        const counter=document.querySelector('[data-zone-count="'+area.id+'"]');
        if(counter)counter.textContent=plan.sections.filter(e=>e.area===area.id&&!e.section.disabled).length;
    }
    list.replaceChildren();
    function item(sec,index){
        const card=document.createElement('div');card.className='cv-struct-card'+(sec.disabled?' is-disabled':'');
        const head=document.createElement('div');head.className='cv-struct-head';
        const expand=document.createElement('button');expand.type='button';expand.className='cv-struct-open';expand.setAttribute('aria-expanded',String(expandedSection===sec.id));
        const name=document.createElement('strong');name.textContent=sectionNames[sec.id]||sec.id;
        const summary=document.createElement('small');summary.textContent=sec.disabled?'Oculto':weightSummary(sec);
        const info=document.createElement('span');info.className='cv-struct-info';info.append(name,summary);
        const chevron=document.createElement('span');chevron.className='cv-editor-chevron';chevron.textContent='⌄';chevron.setAttribute('aria-hidden','true');
        expand.append(info,chevron);
        const toggle=document.createElement('label');toggle.className='cv-editor-switch';
        const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=!sec.disabled;checkbox.setAttribute('aria-label','Mostrar '+name.textContent);
        const slider=document.createElement('span');toggle.append(checkbox,slider);
        checkbox.onchange=()=>{sec.disabled=!checkbox.checked;saveConfig();renderStructureList();};
        head.append(expand,toggle);
        const body=document.createElement('div');body.className='cv-struct-body';body.hidden=expandedSection!==sec.id;
        expand.onclick=()=>{
            const next=expandedSection===sec.id?null:sec.id;
            expandedSection=next;
            for(const other of list.querySelectorAll('.cv-struct-card')){
                const isOpen=other.dataset.section===next;
                other.querySelector('.cv-struct-open').setAttribute('aria-expanded',String(isOpen));
                other.querySelector('.cv-struct-body').hidden=!isOpen;
            }
            if(next)revealEditorCard(card);
        };
        const position=document.createElement('div');position.className='cv-struct-position';
        const positionText=document.createElement('span');positionText.textContent='Orden · '+(index+1)+' de '+sections.length;
        const up=document.createElement('button'),down=document.createElement('button');up.type=down.type='button';
        up.textContent='↑';down.textContent='↓';up.setAttribute('aria-label','Mover '+name.textContent+' arriba');down.setAttribute('aria-label','Mover '+name.textContent+' abajo');
        up.disabled=index===0;down.disabled=index===sections.length-1;
        up.onclick=()=>{window.CVLayouts.reorderSection(config,sec.id,-1);saveConfig();renderStructureList();};
        down.onclick=()=>{window.CVLayouts.reorderSection(config,sec.id,1);saveConfig();renderStructureList();};
        position.append(positionText,up,down);body.append(position);
        if(plan.areas.length>1){
            const row=document.createElement('label');row.className='cv-struct-location';
            const title=document.createElement('span');title.textContent='Ubicación';
            const select=document.createElement('select');select.className='dynamic-select';select.setAttribute('aria-label','Ubicación de '+name.textContent);
            plan.areas.forEach(z=>{const option=document.createElement('option');option.value=z.id;option.textContent=z.label;select.append(option);});
            select.value=activeZone;
            select.onchange=()=>{window.CVLayouts.moveSection(config,sec.id,select.value);saveConfig();window.setStructureZone(select.value);expandedSection=sec.id;renderStructureList();};
            row.append(title,select);body.append(row);
        }
        body.append(weightControl(sec,()=>{summary.textContent=sec.disabled?'Oculto':weightSummary(sec);}));
        card.dataset.section=sec.id;card.append(head,body);return card;
    }
    sections.forEach((sec,index)=>list.append(item(sec,index)));
    if(expandedSection)revealEditorCard([...list.children].find(el=>el.dataset.section===expandedSection));
    if(!sections.length){const empty=document.createElement('p');empty.className='cv-editor-empty';empty.textContent='No hay secciones en esta zona.';list.append(empty);}
}

function saveConfig() {
    window.CVCloud.queueSave();
    window.refreshCV();
    triggerSaveAnimation();
}

/* ==========================================
   MODAL 3: DATOS DE SECCIÓN (CON ACORDEONES/COLLAPSIBLES)
   ========================================== */
function sectionPresentationControls(sectionId,root) {
    const sec=window.CVConfig.sections.find(s=>s.id===sectionId);
    if(!sec)return;
    const settings=document.getElementById('section-placement-controls');
    const appearance=document.createElement('div');appearance.className='cv-section-format-panel';
    const current=()=>window.CVDisplays.mode(sec);
    const variants=window.CVDisplays.options(sectionId);
    const density=document.createElement('div');density.className='cv-section-density';
    const densityTitle=document.createElement('span');densityTitle.className='cv-control-label';densityTitle.textContent='Densidad';
    const densityModes=document.createElement('div');densityModes.className='cv-weight-modes';densityModes.setAttribute('role','group');densityModes.setAttribute('aria-label','Densidad');
    for(const [id,label] of [['detailed','Estándar'],['compact','Compacto']]){
        const b=document.createElement('button');b.type='button';b.dataset.densityChoice=id;b.textContent=label;b.setAttribute('aria-pressed',String((sec.mode==='compact'?'compact':'detailed')===id));
        b.onclick=()=>{sec.mode=id;densityModes.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));saveConfig();};densityModes.append(b);
    }
    density.append(densityTitle,densityModes);
    const title=document.createElement('div');title.className='cv-section-format-heading';
    const heading=document.createElement('strong');heading.textContent='Formato visual';
    const previewHint=document.createElement('small');previewHint.className='cv-display-peek-hint';previewHint.textContent='Ojo o pulsación larga: previsualizar';
    title.append(heading,previewHint);
    const options=document.createElement('div');options.className='cv-display-list';
    const updateButtons=()=>options.querySelectorAll('[data-display]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.display===current())));
    for(const variant of variants){
        const tile=document.createElement('div');tile.className='cv-display-tile';
        const button=document.createElement('button');button.type='button';button.className='cv-display-select';button.dataset.display=variant.id;button.setAttribute('aria-pressed',String(current()===variant.id));
        const diagram=document.createElement('span');diagram.className='cv-display-mini';diagram.dataset.diagram=variant.diagram;diagram.setAttribute('aria-hidden','true');
        for(let i=0;i<4;i++)diagram.append(document.createElement('i'));
        const copy=document.createElement('span');copy.className='cv-display-copy';
        const label=document.createElement('strong');label.textContent=variant.label;
        const description=document.createElement('small');description.textContent=variant.description;
        copy.append(label,description);
        const check=document.createElement('span');check.className='cv-display-check';check.setAttribute('aria-hidden','true');check.textContent='✓';
        button.append(diagram,copy,check);button.setAttribute('aria-description','Mantén pulsado o Mayús+Enter para ver sin aplicar');
        window.CVFormatPreview?.bind(button,sectionId,variant.id,variant.label);
        button.onclick=()=>{if(current()===variant.id)return;if(variant.id==='auto')delete sec.display;else sec.display=variant.id;updateButtons();settings.querySelectorAll('[data-auto-only]').forEach(n=>n.hidden=current()!=='auto');saveConfig();};
        const eye=document.createElement('button');eye.type='button';eye.className='cv-display-eye';eye.setAttribute('aria-label','Vista previa de '+variant.label);
        eye.title='Ver sin aplicar';eye.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.7"/></svg>';
        eye.onclick=()=>window.CVFormatPreview.open(sectionId,variant.id,variant.label,false,eye);
        tile.append(button,eye);options.append(tile);
    }
    appearance.append(density,title,options);root.append(appearance);
    const advanced=settings;
    const fitHint=document.createElement('small');fitHint.className='cv-control-hint';fitHint.textContent='Ajuste A4 automático. Los detalles secundarios pueden resumirse, sin borrar datos.';
    const space=document.createElement('div');space.className='cv-editor-card';space.append(weightControl(sec));advanced.append(space);
    const placement=document.createElement('div');placement.className='cv-editor-card';advanced.append(placement);
    const plan=window.CVLayouts.resolveLayout(window.CVConfig),area=plan.sections.find(e=>e.section.id===sectionId)?.area;
    if(plan.areas.length>1){
        const location=document.createElement('label');location.className='cv-struct-location';
        const label=document.createElement('span');label.textContent='Zona del CV';
        const select=document.createElement('select');select.className='dynamic-select';select.setAttribute('aria-label','Zona del CV');
        for(const z of plan.areas){const opt=document.createElement('option');opt.value=z.id;opt.textContent=z.label;select.append(opt);}
        select.value=area;select.onchange=()=>{window.CVLayouts.moveSection(window.CVConfig,sectionId,select.value);saveConfig();};location.append(label,select);placement.append(location);
    }
    const visibility=document.createElement('label');visibility.className='cv-editor-check';
    const show=document.createElement('input');show.type='checkbox';show.checked=!sec.disabled;show.dataset.sectionShow='true';show.onchange=()=>{sec.disabled=!show.checked;const peer=document.querySelector('[data-content-section-show]');if(peer)peer.checked=show.checked;saveConfig();};
    visibility.append(show,document.createTextNode('Mostrar en el CV'));placement.append(visibility);
    if(sectionId==='experience'||sectionId==='education'){
        const total=()=>window.CVVisibility.visibleSectionData(sec,window.CVSectionsData?.[sectionId]||{})?.[sectionId]?.length||0;
        const limit=document.createElement('div');limit.className='cv-section-limit';
        const label=document.createElement('label');label.textContent='Elementos visibles';label.htmlFor='cv-section-visible-limit';
        const input=document.createElement('input');input.id=label.htmlFor;input.type='number';input.inputMode='numeric';input.min=1;input.max=99;input.value=sec.maxItems||'';input.placeholder='Todos';input.className='dynamic-input';
        const controls=document.createElement('div');controls.className='cv-limit-controls';
        const all=document.createElement('button');all.type='button';all.textContent='Todos';
        const count=document.createElement('small');count.className='cv-control-hint';
        const sync=()=>{input.value=sec.maxItems||'';all.setAttribute('aria-pressed',String(!sec.maxItems));const n=total();count.textContent=n?Math.min(sec.maxItems||n,n)+' de '+n+' elementos':'Ningún elemento visible';};
        input.onchange=()=>{if(!input.value)delete sec.maxItems;else sec.maxItems=Math.max(1,Math.min(99,Math.round(Number(input.value)||1)));sync();saveConfig();};
        all.onclick=()=>{if(!sec.maxItems)return;delete sec.maxItems;sync();saveConfig();};
        controls.append(input,all);limit.append(label,controls,count);sync();placement.append(limit);root.addEventListener('cv-content-visibility-changed',sync);
    }
    if(sectionId==='experience'){
        const detailOptions=document.createElement('details');detailOptions.className='cv-section-extra';
        const detailSummary=document.createElement('summary');detailSummary.textContent='Detalle de los puestos';detailOptions.append(detailSummary);
        const timeline=document.createElement('label');timeline.className='cv-editor-check';timeline.dataset.autoOnly='';timeline.hidden=current()!=='auto';
        const field=window.CVInfographic?.enabled(window.CVConfig.layout)?'infographicTimeline':'showJourney';
        const check=document.createElement('input');check.type='checkbox';check.checked=sec[field]!==false;check.onchange=()=>{sec[field]=check.checked;saveConfig();};
        timeline.append(check,document.createTextNode('Mostrar línea temporal'));detailOptions.append(timeline);
        if(window.CVInfographic?.enabled(window.CVConfig.layout)&&window.CVLayouts.resolveLayout(window.CVConfig).variant.id==='header'){
            const detail=document.createElement('label');detail.className='cv-struct-location';
            const title=document.createElement('span');title.textContent='Puestos con descripción (modo compacto)';
            const count=document.createElement('input');count.type='number';count.inputMode='numeric';count.min=0;count.max=99;count.value=sec.infographicDetailCount??3;count.className='dynamic-input';
            count.onchange=()=>{sec.infographicDetailCount=Math.max(0,Math.min(99,Math.round(Number(count.value)||0)));count.value=sec.infographicDetailCount;saveConfig();};
            detail.append(title,count);detailOptions.append(detail);
            const tags=document.createElement('label');tags.className='cv-editor-check';tags.dataset.autoOnly='';tags.hidden=current()!=='auto';
            const showTags=document.createElement('input');showTags.type='checkbox';showTags.checked=sec.infographicShowRoleTags===true;
            showTags.onchange=()=>{sec.infographicShowRoleTags=showTags.checked;saveConfig();};
            tags.append(showTags,document.createTextNode('Mostrar etiquetas de cada puesto (modo compacto)'));detailOptions.append(tags);
        }
        if(detailOptions.children.length===2){detailOptions.dataset.autoOnly='';detailOptions.hidden=current()!=='auto';}
        advanced.append(detailOptions);
    }
    if(sectionId==='executive-highlights'&&window.CVInfographic?.enabled(window.CVConfig.layout)){
        const impact=document.createElement('details');impact.className='cv-section-extra';const title=document.createElement('summary');title.textContent='Texto breve del impacto visual';impact.append(title);
        const items=window.CVSectionsData?.['executive-highlights']?.highlights||[];
        items.forEach(item=>{
            const label=document.createElement('label');label.className='cv-evidence-field';label.textContent=item.label;
            const input=document.createElement('textarea');input.className='dynamic-input';input.rows=2;input.maxLength=180;input.placeholder=item.text||'';
            input.value=(sec.infographicMetricBriefs||[]).find(x=>x.label===item.label)?.text||'';
            input.onchange=()=>{sec.infographicMetricBriefs=(sec.infographicMetricBriefs||[]).filter(x=>x.label!==item.label);if(input.value.trim())sec.infographicMetricBriefs.push({label:item.label,text:input.value.trim()});saveConfig();};
            label.append(input);impact.append(label);
        });
        advanced.append(impact);
    }
    advanced.append(fitHint);
}
function openDataEditorModal(sectionId,tab='data',openPath=null,previousScroll=0,fromATSDesign=false) {
    window.CVDocuments?.showCV();
    const atsMode=window.CVATS?.isActive();if(atsMode)tab='data';
    const sectionNameStr=fromATSDesign===true?'Descripciones ATS':sectionNames[sectionId]||sectionId.toUpperCase();
    const html=`
        <div class="modal-header"><h2>${sectionNameStr}</h2><button class="btn-close" onclick="closeModal()">×</button></div>
        ${atsMode?'':editorTabs([['data','Contenido'],['presentation','Formato'],['settings','Ajustes']],tab)}
        <div class="modal-body" data-panel-page="data" ${tab==='data'?'':'hidden'}>
            <div id="section-data-fields-container"></div>
        </div>
        <div class="modal-body" data-panel-page="presentation" ${tab==='presentation'?'':'hidden'}>
            <div id="section-presentation-controls"></div>
        </div>
        ${atsMode?'':'<div class="modal-body" data-panel-page="settings" '+(tab==='settings'?'':'hidden')+'><div id="section-placement-controls"></div></div>'}
        <div class="modal-footer cv-panel-footer"><span class="cv-panel-autosave">Guardado automático</span><button type="button" class="modal-btn" onclick="closeModal()">Ver CV</button></div>`;
    showModal(html,'btn-content',{back:fromATSDesign===true?()=>openATSDesign('content'):()=>window.CVCloud.showContent(fromATSDesign==='design-content'),backLabel:'Volver a Contenido'});
    document.getElementById('general-settings-modal').classList.add('cv-section-editor');
    const form=document.getElementById('section-data-fields-container'),data=window.CVSectionsData[sectionId];
    if(atsMode&&sectionId==='experience'){const hint=document.createElement('p');hint.className='cv-control-hint';hint.textContent=window.CVATS.settings().scope==='essential'?'En Esencial, los primeros puestos llevan resumen automático; escribe uno propio para destacar también un puesto anterior. Tu texto completo no cambia.':'Los resúmenes se usan en modo Breve y no cambian tu descripción completa. Si no escribes uno, se usa una frase del original.';form.append(hint);}
    if(atsMode&&sectionId==='profile'){
        const group=document.createElement('div');group.className='form-group-dynamic cv-ats-role-editor';
        const label=document.createElement('label');label.className='field-label';label.textContent='Titular profesional ATS';label.htmlFor='cv-ats-headline';
        const input=document.createElement('input');input.type='text';input.id='cv-ats-headline';input.className='dynamic-input';
        input.placeholder=window.CVATS.suggestHeadline();input.value=window.CVATS.settings().headline;
        const hint=document.createElement('small');hint.className='cv-control-hint';hint.textContent='Un solo titular. Si lo dejas vacío se usa el primero de tu perfil. No cambia el CV visual.';
        input.onchange=()=>{if(input.value.trim())window.CVConfig.layout.atsHeadline=input.value.trim();else delete window.CVConfig.layout.atsHeadline;window.CVCloud.queueSave();window.refreshCV();};
        group.append(label,input,hint);form.append(group);
    }
    if(data){
        const cfg=window.CVConfig.sections.find(s=>s.id===sectionId);
        if(!atsMode&&cfg){
            const label=document.createElement('label');label.className='cv-editor-check cv-content-section-show';
            const check=document.createElement('input');check.type='checkbox';check.checked=!cfg.disabled;check.dataset.contentSectionShow='true';
            check.onchange=()=>{cfg.disabled=!check.checked;const peer=document.querySelector('[data-section-show]');if(peer)peer.checked=check.checked;saveConfig();};
            label.append(check,document.createTextNode('Mostrar sección en CV visual'));form.append(label);
        }
        if(fromATSDesign!==true&&Object.values(data).some(Array.isArray)){
            const hint=document.createElement('p');hint.className='cv-control-hint cv-visibility-hint';hint.textContent='Pulsa el ojo para ocultar o recuperar elementos sin borrarlos (Visual y ATS).';form.append(hint);
        }
        generatePremiumFormFields(data,form,[],sectionId,openPath,fromATSDesign);
    }
    if(!atsMode)sectionPresentationControls(sectionId,document.getElementById('section-presentation-controls'));
    const scroll=document.querySelector('#general-settings-modal .cv-panel-scroll');
    if(previousScroll&&scroll)scroll.scrollTop=previousScroll;
    if(openPath){const card=[...form.querySelectorAll('[data-item-path]')].find(el=>el.dataset.itemPath===JSON.stringify(openPath));if(card)revealEditorCard(card);}
}
const fieldNames={
    name:'Nombre',roles:'Perfiles profesionales',role:'Puesto o función',company:'Empresa',dates:'Periodo',description:'Descripción',
    text:'Texto completo',visualText:'Texto breve (diseño infográfico)',label:'Título',degree:'Titulación',school:'Centro',year:'Año',tags:'Etiquetas',category:'Categoría',items:'Elementos',
    skills:'Competencias',experience:'Trayectoria',education:'Formación',initiatives:'Iniciativas',highlights:'Hitos',languages:'Idiomas',
    code:'Nivel',pct:'Dominio (%)',organization:'Organización',email:'Correo',phone:'Teléfono',location:'Ubicación',linkedin:'LinkedIn',
    github:'GitHub',photo:'Ruta de la foto',headline:'Titular',title:'Título',institution:'Institución'
};
function fieldLabel(key){return fieldNames[key]||key.replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());}
function newArrayItem(key,items){
    const schemas={experience:{role:'',company:'',dates:'',description:'',tags:''},education:{degree:'',school:'',year:'',tags:''},initiatives:{role:'',organization:''},highlights:{label:'',text:''},skills:{category:'',items:[]},languages:{name:'',code:'',pct:0},roles:''};
    const exemplar=items.find(item=>typeof item==='object'&&item!==null);
    if(exemplar)return Object.fromEntries(Object.entries(exemplar).map(([k,v])=>[k,Array.isArray(v)?[]:typeof v==='number'?0:typeof v==='boolean'?false:typeof v==='object'&&v!==null?{}:'']));
    if(Object.hasOwn(schemas,key))return structuredClone(schemas[key]);
    return items.some(v=>typeof v==='number')?0:'';
}
function extractItemHeaderTitle(item,defaultTitle){
    if(typeof item!=='object'||item===null)return String(item)||defaultTitle;
    for(const key of ['role','degree','category','title','name','label','company','organization','institution','idioma','skill']){
        if(typeof item[key]==='string'&&item[key].trim())return item[key].trim();
    }
    return defaultTitle;
}
function contentVisibilityControl(sectionId,path,target,onUpdate){
    const button=document.createElement('button');button.type='button';button.className='cv-content-visibility';
    const visibility=window.CVVisibility,section=()=>window.CVConfig.sections.find(s=>s.id===sectionId),data=()=>window.CVSectionsData[sectionId];
    const draw=()=>{
        const hidden=visibility.isContentHidden(section(),data(),path);
        button.dataset.hidden=String(hidden);target.dataset.contentHidden=String(hidden);
        button.setAttribute('aria-label',hidden?'Mostrar en el CV':'Ocultar del CV');button.title=hidden?'Mostrar en el CV':'Ocultar del CV';
        button.setAttribute('aria-pressed',String(hidden));
        button.innerHTML=hidden
            ?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M9.9 5.2A10.7 10.7 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3 3.8M6.5 6.5C3.6 8.6 2 12 2 12s4 7 10 7a10 10 0 0 0 4.1-.9"/></svg>'
            :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    };
    button.onclick=e=>{e.preventDefault();e.stopPropagation();visibility.toggleContent(section(),data(),path);draw();onUpdate();document.getElementById('section-presentation-controls')?.dispatchEvent(new Event('cv-content-visibility-changed'));};
    draw();return button;
}
function generatePremiumFormFields(obj,parent,pathKeys,sectionId,openPath=null,fromATSDesign=false){
    if(typeof obj!=='object'||obj===null)return;
    const sec=()=>window.CVConfig.sections.find(s=>s.id===sectionId);
    const data=()=>window.CVSectionsData[sectionId];
    const visibility=window.CVVisibility;
    const capture=()=>visibility.hiddenPaths(sec(),data());
    const reanchor=paths=>visibility.setHiddenPaths(sec(),data(),paths);
    const save=()=>{window.CVCloud.queueSave();window.refreshSection(sectionId);};
    const pathMatches=path=>Array.isArray(openPath)&&path.every((v,i)=>openPath[i]===v);
    const atsRole=sectionId==='experience'&&pathKeys[0]==='experience'&&pathKeys.length===2;
    for(const [key,val] of Object.entries(obj)){
        if(atsRole&&['atsDescription','atsOmitDescription'].includes(key))continue;
        if(sectionId==='languages'&&window.CVATS?.isActive()&&window.CVATS.isLanguageDecoration(key))continue;
        if(fromATSDesign===true&&sectionId==='experience'&&pathKeys.length===0&&key!=='experience')continue;
        const path=[...pathKeys,key],labelText=fieldLabel(key);
        const group=document.createElement('div');group.className='form-group-dynamic';
        if(typeof val==='string'||typeof val==='number'||typeof val==='boolean'){
            const label=document.createElement('label');label.className='field-label';label.textContent=atsRole&&key==='description'?'Descripción completa':labelText;
            const multiline=typeof val==='string'&&(val.length>70||['description','text','summary'].includes(key));
            const input=document.createElement(multiline?'textarea':'input');
            input.id='cv-field-'+sectionId+'-'+path.map(v=>String(v).replace(/[^a-zA-Z0-9_-]/g,'-')).join('-');label.htmlFor=input.id;
            if(multiline)input.rows=4;
            else input.type=typeof val==='number'?'number':typeof val==='boolean'?'checkbox':key==='email'?'email':key==='phone'?'tel':'text';
            if(typeof val==='boolean')input.checked=val;else input.value=val;
            input.className='dynamic-input';
            input.onchange=()=>{
                const value=typeof val==='number'?Number(input.value):typeof val==='boolean'?input.checked:input.value;
                if(typeof value==='number'&&!Number.isFinite(value))return;
                const hiddenBefore=capture();
                const identity=atsRole&&['role','company','dates'].includes(key);
                if(identity&&window.CVATS?.editJobIdentity){
                    if(!window.CVATS.editJobIdentity(obj,key,value)){
                        input.setCustomValidity('Otro puesto usa esos mismos datos ATS. Modifica el puesto o periodo antes de volver a intentarlo.');
                        input.reportValidity();input.value=obj[key];input.setCustomValidity('');return;
                    }
                }else updateNestedValue(window.CVSectionsData[sectionId],path,value);
                reanchor(hiddenBefore);
                const card=input.closest('.array-item');
                if(card){
                    const head=card.querySelector(':scope > .cv-array-item-top .array-item-title');
                    if(head)head.textContent=extractItemHeaderTitle(obj,head.textContent);
                    if(atsRole&&(identity||key==='description'))card.querySelector('.cv-ats-role-editor')?.dispatchEvent(new Event('cv-ats-source-changed'));
                }
                save();
            };
            group.append(label,input);parent.append(group);
        }else if(Array.isArray(val)){
            const label=document.createElement('div');label.className='cv-editor-section-label';label.textContent=labelText;
            const count=document.createElement('small');
            const updateCount=()=>{const hidden=val.filter((_,idx)=>visibility.isContentHidden(sec(),data(),[...path,idx])).length;count.textContent=hidden?(val.length-hidden)+' de '+val.length+' visibles':String(val.length);};
            updateCount();label.append(count);
            group.append(label);
            const array=document.createElement('div');array.className='array-container cv-edit-array';
            const reopen=(p=null)=>{const scroll=document.querySelector('#general-settings-modal .cv-panel-scroll')?.scrollTop||0;openDataEditorModal(sectionId,'data',p,scroll,fromATSDesign);};
            val.forEach((item,idx)=>{
                const itemPath=[...path,idx];
                const remove=document.createElement('button');remove.type='button';remove.className='cv-inline-delete';remove.setAttribute('aria-label','Eliminar '+extractItemHeaderTitle(item,'elemento '+(idx+1)));remove.textContent='Eliminar';
                remove.onclick=e=>{e.preventDefault();e.stopPropagation();if(!confirm('¿Eliminar este elemento del CV?'))return;const hiddenBefore=capture();val.splice(idx,1);reanchor(visibility.pathsAfterArrayDelete(hiddenBefore,path,idx));save();reopen(pathKeys);};
                if(typeof item!=='object'||item===null){
                    if(fromATSDesign===true){const row=document.createElement('div');row.className='cv-editor-empty';row.textContent=String(item??'');array.append(row);return;}
                    const row=document.createElement('div');row.className='cv-primitive-row';
                    const input=document.createElement('input');input.className='dynamic-input';input.type=typeof item==='number'?'number':'text';input.value=String(item??'');input.setAttribute('aria-label',labelText+' '+(idx+1));
                    input.onchange=()=>{const v=typeof item==='number'?Number(input.value):input.value;if(typeof v==='number'&&!Number.isFinite(v))return;const hiddenBefore=capture();val[idx]=v;reanchor(hiddenBefore);save();};row.append(input,contentVisibilityControl(sectionId,itemPath,row,()=>{updateCount();save();}),remove);array.append(row);return;
                }
                const card=document.createElement('div');card.className='array-item'+(pathMatches(itemPath)?'':' collapsed');card.dataset.itemPath=JSON.stringify(itemPath);
                const header=document.createElement('button');header.type='button';header.className='array-item-header';header.setAttribute('aria-expanded',String(pathMatches(itemPath)));
                const title=document.createElement('span');title.className='array-item-title';title.textContent=extractItemHeaderTitle(item,'Elemento '+(idx+1));
                const caret=document.createElement('span');caret.className='cv-editor-chevron';caret.textContent='⌄';caret.setAttribute('aria-hidden','true');header.append(title,caret);
                const headerRow=document.createElement('div');headerRow.className='cv-array-item-top';
                headerRow.append(header,contentVisibilityControl(sectionId,itemPath,card,()=>{updateCount();save();}));
                const hiddenBadge=document.createElement('small');hiddenBadge.className='cv-array-hidden-badge';hiddenBadge.textContent='Oculto';header.insertBefore(hiddenBadge,caret);
                const body=document.createElement('div');body.className='array-item-body';
                header.onclick=()=>{const open=card.classList.contains('collapsed');for(const sibling of array.children){if(sibling===card)continue;sibling.classList.add('collapsed');sibling.querySelector(':scope > .cv-array-item-top > .array-item-header')?.setAttribute('aria-expanded','false');}card.classList.toggle('collapsed',!open);header.setAttribute('aria-expanded',String(open));if(open)revealEditorCard(card);};
                if(sectionId==='experience'&&key==='experience'&&window.CVATS?.isActive())body.append(atsRoleEditor(item,idx,save,change=>{const before=capture();change();reanchor(before);}));
                if(fromATSDesign!==true){
                    generatePremiumFormFields(item,body,itemPath,sectionId,openPath,fromATSDesign);
                    const actions=document.createElement('div');actions.className='cv-array-actions';actions.append(remove);body.append(actions);
                }
                card.append(headerRow,body);array.append(card);
            });
            const add=document.createElement('button');add.type='button';add.className='btn-add-item';add.textContent='+ Añadir';
            add.onclick=()=>{const hiddenBefore=capture();val.push(newArrayItem(key,val));reanchor(hiddenBefore);save();reopen([...path,val.length-1]);};
            group.append(array);if(fromATSDesign!==true)group.append(add);parent.append(group);
        }else if(typeof val==='object'&&val!==null){
            const label=document.createElement('div');label.className='cv-editor-section-label';label.textContent=labelText;
            const nested=document.createElement('div');nested.className='form-object-container';
            generatePremiumFormFields(val,nested,path,sectionId,openPath,fromATSDesign);group.append(label,nested);parent.append(group);
        }
    }
}
function atsRoleEditor(item,index,save,mutate=fn=>fn()){
    const root=document.createElement('div');root.className='cv-ats-role-editor';
    const fields=document.createElement('div');fields.className='cv-ats-job-fields';
    const jobInputs={};
    for(const [fieldName,labelText] of [['title','Puesto ATS'],['employer','Empresa ATS'],['location','Ubicación (opcional)'],['context','Especialización / contexto']]){
        const wrap=document.createElement('label');wrap.className='field-label';wrap.textContent=labelText;
        const input=document.createElement('input');input.className='dynamic-input';input.type='text';input.maxLength=180;jobInputs[fieldName]=input;
        // Look up the current identity at save time, even if the source fields
        // were just edited while this same modal stayed open.
        input.onchange=()=>{window.CVATS.setJobOverride(item,fieldName,input.value);save();};
        wrap.append(input);fields.append(wrap);
    }
    const dates=document.createElement('small');dates.className='cv-control-hint';fields.append(dates);root.append(fields);
    const refreshIdentity=()=>{
        const job=window.CVATS.jobFields(item),key=window.CVATS.jobKey(item);
        const current=(window.CVATS.settings().jobs||[]).find(x=>x.key===key)||{};
        for(const [fieldName,input] of Object.entries(jobInputs))input.value=typeof current[fieldName]==='string'?current[fieldName]:job[fieldName]||'';
        dates.textContent='Fechas ATS: '+(job.dates||'sin periodo');
    };
    refreshIdentity();
    root.addEventListener('cv-ats-source-changed',refreshIdentity);

    const label=document.createElement('label');label.className='field-label';label.textContent='Descripción breve ATS';
    const field=document.createElement('textarea');field.className='dynamic-input';field.rows=3;field.id='cv-ats-description-'+index;label.htmlFor=field.id;
    field.value=typeof item.atsDescription==='string'?item.atsDescription:'';
    const actions=document.createElement('div');actions.className='cv-ats-role-actions';
    const status=document.createElement('small');status.className='cv-control-hint';
    const use=document.createElement('button');use.type='button';use.className='cv-ats-use-suggestion';use.textContent='Usar propuesta';
    const toggle=document.createElement('label');toggle.className='cv-editor-check cv-ats-omit';
    const check=document.createElement('input');check.type='checkbox';check.checked=item.atsOmitDescription===true;
    toggle.append(check,document.createTextNode('Omitir descripción en ATS'));
    const update=()=>{
        const proposed=window.CVATS.suggestDescription(item.description);
        field.placeholder=proposed||'Escribe una descripción breve';
        status.textContent=field.value.trim()?field.value.trim().length+' caracteres · texto propio':window.CVATS.settings().scope==='essential'&&index>=window.CVATS.recentRoleLimit?'Sin texto en Esencial':proposed?'Propuesta automática del original':'Sin descripción';
        field.disabled=check.checked;use.disabled=check.checked||!proposed;
    };
    field.oninput=update;
    field.onchange=()=>{mutate(()=>{if(field.value.trim())item.atsDescription=field.value.trim();else delete item.atsDescription;});save();update();};
    use.onclick=()=>{field.value=window.CVATS.suggestDescription(item.description);field.dispatchEvent(new Event('change'));};
    check.onchange=()=>{mutate(()=>{if(check.checked)item.atsOmitDescription=true;else delete item.atsOmitDescription;});save();update();};
    root.addEventListener('cv-ats-source-changed',update);
    actions.append(status,use);root.append(label,field,actions,toggle);update();return root;
}
function updateNestedValue(obj,path,value){
    let current=obj;
    for(let i=0;i<path.length-1;i++)current=current[path[i]];
    current[path[path.length-1]]=value;
}

/* ==========================================
   MODAL 4: BACKUPS Y EXPORTACIÓN
   ========================================== */
function openBackupsModal() {
    const html = `
        <div class="modal-header">
            <h2>Archivo del CV</h2>
            <button class="btn-close" onclick="closeModal()">×</button>
        </div>
        <div class="modal-body" style="display:flex; flex-direction:column; gap:16px;">
            <p class="modal-desc-text">Tus cambios se guardan en la base de datos. Puedes exportar una copia JSON o importar otra configuración sin perder las versiones históricas.</p>

            <div class="backup-actions-list">
                <button class="modal-btn-action" onclick="exportBackup()">
                    <span class="action-title">Exportar Datos Consolidados</span>
                    <span class="action-desc">Descarga un archivo .json unificado con tu contenido y preferencias actuales.</span>
                </button>

                <button class="modal-btn-action secondary-action" onclick="document.getElementById('import-config-file').click()">
                    <span class="action-title">Importar Archivo de Ajustes</span>
                    <span class="action-desc">Sube una copia de seguridad para restaurar la configuración anterior.</span>
                </button>
            </div>
        </div>
    `;
    showModal(html, '', {back:window.CVCloud.showAccount,backLabel:'Volver a cuenta'});
}

window.exportBackup = function () {
    const fullBackup = {
        masterConfig: window.CVConfig,
        sectionsData: window.CVSectionsData,
        coverLetter: window.CVCloud.getLetter()
    };
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(fullBackup, null, 4));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", "cv_completo_backup.json");
    dlAnchorElem.click();
};

window.resetToFactory = async function () {
    if (!confirm('¿Restaurar el CV original? Se guardará una copia del borrador actual.')) return;
    try { await window.CVCloud.restore('original-02b50c7'); closeModal(); }
    catch (err) { alert(err.message); }
};

async function inputImport(file) {
    try {
        if (file.size > 1000000) throw new Error('Archivo demasiado grande.');
        const data = JSON.parse(await file.text());
        if (!data.masterConfig || !data.sectionsData) throw new Error('No es una copia válida del CV original.');
        if (!confirm('¿Importar el archivo como borrador? Se guardará una copia histórica del CV actual.')) return;
        await window.CVCloud.importDraft(data);
        closeModal();
    } catch (err) { alert(err.message); }
}
