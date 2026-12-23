/* Profile manager and cover-letter document, using the existing authenticated editor. */
(() => {
    const cloud=()=>window.CVCloud;
    const element=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
    const isLetter=()=>!document.getElementById('cv-letter-page').hidden;
    function updateDocumentChrome(kind){
        const selector=document.getElementById('cv-document-switch');
        selector.dataset.document=kind;
        selector.querySelectorAll('button[data-document]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.document===kind)));
        document.body.dataset.document=kind;
        const letter=kind==='letter';
        const documentName=letter?'carta de presentación':'CV';
        const viewport=document.querySelector('.cv-paper-window');
        viewport?.setAttribute('aria-label','Vista de '+documentName+'. Arrastra el documento para moverlo y usa el zoom para acercarlo.');
        for(const [id,title] of [['btn-general-settings',letter?'Estilo de la carta':'Diseño'],['btn-structure',letter?'Datos y firma de la carta':'Estructura'],['btn-content',letter?'Contenido de la carta':'Contenido'],['btn-print','PDF de '+documentName]]){
            const button=document.getElementById(id);if(button){button.title=title;button.setAttribute('aria-label',title);}
        }
    }
    function showCV(){
        const cv=document.getElementById('cv-page'),letter=document.getElementById('cv-letter-page');
        if(!cv||!letter)return;
        const changed=!letter.hidden;
        letter.hidden=true;cv.hidden=false;updateDocumentChrome('cv');
        if(changed){window.fitDocumentSections?.();fitCV();cloud().checkFit();}
    }
    function renderLetter(){
        const page=document.getElementById('cv-letter-page');if(!page)return;
        const letter=cloud().getLetter(),person=window.CVSectionsData?.profile||{};
        const block=element('article','cv-letter-content');
        const head=element('header','cv-letter-head');
        head.append(element('h1','',person.name||''));
        const contacts=[person.email,person.phone,person.location].filter(x=>typeof x==='string'&&x.trim());
        if(contacts.length)head.append(element('p','cv-letter-contact',contacts.join(' · ')));
        block.append(head);
        const info=element('div','cv-letter-meta'),recipient=element('div','cv-letter-recipient');
        if(letter.recipient)recipient.append(element('strong','',letter.recipient));
        if(letter.company)recipient.append(element('span','',letter.company));
        if(letter.role)recipient.append(element('span','',letter.role));
        info.append(recipient);
        if(letter.date)info.append(element('time','cv-letter-date',letter.date.split('-').reverse().join('/')));
        block.append(info);
        if(letter.subject)block.append(element('h2','cv-letter-subject',letter.subject));
        if(letter.greeting)block.append(element('p','cv-letter-greeting',letter.greeting));
        if(letter.body)block.append(element('div','cv-letter-body',letter.body));
        else block.append(element('p','cv-letter-empty hide-on-print','Escribe tu carta o genera un borrador desde el panel de edición.'));
        if(letter.closing)block.append(element('p','cv-letter-closing',letter.closing));
        if(letter.signature)block.append(element('strong','cv-letter-signature',letter.signature));
        page.replaceChildren(block);
    }
    function showLetter(){
        const cv=document.getElementById('cv-page'),letter=document.getElementById('cv-letter-page');
        const changed=letter.hidden;
        cv.hidden=true;letter.hidden=false;renderLetter();
        updateDocumentChrome('letter');
        if(changed)fitCV();else window.adjustCVScale();
        cloud().checkFit();
    }
    function overflow(){
        const page=document.getElementById('cv-letter-page'),body=page?.querySelector('.cv-letter-content');
        return !!body&&(body.scrollHeight>body.clientHeight+2||body.scrollWidth>body.clientWidth+2||page.scrollHeight>page.clientHeight+2);
    }

    async function showProfiles(){
        if(!cloud().isAuthenticated())return;
        showModal(`<div class="modal-header"><h2>Mis perfiles</h2><button class="btn-close" onclick="closeModal()">×</button></div>
        <div class="modal-body cv-profiles-panel"><p class="modal-desc-text">Cada perfil tiene su propio CV, carta e historial.</p>
        <button type="button" class="modal-btn cv-new-profile" id="cv-add-profile">＋ Nuevo perfil</button>
        <div id="cv-profile-list" aria-live="polite">Cargando…</div>
        <p id="cv-profile-message" class="cv-cloud-error" role="status"></p></div>`);
        const list=document.getElementById('cv-profile-list'),message=document.getElementById('cv-profile-message');
        try{
            const profiles=await cloud().listProfiles();
            if(!list.isConnected)return;
            document.getElementById('cv-add-profile').onclick=()=>profileForm(null,profiles);
            list.replaceChildren();
            const archived=profiles.filter(x=>x.archived);
            const current=cloud().getProfile().id;
            const row=item=>{
                const card=element('div','cv-profile-card'+(item.id===current?' is-current':''));
                const main=element('button','cv-profile-open');
                main.type='button';
                main.append(element('strong','',item.name));
                const subtitle=[item.targetRole,item.company].filter(Boolean).join(' · ');
                if(subtitle)main.append(element('small','',subtitle));
                if(item.id===current)main.append(element('span','cv-profile-badge','Activo'));
                else if(item.id==='original')main.append(element('span','cv-profile-badge neutral','Original'));
                main.disabled=item.archived;
                main.onclick=async()=>{if(item.id===current){closeModal();return;}main.disabled=true;try{await cloud().switchProfile(item.id);}catch(e){message.textContent=e.message;main.disabled=false;}};
                const edit=element('button','cv-profile-edit',item.archived?'Recuperar':'Editar');
                edit.type='button';edit.onclick=async()=>{if(item.archived){edit.disabled=true;try{await cloud().archiveProfile(item,false);await showProfiles();}catch(e){message.textContent=e.message;edit.disabled=false;}}else profileForm(item,profiles);};
                card.append(main,edit);return card;
            };
            profiles.filter(x=>!x.archived).forEach(item=>list.append(row(item)));
            if(archived.length){
                const details=element('details','cv-profile-archive');details.append(element('summary','',`Archivados (${archived.length})`));
                archived.forEach(item=>details.append(row(item)));list.append(details);
            }
        }catch(e){list.textContent='';message.textContent=e.message;}
    }
    function profileForm(item,profiles){
        const edit=!!item;
        showModal(`<div class="modal-header"><h2>${edit?'Editar perfil':'Nuevo perfil'}</h2><button class="btn-close" aria-label="Cerrar" onclick="closeModal()">×</button></div>
        <form class="modal-body cv-profile-form" id="cv-profile-form">
          <label>Nombre del perfil<input id="cv-profile-title" maxlength="80" placeholder="Ej. Product Owner digital" required></label>
          <label>Puesto objetivo<input id="cv-profile-role" maxlength="120" placeholder="Opcional"></label>
          <label>Empresa<input id="cv-profile-company" maxlength="120" placeholder="Opcional"></label>
          ${edit?'':'<label>Partir de<select id="cv-profile-source"></select></label><p class="modal-help-text">Se crea una copia independiente; el CV de origen no cambia.</p>'}
          <p id="cv-profile-form-message" class="cv-cloud-error" role="status"></p>
          <button type="submit" class="modal-btn">${edit?'Guardar perfil':'Crear perfil'}</button>

          ${edit&&item.id!=='original'?'<button type="button" id="cv-profile-archive" class="cv-profile-back danger-action">Archivar perfil</button>':''}
        </form>`,'',{back:showProfiles,backLabel:'Volver a mis perfiles'});
        const f=document.getElementById('cv-profile-form'),name=document.getElementById('cv-profile-title'),role=document.getElementById('cv-profile-role'),company=document.getElementById('cv-profile-company'),message=document.getElementById('cv-profile-form-message'),source=document.getElementById('cv-profile-source');
        if(item){name.value=item.name;role.value=item.targetRole||'';company.value=item.company||'';}
        else profiles.filter(p=>!p.archived).forEach(p=>{const option=element('option','',p.name);option.value=p.id;option.selected=p.id===cloud().getProfile().id;source.append(option);});
        f.onsubmit=async e=>{e.preventDefault();const button=f.querySelector('[type=submit]');button.disabled=true;message.textContent='';
            try{const meta={name:name.value,targetRole:role.value,company:company.value};
                if(edit){await cloud().updateProfile(meta,item);await showProfiles();}
                else{const base=profiles.find(p=>p.id===source.value);if(!base)throw new Error('Selecciona el CV de origen');await cloud().createProfile(meta,base);}
            }catch(err){message.textContent=err.message;button.disabled=false;}
        };
        const archive=document.getElementById('cv-profile-archive');
        if(archive)archive.onclick=async()=>{archive.disabled=true;try{await cloud().archiveProfile(item,true);await showProfiles();}catch(e){message.textContent=e.message;archive.disabled=false;}};
    }

    function showLetterPanel(tab='letter',panel=tab==='recipient'||tab==='signature'?'btn-structure':'btn-content'){
        if(!cloud().isAuthenticated())return;
        if(!['recipient','letter','signature'].includes(tab))tab='letter';
        showLetter();
        showModal(`<div class="modal-header"><h2>Carta de presentación</h2><button class="btn-close" onclick="closeModal()">×</button></div>
        ${editorTabs([['recipient','Datos'],['letter','Carta'],['signature','Firma']],tab)}
        <div class="modal-body cv-letter-editor" data-panel-page="recipient" ${tab==="recipient"?"":"hidden"}>
          <div class="cv-editor-section-label">Destinatario</div>
          <label>Empresa<input data-letter="company" maxlength="160" placeholder="Empresa"></label>
          <label>Puesto<input data-letter="role" maxlength="160" placeholder="Puesto objetivo"></label>
          <label>Persona / equipo<input data-letter="recipient" maxlength="160" placeholder="Opcional"></label>
          <label>Fecha<input data-letter="date" type="date"></label>
        </div>
        <div class="modal-body cv-letter-editor" data-panel-page="letter" ${tab==="letter"?"":"hidden"}>
          <div class="cv-letter-template"><select id="cv-letter-language" aria-label="Idioma del borrador"><option value="es">Español</option><option value="en">English</option></select><button type="button" id="cv-letter-template" class="cv-profile-edit">Crear borrador</button></div>
          <label>Asunto<input data-letter="subject" maxlength="200" placeholder="Candidatura"></label>
          <label>Saludo<input data-letter="greeting" maxlength="200" placeholder="Estimado equipo…"></label>
          <label>Texto de la carta<textarea data-letter="body" maxlength="20000" rows="9" placeholder="Presenta tu motivación y experiencia relevante"></textarea></label>
        </div>
        <div class="modal-body cv-letter-editor" data-panel-page="signature" ${tab==="signature"?"":"hidden"}>
          <label>Despedida<input data-letter="closing" maxlength="200"></label><label>Firma<input data-letter="signature" maxlength="160"></label>
        </div>
        <div class="modal-footer cv-panel-footer"><button type="button" class="cv-editor-secondary" id="cv-letter-pdf">PDF carta</button><button type="button" class="modal-btn" onclick="closeModal()">Ver carta</button></div>`,panel);
        document.querySelectorAll('#general-settings-modal [data-panel-tab]').forEach(b=>b.addEventListener('click',()=>setActiveEditorPanel(b.dataset.panelTab==='letter'?'btn-content':'btn-structure')));
        const fields=[...document.querySelectorAll('[data-letter]')];
        const hydrate=()=>{const l=cloud().getLetter();fields.forEach(f=>f.value=l[f.dataset.letter]||'');};
        hydrate();
        fields.forEach(f=>f.addEventListener('input',()=>{
            cloud().setLetter({...cloud().getLetter(),[f.dataset.letter]:f.value});
            renderLetter();cloud().checkFit();
        }));
        document.getElementById('cv-letter-pdf').onclick=()=>cloud().printCV();
        document.getElementById('cv-letter-template').onclick=()=>{
            const old=cloud().getLetter();
            if(old.body?.trim()&&!confirm('¿Sustituir el texto actual por un borrador?'))return;
            const p=cloud().getProfile(),name=window.CVSectionsData?.profile?.name||'';
            const english=document.getElementById('cv-letter-language').value==='en';
            const role=old.role||p.targetRole||'',company=old.company||p.company||'';
            const next={...old,role,company,signature:old.signature||name,date:old.date||new Date().toISOString().slice(0,10)};
            if(english){
                next.subject=role?'Application for '+role:'Expression of interest';
                next.greeting=old.recipient?'Dear '+old.recipient+',':'Dear hiring team,';
                next.body='I am writing to express my interest'+(role?' in the '+role+' position':' in your opportunities')+(company?' at '+company:'')+'.\n\nMy experience and training are described in the attached CV. I would welcome the opportunity to discuss how they align with the needs of the role and how I could contribute to your team.\n\nThank you for considering my application. I would be pleased to discuss my background in more detail.';
                next.closing='Kind regards,';
            }else{
                next.subject=role?'Candidatura: '+role:'Carta de presentación';
                next.greeting=old.recipient?'Estimado/a '+old.recipient+',':'Estimado equipo de selección:';
                next.body='Me pongo en contacto para expresar mi interés'+(role?' en el puesto de '+role:' en sus oportunidades profesionales')+(company?' en '+company:'')+'.\n\nEn el CV adjunto recojo mi trayectoria, experiencia y formación. Me gustaría conversar sobre cómo se ajustan a las necesidades del puesto y de qué manera podría contribuir al equipo.\n\nGracias por considerar mi candidatura. Quedo a su disposición para ampliar cualquier información.';
                next.closing='Un cordial saludo,';
            }
            cloud().setLetter(next);hydrate();renderLetter();cloud().checkFit();
        };
    }
    function selectDocument(kind){
        if(!cloud().isAuthenticated()||!['cv','letter'].includes(kind)||(kind==='letter')===isLetter())return;
        const panel=document.querySelector('#cv-tools .dock-btn.is-active')?.id;
        if(kind==='letter')showLetter();else showCV();
        // Keep the desktop inspector contextual; the mobile toggle never opens a modal.
        if(matchMedia('(min-width:1024px)').matches&&document.body.classList.contains('cv-panel-open')&&['btn-general-settings','btn-structure','btn-content'].includes(panel)){
            document.getElementById(panel)?.click();
        }
    }
    function bindDocumentSwitch(){
        const selector=document.getElementById('cv-document-switch');
        let start=null,suppressUntil=0;
        selector.querySelectorAll('button[data-document]').forEach(button=>button.addEventListener('click',event=>{
            if(performance.now()<suppressUntil){event.preventDefault();return;}
            selectDocument(button.dataset.document);
        }));
        selector.addEventListener('pointerdown',event=>{start={id:event.pointerId,x:event.clientX,y:event.clientY};});
        selector.addEventListener('pointercancel',()=>{start=null;});
        selector.addEventListener('pointerup',event=>{
            if(start?.id!==event.pointerId)return;
            const dx=event.clientX-start.x,dy=event.clientY-start.y;start=null;
            if(Math.abs(dx)>=18&&Math.abs(dx)>Math.abs(dy)){suppressUntil=performance.now()+240;selectDocument(dx>0?'letter':'cv');}
        });
        selector.addEventListener('keydown',event=>{
            if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
            event.preventDefault();const kind=['ArrowLeft','Home'].includes(event.key)?'cv':'letter';
            selectDocument(kind);selector.querySelector('button[data-document="'+kind+'"]').focus();
        });
        updateDocumentChrome('cv');
    }
    document.addEventListener('DOMContentLoaded',bindDocumentSwitch);
    window.CVDocuments={showProfiles,showLetterPanel,showCV,showLetter,selectDocument,isLetter,renderLetter,overflow};
})();
