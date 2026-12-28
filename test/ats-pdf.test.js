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
