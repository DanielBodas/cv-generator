/* Shared evidence bank. No model calls: the owner chooses what to copy or export. */
(() => {
    const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
    const button=(text,cls,fn)=>{const b=node('button',cls,text);b.type='button';b.onclick=fn;return b;};
    const request=async(url='/api/evidence',payload)=>{
        const r=await fetch(url,payload?{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(payload)}:{cache:'no-store'});
        const data=await r.json();if(!r.ok)throw Error(data.error||'No se pudo conectar');return data;
    };
    const exportFields=({title,category,organization,period,detail,metrics})=>({title,category,organization,period,detail,metrics});
    let selected=new Set();
    function promptFor(entries){
        const target=window.CVCloud.getProfile().targetRole||window.CVCloud.getProfile().name;
        return 'Redacta en inglés una síntesis breve y orientada a este puesto: '+target+'. Agrupa los hitos relacionados sin inventar resultados, métricas, puestos, certificaciones ni equipos a cargo. Mantén las cifras y los límites de las evidencias. Propón un título y una descripción concisa para el CV; no alteres los datos originales.\n\nHITOS CONFIRMADOS:\n'+JSON.stringify(entries.map(exportFields),null,2);
    }
    async function copyText(value,message){
        try{await navigator.clipboard.writeText(value);message.textContent='Copiado. Puedes pegarlo en tu asistente de IA.';}
        catch{
            const area=node('textarea','cv-evidence-copy');area.readOnly=true;area.value=value;area.setAttribute('aria-label','Texto para copiar');message.replaceChildren(area);area.focus();area.select();
        }
    }
    async function show(){
        if(!window.CVCloud?.isAuthenticated())return;
        showModal('<div class="modal-header"><h2>Banco de hitos</h2><button class="btn-close" aria-label="Cerrar" onclick="closeModal()">×</button></div><div class="modal-body cv-evidence-panel"><p class="modal-desc-text">Común a todos tus perfiles. Conserva los hechos completos y selecciona los que quieras sintetizar para un CV.</p><div class="cv-evidence-actions"><input id="cv-evidence-search" type="search" placeholder="Buscar hitos…" aria-label="Buscar hitos"><button type="button" class="modal-btn" id="cv-evidence-new">＋ Hito</button></div><div id="cv-evidence-list" aria-live="polite">Cargando…</div><div id="cv-evidence-status" role="status" class="cv-cloud-error"></div></div><div class="modal-footer cv-panel-footer"><button type="button" id="cv-evidence-all" class="cv-editor-secondary">Seleccionar todos</button><button type="button" id="cv-evidence-copy" class="modal-btn" disabled>Copiar para IA</button></div>','btn-content',{back:window.CVCloud.showContent,backLabel:'Volver a contenido'});
        const list=document.getElementById('cv-evidence-list'),message=document.getElementById('cv-evidence-status'),search=document.getElementById('cv-evidence-search'),copy=document.getElementById('cv-evidence-copy'),all=document.getElementById('cv-evidence-all');
        document.getElementById('cv-evidence-new').onclick=()=>form();
        try{
            const entries=[];let next=null;
            do{const result=await request('/api/evidence'+(next?'?after='+encodeURIComponent(next):''));if(!list.isConnected)return;entries.push(...(result.entries||[]));next=result.next;}while(next);
            entries.sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));const active=entries.filter(x=>!x.archived);
            selected=new Set([...selected].filter(id=>active.some(x=>x.id===id)));
            const update=()=>{copy.disabled=selected.size===0;copy.textContent=selected.size?'Copiar '+selected.size+' para IA':'Copiar para IA';all.textContent=active.length&&active.every(x=>selected.has(x.id))?'Desmarcar todos':'Seleccionar todos';all.disabled=!active.length;};
            const row=item=>{
                const card=node('div','cv-evidence-card');
                const top=node('div','cv-evidence-top');
                const select=node('input');select.type='checkbox';select.checked=selected.has(item.id);select.disabled=item.archived;select.setAttribute('aria-label','Seleccionar '+item.title);
                select.onchange=()=>{if(select.checked)selected.add(item.id);else selected.delete(item.id);update();};
                const titles=node('div','cv-evidence-title');if(item.archived)titles.append(node('small','cv-evidence-category',item.category));titles.append(node('strong','',item.title));
                const edit=button(item.archived?'Recuperar':'Editar','cv-profile-edit',async()=>{
                    edit.disabled=true;
                    try{if(item.archived){await request('/api/evidence',{action:'unarchive',id:item.id,revision:item.revision});await show();}else{const r=await request('/api/evidence?id='+encodeURIComponent(item.id));if(card.isConnected)form(r.entry);}}
                    catch(e){message.textContent=e.message;edit.disabled=false;}
                });
                top.append(select,titles,edit);card.append(top);
                const meta=[item.organization,item.period].filter(Boolean).join(' · ');if(meta)card.append(node('small','cv-evidence-meta',meta));
                const details=node('details','cv-evidence-details');details.append(node('summary','','Ver detalle'),node('p','',item.detail));if(item.metrics)details.append(node('p','cv-evidence-metrics',item.metrics));card.append(details);
                return card;
            };
            const draw=()=>{
                const query=search.value.toLowerCase().trim();const match=x=>!query||[x.title,x.category,x.organization,x.period,x.detail,x.metrics].join(' ').toLowerCase().includes(query);
                list.replaceChildren();const visible=active.filter(match);if(!visible.length)list.append(node('p','cv-editor-empty',query?'No hay coincidencias.':'Todavía no tienes hitos.'));
                const groups=new Map();visible.forEach(item=>{const group=groups.get(item.category)||[];group.push(item);groups.set(item.category,group);});
                groups.forEach((items,category)=>{const section=node('section','cv-evidence-group');section.append(node('h3','cv-editor-section-label',category));items.forEach(item=>section.append(row(item)));list.append(section);});
                const archived=entries.filter(x=>x.archived&&match(x));if(archived.length){const details=node('details','cv-profile-archive');details.append(node('summary','',`Archivados (${archived.length})`));archived.forEach(x=>details.append(row(x)));list.append(details);}update();
            };
            search.oninput=draw;all.onclick=()=>{if(active.every(x=>selected.has(x.id)))selected.clear();else active.forEach(x=>selected.add(x.id));draw();};
            copy.onclick=()=>copyText(promptFor(active.filter(x=>selected.has(x.id))),message);
            draw();
        }catch(e){if(list.isConnected){list.textContent='';message.textContent=e.message;}}
    }
    function form(item=null){
        showModal('<div class="modal-header"><h2>'+(!item?'Nuevo hito':'Editar hito')+'</h2><button class="btn-close" aria-label="Cerrar" onclick="closeModal()">×</button></div><form class="modal-body cv-profile-form" id="cv-evidence-form"><div id="cv-evidence-fields"></div><div id="cv-evidence-history"></div><p id="cv-evidence-error" class="cv-cloud-error" role="status"></p><button class="modal-btn" type="submit">Guardar hito</button><div id="cv-evidence-archive"></div></form>','btn-content',{back:show,backLabel:'Volver al banco de hitos'});
        const host=document.getElementById('cv-evidence-fields'),f=document.getElementById('cv-evidence-form'),message=document.getElementById('cv-evidence-error');
        const fields=[['title','Título',140,true],['category','Grupo',80,true],['organization','Organización',160,false],['period','Fecha o periodo',80,false],['detail','Qué hiciste y por qué',4000,true],['metrics','Resultado / evidencia cuantitativa',600,false]];
        const inputs={};
        fields.forEach(([key,label,max,required])=>{const wrap=node('label','cv-evidence-field',label);const input=node(key==='detail'||key==='metrics'?'textarea':'input');input.name=key;input.maxLength=max;input.required=required;input.value=item?.[key]||'';if(input.tagName==='TEXTAREA')input.rows=key==='detail'?5:3;inputs[key]=input;wrap.append(input);host.append(wrap);});
        if(item?.history?.length){
            const details=node('details','cv-profile-archive');details.append(node('summary','',`Historial (${item.history.length})`));
            [...item.history].reverse().forEach(old=>{const card=node('div','cv-evidence-card');card.append(node('strong','',old.title),node('small','cv-evidence-meta',new Date(old.updatedAt).toLocaleDateString('es-ES')),node('p','',old.detail));if(old.metrics)card.append(node('p','cv-evidence-metrics',old.metrics));card.append(button('Recuperar en formulario','cv-editor-secondary',()=>fields.forEach(([key])=>inputs[key].value=old[key]||'')));details.append(card);});document.getElementById('cv-evidence-history').append(details);
        }
        f.onsubmit=async e=>{e.preventDefault();const submit=f.querySelector('[type=submit]');submit.disabled=true;
            const entry=Object.fromEntries(fields.map(([key])=>[key,inputs[key].value]));try{await request('/api/evidence',{action:item?'update':'create',...(item?{id:item.id,revision:item.revision}:{}),entry});await show();}catch(e){message.textContent=e.message;submit.disabled=false;}};
        if(item){const archive=button('Archivar hito','cv-profile-back danger-action',async()=>{archive.disabled=true;try{await request('/api/evidence',{action:'archive',id:item.id,revision:item.revision});selected.delete(item.id);await show();}catch(e){message.textContent=e.message;archive.disabled=false;}});document.getElementById('cv-evidence-archive').append(archive);}
    }
    window.CVEvidence={show};
})();
