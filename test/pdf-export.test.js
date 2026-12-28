import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {pdfFilename,localExportDate} from '../jss/pdf-filename.js';
import {atsPresentationFormat} from '../jss/ats-model.js';

// Exercise the real dialog code with deterministic delayed responses, without
// a login, personal CV, mobile device, or writes to the production database.
function harness({mobile=false,share}={}){
    const make=()=>({dataset:{},attrs:{},disabled:false,textContent:'',handlers:{},setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,v){this.handlers[k]=v;}});
    const elements=Object.fromEntries(['cv-pdf-dialog','cv-pdf-download','cv-pdf-message','cv-pdf-filename','cv-pdf-role-row','cv-pdf-role'].map(id=>[id,make()]));
    const buttons=(key,values)=>Object.fromEntries(values.map(v=>[v,Object.assign(make(),{dataset:{[key]:v}})]));
    const documents=buttons('pdfDocument',['cv','letter','both']),dates=buttons('pdfDate',['none','year','full']);
    const d=elements['cv-pdf-dialog'];d.open=false;d.showModal=()=>{d.open=true;};d.close=()=>{d.open=false;d.handlers.close();};
    d.querySelectorAll=selector=>Object.values({'[data-pdf-document]':documents,'[data-pdf-date]':dates}[selector]);
    const save=elements['cv-pdf-download'],requests=[],downloads=[],shares=[],urls=new Map(),timers=new Map();let next=0;
    const document={getElementById:id=>elements[id],addEventListener:(name,fn)=>fn(),body:{append(){}},createElement:()=>({click(){downloads.push({name:this.download,blob:urls.get(this.href)});},remove(){}})};
    const navigator={userAgent:mobile?'iPhone':'Desktop',canShare:()=>mobile,share:async value=>{shares.push(value.files[0]);if(share)await share();}};
    const clock={setTimeout(fn,delay){const id=++next;if(delay<1000)timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id)};
    const context=vm.createContext({window:{addEventListener(){}},document,navigator,matchMedia:()=>({matches:mobile}),File,Blob,pdfFilename,localExportDate,atsPresentationFormat,...clock,
        URL:{createObjectURL(blob){const url='blob:'+ ++next;urls.set(url,blob);return url;},revokeObjectURL(url){urls.delete(url);}},
        fetch:(url,opts)=>new Promise(resolve=>requests.push({body:JSON.parse(opts.body),resolve}))});
    const source=fs.readFileSync(new URL('../jss/pdf-export.js',import.meta.url),'utf8').replace(/^import[^\n]*\n/gm,'');
    vm.runInContext(source,context);
    const open=(layout={atsMode:false},document='cv')=>context.window.CVPdf.open({draft:{masterConfig:{layout},sectionsData:{profile:{name:'Example Candidate'}}},letter:{body:'LETTER_MARKER'},document});
    const flush=()=>{for(const [id,fn] of [...timers]){timers.delete(id);fn();}};
    async function respond(index,kind,{pages=kind==='both'?2:1,format='visual'}={}){
        const blob=new Blob(['bytes:'+kind],{type:'application/pdf'}),headers=new Headers({'X-CV-PDF-Document':kind,'X-CV-PDF-Pages':String(pages),'X-CV-PDF-Format':kind==='letter'?'letter':format});
        requests[index].resolve({ok:true,headers,blob:async()=>blob});
        await new Promise(resolve=>setImmediate(resolve));
    }
    return {open,flush,respond,save,documents,dates,requests,downloads,shares,filename:elements['cv-pdf-filename'],message:elements['cv-pdf-message']};
}

test('switching from a prepared combined PDF to CV immediately disables the old download',async()=>{
    const h=harness();h.open();h.flush();await h.respond(0,'cv');
    assert.deepEqual(h.requests[0].body.letter,{});
    h.documents.both.onclick();h.flush();await h.respond(1,'both');
    assert.equal(h.save.textContent,'Guardar CV y carta');
    h.documents.cv.onclick();assert.equal(h.save.disabled,true);await h.save.onclick();assert.equal(h.downloads.length,0);
    h.flush();await h.respond(2,'cv');assert.equal(h.documents.cv.attrs['aria-pressed'],'true');assert.equal(h.documents.both.attrs['aria-pressed'],'false');
    h.dates.none.onclick();await h.save.onclick();
    assert.equal(h.downloads[0].name,'Example Candidate - CV.pdf');assert.equal(await h.downloads[0].blob.text(),'bytes:cv');
});

test('an in-flight combined PDF cannot become the native share file after choosing CV ATS',async()=>{
    const h=harness({mobile:true});h.open({atsMode:true,atsPresentation:'linear'});h.flush();await h.respond(0,'cv',{format:'ats'});
    h.documents.both.onclick();h.flush();assert.equal(h.requests[1].body.document,'both');
    h.documents.cv.onclick();h.flush();
    await h.respond(1,'both',{format:'ats'});assert.equal(h.save.disabled,true);assert.equal(h.requests[2].body.document,'cv');assert.equal(h.requests[2].body.draft.masterConfig.layout.atsMode,true);assert.deepEqual(h.requests[2].body.letter,{});
    await h.respond(2,'cv',{format:'ats'});await h.save.onclick();
    assert.equal(h.shares.length,1);assert.match(h.shares[0].name,/ - CV - /);assert.doesNotMatch(h.shares[0].name,/Cover Letter/);assert.equal(await h.shares[0].text(),'bytes:cv');
});

test('a wrong document or page count is rejected rather than shared or downloaded',async()=>{
    const h=harness({mobile:true});h.open();h.flush();await h.respond(0,'both');
    assert.match(h.message.textContent,/no coincide/);assert.equal(h.save.textContent,'Reintentar');await h.save.onclick();h.flush();
    await h.respond(1,'cv',{pages:2});assert.match(h.message.textContent,/no coincide/);assert.equal(h.shares.length,0);assert.equal(h.downloads.length,0);
});

test('letter-only and combined downloads remain available and accurate',async()=>{
    const h=harness();h.open();h.flush();await h.respond(0,'cv');
    h.documents.letter.onclick();h.flush();await h.respond(1,'letter');await h.save.onclick();assert.match(h.downloads[0].name,/Cover Letter/);assert.equal(await h.downloads[0].blob.text(),'bytes:letter');
    h.documents.both.onclick();h.flush();await h.respond(2,'both');await h.save.onclick();assert.match(h.downloads[1].name,/CV and Cover Letter/);assert.equal(await h.downloads[1].blob.text(),'bytes:both');
});


test('ATS editorial is exported exactly as selected in Design and rejects a linear ATS response',async()=>{
    const h=harness(),layout={atsMode:true,atsPresentation:'editorial',visualStyle:'infographic',infographicVariant:'right',atsApplicationMode:false,atsExperienceDetail:'brief'};
    h.open(layout);h.flush();
    const draft=h.requests[0].body.draft;assert.deepEqual(draft.masterConfig.layout,layout);
    assert.deepEqual(h.requests[0].body.letter,{});
    await h.respond(0,'cv',{format:'ats'});assert.match(h.message.textContent,/no coincide/);
    await h.save.onclick();h.flush();await h.respond(1,'cv',{format:'ats-editorial'});
    assert.equal(h.save.textContent,'Guardar CV');await h.save.onclick();assert.equal(h.downloads.length,1);
    h.documents.both.onclick();h.flush();assert.deepEqual(h.requests[2].body.draft.masterConfig.layout,layout);
    await h.respond(2,'both',{format:'ats-editorial'});
});

test('export has no template chooser and inherits the complete CV design unchanged',async()=>{
    const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
    assert.doesNotMatch(html,/data-pdf-format|cv-pdf-format/);
    const h=harness(),layout={atsMode:false,atsPresentation:'editorial',visualStyle:'infographic',infographicVariant:'header',designs:{original:{width:211}}};
    h.open(layout);h.flush();assert.deepEqual(h.requests[0].body.draft.masterConfig.layout,layout);
    await h.respond(0,'cv');assert.equal(h.save.textContent,'Guardar CV');
    await h.save.onclick();assert.equal(h.downloads.length,1);
});

test('reopening PDF after changing the design rejects the previous preparation',async()=>{
    const h=harness({mobile:true});h.open({atsMode:false});h.flush();
    h.open({atsMode:true,atsPresentation:'editorial'});h.flush();
    await h.respond(0,'cv');assert.equal(h.save.disabled,true);assert.equal(h.requests[1].body.draft.masterConfig.layout.atsPresentation,'editorial');
    await h.respond(1,'cv',{format:'ats-editorial'});await h.save.onclick();assert.equal(h.shares.length,1);
});
