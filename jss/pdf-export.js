/* A real, text-selectable PDF. The share action has its own user gesture for iOS/PWA. */
(() => {
    let current=null,selected='cv',objectURL=null,file=null,controller=null,generation=0;
    const element=id=>document.getElementById(id);
    function release(){
        if(objectURL)URL.revokeObjectURL(objectURL);
        objectURL=null;file=null;
    }
    function filename(data){
        const name=String(data.profileName||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'').slice(0,70);
        const cv=data.draft?.masterConfig?.layout?.atsMode===true?'CV_ATS':'CV';
        return (data.document==='letter'?'Carta':data.document==='both'?cv+'_y_Carta':cv)+(name?'_'+name:'')+'.pdf';
    }
    const hasLetter=()=>!!String(current?.letter?.body||'').trim();
    function select(kind){
        ++generation;controller?.abort();release();selected=kind;
        const choices=element('cv-pdf-dialog').querySelectorAll('[data-pdf-document]');
        for(const button of choices){
            button.setAttribute('aria-pressed',String(button.dataset.pdfDocument===kind));
            button.disabled=button.dataset.pdfDocument!=='cv'&&!hasLetter();
        }
        const empty=kind!=='cv'&&!hasLetter();
        element('cv-pdf-actions').hidden=true;element('cv-pdf-retry').hidden=true;
        const generate=element('cv-pdf-generate');
        generate.hidden=false;generate.disabled=empty;
        const status=element('cv-pdf-message');status.dataset.error='false';
        status.textContent=empty?'La carta está vacía. Puedes preparar solo el CV o editar la carta primero.':kind==='both'?'CV y carta se guardarán juntos en un único PDF.':'';
    }
    async function generate(){
        if(!current||(selected!=='cv'&&!hasLetter())||current.confirmSelection?.(selected)===false)return;
        const id=++generation;
        controller?.abort();controller=new AbortController();release();
        const status=element('cv-pdf-message'),actions=element('cv-pdf-actions'),retry=element('cv-pdf-retry');
        actions.hidden=true;retry.hidden=true;element('cv-pdf-generate').hidden=true;status.dataset.error='false';status.textContent='Preparando el PDF…';
        const data={...current,document:selected};
        try{
            const response=await fetch('/api/pdf',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal:controller.signal,
                body:JSON.stringify({draft:data.draft,letter:data.letter,document:data.document})});
            if(!response.ok){let detail;try{detail=(await response.json()).error;}catch{}throw Error(detail||'No se pudo generar el PDF.');}
            const blob=await response.blob();
            if(blob.type!=='application/pdf'||!blob.size)throw Error('No se recibió un PDF válido.');
            if(id!==generation||!element('cv-pdf-dialog').open)return;
            file=new File([blob],filename(data),{type:'application/pdf'});
            objectURL=URL.createObjectURL(file);
            const download=element('cv-pdf-download'),open=element('cv-pdf-open'),share=element('cv-pdf-share');
            download.href=objectURL;download.download=file.name;open.href=objectURL;
            let shareable=false;try{shareable=!!navigator.canShare?.({files:[file]});}catch{}
            share.hidden=!shareable;
            status.textContent='PDF listo. Puedes guardarlo o compartirlo.';
            actions.hidden=false;
            // Download or share only after a deliberate user action, on every device.
        }catch(e){
            if(id!==generation||e.name==='AbortError')return;
            status.dataset.error='true';status.textContent=e.message||'No se pudo generar el PDF.';
            retry.hidden=false;
        }
    }
    function open(data){
        current=data;const dialog=element('cv-pdf-dialog');
        if(!dialog.open)dialog.showModal();
        select(data.document==='letter'?'letter':'cv');
    }
    document.addEventListener('DOMContentLoaded',()=>{
        element('cv-pdf-retry').onclick=generate;
        element('cv-pdf-generate').onclick=generate;
        element('cv-pdf-dialog').querySelectorAll('[data-pdf-document]').forEach(button=>button.onclick=()=>select(button.dataset.pdfDocument));
        element('cv-pdf-share').onclick=async()=>{
            if(!file)return;
            try{await navigator.share({files:[file],title:file.name});}
            catch(e){if(e.name!=='AbortError')element('cv-pdf-message').textContent='No se pudo compartir. Puedes descargar o abrir el PDF.';}
        };
        element('cv-pdf-dialog').addEventListener('close',()=>{++generation;controller?.abort();current=null;release();});
        window.addEventListener('pagehide',release);
    });
    window.CVPdf={open};
})();
