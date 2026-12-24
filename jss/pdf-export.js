/* One modal, one save action. Prepare the selected PDF privately in the
   background so that the final tap has a fresh browser/iOS user gesture. */
(() => {
    let current=null,selected='cv',format='visual',objectURL=null,file=null,generation=0;
    let pending=null,running=false,timer=null,failed=false,preferDownload=false;
    const element=id=>document.getElementById(id);
    const dialog=()=>element('cv-pdf-dialog');
    const saveButton=()=>element('cv-pdf-download');
    const hasLetter=()=>!!String(current?.letter?.body||'').trim();
    const available=()=>!!current&&(selected==='cv'||hasLetter());
    const mobile=()=>matchMedia('(pointer:coarse)').matches||/iPhone|iPad|iPod/i.test(navigator.userAgent);
    function release(delay=0){
        const url=objectURL;
        objectURL=null;file=null;
        if(url){if(delay)setTimeout(()=>URL.revokeObjectURL(url),delay);else URL.revokeObjectURL(url);}
        const button=saveButton();button.removeAttribute('href');button.removeAttribute('download');
    }
    function filename(data){
        const name=String(data.profileName||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'').slice(0,70);
        const cv=data.draft?.masterConfig?.layout?.atsMode===true?'CV_ATS':'CV';
        return (data.document==='letter'?'Carta':data.document==='both'?cv+'_y_Carta':cv)+(name?'_'+name:'')+'.pdf';
    }
    function status(message,error=false){
        const node=element('cv-pdf-message');node.dataset.error=String(error);node.textContent=message;
    }
    function primary(label,disabled,busy=false){
        const button=saveButton();
        button.textContent=label;button.setAttribute('aria-disabled',String(disabled));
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
        if(!available()){
            status('La carta de este perfil aún no tiene contenido. Puedes completarla o elegir solo el CV.');
            primary('Editar carta',false);return;
        }
        status(kind==='both'?'CV y carta se guardarán juntos en un único PDF.':'');
        primary('Preparando PDF…',true,true);
        const draft={...current.draft,masterConfig:{...current.draft.masterConfig,layout:{...current.draft.masterConfig.layout,atsMode:format==='ats'}}};
        pending={id:generation,data:{...current,draft,document:kind}};
        // Coalesce rapid taps; never send two concurrent rendering requests
        // from the same dialog or save a previously selected file.
        timer=setTimeout(pump,120);
    }
    async function pump(){
        if(running||!pending||!dialog().open)return;
        const job=pending;pending=null;running=true;
        const {id,data}=job;
        try{
            const response=await fetch('/api/pdf',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
                body:JSON.stringify({draft:data.draft,letter:data.letter,document:data.document})});
            if(!response.ok){let detail;try{detail=(await response.json()).error;}catch{}throw Error(detail||'No se pudo generar el PDF.');}
            const blob=await response.blob();
            if(blob.type!=='application/pdf'||!blob.size)throw Error('No se recibió un PDF válido.');
            if(id!==generation||!dialog().open)return;
            file=new File([blob],filename(data),{type:'application/pdf'});
            objectURL=URL.createObjectURL(file);
            const button=saveButton();button.href=objectURL;button.download=file.name;
            primary('Guardar PDF',false);
        }catch(e){
            if(id!==generation||!dialog().open)return;
            failed=true;status(e.message||'No se pudo generar el PDF.',true);primary('Reintentar',false);
        }finally{
            running=false;
            if(pending&&dialog().open)pump();
        }
    }
    function open(data){
        current=data;format=data.draft?.masterConfig?.layout?.atsMode===true?'ats':'visual';
        if(!dialog().open)dialog().showModal();
        select(data.document==='letter'?'letter':'cv');
    }
    document.addEventListener('DOMContentLoaded',()=>{
        dialog().querySelectorAll('[data-pdf-format]').forEach(button=>button.onclick=()=>{if(format!==button.dataset.pdfFormat){format=button.dataset.pdfFormat;select(selected);}});
        dialog().querySelectorAll('[data-pdf-document]').forEach(button=>button.onclick=()=>{
            if(button.dataset.pdfDocument!==selected)select(button.dataset.pdfDocument);
        });
        saveButton().addEventListener('keydown',event=>{
            if(event.key===' '||(event.key==='Enter'&&!saveButton().hasAttribute('href'))){
                event.preventDefault();saveButton().click();
            }
        });
        saveButton().onclick=async event=>{
            if(current&&!available()){
                event.preventDefault();dialog().close();window.CVDocuments?.showLetterPanel('letter');return;
            }
            if(failed){event.preventDefault();select(selected);return;}
            if(!file||!current||saveButton().getAttribute('aria-disabled')==='true'){
                event.preventDefault();return;
            }
            if(current.confirmSelection?.(selected,format)===false){event.preventDefault();return;}
            // On mobile use the OS save sheet when file sharing is supported.
            // Otherwise the same real download link works in any browser.
            let canShare=false;
            try{canShare=!preferDownload&&mobile()&&!!navigator.share&&!!navigator.canShare?.({files:[file]});}catch{}
            if(!canShare)return;
            event.preventDefault();
            try{await navigator.share({files:[file],title:file.name});}
            catch(e){
                if(e.name!=='AbortError'){
                    preferDownload=true;status('Pulsa Guardar PDF de nuevo para descargarlo directamente.');
                }
            }
        };
        dialog().addEventListener('close',()=>{
            ++generation;clearTimeout(timer);pending=null;current=null;release(30000);
        });
        window.addEventListener('pagehide',()=>release());
    });
    window.CVPdf={open};
})();
