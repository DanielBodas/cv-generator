import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {createPdfHandler} from '../api/pdf.js';
import {config,token,hash} from '../server/auth.js';
import {validDraft} from '../server/model.js';
import {pdfFilename,pdfContentDisposition,localExportDate} from '../jss/pdf-filename.js';
const c=config({CV_ALLOWED_EMAIL:'owner@example.test',CV_ORIGIN:'https://test.example',CV_AUTH_SECRET:'x'.repeat(48),CV_MONGODB_URI:'mongodb://invalid',CV_DB_NAME:'cvstudio_data',CV_PREVIEW_KEY_HASH:hash('example'),VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'feature/cv-profiles'});
const draft={masterConfig:{theme:{primaryColor:'#123456'},layout:{columns:'200px 1fr',gridAreas:['sidebar main'],sectionGap:'12px'},sections:[{id:'about',area:'main',weight:true}]},sectionsData:{about:{description:'Texto de CV seleccionable'}}};
const res=()=>({code:null,data:null,headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this;},json(data){this.data=data;return this;},send(data){this.data=data;return this;}});
async function pdfBytes(count){const pdf=await PDFDocument.create();for(let i=0;i<count;i++)pdf.addPage();return Buffer.from(await pdf.save());}
test('PDF export is private, validates same-origin and document, and returns real PDF bytes',async()=>{
    assert.ok(validDraft(draft));
    let calls=0;
    const handler=createPdfHandler({getConfig:()=>c,render:async value=>{calls++;assert.deepEqual(value.draft,draft);assert.equal(value.letter.body,value.document==='cv'?'':'Carta');return pdfBytes(value.document==='both'?2:1);}});
    const hdr={origin:c.origin,cookie:'__Host-cvlegacy='+token(c,Date.now(),{method:'code',sessionId:'test'})};
    const payload={draft,letter:{body:'Carta'},document:'cv'};
    for(const [request,expected] of [
        [{method:'POST',headers:{},body:payload},401],
        [{method:'POST',headers:{...hdr,origin:'https://other.example'},body:payload},403],
        [{method:'GET',headers:hdr},405],
        [{method:'POST',headers:hdr,body:{...payload,document:'bad'}},400],
        [{method:'POST',headers:hdr,body:{...payload,document:'letter',letter:{body:''}}},400],
        [{method:'POST',headers:hdr,body:{...payload,document:'both',letter:{body:''}}},400]
    ]){const r=res();await handler(request,r);assert.equal(r.code,expected);}
    assert.equal(calls,0);
    const good=res();await handler({method:'POST',headers:hdr,body:payload},good);
    assert.equal(good.code,200);assert.equal(good.headers['Content-Type'],'application/pdf');assert.match(good.headers['Cache-Control'],/no-store/);assert.equal(calls,1);assert.equal(good.headers['X-CV-PDF-Document'],'cv');assert.equal(good.headers['X-CV-PDF-Pages'],'1');assert.equal(good.headers['X-CV-PDF-Format'],'visual');assert.equal((await PDFDocument.load(good.data)).getPageCount(),1);
    const combined=res();await handler({method:'POST',headers:hdr,body:{...payload,document:'both'}},combined);assert.equal(combined.code,200);assert.match(combined.headers['Content-Disposition'],/CV and Cover Letter/);assert.equal(calls,2);assert.equal(combined.headers['X-CV-PDF-Document'],'both');assert.equal(combined.headers['X-CV-PDF-Pages'],'2');assert.equal((await PDFDocument.load(combined.data)).getPageCount(),2);
    const onlyLetter=res();await handler({method:'POST',headers:hdr,body:{...payload,document:'letter'}},onlyLetter);assert.equal(onlyLetter.code,200);assert.equal(onlyLetter.headers['X-CV-PDF-Format'],'letter');assert.equal((await PDFDocument.load(onlyLetter.data)).getPageCount(),1);
});

test('the offline PDF renderer cannot access arbitrary files or internet URLs',async()=>{
    const {localAsset}=await import('../server/pdf-render.js');
    assert.equal(localAsset(new URL('https://cv-export.invalid/css/main.css')),'css/main.css');
    assert.equal(localAsset(new URL('https://cv-export.invalid/api/photo')),'sections/profile/photo.svg');
    for(const value of ['https://example.com/css/main.css','https://cv-export.invalid/server/auth.js','https://cv-export.invalid/.env','https://cv-export.invalid/sections/profile/photo.svg','https://cv-export.invalid/css/%2e%2e/server/auth.js','file:///etc/passwd'])assert.equal(localAsset(new URL(value)),null);
});

test('candidate-facing filenames are independent of internal profile names and ATS format',()=>{
    const draft={masterConfig:{layout:{atsMode:true}},sectionsData:{profile:{name:'Example Person'}}};
    assert.equal(pdfFilename(draft,'cv'),'Example Person - CV.pdf');
    draft.masterConfig.layout.atsMode=false;
    assert.equal(pdfFilename(draft,'cv'),'Example Person - CV.pdf');
    assert.equal(pdfFilename(draft,'letter'),'Example Person - Cover Letter.pdf');
    assert.equal(pdfFilename(draft,'both'),'Example Person - CV and Cover Letter.pdf');
    assert.equal(pdfFilename({sectionsData:{header:{name:'Legacy Candidate'}}},'cv'),'Legacy Candidate - CV.pdf');
    assert.equal(pdfFilename({},'cv'),'CV.pdf');
});
test('filenames preserve accents and sanitize unsafe characters for downloads and headers',()=>{
    const draft={sectionsData:{profile:{name:'  Élodie   García / Vega\r\n"  '}}};
    assert.equal(pdfFilename(draft,'cv'),'Élodie García Vega - CV.pdf');
    const disposition=pdfContentDisposition(draft,'cv');
    assert.match(disposition,/filename="Elodie Garcia Vega - CV.pdf"/);
    assert.ok(disposition.includes("filename*=UTF-8''%C3%89lodie%20Garc%C3%ADa%20Vega%20-%20CV.pdf"));
    assert.doesNotMatch(disposition,/[\r\n]/);
    assert.equal(pdfFilename({sectionsData:{profile:{name:'<>..'}}},'letter'),'Cover Letter.pdf');
});

test('date and target role are independent optional filename fields, never internal revisions',()=>{
    const draft={sectionsData:{profile:{name:'Example Person'}}};
    const base={date:'2026-12-25'};
    assert.equal(pdfFilename(draft,'cv',{...base,dateMode:'year'}),'Example Person - CV - 2026.pdf');
    assert.equal(pdfFilename(draft,'cv',{...base,dateMode:'full',targetRole:'Product Owner'}),'Example Person - CV - Product Owner - 2026-12-25.pdf');
    assert.equal(pdfFilename(draft,'letter',{...base,dateMode:'none',targetRole:'Product Owner',revision:3}),'Example Person - Cover Letter - Product Owner.pdf');
    assert.equal(pdfFilename(draft,'cv',{date:'2026-02-31',dateMode:'full'}),'Example Person - CV.pdf');
    assert.equal(localExportDate(new Date(2026,0,2,0,5)),'2026-01-02');
    const long=pdfFilename({sectionsData:{profile:{name:'🧑'.repeat(100)}}},'both',{...base,dateMode:'full',targetRole:'á'.repeat(100)});
    assert.ok(Buffer.byteLength(long,'utf8')<=255);
});

test('a visual presentation with genuine A4 overflow cannot be exported cropped',async()=>{
    const handler=createPdfHandler({getConfig:()=>c,render:async()=>{const error=new Error('oversize');error.code='A4_OVERFLOW';throw error;}});
    const hdr={origin:c.origin,cookie:'__Host-cvlegacy='+token(c,Date.now(),{method:'code',sessionId:'test'})};
    const result=res();await handler({method:'POST',headers:hdr,body:{draft,letter:{body:''},document:'cv'}},result);
    assert.equal(result.code,422);assert.match(result.data.error,/A4/);
});


test('PDF API refuses a combined or blank-extra-page PDF for a CV-only selection',async()=>{
    const handler=createPdfHandler({getConfig:()=>c,render:async value=>{
        assert.equal(value.letter.body,'');return pdfBytes(2);
    }});
    const hdr={origin:c.origin,cookie:'__Host-cvlegacy='+token(c,Date.now(),{method:'code',sessionId:'test'})};
    const result=res();await handler({method:'POST',headers:hdr,body:{draft,letter:{body:'MUST_NOT_LEAK'},document:'cv'}},result);
    assert.equal(result.code,503);assert.equal(result.headers['Content-Type'],undefined);
});


test('PDF API explicitly identifies editorial ATS instead of returning the linear format header',async()=>{
    const handler=createPdfHandler({getConfig:()=>c,render:async value=>{assert.equal(value.draft.masterConfig.layout.atsPresentation,'editorial');return pdfBytes(1);}});
    const headers={origin:c.origin,cookie:'__Host-cvlegacy='+token(c,Date.now(),{method:'code',sessionId:'test'})};
    const editorial=structuredClone(draft);editorial.masterConfig.layout.atsMode=true;editorial.masterConfig.layout.atsPresentation='editorial';
    const r=res();await handler({method:'POST',headers,body:{draft:editorial,letter:{body:''},document:'cv'}},r);
    assert.equal(r.code,200);assert.equal(r.headers['X-CV-PDF-Format'],'ats-editorial');
});
