import {pdfFilename,localExportDate} from './pdf-filename.js';
/* One modal, one save action. Prepare the selected PDF privately in the
   background so that the final tap has a fresh browser/iOS user gesture. */
(() => {
    let current=null,selected='cv',format='visual',ready=null,generation=0;
    let dateMode='year',exportDate='',includeRole=false;
    let pending=null,running=false,timer=null,failed=false,preferDownload=false;
    const element=id=>document.getElementById(id);
    const dialog=()=>element('cv-pdf-dialog');
    const saveButton=()=>element('cv-pdf-download');
    const hasLetter=()=>!!String(current?.letter?.body||'').trim();
    const available=()=>!!current&&(selected==='cv'||hasLetter());
    const pageCount=kind=>kind==='both'?2:1;
    const formatName=mode=>mode==='ats-editorial'?'ATS editorial':mode==='ats'?'ATS':'visual';
    const saveLabel=(kind,mode)=>kind==='letter'?'Guardar solo carta · 1 pág.':kind==='both'?`Guardar CV ${formatName(mode)} y carta · 2 págs.`:`Guardar solo CV ${formatName(mode)} · 1 pág.`;
    const matchesSelection=job=>!!job&&dialog().open&&job.id===generation&&job.document===selected&&job.format===format;
    const mobile=()=>matchMedia('(pointer:coarse)').matches||/iPhone|iPad|iPod/i.test(navigator.userAgent);
    function release(delay=0){
        const url=ready?.url;
        ready=null;
        if(url){if(delay)setTimeout(()=>URL.revokeObjectURL(url),delay);else URL.revokeObjectURL(url);}
    }
    const namingOptions=()=>({dateMode,date:exportDate,targetRole:includeRole?current?.targetRole:''});
    function updateFilename(){
        if(!current)return;
        const name=pdfFilename(current.draft,selected,namingOptions());
        element('cv-pdf-filename').textContent=name;
        for(const button of dialog().querySelectorAll('[data-pdf-date]')){
            button.setAttribute('aria-pressed',String(button.dataset.pdfDate===dateMode));
        }
        element('cv-pdf-role-row').hidden=!String(current.targetRole||'').trim();
        element('cv-pdf-role').checked=includeRole;
        // Filename options never change the selected document or its bytes.
        // Create the actual File only when the matching selection is saved.
    }
    function status(message,error=false){
        const node=element('cv-pdf-message');node.dataset.error=String(error);node.textContent=message;
    }
    function primary(label,disabled,busy=false){
        const button=saveButton();
        button.textContent=label;button.disabled=disabled;button.setAttribute('aria-disabled',String(disabled));
        button.dataset.busy=String(busy);button.setAttribute('aria-busy',String(busy));
        button.tabIndex=disabled?-1:0;
    }
    function select(kind){
        if(!current||!['cv','letter','both'].includes(kind))return;
        ++generation;clearTimeout(timer);pending=null;release(30000);
        selected=kind;failed=false;preferDownload=false;
        element('cv-pdf-format').hidden=kind==='letter';
        for(const button of dialog().querySelectorAll('[data-pdf-format]'))button.setAttribute('aria-pressed',String(button.dataset.pdfFormat===format));
        for(const button of dialog().querySelectorAll('[data-pdf-document]')){
            button.setAttribute('aria-pressed',String(button.dataset.pdfDocument===kind));
            // A missing letter blocks only export, never changing the choice.
            button.disabled=false;
        }
        updateFilename();
        if(!available()){
            status('La carta de este perfil aún no tiene contenido. Puedes completarla o elegir solo el CV.');
            primary('Editar carta',false);return;
        }
        status(kind==='both'?'CV y carta se guardarán juntos en un único PDF.':'');
        primary('Preparando PDF…',true,true);
        const draft={...current.draft,masterConfig:{...current.draft.masterConfig,layout:{...current.draft.masterConfig.layout,atsMode:format!=='visual',atsPresentation:format==='ats-editorial'?'editorial':'linear'}}};
        pending={id:generation,document:kind,format,data:{...current,draft,letter:kind==='cv'?{}:current.letter,document:kind}};
        // Coalesce rapid taps; never send two concurrent rendering requests
        // from the same dialog or save a previously selected file.
        timer=setTimeout(pump,120);
    }
    async function pump(){
        if(running||!pending||!dialog().open)return;
        const job=pending;pending=null;running=true;
        const {data}=job;
        try{
            const response=await fetch('/api/pdf',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
                body:JSON.stringify({draft:data.draft,letter:data.letter,document:data.document,filenameOptions:namingOptions()})});
            if(!response.ok){let detail;try{detail=(await response.json()).error;}catch{}throw Error(detail||'No se pudo generar el PDF.');}
            // A response for another document (or unexpected page count) is
            // not a valid download, even if it is a syntactically valid PDF.
            if(response.headers.get('X-CV-PDF-Document')!==job.document||response.headers.get('X-CV-PDF-Pages')!==String(pageCount(job.document))||response.headers.get('X-CV-PDF-Format')!==(job.document==='letter'?'letter':job.format))throw Error('El PDF recibido no coincide con la selección. Vuelve a generarlo.');
            const blob=await response.blob();
            if(blob.type!=='application/pdf'||!blob.size)throw Error('No se recibió un PDF válido.');
            if(!matchesSelection(job))return;
            ready={id:job.id,document:job.document,format:job.format,blob,url:URL.createObjectURL(blob)};
            updateFilename();
            primary(saveLabel(job.document,job.format),false);
        }catch(e){
            if(!matchesSelection(job))return;
            failed=true;status(e.message||'No se pudo generar el PDF.',true);primary('Reintentar',false);
        }finally{
            running=false;
            if(pending&&dialog().open)pump();
        }
    }
    function open(data){
        current=data;dateMode='year';exportDate=localExportDate();includeRole=false;format=data.draft?.masterConfig?.layout?.atsMode===true?(data.draft.masterConfig.layout.atsPresentation==='editorial'?'ats-editorial':'ats'):'visual';
        if(!dialog().open)dialog().showModal();
        select(data.document==='letter'?'letter':'cv');
    }
    document.addEventListener('DOMContentLoaded',()=>{
        dialog().querySelectorAll('[data-pdf-date]').forEach(button=>button.onclick=()=>{
            dateMode=button.dataset.pdfDate;updateFilename();
        });
        element('cv-pdf-role').addEventListener('change',event=>{
            includeRole=event.target.checked;updateFilename();
        });
        dialog().querySelectorAll('[data-pdf-format]').forEach(button=>button.onclick=()=>{if(format!==button.dataset.pdfFormat){format=button.dataset.pdfFormat;select(selected);}});
        dialog().querySelectorAll('[data-pdf-document]').forEach(button=>button.onclick=()=>{
            if(button.dataset.pdfDocument!==selected)select(button.dataset.pdfDocument);
        });
        saveButton().onclick=async ()=>{
            if(current&&!available()){
                dialog().close();window.CVDocuments?.showLetterPanel('letter');return;
            }
            if(failed){select(selected);return;}
            if(!matchesSelection(ready)||!current||saveButton().disabled)return;
            const prepared=ready;
            if(current.confirmSelection?.(prepared.document,prepared.format)===false)return;
            if(!matchesSelection(prepared))return;
            // Snapshot both the selection and its bytes on the same user tap.
            // A real button has no stale href/default activation on iOS.
            const file=new File([prepared.blob],pdfFilename(current.draft,prepared.document,namingOptions()),{type:'application/pdf'});
            let canShare=false;
            try{canShare=!preferDownload&&mobile()&&!!navigator.share&&!!navigator.canShare?.({files:[file]});}catch{}
            if(canShare){
                primary('Abriendo opciones de guardado…',true,true);
                try{await navigator.share({files:[file]});}
                catch(e){
                    if(e.name!=='AbortError'&&matchesSelection(prepared)){
                        preferDownload=true;status('Pulsa de nuevo para descargar el archivo directamente.');
                    }
                }finally{
                    if(matchesSelection(prepared))primary(saveLabel(prepared.document,prepared.format),false);
                }
                return;
            }
            // Dispatch a fresh link for these exact bytes and name only. The
            // modal button itself never carries the URL of an old selection.
            const link=document.createElement('a');link.href=prepared.url;link.download=file.name;
            document.body.append(link);link.click();link.remove();
        };
        dialog().addEventListener('close',()=>{
            if(dialog().open)return;
            ++generation;clearTimeout(timer);pending=null;current=null;release(30000);
        });
        window.addEventListener('pagehide',()=>{++generation;clearTimeout(timer);pending=null;release(30000);});
        window.addEventListener('pageshow',event=>{if(event.persisted&&dialog().open&&current)select(selected);});
    });
    window.CVPdf={open};
})();
