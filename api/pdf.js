import {PDFDocument} from 'pdf-lib';
import {atsPresentationFormat} from '../jss/ats-model.js';
import {pdfContentDisposition} from '../jss/pdf-filename.js';
import {config,sessionInfo,originOK,headers,body} from '../server/auth.js';
import {validDraft} from '../server/model.js';
import {validLetter,normalizeLetter} from '../server/profiles.js';

export function createPdfHandler({getConfig=config,render=async value=>(await import('../server/pdf-render.js')).renderPdf(value)}={}){
    return async function handler(req,res){
        headers(res);
        const c=getConfig();
        if(!c||!sessionInfo(c,req))return res.status(401).json({error:'Inicia sesión para descargar el PDF.'});
        if(req.method!=='POST')return res.status(405).json({error:'Método no permitido'});
        if(!originOK(c,req))return res.status(403).json({error:'Origen no autorizado'});
        let data;
        try{
            data=body(req);
            if(!validDraft(data?.draft)||!validLetter(data?.letter)||!['cv','letter','both'].includes(data.document))throw Error();
            if(data.document!=='cv'&&!data.letter.body?.trim())throw Error();
        }catch{return res.status(400).json({error:'Documento no válido.'});}
        try{
            const bytes=await render({draft:data.draft,letter:normalizeLetter(data.document==='cv'?{}:data.letter),document:data.document});
            if(!Buffer.isBuffer(bytes)||bytes.length>4_300_000||bytes.subarray(0,5).toString()!=='%PDF-')throw Error('output');
            const pdf=await PDFDocument.load(bytes);
            const pages=data.document==='both'?2:1;
            if(pdf.getPageCount()!==pages)throw Error('Unexpected page count');
            res.setHeader('X-CV-PDF-Document',data.document);
            res.setHeader('X-CV-PDF-Pages',String(pages));
            res.setHeader('X-CV-PDF-Format',data.document==='letter'?'letter':atsPresentationFormat(data.draft.masterConfig.layout));
            res.setHeader('Content-Type','application/pdf');
            res.setHeader('Content-Disposition',pdfContentDisposition(data.draft,data.document,data.filenameOptions));
            return res.status(200).send(bytes);
        }catch(error){
            if(error?.code==='A4_OVERFLOW')return res.status(422).json({error:'El contenido no cabe todavía en A4. Reduce elementos visibles o usa un formato más compacto antes de guardar.'});
            if(error?.code==='ATS_TEXT_MISMATCH')return res.status(422).json({error:'La verificación del PDF ATS detectó datos incompletos o fuera de orden. No se descargó un CV incorrecto.'});
            if(error?.code==='BUSY')return res.status(429).json({error:'Ya se está preparando un PDF. Reintenta en unos segundos.'});
            // Never log CV content, headers, tokens or the input document.
            console.error('PDF rendering failed:',error?.name||'Error');
            return res.status(503).json({error:'No se pudo preparar el PDF. Reinténtalo.'});
        }
    };
}
export default createPdfHandler();
