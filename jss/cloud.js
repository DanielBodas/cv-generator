/* Private storage adapter for the original CV renderer. */
(() => {
    let revision = null, pending = false, inFlight = null, timer = null, blocked = false;
    let authenticated = false;
    const status = (message, error = false) => {
        const el = document.getElementById('cv-cloud-status');
        if (el) {el.textContent = message; el.classList.toggle('cv-cloud-error', error);}
    };
    async function request(url, options = {}) {
        const response = await fetch(url, {cache:'no-store', ...options, headers:{'Content-Type':'application/json', ...(options.headers || {})}});
        let result; try { result = await response.json(); } catch { result = {}; }
        if (!response.ok) {const error = new Error(result.error || `Error de conexión (${response.status})`);error.status=response.status;throw error;}
        return result;
    }
    const post = (url, data) => request(url, {method:'POST', body:JSON.stringify(data)});
    function snapshot() {
        const data = {masterConfig:window.CVConfig, sectionsData:window.CVSectionsData};
        const copy = JSON.parse(JSON.stringify(data));
        if (copy.masterConfig.layout) copy.masterConfig.layout.debugLayout=0;
        return copy;
    }
    async function login(session) {
        if (!session.enabled) throw new Error('El acceso privado aún no está configurado.');
        document.body.classList.add('cv-locked');
        const host = document.getElementById('loading-screen');
        host.innerHTML = '';
        const box = document.createElement('div');box.className='cv-login';
        const title=document.createElement('h2');title.textContent='Mi currículum';box.append(title);
        const p=document.createElement('p');p.textContent='Accede a tu CV privado y al historial de versiones.';box.append(p);
        const err=document.createElement('p');err.className='cv-cloud-error';err.setAttribute('role','alert');
        host.append(box);
        await new Promise(resolve => {
            async function enter(payload){try{await post('/api/session',payload);host.textContent='Generando CV…';resolve();}catch(e){err.textContent=e.message;}}
            if(session.method==='code'){
                const form=document.createElement('form');const input=document.createElement('input');input.type='password';input.placeholder='Código de acceso';input.autocomplete='one-time-code';input.required=true;input.setAttribute('aria-label','Código de acceso');
                const button=document.createElement('button');button.textContent='Entrar';button.className='modal-btn';form.append(input,button);form.onsubmit=e=>{e.preventDefault();button.disabled=true;enter({code:input.value}).finally(()=>button.disabled=false);};box.append(form,err);
            }else{
                const container=document.createElement('div');box.append(container,err);const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.onload=()=>{google.accounts.id.initialize({client_id:session.clientId,callback:({credential})=>enter({credential})});google.accounts.id.renderButton(container,{theme:'outline',size:'large',locale:'es'});};script.onerror=()=>err.textContent='No se pudo cargar Google.';document.head.append(script);
            }
        });
    }
    async function open() {
        status('Conectando…');
        const session=await request('/api/session');
        if (!session.authenticated) await login(session);
        const workspace=await request('/api/workspace');
        if(!workspace.draft?.masterConfig||!workspace.draft?.sectionsData)throw new Error('No se encontró el CV migrado.');
        revision=workspace.revision;authenticated=true;document.body.classList.remove('cv-locked');
        status('Guardado en la nube');return workspace.draft;
    }
    function queueSave(){
        if (!authenticated || revision===null) return;
        pending=true;status('Guardando…');clearTimeout(timer);timer=setTimeout(()=>{flush().catch(()=>{});},350);
    }
    async function flush(){
        clearTimeout(timer);
        if(blocked)throw new Error('Otra sesión guardó cambios. Exporta una copia antes de recargar.');
        if(inFlight){await inFlight;return flush();}
        if(!pending)return;
        pending=false;const draft=snapshot();const expected=revision;
        inFlight=(async()=>{
            try{const r=await request('/api/workspace',{method:'PUT',body:JSON.stringify({revision:expected,draft})});revision=r.revision;status('Guardado en la nube');}
            catch(error){pending=true;if(error.status===409)blocked=true;status(blocked?'Conflicto · exporta tu borrador':'Sin sincronizar · pulsa para reintentar',true);throw error;}
            finally{inFlight=null;}
        })();
        await inFlight;if(pending)return flush();
    }
    async function saveVersion(name){await flush();const r=await post('/api/versions',{action:'save',revision,name});return r;}
    async function restore(id){await flush();const r=await post('/api/versions',{action:'restore',revision,id});window.CVConfig=r.draft.masterConfig;window.CVSectionsData=r.draft.sectionsData;revision=r.revision;status('Versión restaurada');await window.refreshCV();}
    async function importDraft(data){await flush();await saveVersion('Copia antes de importar');const draft={masterConfig:data.masterConfig,sectionsData:{...window.CVSectionsData,...data.sectionsData}};const r=await request('/api/workspace',{method:'PUT',body:JSON.stringify({revision,draft})});revision=r.revision;window.CVConfig=draft.masterConfig;window.CVSectionsData=draft.sectionsData;status('Copia importada y guardada');await window.refreshCV();}
    async function showHistory(){
        if(!authenticated)return;
        const html=`<div class="modal-header"><h2>Historial de versiones</h2><button class="btn-close" onclick="closeModal()">×</button></div><div class="modal-body cv-history"><p class="modal-desc-text">El CV actual es tu borrador de trabajo. Guarda una versión cuando quieras conservar exactamente el contenido y diseño de hoy.</p><form id="cv-save-version"><label for="cv-version-name">Nombre de la versión</label><div class="cv-history-row"><input id="cv-version-name" placeholder="Ej. Diciembre 2026" maxlength="100" required><button class="modal-btn" type="submit">Guardar</button></div></form><div id="cv-history-message" role="status"></div><p class="modal-section-label">Versiones guardadas</p><div id="cv-versions-list">Cargando…</div><button id="cv-logout" class="modal-btn-action">Cerrar sesión</button></div>`;
        showModal(html);
        const list=document.getElementById('cv-versions-list'),message=document.getElementById('cv-history-message');
        const load=async()=>{try{const result=await request('/api/versions');list.replaceChildren();if(!result.versions.length)list.textContent='Todavía no hay versiones.';for(const entry of result.versions){const row=document.createElement('div');row.className='cv-version';const info=document.createElement('div');const name=document.createElement('strong');name.textContent=entry.name;const date=document.createElement('small');date.textContent=new Date(entry.createdAt).toLocaleString('es-ES');info.append(name,date);const btn=document.createElement('button');btn.className='cv-version-restore';btn.textContent='Restaurar';btn.onclick=async()=>{if(!confirm('¿Restaurar esta versión? Se guardará una copia del borrador actual.'))return;btn.disabled=true;try{await restore(entry._id);closeModal();}catch(e){message.textContent=e.message;btn.disabled=false;}};row.append(info,btn);list.append(row);}}catch(e){list.textContent=e.message;}};
        document.getElementById('cv-save-version').onsubmit=async e=>{e.preventDefault();const input=document.getElementById('cv-version-name'),btn=e.target.querySelector('button');btn.disabled=true;try{await saveVersion(input.value);input.value='';message.textContent='Versión guardada.';await load();}catch(e){message.textContent=e.message;}finally{btn.disabled=false;}};
        document.getElementById('cv-logout').onclick=async()=>{try{await flush();await request('/api/session',{method:'DELETE'});location.reload();}catch(e){message.textContent=e.message;}};
        await load();
    }
    document.addEventListener('DOMContentLoaded',()=>{document.getElementById('cv-cloud-status').addEventListener('click',()=>{if(pending&&!blocked)flush().catch(()=>{});});});
    window.addEventListener('beforeunload',event=>{if(pending||inFlight){event.preventDefault();event.returnValue='';}});
    window.CVCloud={open,queueSave,flush,showHistory,restore,importDraft};
})();
