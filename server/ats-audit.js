import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {cleanATSText} from '../jss/ats-model.js';

// Read the actual downloadable bytes using a separate PDF text engine. No CV
// text is logged or sent to a third party. This is a document integrity check,
// NOT an imitation or a guarantee of Workday's proprietary entity recognizer.
const require=createRequire(import.meta.url);
const standardFontDataUrl=path.join(path.dirname(require.resolve('pdfjs-dist/package.json')),'standard_fonts')+path.sep;
const normalized=value=>cleanATSText(value).normalize('NFKC').replace(/\s+/gu,' ').trim();
export async function extractATSPdfText(bytes){
    const task=getDocument({data:new Uint8Array(bytes),standardFontDataUrl,disableFontFace:true,useSystemFonts:true,isEvalSupported:false,verbosity:0});
    try{
        const doc=await task.promise;
        if(doc.numPages!==1)throw Error('ATS document must contain one page');
        const page=await doc.getPage(1),content=await page.getTextContent();
        return content.items.filter(item=>typeof item.str==='string').map(item=>item.str+(item.hasEOL?'\n':'')).join('');
    }finally{await task.destroy();}
}
export async function auditATSPdf(bytes,records){
    const actual=normalized(await extractATSPdfText(bytes));
    const expected=normalized(records.map(r=>r.kind==='section'?r.text.toUpperCase():r.text).join(' '));
    if(actual!==expected){
        const error=new Error('El PDF ATS no conserva todo el texto en el orden previsto.');error.code='ATS_TEXT_MISMATCH';throw error;
    }
    return true;
}
