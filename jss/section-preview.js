/** Peek at the same A4 renderer with an isolated draft. No selection, save,
 * or profile changes happen until the ordinary format button is tapped. */
let active=null,cancelPress=null;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
function close(){
    const old=active;active=null;if(!old)return;
    old.observer?.disconnect();old.root.remove();
    if(old.panel)old.panel.inert=old.panelWasInert;
    if(!old.held&&old.returnFocus?.isConnected)old.returnFocus.focus({preventScroll:true});
}
function dismiss(){cancelPress?.();close();}
function layout(state){
    if(!state.ready||active!==state)return;
    const {paper,stage,holder}=state;
    const pw=paper.offsetWidth,ph=paper.offsetHeight;
    if(!pw||!ph)return;
    let x=0,y=0,w=pw,h=ph;
    const target=paper.querySelector('[data-section-id="'+state.sectionId+'"]');
    if(state.focused&&target){
        const p=paper.getBoundingClientRect(),r=target.getBoundingClientRect(),scale=p.width/pw||1;
        // Crop exactly the selected section of the real A4. Exclude neighbouring
        // sections and unused allocation, while retaining the actual typography.
        x=Math.max(0,(r.left-p.left)/scale);y=Math.max(0,(r.top-p.top)/scale);
        w=Math.min(pw-x,r.width/scale);
        const ink=window.cvSectionContentHeight(target);
        h=Math.min(ph-y,r.height/scale,ink>0?ink:r.height/scale);
    }
    const scale=Math.min(state.focused?3:1.3,(stage.clientWidth-4)/w,(stage.clientHeight-4)/h);
    if(!(scale>0))return;
    holder.style.width=w*scale+'px';holder.style.height=h*scale+'px';
    paper.style.transform='translate('+(-x*scale)+'px,'+(-y*scale)+'px) scale('+scale+')';
    if(target)target.classList.toggle('cv-preview-highlight',!state.focused);
}
async function open(sectionId,format,label,held=false,returnFocus=null){
    close();
    const root=el('div','cv-format-preview hide-on-print'+(held?' is-held':''));
    root.setAttribute('role',held?'status':'dialog');root.setAttribute('aria-label','Vista previa: '+label);
    if(!held)root.setAttribute('aria-modal','true');
    const header=el('div','cv-format-preview-head');
    const actions=el('div','cv-format-preview-actions');
    const sectionToggle=el('button','','CV completo');sectionToggle.type='button';sectionToggle.setAttribute('aria-pressed','true');sectionToggle.setAttribute('aria-label','CV completo');
    const dismiss=el('button','cv-format-preview-close','×');dismiss.type='button';dismiss.setAttribute('aria-label','Cerrar vista previa');
    if(held)header.append(el('span','cv-format-preview-caption','Suelta para volver'));
    else{
        header.append(el('span','cv-format-preview-caption',label));
        actions.append(sectionToggle,dismiss);header.append(actions);
    }
    const stage=el('div','cv-format-preview-stage'),holder=el('div','cv-format-preview-holder'),paper=el('div','page-a4 cv-display-preview-paper');
    paper.setAttribute('aria-hidden','true');paper.inert=true;holder.append(paper);stage.append(holder);
    const notice=el('div','cv-format-preview-notice','Preparando tu CV…');
    root.append(header,stage,notice);document.body.append(root);
    const panel=held?null:document.getElementById('general-settings-modal'),panelWasInert=panel?.inert;
    if(panel)panel.inert=true;
    const state={root,stage,holder,paper,sectionId,held,returnFocus,ready:false,focused:true,panel,panelWasInert};
    active=state;
    sectionToggle.onclick=()=>{state.focused=!state.focused;sectionToggle.textContent=state.focused?'CV completo':'Ver sección';sectionToggle.setAttribute('aria-pressed',String(state.focused));sectionToggle.setAttribute('aria-label',sectionToggle.textContent);layout(state);};
    dismiss.onclick=close;
    if(!held)root.addEventListener('keydown',event=>{
        if(event.key!=='Tab')return;
        if(!event.shiftKey&&document.activeElement===dismiss){event.preventDefault();sectionToggle.focus();}
        else if(event.shiftKey&&document.activeElement===sectionToggle){event.preventDefault();dismiss.focus();}
    });
    if(!held)dismiss.focus({preventScroll:true});
    try{
        const rendered=await window.renderCVFormatPreview(paper,sectionId,format);
        if(active!==state||!rendered)return;
        const overflow=window.cvVisualOverflow(paper);
        notice.hidden=!overflow;
        notice.textContent=overflow?'Necesita más espacio en A4.':'';
        notice.classList.toggle('is-warning',overflow);
        state.ready=true;layout(state);holder.classList.add('is-ready');
        if(typeof ResizeObserver==='function'){state.observer=new ResizeObserver(()=>layout(state));state.observer.observe(stage);}
    }catch{if(active===state){notice.textContent='No se pudo preparar la vista previa. Vuelve a intentarlo.';notice.classList.add('is-warning');}}
}
/** Show the actual current A4 without leaving the design panel or saving a
 * different template. Keep the original paper mounted and untouched. */
async function openCurrent(returnFocus=null){
    close();
    const root=el('div','cv-format-preview hide-on-print cv-design-preview');
    root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Vista previa del CV');
    const header=el('div','cv-format-preview-head'),caption=el('span','cv-format-preview-caption','Vista previa del CV');
    const actions=el('div','cv-format-preview-actions'),back=el('button','','Volver a Diseño');back.type='button';actions.append(back);header.append(caption,actions);
    const stage=el('div','cv-format-preview-stage'),holder=el('div','cv-format-preview-holder'),notice=el('div','cv-format-preview-notice','Preparando tu CV…');
    stage.append(holder);root.append(header,stage,notice);document.body.append(root);
    const panel=document.getElementById('general-settings-modal'),panelWasInert=panel?.inert;if(panel)panel.inert=true;
    const state={root,stage,holder,sectionId:null,held:false,returnFocus,ready:false,focused:false,panel,panelWasInert};active=state;
    back.onclick=close;back.focus({preventScroll:true});
    root.addEventListener('keydown',event=>{if(event.key==='Tab'){event.preventDefault();back.focus();}});
    try{
        // Flush the paper renderer, not the database. All edits are already in
        // the normal local design state and its existing autosave flow.
        await window.refreshCV();if(active!==state)return;
        const source=document.getElementById('cv-page');if(!source||source.hidden)throw Error('Missing paper');
        const paper=source.cloneNode(true);paper.removeAttribute('id');paper.classList.add('cv-display-preview-paper');paper.inert=true;paper.setAttribute('aria-hidden','true');
        // Remove editor-only controls; make copied IDs unique, including SVG
        // definitions, so the preview never interferes with the live document.
        paper.querySelectorAll('.btn-edit-section,.section-toolbar').forEach(n=>n.remove());
        const ids=new Map();for(const n of paper.querySelectorAll('[id]')){ids.set(n.id,'cv-design-preview-'+n.id);n.id=ids.get(n.id);}
        for(const n of paper.querySelectorAll('*'))for(const attr of [...n.attributes]){
            let value=attr.value;if(value.startsWith('#')&&ids.has(value.slice(1)))value='#'+ids.get(value.slice(1));
            value=value.replace(/url\(#([^)]*)\)/g,(m,id)=>ids.has(id)?'url(#'+ids.get(id)+')':m);
            if(value!==attr.value)n.setAttribute(attr.name,value);
        }
        paper.style.removeProperty('transform');paper.style.removeProperty('margin');holder.append(paper);state.paper=paper;
        const overflow=window.CVATS?.isActive()?false:window.cvVisualOverflow?.();
        notice.hidden=!overflow;notice.textContent=overflow?'Necesita más espacio en A4.':'';notice.classList.toggle('is-warning',!!overflow);
        state.ready=true;layout(state);holder.classList.add('is-ready');
        if(typeof ResizeObserver==='function'){state.observer=new ResizeObserver(()=>layout(state));state.observer.observe(stage);}
    }catch{if(active===state){notice.hidden=false;notice.textContent='No se pudo preparar la vista previa. Vuelve a intentarlo.';notice.classList.add('is-warning');}}
}
/** A vertical scroll gesture cancels the 380ms press; a completed peek
 * suppresses the subsequent synthetic click, so releasing cannot save. */
export function bindFormatPeek(button,sectionId,format,label){
    let timer=null,session=null,suppress=false;
    const clear=()=>{clearTimeout(timer);timer=null;};
    const end=()=>{
        clear();if(session?.held){suppress=true;if(active?.held)close();}
        session=null;if(cancelPress===cancel)cancelPress=null;
    };
    const cancel=()=>{suppress=true;end();};
    button.addEventListener('pointerdown',event=>{
        if(!event.isPrimary||event.button!==0)return;
        end();suppress=false;
        session={id:event.pointerId,x:event.clientX,y:event.clientY,held:false};cancelPress=cancel;
        try{button.setPointerCapture(event.pointerId);}catch{}
        timer=setTimeout(()=>{if(!session||!button.isConnected)return;session.held=true;suppress=true;open(sectionId,format,label,true,button);},380);
    });
    button.addEventListener('pointermove',event=>{
        if(!session||event.pointerId!==session.id||session.held)return;
        if(Math.hypot(event.clientX-session.x,event.clientY-session.y)>10)cancel();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,event=>{if(session&&event.pointerId===session.id){if(type==='pointercancel')cancel();else end();}});
    button.addEventListener('contextmenu',event=>event.preventDefault());
    button.addEventListener('click',event=>{if(suppress){suppress=false;event.preventDefault();event.stopImmediatePropagation();}},true);
    button.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.shiftKey){event.preventDefault();open(sectionId,format,label,false,button);}});
}
if(typeof window!=='undefined'){
    window.CVFormatPreview={open,openCurrent,close:dismiss,bind:bindFormatPeek};
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&active){event.preventDefault();event.stopImmediatePropagation();close();}},true);
    window.addEventListener('blur',()=>{if(cancelPress||active?.held)dismiss();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)dismiss();});
}
