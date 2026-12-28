import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument,PDFArray,PDFName,decodePDFRawStream} from 'pdf-lib';
import {makeATSNativePdf,atsRecordsForDraft} from '../server/ats-pdf.js';
import {buildATS} from '../jss/ats-model.js';
import {setHiddenPaths} from '../jss/content-visibility.js';

const recordsFor=async bytes=>{
    const pdf=await PDFDocument.load(bytes),page=pdf.getPage(0),content=page.node.Contents();
    assert.equal(pdf.getPageCount(),1);assert.ok(content instanceof PDFArray);
    const stream=Buffer.concat(content.asArray().map(ref=>Buffer.from(decodePDFRawStream(pdf.context.lookup(ref)).decode()))).toString('ascii');
    const lines=[...stream.matchAll(/<([0-9a-f]+)> Tj/gi)].map(m=>Buffer.from(m[1],'hex').toString('latin1'));
    return {pdf,page,stream,lines};
};
const words='Eurofighter workflows official configuration restructuring François José España';
test('ATS PDF emits native, whole, standard WinAnsi text lines with complete links',async()=>{
    const bytes=await makeATSNativePdf([{kind:'paragraph',text:words},{kind:'contact-link',text:'https://linkedin.com/in/example/',parts:[{style:'link',text:'https://linkedin.com/in/example/'}]}]);
    const {pdf,page,stream,lines}=await recordsFor(bytes);
    assert.deepEqual(lines,[words,'https://linkedin.com/in/example/']);
    assert.doesNotMatch(stream,/\] TJ/);
    const fonts=page.node.Resources().lookup(PDFName.of('Font'));
    for(const [,ref] of fonts.entries()){
        const font=pdf.context.lookup(ref);
        assert.equal(font.get(PDFName.of('Encoding')).toString(),'/WinAnsiEncoding');
        assert.equal(font.get(PDFName.of('Subtype')).toString(),'/Type1');
    }
    assert.equal(page.node.Annots().size(),1);
});
test('non-Latin script uses Unicode fallback, never silently substitutes',async()=>{
    assert.equal(await makeATSNativePdf([{kind:'paragraph',text:'中文 Русский'}]),null);
});
const fixture={
    profile:{name:'Example Candidate',headline:'Digital Transformation Specialist',email:'person@example.test',phone:'+00 12345',location:'Example City, Spain',linkedin:'linkedin.com/in/example-person'},
    about:{description:'Lead digital product delivery and data engineering.'},
    experience:{experience:[
        {role:'Technical Product Owner – Digital Twin / Aircraft Mock-Up',company:'Example Defence and Space',location:'Example City, Spain',dates:'Apr 2024 – Current',description:'Own the roadmap. Lead delivery and cross-functional decision-making.'},
        {role:'Digital Transformation Leader',company:'Example Defence and Space',dates:'Jan 2022 – Apr 2024',description:'Led alignment of teams.'},
        {role:'In-Service Structural Support Engineer',company:'Example Defence and Space',dates:'09/2020 - 01/2022',description:'Support engineering.'},
        {role:'Other Engineer',company:'Another employer',dates:'2016 – 2020',description:'A previous role.'},
    ]},
    education:{education:[{degree:'Master in Digital Transformation 4.0',school:'Example University',year:'2018',description:'Topics and research.'}]},
    languages:{languages:[{name:'English',code:'C1'}]},
};
test('actual PDF content stream contains each employment and education field on its own ordered line',async()=>{
    const records=buildATS(fixture,{scope:'complete',experienceDetail:'full'});
    const {lines,stream}=await recordsFor(await makeATSNativePdf(records));
    const jobs=lines.indexOf('PROFESSIONAL EXPERIENCE');
    assert.deepEqual(lines.slice(jobs+1,jobs+5),['Technical Product Owner','Example Defence and Space','Example City, Spain','04/2024 - Present']);
    assert.match(lines[jobs+5],/^Focus: Digital Twin \/ Aircraft Mock-Up\. Own the roadmap\./);
    const next=lines.indexOf('Digital Transformation Leader',jobs+5);
    assert.deepEqual(lines.slice(next,next+3),['Digital Transformation Leader','Example Defence and Space','01/2022 - 04/2024']);
    assert.ok(lines.includes('In-Service Structural Support Engineer'));
    const edu=lines.indexOf('EDUCATION AND TRAINING');
    assert.deepEqual(lines.slice(edu+1,edu+4),['Master in Digital Transformation 4.0','Example University','2018']);
    assert.ok(lines.includes('https://linkedin.com/in/example-person'));
    assert.equal(lines.filter(x=>x==='Technical Product Owner').length,1);
    assert.doesNotMatch(stream,/\] TJ/);
});
test('the same ATS options and visibility are used by native export; visual data are not mutated',async()=>{
    const draft={masterConfig:{layout:{atsMode:true,atsScope:'complete',atsExperienceDetail:'full'},sections:[{id:'experience'}]},sectionsData:structuredClone(fixture)};
    setHiddenPaths(draft.masterConfig.sections[0],draft.sectionsData.experience,[['experience',3]]);
    const original=structuredClone(draft);
    const {lines}=await recordsFor(await makeATSNativePdf(atsRecordsForDraft(draft)));
    assert.ok(!lines.includes('Other Engineer'));assert.ok(lines.includes('Technical Product Owner'));
    assert.deepEqual(draft,original);
});
test('ATS export through the real PDF render entry point is one page and excludes the letter',async()=>{
    const {renderPdf}=await import('../server/pdf-render.js');
    const draft={masterConfig:{layout:{atsMode:true,atsScope:'complete',atsExperienceDetail:'full'},sections:[]},sectionsData:structuredClone(fixture)};
    const {lines}=await recordsFor(await renderPdf({draft,letter:{body:'COVER LETTER MARKER'},document:'cv'}));
    assert.ok(lines.includes('Technical Product Owner'));assert.ok(!lines.some(l=>l.includes('COVER LETTER MARKER')));
});
test('long ATS descriptions fit one page and retain the complete field text in order',async()=>{
    const text=Array.from({length:350},(_,i)=>'word'+i).join(' ');
    const {lines}=await recordsFor(await makeATSNativePdf([{kind:'name',text:'Example Candidate'},{kind:'section',text:'Professional Experience'},{kind:'entry',text:'A specialist title'},{kind:'job-company',text:'Employer Name'},{kind:'job-date',text:'2020 - Present'},{kind:'paragraph',text}]));
    const index=lines.indexOf('2020 - Present');assert.equal(lines.slice(index+1).join(' '),text);
});

test('automatic Workday-oriented export recovers independent job and education fields from the actual PDF, even on legacy saved defaults',async()=>{
    const {extractATSPdfText,auditATSPdf}=await import('../server/ats-audit.js');
    const data=structuredClone(fixture);
    data.experience.experience.push({role:'Fifth Engineer',company:'Example Defence and Space',dates:'Jun 2014 - Sep 2016',description:'Original fifth job full detail; responsibility and outcomes.'},{role:'Sixth Research Engineer',company:'Third Employer',dates:'06/2013 - 06/2014',description:'Prior research description remains visible.'});
    data.education.education.push({degree:'Data Analyst Nanodegree',school:'Example Training Provider',year:'2022',tags:'Data analysis'},{degree:'Fundamentals of Agents',school:'Example Certificate Provider',year:'2026',tags:'Unit 1 certificate'},{degree:'Bachelor in Aerospace Engineering',school:'Example Technical University',year:'2016'});
    data['methods-tools']={skills:[{category:'Programming',items:['Python','SQL']}]};
    data.iniciatives={initiatives:[{role:'Community event',organization:'Example club',description:'Full initiative text.'}]};
    data.languages.languages.push({name:'French',code:'A1'});
    const draft={masterConfig:{layout:{atsMode:true,atsScope:'essential',atsExperienceDetail:'brief'},sections:[]},sectionsData:data};
    const original=structuredClone(draft),records=atsRecordsForDraft(draft);
    const {renderPdf}=await import('../server/pdf-render.js');
    const bytes=await renderPdf({draft,letter:{body:'LETTER MUST NOT APPEAR'},document:'cv'});
    const extracted=await extractATSPdfText(bytes),lines=extracted.split('\n').map(l=>l.trim()).filter(Boolean);
    // Deliberately assert the extracted line order against literal field values,
    // not the renderer's semantic record kinds. Repeated employers stay separate.
    const expected=[
        ['Technical Product Owner','Example Defence and Space','Example City, Spain','April 2024 - Present'],
        ['Digital Transformation Leader','Example Defence and Space','January 2022 - April 2024'],
        ['In-Service Structural Support Engineer','Example Defence and Space','September 2020 - January 2022'],
        ['Other Engineer','Another employer','2016 - 2020'],
        ['Fifth Engineer','Example Defence and Space','June 2014 - September 2016'],
        ['Sixth Research Engineer','Third Employer','June 2013 - June 2014'],
    ];
    let last=lines.indexOf('WORK EXPERIENCE');assert.ok(last>=0);
    for(const entry of expected){const i=lines.indexOf(entry[0],last+1);assert.ok(i>last,entry[0]);assert.deepEqual(lines.slice(i,i+entry.length),entry);last=i;}
    assert.match(extracted,/Focus: Digital Twin \/ Aircraft Mock-Up\./);
    assert.match(extracted.replace(/\s+/g,' '),/Original fifth job full detail; responsibility and outcomes\./);
    assert.match(extracted.replace(/\s+/g,' '),/Prior research description remains visible\./);
    const education=lines.indexOf('EDUCATION'),certificates=lines.indexOf('CERTIFICATIONS AND TRAINING');
    assert.ok(education>last&&certificates>education);
    assert.deepEqual(lines.slice(education+1,education+4),['Master in Digital Transformation 4.0','Example University','2018']);
    assert.ok(lines.slice(education,certificates).includes('Bachelor in Aerospace Engineering'));
    assert.ok(lines.slice(certificates).includes('Data Analyst Nanodegree'));
    assert.ok(lines.slice(certificates).includes('Fundamentals of Agents'));
    for(const v of ['person@example.test','+00 12345','Example City, Spain','https://linkedin.com/in/example-person','English - C1','French - A1'])assert.ok(lines.includes(v),v);
    assert.doesNotMatch(extracted,/LETTER MUST NOT APPEAR/);
    assert.deepEqual(draft,original);
    assert.ok(await auditATSPdf(bytes,records));
    const wrong=records.filter(r=>r.text!=='Technical Product Owner');
    await assert.rejects(auditATSPdf(bytes,wrong),{code:'ATS_TEXT_MISMATCH'});
});

test('PDF audit fails closed if a page includes a wrong company or missing description',async()=>{
    const {auditATSPdf}=await import('../server/ats-audit.js');
    const records=buildATS(fixture,{application:true,scope:'complete',experienceDetail:'full'});
    const corrupted=records.map(r=>r.kind==='job-company'?{...r,text:'Wrong company'}:r);
    const bytes=await makeATSNativePdf(corrupted,{application:true});
    await assert.rejects(auditATSPdf(bytes,records),{code:'ATS_TEXT_MISMATCH'});
});

test('serverless ATS export still verifies real PDF text when optional native canvas is missing',async()=>{
    const {spawnSync}=await import('node:child_process');
    const script=`
        import {registerHooks} from 'node:module';
        import assert from 'node:assert/strict';
        registerHooks({resolve(specifier,context,next){
            // Reproduce the Vercel trace failure without changing the app's
            // dependencies or leaking any real candidate data.
            if(specifier==='@napi-rs/canvas')throw Object.assign(Error('Missing optional canvas binding'),{code:'MODULE_NOT_FOUND'});
            return next(specifier,context);
        }});
        const {makeATSNativePdf}=await import('./server/ats-pdf.js');
        const {extractATSPdfText,auditATSPdf}=await import('./server/ats-audit.js');
        const records=[{kind:'name',text:'Example Person'},{kind:'section',text:'Work Experience'},{kind:'entry',text:'Technical Product Owner'},{kind:'company',text:'Example Employer'},{kind:'paragraph',text:'España — José € “quote”'}];
        const bytes=await makeATSNativePdf(records,{application:true});
        const text=await extractATSPdfText(bytes);
        assert.match(text,/Example Employer/);
        assert.match(text,/España/);
        assert.equal(await auditATSPdf(bytes,records,{native:true}),true);
        console.log('exact PDF.js text extraction works without optional native canvas');
    `;
    const result=spawnSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8',timeout:30000});
    assert.equal(result.status,0,result.stderr||result.stdout);
    assert.match(result.stdout,/exact PDF.js text extraction works/);
});

test('when the independent PDF engine cannot load, native export verifies all bytes and rejects a mismatch',async()=>{
    const {spawnSync}=await import('node:child_process');
    const script=`
        import {registerHooks} from 'node:module';
        import assert from 'node:assert/strict';
        registerHooks({resolve(specifier,context,next){
            if(specifier.startsWith('pdfjs-dist')||specifier==='@napi-rs/canvas/geometry.js')throw Object.assign(Error('Missing serverless PDF engine'),{code:'ERR_MODULE_NOT_FOUND'});
            return next(specifier,context);
        }});
        const {renderPdf}=await import('./server/pdf-render.js');
        const {atsRecordsForDraft,makeATSNativePdf}=await import('./server/ats-pdf.js');
        const {auditATSPdf,extractNativeATSPdfText}=await import('./server/ats-audit.js');
        const draft={masterConfig:{layout:{atsMode:true},sections:[]},sectionsData:{profile:{name:'Example Candidate',email:'example@example.test'},experience:{experience:[{role:'Technical Product Owner',company:'Example Company',dates:'Apr 2024 – Current',description:'Español: José € “quote”.'}]}}};
        const records=atsRecordsForDraft(draft);
        const bytes=await renderPdf({draft,letter:{body:'COVER LETTER MARKER'},document:'cv'});
        const actual=await extractNativeATSPdfText(bytes);
        assert.match(actual,/Example Company/);
        assert.doesNotMatch(actual,/COVER LETTER MARKER/);
        assert.equal(await auditATSPdf(bytes,records,{native:true}),true);
        const wrong=records.map(record=>record.text==='Example Company'?{...record,text:'Wrong Company'}:record);
        await assert.rejects(auditATSPdf(await makeATSNativePdf(wrong,{application:true}),records,{native:true}),{code:'ATS_TEXT_MISMATCH'});
        await assert.rejects(auditATSPdf(bytes,records),{code:'ERR_MODULE_NOT_FOUND'});
        console.log('verified native recovery with no PDF.js engine');
    `;
    const result=spawnSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8',timeout:30000});
    assert.equal(result.status,0,result.stderr||result.stdout);
    assert.match(result.stdout,/verified native recovery/);
});

test('editorial ATS fits two physically separate columns and preserves the whole CV in column reading order',async()=>{
    const {extractATSPdfText,auditATSPdf}=await import('../server/ats-audit.js');
    const {atsEditorialRegions,atsOptionsFromLayout}=await import('../jss/ats-model.js');
    const data=structuredClone(fixture);
    data.experience.experience.push({role:'Fifth Engineer',company:'Example Co',dates:'Jun 2014 - Sep 2016',description:'Original older job detail preserved.'},{role:'Sixth Research Engineer',company:'Third Employer',dates:'06/2013 - 06/2014',description:'Prior research remains visible.'});
    data.education.education.push({degree:'Data Analyst Nanodegree',school:'Example Provider',year:'2022',tags:'Data analysis'},{degree:'Fundamentals of Agents',school:'Example Certificate Provider',year:'2026',tags:'Unit 1 certificate'},{degree:'Bachelor in Aerospace Engineering',school:'Example Technical University',year:'2016'});
    data['methods-tools']={skills:[{category:'Programming',items:['Python','SQL']}]};
    data.iniciatives={initiatives:[{role:'Community event',organization:'Example club',description:'Full initiative text.'}]};
    data['executive-highlights']={highlights:[{label:'Impact',text:'Measurable impact retained.'}]};
    const draft={masterConfig:{layout:{atsMode:true,atsPresentation:'editorial',atsApplicationMode:false,atsScope:'essential',atsExperienceDetail:'brief'},sections:[]},sectionsData:data};
    const original=structuredClone(draft),records=atsRecordsForDraft(draft);
    assert.equal(atsOptionsFromLayout(draft.masterConfig.layout).experienceDetail,'full');
    const regions=atsEditorialRegions(records);
    assert.deepEqual(regions.left.filter(x=>x.kind==='section').map(x=>x.sectionId),['about','experience','iniciatives']);
    assert.deepEqual(regions.right.filter(x=>x.kind==='section').map(x=>x.sectionId),['methods-tools','education','certifications','languages','executive-highlights']);
    const {renderPdf}=await import('../server/pdf-render.js');
    const bytes=await renderPdf({draft,letter:{body:'LETTER MUST NOT APPEAR'},document:'cv'});
    const actual=await extractATSPdfText(bytes),{pdf,stream,lines}=await recordsFor(bytes);
    assert.equal(pdf.getPageCount(),1);
    assert.ok(lines.indexOf('WORK EXPERIENCE')<lines.indexOf('Sixth Research Engineer'));
    assert.ok(lines.indexOf('Sixth Research Engineer')<lines.indexOf('SKILLS'));
    assert.ok(lines.indexOf('SKILLS')<lines.indexOf('EDUCATION'));
    assert.ok(lines.includes('Original older job detail preserved.'));
    assert.ok(lines.includes('Prior research remains visible.'));
    assert.match(actual,/Example Certificate Provider/);
    assert.doesNotMatch(actual,/LETTER MUST NOT APPEAR/);
    assert.equal(await auditATSPdf(bytes,records,{native:true}),true);
    const positions=[...stream.matchAll(/1 0 0 1 ([\d.]+) ([\d.]+) Tm\s*<([0-9a-f]+)> Tj/gi)].map(m=>({x:Number(m[1]),y:Number(m[2]),text:Buffer.from(m[3],'hex').toString('latin1')}));
    const work=positions.find(p=>p.text==='WORK EXPERIENCE'),skills=positions.find(p=>p.text==='SKILLS');
    assert.ok(work&&skills&&skills.x-work.x>250,'separate geometric columns');
    assert.ok(positions.every(p=>p.x>=23&&p.x<570&&p.y>=20&&p.y<820),'within A4');
    assert.deepEqual(draft,original);
    // Selecting linear ATS afterward retains the existing customized options.
    assert.equal(atsOptionsFromLayout({...draft.masterConfig.layout,atsPresentation:'linear'}).scope,'essential');
});
