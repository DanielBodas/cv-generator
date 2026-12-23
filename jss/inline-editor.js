document.addEventListener('DOMContentLoaded', () => {
    // Bindear botones del Dock (estáticos en el HTML, se bindean una sola vez)
    document.getElementById('btn-general-settings')?.addEventListener('click', openGeneralSettingsModal);
    document.getElementById('btn-structure')?.addEventListener('click', openStructureModal);
    document.getElementById('btn-backups')?.addEventListener('click', openBackupsModal);

    // EVENT DELEGATION para toolbar inline (evita duplicados en cada re-render)
    // Un solo listener en el document captura todos los clics en botones de toolbar
    document.addEventListener('click', (e) => {
        const editBtn = e.target.closest('.btn-edit-data');
        if (editBtn) {
            e.stopPropagation();
            openDataEditorModal(editBtn.dataset.section);
            return;
        }
        const layoutBtn = e.target.closest('.btn-change-layout');
        if (layoutBtn) {
            e.stopPropagation();
            changeSectionComponent(layoutBtn.dataset.section);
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
        overlay.className = 'modal-overlay';
        overlay.onclick = closeModal;
        document.body.appendChild(overlay);
    }
    return { modal, overlay };
}

const desktopEditor = window.matchMedia('(min-width: 1024px)');
let modalTransitionTimer;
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
}
desktopEditor.addEventListener('change', updatePanelMode);

function setActiveEditorPanel(panel) {
    document.querySelectorAll('#cv-tools .dock-btn').forEach(button => {
        button.classList.toggle('is-active', button.id === panel);
        if (button.id !== 'btn-print') button.setAttribute('aria-pressed',String(button.id === panel));
    });
}

function showModal(contentHtml, panel = '') {
    const { modal, overlay } = getGenericModal();
    clearTimeout(modalTransitionTimer);
    // Opening an account or warning from focus mode shows the tools again on desktop.
    if (desktopEditor.matches && document.body.classList.contains('cv-tools-hidden')) {
        document.getElementById('cv-dock-toggle')?.click();
    }
    modal.className = 'modal hide-on-print';
    modal.innerHTML = contentHtml;
    modal.scrollTop = 0;
    const heading = modal.querySelector('.modal-header h2');
    if (heading) {
        heading.id = 'cv-editor-panel-heading';
        modal.setAttribute('aria-labelledby',heading.id);
    }
    updatePanelMode();
    setActiveEditorPanel(panel);
    document.body.classList.add('cv-panel-open');
    overlay.style.display = 'block';
    modal.style.display = 'block';
    modalTransitionTimer = setTimeout(() => {
        overlay.classList.add('show');
        modal.classList.add('show');
    }, 10);
}

window.closeModal = function () {
    const modal = document.getElementById('general-settings-modal');
    const overlay = document.querySelector('.modal-overlay');
    clearTimeout(modalTransitionTimer);
    modal?.classList.remove('show');
    overlay?.classList.remove('show');
    setActiveEditorPanel('');
    const hide = () => {
        if (modal) modal.style.display = 'none';
        if (overlay) overlay.style.display = 'none';
        document.body.classList.remove('cv-panel-open');
    };
    if (desktopEditor.matches) hide();
    else modalTransitionTimer = setTimeout(hide, 220);
};

document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.body.classList.contains('cv-panel-open')) window.closeModal();
});

/* ==========================================
   MODAL 1: AJUSTES GENERALES
   ========================================== */
function openGeneralSettingsModal() {
    window.CVDocuments?.showCV();
    const config = window.CVConfig;
    const debugLevel = config.layout?.debugLayout || 0;
    const plan = window.CVLayouts.resolveLayout(config);
    const gallery = window.CVLayouts.designs.map(d=>{
        const shapes={original:'<b></b><i></i>',right:'<i></i><b></b>',header:'<b></b><i></i><b></b>',single:'<i></i>'};
        return `<button type="button" class="cv-layout-choice" aria-pressed="${d.id===plan.variant.id}" data-design-choice="${d.id}">
            <span class="cv-layout-mini" data-design="${d.id}" aria-hidden="true">${shapes[d.id]}</span>
            <strong>${d.name}</strong><small>${d.description}</small></button>`;
    }).join('');
    const dimension=(id,label,value,min,max)=>`<label>${label}<input type="number" id="cv-dim-${id}" min="${min}" max="${max}" step="1" value="${value}" aria-label="${label}"><input type="range" min="${min}" max="${max}" step="1" value="${value}" id="cv-range-${id}" aria-label="${label}"></label>`;
    const dimensions=(plan.areaNames.includes('sidebar')?dimension('width','Ancho lateral (px)',plan.width,160,320):'')+(plan.variant.id==='header'?dimension('topHeight','Altura cabecera (px)',plan.topHeight,115,230):'');
    const html = `
        <div class="modal-header">
            <h2>Diseño del CV</h2>
            <button class="btn-close" onclick="closeModal()">×</button>
        </div>
        <div class="modal-body">

            <p class="modal-section-label">Distribución</p>
            <div class="cv-layout-gallery">${gallery}</div>
            <div class="cv-layout-dimensions">${dimensions}</div>
            <p class="modal-help-text">Se conserva el contenido. Cada diseño recuerda sus posiciones y dimensiones.</p>
            <p id="cv-layout-fit" class="modal-help-text cv-layout-fit" hidden aria-live="polite"></p>
            <button type="button" class="modal-btn secondary-btn" style="margin:0 0 16px" onclick="openStructureModal()">Organizar secciones</button>
            <p class="modal-section-label">Colores Corporativos</p>
            <div class="form-group-grid">
                <div class="form-group-row">
                    <label>Color Principal</label>
                    <div class="color-picker-wrapper">
                        <input type="color" id="inline-theme-primary" value="${config.theme.primaryColor || '#1d3557'}">
                    </div>
                </div>
                <div class="form-group-row">
                    <label>Color Sidebar</label>
                    <div class="color-picker-wrapper">
                        <input type="color" id="inline-theme-sidebar" value="${config.theme.sidebarColor || '#1d3557'}">
                    </div>
                </div>
                <div class="form-group-row">
                    <label>Color Fondo</label>
                    <div class="color-picker-wrapper">
                        <input type="color" id="inline-theme-bg" value="${config.theme.backgroundColor || '#ffffff'}">
                    </div>
                </div>
                <div class="form-group-row">
                    <label>Color Texto</label>
                    <div class="color-picker-wrapper">
                        <input type="color" id="inline-theme-text" value="${config.theme.textColor || '#1e293b'}">
                    </div>
                </div>
            </div>

            <p class="modal-section-label" style="margin-top:24px;">Tipografía</p>
            <div class="form-group-single">
                <label>Fuente del currículum</label>
                <select id="inline-theme-font" class="dynamic-select">
                    <option value="'Inter', sans-serif" ${(config.theme.fontFamily || '').includes('Inter') ? 'selected' : ''}>Inter</option>
                    <option value="'Roboto', sans-serif" ${(config.theme.fontFamily || '').includes('Roboto') ? 'selected' : ''}>Roboto</option>
                    <option value="system-ui, sans-serif" ${(config.theme.fontFamily || '').includes('system-ui') ? 'selected' : ''}>Predeterminada del Sistema</option>
                </select>
            </div>

            <details class="cv-layout-advanced"><summary>Ajustes técnicos</summary>
            <div class="form-group-single">
                <label>Modo de visualización técnica</label>
                <div class="debug-toggle-group" id="debug-toggle-group">
                    <button class="debug-toggle-btn ${debugLevel === 0 ? 'active' : ''}" data-level="0" onclick="setDebugLevel(0)">Desactivado</button>
                    <button class="debug-toggle-btn ${debugLevel === 1 ? 'active' : ''}" data-level="1" onclick="setDebugLevel(1)">Nivel 1</button>
                    <button class="debug-toggle-btn ${debugLevel === 2 ? 'active' : ''}" data-level="2" onclick="setDebugLevel(2)">Nivel 2</button>
                </div>
            </div>
            <p class="modal-help-text">Muestra las cajas de grid, áreas y márgenes. Se restablece automáticamente al recargar la página.</p>
            </details>
            <button class="modal-btn" onclick="saveGeneralSettings()">Guardar Ajustes</button>
        </div>
    `;
    showModal(html, 'btn-general-settings');
    const modal=document.getElementById('general-settings-modal');
    updateLayoutFitFeedback();
    modal.querySelectorAll('[data-design-choice]').forEach(button=>button.addEventListener('click',()=>{
        if(window.CVLayouts.selectDesign(config,button.dataset.designChoice)) {
            saveConfig();
            openGeneralSettingsModal();
        }
    }));
    for(const key of ['width','topHeight']){
        const input=document.getElementById('cv-dim-'+key),range=document.getElementById('cv-range-'+key);
        if(!input||!range)continue;
        range.oninput=()=>{input.value=range.value;};
        const apply=source=>{
            window.CVLayouts.setDimension(config,key,source.value);
            const resolved=window.CVLayouts.resolveLayout(config);
            input.value=range.value=resolved[key];
            saveConfig();
        };
        range.onchange=()=>apply(range);input.onchange=()=>apply(input);
    }
}


function updateLayoutFitFeedback(){
    const label=document.getElementById('cv-layout-fit');if(!label)return;
    const page=document.getElementById('cv-page');
    const summarized=page.querySelectorAll('.is-minimized,.is-micro,.overflow-indicator').length;
    const overflow=[...page.querySelectorAll('.cv-section')].some(el=>window.cvSectionContentHeight(el)>el.clientHeight+2);
    label.hidden=!summarized&&!overflow;
    label.textContent=overflow?'Hay secciones que necesitan más espacio. Ajusta la distribución antes de exportar.':
        summarized?('Se han resumido '+summarized+(summarized===1?' elemento':' elementos')+' para encajar. No se eliminan datos.'):'';
}
document.addEventListener('cv-refreshed',updateLayoutFitFeedback);

window.setDebugLevel = function (level) {
    document.querySelectorAll('.debug-toggle-btn').forEach(b => {
        b.classList.toggle('active', parseInt(b.dataset.level) === level);
    });
    window._pendingDebugLevel = level;
};

window.saveGeneralSettings = function () {
    window.CVConfig.theme.primaryColor = document.getElementById('inline-theme-primary').value;
    window.CVConfig.theme.sidebarColor = document.getElementById('inline-theme-sidebar').value;
    window.CVConfig.theme.backgroundColor = document.getElementById('inline-theme-bg').value;
    window.CVConfig.theme.textColor = document.getElementById('inline-theme-text').value;
    window.CVConfig.theme.fontFamily = document.getElementById('inline-theme-font').value;

    const activeDebugBtn = document.querySelector('.debug-toggle-btn.active');
    const debugLevel = window._pendingDebugLevel !== undefined
        ? window._pendingDebugLevel
        : (activeDebugBtn ? parseInt(activeDebugBtn.dataset.level) : 0);
    window._pendingDebugLevel = undefined;
    window.CVConfig.layout.debugLayout = debugLevel;

    window.CVCloud.queueSave();
    closeModal();
    window.refreshCV();
};

/* ==========================================
   MODAL 2: ESTRUCTURA (CON TABS DE ZONAS EN PARALELO)
   ========================================== */
window.activeStructureZone = null;

window.setStructureZone = function (zone) {
    window.activeStructureZone = zone;
    document.querySelectorAll('[data-structure-zone]').forEach(button=>{
        button.classList.toggle('active',button.dataset.structureZone===zone);
        button.setAttribute('aria-pressed',String(button.dataset.structureZone===zone));
    });
    renderStructureList();
};

function openStructureModal() {
    window.CVDocuments?.showCV();
    const plan=window.CVLayouts.resolveLayout(window.CVConfig);
    if(!plan.areaNames.includes(window.activeStructureZone))window.activeStructureZone=plan.areaNames[0];
    const html = `
        <div class="modal-header">
            <h2>Estructura</h2>
            <button class="btn-close" onclick="closeModal()">×</button>
        </div>
        <p class="modal-desc-text">${plan.variant.name} · Orden, zona y peso de cada sección.</p>
        <div class="structure-zone-selector">
            ${plan.areas.map(zone=>`<button type="button" class="zone-tab-btn ${zone.id===window.activeStructureZone?'active':''}" data-structure-zone="${zone.id}" aria-pressed="${zone.id===window.activeStructureZone}">${zone.label}</button>`).join('')}
        </div>
        <div class="structure-column-content">
            <div id="structure-sections-list" class="structure-area-list"></div>
        </div>
    `;
    showModal(html, 'btn-structure');
    const modalEl = document.getElementById('general-settings-modal');
    if (modalEl) {
        modalEl.classList.remove('modal-wide');
        modalEl.classList.add('modal-medium');
    }
    document.querySelectorAll('[data-structure-zone]').forEach(button=>button.onclick=()=>window.setStructureZone(button.dataset.structureZone));
    renderStructureList();
}

function renderStructureList() {
    const listContainer = document.getElementById('structure-sections-list');
    if (!listContainer) return;

    listContainer.innerHTML = '';

    const config = window.CVConfig;
    const plan=window.CVLayouts.resolveLayout(config);
    const activeZone = window.activeStructureZone || plan.areaNames[0];
    const zoneSecs = plan.sections.filter(e=>e.area===activeZone).map(e=>e.section);

    function buildItem(sec) {
        const areaIndex = zoneSecs.indexOf(sec);

        const item = document.createElement('div');
        item.className = `structure-item ${sec.disabled ? 'is-disabled' : ''}`;

        // Toggle activo/inactivo (switch minimalista)
        const toggle = document.createElement('label');
        toggle.className = 'struct-toggle';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = !sec.disabled;
        checkbox.onchange = () => {
            sec.disabled = !checkbox.checked;
            saveConfig();
            renderStructureList();
        };
        const slider = document.createElement('span');
        slider.className = 'struct-slider';
        toggle.appendChild(checkbox);
        toggle.appendChild(slider);

        // Nombre traducido de la sección
        const name = document.createElement('span');
        name.className = 'struct-name';
        name.textContent = sectionNames[sec.id] || sec.id;

        // Campo de peso (weight) intuitivo con selector y stepper
        const weightContainer = document.createElement('div');
        weightContainer.className = 'struct-weight-container';

        const weightSelect = document.createElement('select');
        weightSelect.className = 'struct-weight-select';
        weightSelect.disabled = !!sec.disabled;

        const optFixed = document.createElement('option');
        optFixed.value = 'fixed';
        optFixed.textContent = 'Fijo';

        const optAuto = document.createElement('option');
        optAuto.value = 'auto';
        optAuto.textContent = 'Flexible';

        const optProp = document.createElement('option');
        optProp.value = 'proportional';
        optProp.textContent = 'Proporcional';

        weightSelect.appendChild(optFixed);
        weightSelect.appendChild(optAuto);
        weightSelect.appendChild(optProp);

        // Determinar el valor seleccionado actual
        if (sec.weight === true) {
            weightSelect.value = 'auto';
        } else if (typeof sec.weight === 'number' && sec.weight > 0) {
            weightSelect.value = 'proportional';
        } else {
            weightSelect.value = 'fixed';
        }

        // Stepper para el modo proporcional
        const stepperContainer = document.createElement('div');
        stepperContainer.className = 'struct-weight-stepper';
        if (weightSelect.value !== 'proportional') {
            stepperContainer.style.display = 'none';
        }

        const btnMinus = document.createElement('button');
        btnMinus.className = 'stepper-btn';
        btnMinus.textContent = '-';
        btnMinus.disabled = !!sec.disabled;

        const numInput = document.createElement('input');
        numInput.type = 'number';
        numInput.className = 'stepper-input';
        numInput.min = '1';
        numInput.max = '99';
        numInput.value = (typeof sec.weight === 'number' && sec.weight > 0) ? sec.weight : 1;
        numInput.disabled = !!sec.disabled;

        const btnPlus = document.createElement('button');
        btnPlus.className = 'stepper-btn';
        btnPlus.textContent = '+';
        btnPlus.disabled = !!sec.disabled;

        const updateWeightFromUI = (newVal) => {
            sec.weight = newVal;
            saveConfig();

        };

        weightSelect.onchange = () => {
            if (weightSelect.value === 'fixed') {
                stepperContainer.style.display = 'none';
                updateWeightFromUI(0);
            } else if (weightSelect.value === 'auto') {
                stepperContainer.style.display = 'none';
                updateWeightFromUI(true);
            } else {
                stepperContainer.style.display = 'flex';
                const val = parseInt(numInput.value, 10) || 1;
                updateWeightFromUI(val);
            }
        };

        btnMinus.onclick = (e) => {
            e.stopPropagation();
            let val = parseInt(numInput.value, 10) || 1;
            if (val > 1) {
                val--;
                numInput.value = val;
                updateWeightFromUI(val);
            }
        };

        btnPlus.onclick = (e) => {
            e.stopPropagation();
            let val = parseInt(numInput.value, 10) || 1;
            if (val < 99) {
                val++;
                numInput.value = val;
                updateWeightFromUI(val);
            }
        };

        numInput.onchange = () => {
            let val = parseInt(numInput.value, 10);
            if (isNaN(val) || val < 1) val = 1;
            if (val > 99) val = 99;
            numInput.value = val;
            updateWeightFromUI(val);
        };

        stepperContainer.appendChild(btnMinus);
        stepperContainer.appendChild(numInput);
        stepperContainer.appendChild(btnPlus);

        weightContainer.appendChild(weightSelect);
        weightContainer.appendChild(stepperContainer);

        // Controles de ordenamiento lineal
        const controls = document.createElement('div');
        controls.className = 'struct-controls';

        const btnUp = document.createElement('button');
        btnUp.innerHTML = '▲';
        btnUp.className = 'struct-btn';
        btnUp.title = 'Mover arriba';
        btnUp.disabled = areaIndex === 0;
        btnUp.onclick = () => {
            if (areaIndex > 0) {
                window.CVLayouts.reorderSection(config,sec.id,-1);
                saveConfig();
                renderStructureList();
            }
        };

        const btnDown = document.createElement('button');
        btnDown.innerHTML = '▼';
        btnDown.className = 'struct-btn';
        btnDown.title = 'Mover abajo';
        btnDown.disabled = areaIndex === zoneSecs.length - 1;
        btnDown.onclick = () => {
            if (areaIndex < zoneSecs.length - 1) {
                window.CVLayouts.reorderSection(config,sec.id,1);
                saveConfig();
                renderStructureList();
            }
        };

        controls.appendChild(btnUp);
        controls.appendChild(btnDown);

        item.appendChild(toggle);
        item.appendChild(name);
        item.appendChild(weightContainer);
        item.appendChild(controls);
        if(plan.areas.length>1){
            const row=document.createElement('label');row.className='struct-zone-row';
            const title=document.createElement('span');title.textContent='Ubicación';
            const select=document.createElement('select');select.className='struct-area-select';select.setAttribute('aria-label','Ubicación de '+name.textContent);
            plan.areas.forEach(zone=>{const option=document.createElement('option');option.value=zone.id;option.textContent=zone.label;select.append(option);});
            select.value=activeZone;
            select.onchange=()=>{window.CVLayouts.moveSection(config,sec.id,select.value);saveConfig();window.setStructureZone(select.value);};
            row.append(title,select);item.append(row);
        }
        return item;
    }

    zoneSecs.forEach(sec => listContainer.appendChild(buildItem(sec)));
    if(!zoneSecs.length){const empty=document.createElement('p');empty.className='modal-help-text';empty.textContent='Esta zona está vacía. Mueve aquí secciones desde otra zona.';listContainer.append(empty);}
}

function saveConfig() {
    window.CVCloud.queueSave();
    window.refreshCV();
    triggerSaveAnimation();
}

/* ==========================================
   MODAL 3: DATOS DE SECCIÓN (CON ACORDEONES/COLLAPSIBLES)
   ========================================== */
function openDataEditorModal(sectionId) {
    window.CVDocuments?.showCV();
    const sectionNameStr = sectionNames[sectionId] || sectionId.toUpperCase();
    const html = `
        <div class="modal-header">
            <h2>Editar Contenido: ${sectionNameStr}</h2>
            <button class="btn-close" onclick="closeModal()">×</button>
        </div>
        <p class="modal-desc-text">Modifica directamente la información de esta sección del currículum. Los cambios se guardan automáticamente.</p>
        <div class="modal-body" id="data-editor-form" style="max-height:55vh; overflow-y:auto; padding-right:12px;">
            <div id="section-weight-editor-container" style="margin-bottom: 20px; padding-bottom: 16px; border-bottom: 1.5px dashed #e4e4e7;"></div>
            <div id="section-data-fields-container"></div>
        </div>
        <div class="modal-footer" style="margin-top: 16px; padding-top: 16px; border-top: 1px solid #e4e4e7; display: flex; justify-content: flex-end;">
            <button class="modal-btn secondary-btn" style="width: auto; padding: 10px 24px; margin-top: 0;" onclick="closeModal()">Finalizar Edición</button>
        </div>
    `;
    showModal(html, 'btn-content');
    const modalEl = document.getElementById('general-settings-modal');
    if (modalEl) {
        modalEl.classList.add('modal-medium');
    }

    const weightCont = document.getElementById('section-weight-editor-container');
    const formCont = document.getElementById('section-data-fields-container');
    const data = window.CVSectionsData[sectionId];
    if (!data) return;

    // Render configuration section weight editor
    const config = window.CVConfig;
    const sec = config.sections.find(s => s.id === sectionId);
    if (sec) {
        const weightSectionLabel = document.createElement('p');
        weightSectionLabel.className = 'modal-section-label';
        weightSectionLabel.textContent = 'Distribución de Espacio (Peso)';
        weightCont.appendChild(weightSectionLabel);

        const weightFormGroup = document.createElement('div');
        weightFormGroup.className = 'section-modal-weight-group';

        const weightSelect = document.createElement('select');
        weightSelect.className = 'dynamic-select section-modal-weight-select';

        const optFixed = document.createElement('option');
        optFixed.value = 'fixed';
        optFixed.textContent = 'Fijo (Tamaño mínimo según contenido)';

        const optAuto = document.createElement('option');
        optAuto.value = 'auto';
        optAuto.textContent = 'Flexible (Ocupa espacio restante)';

        const optProp = document.createElement('option');
        optProp.value = 'proportional';
        optProp.textContent = 'Proporcional (Peso relativo específico)';

        weightSelect.appendChild(optFixed);
        weightSelect.appendChild(optAuto);
        weightSelect.appendChild(optProp);

        if (sec.weight === true) {
            weightSelect.value = 'auto';
        } else if (typeof sec.weight === 'number' && sec.weight > 0) {
            weightSelect.value = 'proportional';
        } else {
            weightSelect.value = 'fixed';
        }

        const stepperContainer = document.createElement('div');
        stepperContainer.className = 'struct-weight-stepper';
        if (weightSelect.value !== 'proportional') {
            stepperContainer.style.display = 'none';
        }

        const btnMinus = document.createElement('button');
        btnMinus.className = 'stepper-btn';
        btnMinus.textContent = '-';

        const numInput = document.createElement('input');
        numInput.type = 'number';
        numInput.className = 'stepper-input';
        numInput.min = '1';
        numInput.max = '99';
        numInput.value = (typeof sec.weight === 'number' && sec.weight > 0) ? sec.weight : 1;

        const btnPlus = document.createElement('button');
        btnPlus.className = 'stepper-btn';
        btnPlus.textContent = '+';

        const updateWeightFromUI = (newVal) => {
            sec.weight = newVal;
            saveConfig();
            window.refreshCV();
        };

        weightSelect.onchange = () => {
            if (weightSelect.value === 'fixed') {
                stepperContainer.style.display = 'none';
                updateWeightFromUI(0);
            } else if (weightSelect.value === 'auto') {
                stepperContainer.style.display = 'none';
                updateWeightFromUI(true);
            } else {
                stepperContainer.style.display = 'flex';
                const val = parseInt(numInput.value, 10) || 1;
                updateWeightFromUI(val);
            }
        };

        btnMinus.onclick = (e) => {
            e.stopPropagation();
            let val = parseInt(numInput.value, 10) || 1;
            if (val > 1) {
                val--;
                numInput.value = val;
                updateWeightFromUI(val);
            }
        };

        btnPlus.onclick = (e) => {
            e.stopPropagation();
            let val = parseInt(numInput.value, 10) || 1;
            if (val < 99) {
                val++;
                numInput.value = val;
                updateWeightFromUI(val);
            }
        };

        numInput.onchange = () => {
            let val = parseInt(numInput.value, 10);
            if (isNaN(val) || val < 1) val = 1;
            if (val > 99) val = 99;
            numInput.value = val;
            updateWeightFromUI(val);
        };

        stepperContainer.appendChild(btnMinus);
        stepperContainer.appendChild(numInput);
        stepperContainer.appendChild(btnPlus);

        weightFormGroup.appendChild(weightSelect);
        weightFormGroup.appendChild(stepperContainer);
        weightCont.appendChild(weightFormGroup);
    }

    generatePremiumFormFields(data, formCont, [], sectionId, false);
}

function extractItemHeaderTitle(item, defaultTitle) {
    if (typeof item !== 'object' || item === null) return String(item);
    const candidates = ['role', 'company', 'category', 'title', 'degree', 'institution', 'name', 'label', 'idioma', 'skill'];
    for (const key of candidates) {
        if (item[key] && typeof item[key] === 'string' && item[key].trim() !== '') {
            return item[key].trim();
        }
    }
    return defaultTitle;
}

function generatePremiumFormFields(obj, parentElement, pathKeys, sectionId, forceCollapse = false) {
    if (typeof obj !== 'object' || obj === null) return;

    Object.entries(obj).forEach(([key, val]) => {
        const currentPath = [...pathKeys, key];
        const labelText = key.replace(/_/g, ' ').toUpperCase();

        const formGroup = document.createElement('div');
        formGroup.className = 'form-group-dynamic';

        if (typeof val === 'string' || typeof val === 'number') {
            const label = document.createElement('label');
            label.innerText = labelText;
            label.className = 'field-label';
            formGroup.appendChild(label);

            let input;
            if (typeof val === 'string' && val.length > 50) {
                input = document.createElement('textarea');
                input.rows = 3;
            } else {
                input = document.createElement('input');
                input.type = typeof val === 'number' ? 'number' : 'text';
            }
            input.value = val;
            input.className = 'dynamic-input';

            input.addEventListener('change', (e) => {
                const finalVal = typeof val === 'number' ? parseFloat(e.target.value) : e.target.value;
                updateNestedValue(window.CVSectionsData[sectionId], currentPath, finalVal);
                window.CVCloud.queueSave();
                window.refreshCV();
            });
            formGroup.appendChild(input);
            parentElement.appendChild(formGroup);

        } else if (Array.isArray(val)) {
            const label = document.createElement('label');
            label.className = 'form-section-header';
            label.innerHTML = `<span>${labelText}</span>`;
            formGroup.appendChild(label);

            const arrayContainer = document.createElement('div');
            arrayContainer.className = 'array-container';

            val.forEach((item, idx) => {
                const itemCard = document.createElement('div');
                itemCard.className = 'array-item collapsed'; // Collapsed by default

                // Header del Accordion/Colapsable
                const itemHeader = document.createElement('div');
                itemHeader.className = 'array-item-header';

                const itemTitleText = extractItemHeaderTitle(item, `Elemento ${idx + 1}`);
                const itemTitleSpan = document.createElement('span');
                itemTitleSpan.className = 'array-item-title';
                itemTitleSpan.innerText = itemTitleText;

                const caretSpan = document.createElement('span');
                caretSpan.className = 'array-item-caret';
                caretSpan.innerHTML = '▼';

                itemHeader.appendChild(itemTitleSpan);
                itemHeader.appendChild(caretSpan);

                // Contenido del Accordion
                const itemBody = document.createElement('div');
                itemBody.className = 'array-item-body';

                // Toggle click handler para colapsar/expandir
                itemHeader.onclick = (e) => {
                    if (e.target.closest('.btn-delete-item')) return;

                    const isCollapsed = itemCard.classList.contains('collapsed');
                    if (isCollapsed) {
                        itemCard.classList.remove('collapsed');
                        caretSpan.style.transform = 'rotate(180deg)';
                    } else {
                        itemCard.classList.add('collapsed');
                        caretSpan.style.transform = 'rotate(0deg)';
                    }
                };

                const controls = document.createElement('div');
                controls.className = 'array-controls';

                const btnDel = document.createElement('button');
                btnDel.innerText = 'Eliminar';
                btnDel.className = 'btn-delete-item';
                btnDel.onclick = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (window.CVCloud.isDevelopment() && !confirm('Vas a eliminar este elemento del CV real. ¿Continuar?')) return;
                    val.splice(idx, 1);
                    window.CVCloud.queueSave();
                    window.refreshSection(sectionId);
                    openDataEditorModal(sectionId); // re-render modal
                };

                controls.appendChild(btnDel);
                itemBody.appendChild(controls);

                if (typeof item === 'object' && item !== null) {
                    generatePremiumFormFields(item, itemBody, [...currentPath, idx], sectionId, forceCollapse);
                } else {
                    const input = document.createElement('input');
                    input.type = 'text';
                    input.value = String(item);
                    input.className = 'dynamic-input';
                    input.onchange = (e) => {
                        updateNestedValue(window.CVSectionsData[sectionId], [...currentPath, idx], e.target.value);
                        window.CVCloud.queueSave();
                        window.refreshSection(sectionId);
                    };
                    itemBody.appendChild(input);
                }

                itemCard.appendChild(itemHeader);
                itemCard.appendChild(itemBody);
                arrayContainer.appendChild(itemCard);
            });

            const btnAdd = document.createElement('button');
            btnAdd.className = 'btn-add-item';
            btnAdd.innerText = `+ Añadir elemento a ${labelText}`;
            btnAdd.onclick = (e) => {
                e.preventDefault();
                let newItem = typeof val[0] === 'object' ? Object.keys(val[0]).reduce((acc, k) => ({ ...acc, [k]: "" }), {}) : "";
                val.push(newItem);
                window.CVCloud.queueSave();
                window.refreshSection(sectionId);
                openDataEditorModal(sectionId);
            };

            formGroup.appendChild(arrayContainer);
            formGroup.appendChild(btnAdd);
            parentElement.appendChild(formGroup);

        } else if (typeof val === 'object' && val !== null) {
            const label = document.createElement('label');
            label.className = 'form-section-header';
            label.innerHTML = `<span>${labelText}</span>`;
            formGroup.appendChild(label);

            const subContainer = document.createElement('div');
            subContainer.className = 'form-object-container';

            generatePremiumFormFields(val, subContainer, currentPath, sectionId, forceCollapse);
            formGroup.appendChild(subContainer);
            parentElement.appendChild(formGroup);
        }
    });
}

function updateNestedValue(obj, path, value) {
    let current = obj;
    for (let i = 0; i < path.length - 1; i++) current = current[path[i]];
    current[path[path.length - 1]] = value;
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
    showModal(html, 'btn-backups');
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

/* ==========================================
   CAMBIO DE COMPONENTES DE DISEÑO (CON VISUAL PREVIEWS)
   ========================================== */
function changeSectionComponent(sectionId) {
    window.CVDocuments?.showCV();
    const config = window.CVConfig;
    const sec = config.sections.find(s => s.id === sectionId);
    if (!sec) return;

    let options = [];

    if (sectionId === 'languages') {
        const current = sec.component || 'bars';

        options = [
            {
                id: 'bars',
                name: 'Barras de Nivel Gráficas',
                desc: 'Muestra los idiomas con barras de progreso de fluidez elegantes, optimizadas para la barra lateral.',
                previewHtml: `
                    <div class="component-preview-visual bars-preview">
                        <div class="preview-bar-row">
                            <span class="preview-lbl">Inglés</span>
                            <div class="preview-bar-line">
                                <div class="preview-bar-fill" style="width: 85%;"></div>
                            </div>
                        </div>
                        <div class="preview-bar-row">
                            <span class="preview-lbl">Francés</span>
                            <div class="preview-bar-line">
                                <div class="preview-bar-fill" style="width: 60%;"></div>
                            </div>
                        </div>
                    </div>
                `,
                active: current === 'bars',
                apply: () => {
                    sec.component = 'bars';
                }
            },
            {
                id: 'pills',
                name: 'Etiquetas Modernas (Pills)',
                desc: 'Muestra los idiomas como etiquetas compactas en línea, ideale para optimizar espacio vertical.',
                previewHtml: `
                    <div class="component-preview-visual pills-preview">
                        <span class="preview-pill">Inglés (C1)</span>
                        <span class="preview-pill">Francés (B2)</span>
                    </div>
                `,
                active: current === 'pills',
                apply: () => {
                    sec.component = 'pills';
                }
            }
        ];

    } else {
        const currentMode = sec.mode === 'compact' ? 'compact' : 'detailed';

        options = [
            {
                id: 'detailed',
                name: 'Estándar',
                desc: 'Presentación habitual de esta sección, con sus ajustes de espacio.',
                previewHtml: `
                    <div class="component-preview-visual detailed-preview">
                        <div class="preview-line title"></div>
                        <div class="preview-line text" style="width: 90%;"></div>
                        <div class="preview-line text" style="width: 75%;"></div>
                    </div>
                `,
                active: currentMode === 'detailed',
                apply: () => {
                    sec.mode = 'detailed';
                }
            },
            {
                id: 'compact',
                name: 'Compacto',
                desc: 'Reduce márgenes y tamaños de esta sección para aprovechar más espacio.',
                previewHtml: `
                    <div class="component-preview-visual visual-preview">
                        <div class="preview-line title" style="width: 45%;"></div>
                        <div class="preview-row">
                            <span class="preview-box"></span>
                            <span class="preview-box"></span>
                            <span class="preview-box"></span>
                        </div>
                    </div>
                `,
                active: currentMode === 'compact',
                apply: () => {
                    sec.mode = 'compact';
                }
            }
        ];
    }

    const sectionNameStr =
        sectionNames[sectionId] || sectionId.toUpperCase();

    let html = `
        <div class="modal-header">
            <h2>Diseño Visual: ${sectionNameStr}</h2>
            <button class="btn-close" onclick="closeModal()">×</button>
        </div>

        <p class="modal-desc-text">
            Selecciona la variante de visualización preferida para esta sección de tu CV.
        </p>

        <div class="modal-body">
            <div class="component-options-grid">
    `;

    options.forEach((opt, idx) => {
        html += `
            <div class="component-option-card ${opt.active ? 'active' : ''}"
                 onclick="selectComponentOption('${sectionId}', ${idx})">

                <div class="option-card-preview">
                    ${opt.previewHtml}
                </div>

                <div class="option-card-meta">
                    <div class="option-card-title-row">
                        <span class="option-card-title">${opt.name}</span>
                        ${opt.active
                ? '<span class="active-badge">Seleccionado</span>'
                : ''}
                    </div>

                    <p class="option-card-desc">${opt.desc}</p>
                </div>

            </div>
        `;
    });

    html += `
            </div>
        </div>
    `;

    showModal(html, 'btn-content');

    const modalEl =
        document.getElementById('general-settings-modal');

    if (modalEl) {
        modalEl.classList.add('modal-medium');
    }

    // Guardamos las opciones para poder seleccionarlas
    window._tempOptions = options;
}


/*
 * Selecciona una variante de diseño
 */
window.selectComponentOption = function (sectionId, index) {
    if (!window._tempOptions || !window._tempOptions[index]) {
        return;
    }

    // Aplicar la opción seleccionada
    window._tempOptions[index].apply();

    // Guardar configuración
    window.CVCloud.queueSave();

    // Cerrar modal
    closeModal();

    // Actualizar CV
    window.refreshCV();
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
