/* Private storage adapter for the original CV renderer. */
(() => {
    let revision = null, pending = false, inFlight = null, timer = null, blocked = false;
    let authenticated = false, identity = null, environment = null;
    let profile = {id:'original',name:'CV original',targetRole:'',company:''},letter={},switching=false;
    const workspaceURL=(id=profile.id)=>'/api/workspace?profile='+encodeURIComponent(id);
    const versionsURL=()=>'/api/versions?profile='+encodeURIComponent(profile.id);
    const updateProfileLabel=()=>{const el=document.getElementById('cv-profile-name');if(el){el.textContent=profile.name;el.title=profile.name;}};
    const status = (message, error = false) => {
        const el = document.getElementById('cv-cloud-status');
        if (el) {const label=document.getElementById('cv-cloud-status-text');if(label) label.textContent=message==='Guardado en la nube'?'Guardado':message==='Sin sincronizar · pulsa para reintentar'?'Sin sincronizar':message==='Conflicto · exporta tu borrador'?'Conflicto':message;el.title=message;el.classList.toggle('cv-cloud-error',error);el.toggleAttribute('data-saving',message==='Guardando…');}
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
    function loading(message='Abriendo tu CV') {
        const host=document.getElementById('cv-access-content');
        host.replaceChildren();const bar=document.createElement('div');bar.className='cv-loading-indicator';
        const h=document.createElement('h2');h.textContent=message;const p=document.createElement('p');p.textContent='Cargando tu documento privado…';host.append(bar,h,p);
    }
    function showStartupError(message) {
        document.body.classList.add('cv-locked');
        const host=document.getElementById('cv-access-content');if(!host)return;
        host.replaceChildren();const h=document.createElement('h2');h.textContent='No se pudo abrir el CV';
        const p=document.createElement('p');p.textContent=String(message||'Comprueba la conexión e inténtalo de nuevo.');
        const btn=document.createElement('button');btn.className='cv-access-submit';btn.textContent='Volver a intentar';btn.onclick=()=>location.reload();host.append(h,p,btn);
    }
    async function login(session) {
        if(!session.enabled)throw new Error('El acceso privado aún no está configurado.');
        document.body.classList.add('cv-locked');
        const host=document.getElementById('cv-access-content');host.replaceChildren();
        const title=document.createElement('h2');title.textContent='Bienvenido a tu CV';host.append(title);
        const p=document.createElement('p');p.textContent='Accede a tu currículum, configuraciones y versiones guardadas.';host.append(p);
        const err=document.createElement('p');err.className='cv-cloud-error';err.setAttribute('role','alert');
        await new Promise(resolve=>{
            async function enter(payload){try{const result=await post('/api/session',payload);identity=result.identity;document.activeElement?.blur();loading();resolve();}catch(e){err.textContent=e.message;}}
            const hasGoogle=session.method==='google'||session.method==='both';
            const hasCode=session.method==='code'||session.method==='both';
            let codeForm=null;
            if(hasGoogle){
                const container=document.createElement('div');container.className='cv-google-container';container.setAttribute('aria-label','Iniciar sesión con Google');host.append(container);
                const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.defer=true;
                script.onload=()=>{try{google.accounts.id.initialize({client_id:session.clientId,nonce:session.googleNonce,auto_select:false,ux_mode:'popup',callback:({credential})=>enter({credential})});google.accounts.id.renderButton(container,{theme:'outline',size:'large',text:'signin_with',locale:'es',width:Math.min(300,Math.max(200,container.clientWidth))});}catch{err.textContent='No se pudo inicializar Google. Recarga para intentarlo de nuevo.';if(codeForm)codeForm.hidden=false;}};
                script.onerror=()=>{err.textContent='No se pudo cargar Google.';if(codeForm)codeForm.hidden=false;};document.head.append(script);
            }
            if(hasCode){
                const form=document.createElement('form');codeForm=form;
                const label=document.createElement('label');label.htmlFor='cv-access-code';label.textContent='Código de acceso';
                const input=document.createElement('input');input.id='cv-access-code';input.type='password';input.placeholder='Introduce tu código';input.autocomplete='one-time-code';input.required=true;
                const button=document.createElement('button');button.textContent='Entrar';button.className='cv-access-submit';form.append(label,input,button);form.onsubmit=e=>{e.preventDefault();button.disabled=true;err.textContent='';enter({code:input.value}).finally(()=>button.disabled=false);};
                if(hasGoogle){form.hidden=true;const alternative=document.createElement('button');alternative.type='button';alternative.className='cv-access-alternative';alternative.textContent='Usar código de acceso';alternative.setAttribute('aria-expanded','false');alternative.onclick=()=>{form.hidden=!form.hidden;alternative.setAttribute('aria-expanded',String(!form.hidden));alternative.textContent=form.hidden?'Usar código de acceso':'Ocultar acceso por código';};host.append(alternative);}
                host.append(form);if(!hasGoogle&&matchMedia('(pointer:fine)').matches)input.focus();
            }
            host.append(err);
            const note=document.createElement('p');note.className='cv-access-note';note.textContent='Espacio privado · El registro guarda fecha, método y tipo de dispositivo, nunca tu código.';host.append(note);if(session.environment==='preview'){const warning=document.createElement('p');warning.className='cv-dev-note';warning.textContent='Desarrollo conectado al CV real. Antes del primer cambio se guardará una copia histórica.';host.append(warning);}
        });
    }
    async function open() {
        status('Conectando…');
        const session=await request('/api/session');identity=session.identity;environment=session.environment;window.CVInstall?.setEnvironment(environment);
        if(!session.authenticated)await login(session);else loading();
        const workspace=await request(workspaceURL());
        if(!workspace.draft?.masterConfig||!workspace.draft?.sectionsData)throw new Error('No se encontró el CV migrado.');
        revision=workspace.revision;profile=workspace.profile||profile;letter=workspace.letter||{};authenticated=true;updateProfileLabel();
        status('Guardado en la nube');return workspace.draft;
    }
    function ready() {const label=document.getElementById('cv-dev-label');if(label)label.hidden=environment!=='preview';document.body.classList.remove('cv-locked');document.getElementById('cv-access-layer')?.setAttribute('aria-hidden','true');setTimeout(checkFit,100);}
    function checkFit() {
        const button=document.getElementById('cv-overflow');if(!button)return;
        const overflow=window.CVDocuments?.isLetter()?window.CVDocuments.overflow():[...document.querySelectorAll('#cv-page .area-container')].some(el=>el.scrollHeight>el.clientHeight+3||el.scrollWidth>el.clientWidth+3) || [...document.querySelectorAll('#cv-page .cv-section')].some(el=>getComputedStyle(el).position!=='absolute' && window.cvSectionContentHeight?.(el)>el.clientHeight+2);
        button.hidden=!overflow;return overflow;
    }
    function showFit() {if(window.CVDocuments?.isLetter()){showModal(`<div class="modal-header"><h2>Espacio de la carta</h2><button class="btn-close" onclick="closeModal()">×</button></div><div class="modal-body"><p class="modal-desc-text">La carta ocupa más de una página. Reduce el texto antes de exportarla.</p><button class="modal-btn" onclick="window.CVDocuments.showLetterPanel()">Editar carta</button></div>`,'btn-content');return;}showModal(`<div class="modal-header"><h2>Espacio del documento</h2><button class="btn-close" onclick="closeModal()">×</button></div><div class="modal-body"><p class="modal-desc-text">Hay contenido que podría quedar fuera de la hoja A4. Revisa los pesos de las secciones o compacta el texto antes de exportar. No se ha eliminado ningún dato de tu CV.</p><button class="modal-btn" onclick="closeModal();document.getElementById('btn-structure').click()">Revisar estructura</button></div>`);}
    function queueSave(){
        if (!authenticated || revision===null) return;
        pending=true;status('Guardando…');clearTimeout(timer);timer=setTimeout(()=>{flush().catch(()=>{});},350);
    }
    async function flush(){
        clearTimeout(timer);
        if(blocked)throw new Error('Otra sesión guardó cambios. Exporta una copia antes de recargar.');
        if(inFlight){await inFlight;return flush();}
        if(!pending)return;
        pending=false;const draft=snapshot();const expected=revision;const target=workspaceURL();const letterCopy=JSON.parse(JSON.stringify(letter));
        inFlight=(async()=>{
            try{const r=await request(target,{method:'PUT',body:JSON.stringify({revision:expected,draft,letter:letterCopy})});revision=r.revision;status('Guardado en la nube');}
            catch(error){pending=true;if(error.status===409)blocked=true;status(blocked?'Conflicto · exporta tu borrador':'Sin sincronizar · pulsa para reintentar',true);throw error;}
            finally{inFlight=null;}
        })();
        await inFlight;if(pending)return flush();
    }
    async function saveVersion(name){await flush();const r=await post(versionsURL(),{action:'save',revision,name});return r;}
    async function restore(id){await flush();const r=await post(versionsURL(),{action:'restore',revision,id});window.CVConfig=r.draft.masterConfig;window.CVSectionsData=r.draft.sectionsData;letter=r.letter||letter;revision=r.revision;status('Versión restaurada');const wasLetter=window.CVDocuments?.isLetter();window.CVDocuments?.showCV();await window.refreshCV();if(wasLetter)window.CVDocuments?.showLetter();}
    async function importDraft(data){await flush();await saveVersion('Copia antes de importar');const draft={masterConfig:data.masterConfig,sectionsData:{...window.CVSectionsData,...data.sectionsData}};const nextLetter=data.coverLetter||letter;const r=await request(workspaceURL(),{method:'PUT',body:JSON.stringify({revision,draft,letter:nextLetter})});revision=r.revision;window.CVConfig=draft.masterConfig;window.CVSectionsData=draft.sectionsData;letter=nextLetter;status('Copia importada y guardada');const wasLetter=window.CVDocuments?.isLetter();window.CVDocuments?.showCV();await window.refreshCV();if(wasLetter)window.CVDocuments?.showLetter();}
    async function showHistory(){
        if(!authenticated)return;
        const html=`<div class="modal-header"><h2>Historial de versiones</h2><button class="btn-close" onclick="closeModal()">×</button></div><div class="modal-body cv-history"><p class="modal-desc-text">El historial pertenece al perfil activo. Guarda una versión del CV y su carta cuando quieras conservar el contenido y diseño de hoy.</p><form id="cv-save-version"><label for="cv-version-name">Nombre de la versión</label><div class="cv-history-row"><input id="cv-version-name" placeholder="Ej. Diciembre 2026" maxlength="100" required><button class="modal-btn" type="submit">Guardar</button></div></form><div id="cv-history-message" role="status"></div><p class="modal-section-label">Versiones guardadas</p><div id="cv-versions-list">Cargando…</div></div>`;
        showModal(html, 'btn-history');
        const list=document.getElementById('cv-versions-list'),message=document.getElementById('cv-history-message');
        const load=async()=>{try{const result=await request(versionsURL());list.replaceChildren();if(!result.versions.length)list.textContent='Todavía no hay versiones.';for(const entry of result.versions){const row=document.createElement('div');row.className='cv-version';const info=document.createElement('div');const name=document.createElement('strong');name.textContent=entry.name;const date=document.createElement('small');date.textContent=new Date(entry.createdAt).toLocaleString('es-ES');info.append(name,date);const btn=document.createElement('button');btn.className='cv-version-restore';btn.textContent='Restaurar';btn.onclick=async()=>{if(!confirm('¿Restaurar esta versión? Se guardará una copia del borrador actual.'))return;btn.disabled=true;try{await restore(entry._id);closeModal();}catch(e){message.textContent=e.message;btn.disabled=false;}};row.append(info,btn);list.append(row);}}catch(e){list.textContent=e.message;}};
        document.getElementById('cv-save-version').onsubmit=async e=>{e.preventDefault();const input=document.getElementById('cv-version-name'),btn=e.target.querySelector('button');btn.disabled=true;try{await saveVersion(input.value);input.value='';message.textContent='Versión guardada.';await load();}catch(e){message.textContent=e.message;}finally{btn.disabled=false;}};
        await load();
    }
    function showContent(){
        if(!authenticated)return;
        if(window.CVDocuments?.isLetter()){window.CVDocuments.showLetterPanel('letter','btn-content');return;}
        window.CVDocuments?.showCV();
        showModal(`<div class="modal-header"><h2>Contenido del CV</h2><button class="btn-close" onclick="closeModal()">×</button></div><div class="modal-body cv-content-panel"><div id="cv-content-list"></div></div><div class="modal-footer cv-panel-footer"><span class="cv-panel-autosave">Guardado automático</span><button type="button" class="modal-btn" onclick="closeModal()">Ver CV</button></div>`, "btn-content");
        const list=document.getElementById('cv-content-list');
        const plan=window.CVLayouts.resolveLayout(window.CVConfig);
        for(const area of plan.areas){
            const entries=plan.sections.filter(e=>e.area===area.id);
            if(!entries.length)continue;
            const group=document.createElement('section');group.className='cv-content-group';
            const title=document.createElement('div');title.className='cv-editor-section-label';title.textContent=area.label;
            const count=document.createElement('small');count.textContent=entries.length;title.append(count);group.append(title);
            for(const {section} of entries){
                const row=document.createElement('button');row.type='button';row.className='cv-content-row';
                const name=document.createElement('span');name.textContent=sectionNames[section.id]||section.id;
                row.append(name);
                if(section.disabled){const badge=document.createElement('small');badge.textContent='Oculto';badge.className='cv-content-hidden';row.append(badge);}
                const arrow=document.createElement('span');arrow.className='cv-content-arrow';arrow.textContent='›';arrow.setAttribute('aria-hidden','true');row.append(arrow);
                row.onclick=()=>openDataEditorModal(section.id);group.append(row);
            }
            list.append(group);
        }
    }
    function printCV(){if(window.CVDocuments?.isLetter()&&!String(letter.body||'').trim()){window.CVDocuments.showLetterPanel();return;}if(checkFit()&&!confirm('Hay contenido que podría quedar fuera de A4. ¿Exportar el PDF de todos modos?'))return;window.print();}

    async function listProfiles(){return (await request('/api/profiles')).profiles||[];}
    function getProfile(){return {...profile,revision};}
    function getLetter(){return {...letter};}
    function setLetter(next){letter={...next};queueSave();}
    async function switchProfile(id){
        if(!authenticated||switching)return;
        if(id===profile.id)return;
        switching=true;document.body.classList.add('cv-switching');
        try{
            await flush();
            const r=await request(workspaceURL(id));
            if(!r.draft?.masterConfig||!r.draft?.sectionsData)throw new Error('No se pudo abrir el perfil.');
            await flush();
            const wasLetter=window.CVDocuments?.isLetter();
            window.CVDocuments?.showCV();
            closeModal();
            profile=r.profile;revision=r.revision;letter=r.letter||{};
            window.CVConfig=r.draft.masterConfig;window.CVSectionsData=r.draft.sectionsData;
            blocked=false;pending=false;updateProfileLabel();
            await window.refreshCV();if(wasLetter)window.CVDocuments?.showLetter();status('Guardado en la nube');
            if(matchMedia('(min-width:1024px)').matches)showContent();
        }finally{switching=false;document.body.classList.remove('cv-switching');}
    }
    async function createProfile(meta,source){
        await flush();
        const r=await post('/api/profiles',{action:'create',profileId:source.id,revision:source.id===profile.id?revision:source.revision,...meta});
        await switchProfile(r.profile.id);
        return r.profile;
    }
    async function updateProfile(meta,item){
        if(item.id===profile.id)await flush();
        const r=await post('/api/profiles',{action:'update',profileId:item.id,revision:item.id===profile.id?revision:item.revision,...meta});
        if(item.id===profile.id){profile=r.profile;revision=profile.revision;updateProfileLabel();}
        return r.profile;
    }
    async function archiveProfile(item,archive){
        if(item.id===profile.id)await flush();
        const r=await post('/api/profiles',{action:archive?'archive':'unarchive',profileId:item.id,revision:item.id===profile.id?revision:item.revision});
        if(item.id===profile.id){revision=r.profile.revision;await switchProfile('original');}
        return r.profile;
    }
    async function showAccount(){
        if(!authenticated)return;
        showModal(`<div class="modal-header"><h2>Cuenta y accesos</h2><button class="btn-close" onclick="closeModal()">×</button></div><div class="modal-body cv-account-panel"><div class="cv-account-card"><strong id="cv-account-type">Sesión privada</strong><span id="cv-account-description"></span></div><div id="cv-install-account" class="cv-install-slot" data-cv-install-slot hidden></div><p class="modal-section-label">Actividad de acceso</p><p class="modal-desc-text">Últimos 100 inicios y cierres de sesión. El código de acceso no identifica personalmente a quien lo introduce.</p><div id="cv-access-list" class="cv-access-list" aria-live="polite">Cargando…</div><div id="cv-account-message" role="status" class="cv-cloud-error"></div><button id="cv-logout" class="modal-btn-action danger-action">Cerrar sesión</button></div>`);
        window.CVInstall?.renderAll();
        document.getElementById('cv-account-type').textContent=identity?.method==='google'?'Cuenta Google verificada':'Acceso mediante código';
        document.getElementById('cv-account-description').textContent=identity?.verifiedEmail||'Identidad personal no verificada en esta modalidad.';
        const list=document.getElementById('cv-access-list'),message=document.getElementById('cv-account-message');
        document.getElementById('cv-logout').onclick=async()=>{try{await flush();await request('/api/session',{method:'DELETE'});location.reload();}catch(e){message.textContent=e.message;}};
        try{const result=await request('/api/access-logs');list.replaceChildren();if(!result.logs.length)list.textContent='No hay accesos registrados todavía.';
            const fmt=new Intl.DateTimeFormat('es-ES',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Madrid'});
            for(const log of result.logs){const row=document.createElement('div');row.className='cv-access-event';const name=document.createElement('strong');name.textContent=log.event==='logout'?'Sesión cerrada':'Inicio de sesión';const method=document.createElement('span');method.className='cv-event-method';method.textContent=(log.method==='google'?'Google':'Código')+(log.environment==='preview'?' · Dev':log.environment==='production'?' · Prod':'');const device=document.createElement('small');device.textContent=[log.verifiedEmail,log.device?.os,log.device?.browser].filter(Boolean).join(' · ')||'Sin datos de dispositivo';const time=document.createElement('span');time.className='cv-event-time';try{time.textContent=fmt.format(new Date(log.timestamp));}catch{time.textContent='Fecha no disponible';}row.append(name,method,device,time);list.append(row);}
        }catch(e){list.textContent=e.message;}
    }
    document.addEventListener('cv-refreshed',()=>setTimeout(checkFit,100));
    document.addEventListener('cv-loaded',()=>{setTimeout(checkFit,100);if(matchMedia('(min-width: 1024px)').matches)showContent();});
    window.addEventListener('resize',()=>setTimeout(checkFit,100));
    document.addEventListener('DOMContentLoaded',()=>{document.getElementById('cv-cloud-status').addEventListener('click',()=>{if(pending&&!blocked)flush().catch(()=>{});});});
    window.addEventListener('beforeunload',event=>{if(pending||inFlight){event.preventDefault();event.returnValue='';}});
    window.CVCloud={open,ready,showStartupError,queueSave,flush,showHistory,showAccount,showFit,showContent,printCV,restore,importDraft,listProfiles,getProfile,getLetter,setLetter,switchProfile,createProfile,updateProfile,archiveProfile,checkFit,isAuthenticated:()=>authenticated,isDevelopment:()=>environment==='preview'};
})();
