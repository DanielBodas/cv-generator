import test from 'node:test';
import assert from 'node:assert/strict';
import {buildATS,atsText,cleanATSText,atsContentIds,atsJobKey,atsJobFields,normalizeATSJobDates,editATSJobIdentity,setATSJobOverride} from '../jss/ats-model.js';
const sectionsData={
 profile:{name:'Example Person',roles:['Digital Lead','Product Owner'],email:'person@example.test',phone:'+00 12345',location:'Example City',linkedin:'linkedin.example/person',github:'github.example/person',photo:'private-photo.svg',website:'example.test'},
 header:{name:'Example Person',headline:'Technical Lead',email:'person@example.test',phone:'+00 12345',location:'Example City'},
 about:{description:'Summary marker'},
 experience:{experience:Array.from({length:6},(_,i)=>({role:'Role '+i,company:'Company '+i,dates:'Period '+i,description:'Detail '+i,tags:['Skill '+i,'Another '+i],achievement:'Extra '+i}))},
 education:{education:[{degree:'Degree marker',school:'School marker',year:'2007',tags:'Study marker'},{degree:'Last degree',school:'Last school',year:'2014'}]},
 'methods-tools':{skills:[{category:'Digital tools',items:['Tool marker','Second tool']}]},
 'executive-highlights':{highlights:[{label:'Impact marker',text:'Impact detail'}]},
 iniciatives:{initiatives:[{role:'Initiative marker',organization:'Organization marker'}]},
 languages:{languages:[{name:'Spanish',code:'Native',pct:100},{name:'English',code:'C1',pct:90},{name:'French',code:'A1',pct:10}]},
 references:{text:'References marker'}
};
test('ATS preserves every entry in reading order, independent of visual caps',()=>{
    const original=structuredClone(sectionsData),records=buildATS(sectionsData),full=atsText(sectionsData);
    assert.deepEqual(sectionsData,original);
    assert.equal(records[0].kind,'name');
    assert.equal(records[0].text,'Example Person');
    assert.equal(full.match(/person@example.test/g).length,1);
    assert.ok(!full.includes('private-photo.svg'));
    assert.ok(!full.includes('References marker'));
    for(let i=0;i<6;i++)for(const marker of ['Role '+i,'Company '+i,'Period '+i,'Detail '+i,'Skill '+i,'Another '+i,'Extra '+i])assert.ok(full.includes(marker),marker);
    for(const marker of ['Digital Lead','Product Owner','Technical Lead','Summary marker','Degree marker','Last degree','Study marker','Tool marker','Second tool','Impact marker','Impact detail','Initiative marker','Organization marker','Spanish - Native','English - C1','French - A1','linkedin.example/person','github.example/person','example.test'])assert.ok(full.includes(marker),marker);
    assert.ok(full.indexOf('Key Achievements')<full.indexOf('Professional Experience'));
    assert.ok(full.indexOf('Professional Experience')<full.indexOf('Skills'));
    assert.ok(full.indexOf('Skills')<full.indexOf('Education and Training'));
    assert.ok(full.indexOf('Role 0')<full.indexOf('Role 5'));
});
test('alternate header can supply missing contact information; empty sections are not invented',()=>{
    const records=buildATS({profile:{name:'Demo'},header:{name:'Demo',email:'other@example.test'},experience:{experience:[]}});
    assert.equal(records[0].text,'Demo');assert.equal(records[1].text,'other@example.test');assert.equal(records.length,2);
});
test('unexpected professional fields remain literal text, not markup or inferred data',()=>{
    const v=atsText({about:{description:'C++ < 10',extra:'<script>test</script>'},future:{achievement:'custom marker'}});
    assert.ok(v.includes('C++ < 10'));assert.ok(v.includes('<script>test</script>'));assert.ok(v.includes('custom marker'));
});
test('editorial metadata preserves the exact text of every structured record',()=>{
    const records=buildATS(sectionsData);
    for(const record of records.filter(row=>row.parts)){
        assert.equal(record.parts.map(part=>part.text).join(''),record.text);
    }
    const role=records.find(row=>row.kind==='entry'&&row.text.includes('Role 0'));
    assert.deepEqual(role.parts.filter(part=>part.style!=='separator').map(part=>part.style),['title']);
    const index=records.indexOf(role);assert.deepEqual(records.slice(index,index+3).map(row=>row.kind),['entry','job-company','job-date']);
    assert.ok(records.some(row=>row.kind==='section'&&row.sectionId==='education'));
    assert.ok(records.some(row=>row.parts?.[0].style==='label'));
});
test('incomplete entries and section-wide data retain their own grouping',()=>{
    const records=buildATS({experience:{experience:[{role:'First',tags:['A']},{description:'Second detail only'},'Third entry'],note:'Section note'}});
    assert.deepEqual(records.filter(row=>row.entryStart).map(row=>row.text),['First','Second detail only','Third entry']);
    const sectionDetail=records.find(row=>row.kind==='section-detail');
    assert.match(sectionDetail.text,/Section note/);
});
test('normalizes ligatures, invisible controls, web addresses, dates and language values without editing the source',()=>{
    const source={profile:{name:'François Example',linkedin:'[linkedin.com/in/example](https://linkedin.com/in/example/)'},about:{description:'Euroﬁghter workﬂows oﬃcial conﬁguration re\u00ADstructuring'},experience:{experience:[{role:'Product Owner',dates:'Apr 2024 – Present',tags:'Python, SQL; Scrum'},{role:'Lead',dates:'Jan 2022–Apr 2024',tags:'Python; Jira'}]},'methods-tools':{skills:[{category:'Programming',items:['Python','SQL']}]},languages:{languages:[{name:'Spanish\u0000',code:'Native\u200B'},{name:'English',code:'C1'},{name:'French',code:'A1'}]}};
    const original=structuredClone(source),out=atsText(source);
    assert.deepEqual(source,original);
    assert.match(out,/Eurofighter workflows official configuration restructuring/);
    assert.match(out,/https:\/\/linkedin.com\/in\/example\//);
    assert.match(out,/04\/2024 - Present/);
    assert.match(out,/01\/2022 - 04\/2024/);
    assert.match(out,/Spanish - Native; English - C1; French - A1/);
    assert.doesNotMatch(out,/[\u0000\u200B\uFB00-\uFB06]/);
    assert.equal(out.match(/\bPython\b/g).length,1);
    assert.equal(out.match(/\bSQL\b/g).length,1);
    assert.match(out,/Role-related competencies: Scrum; Jira/);
    assert.doesNotMatch(out,/Skills:/);
    assert.equal(cleanATSText('café, C++, C#; 40+'),'café, C++, C#; 40+');
});
test('experience descriptions have independent brief, complete and title-only modes',()=>{
    const experience={role:'Product Owner',company:'Example Co',dates:'Apr 2024 - Present',description:'Led digital product delivery. Coordinated 40 engineers. Full description stays available.',tags:'Product ownership; Agile',atsDescription:'Led product delivery with 40 engineers.'};
    const data={experience:{experience:[experience,{role:'Other role',description:'Other detail. Longer explanation.',atsOmitDescription:true}]}};
    const before=structuredClone(data);
    assert.match(atsText(data),/Led product delivery with 40 engineers\./);
    assert.doesNotMatch(atsText(data),/Full description|Other detail|Ats Description|Ats Omit Description/);
    const complete=atsText(data,{experienceDetail:'full'});
    assert.match(complete,/Full description stays available/);
    assert.doesNotMatch(complete,/Led product delivery with 40 engineers|Other detail/);
    const none=atsText(data,{experienceDetail:'none'});
    for(const word of ['Product Owner','Example Co','04/2024 - Present','Product ownership','Other role'])assert.ok(none.includes(word),word);
    assert.doesNotMatch(none,/Led digital|Led product delivery|Other detail/);
    assert.deepEqual(data,before);
    delete experience.atsDescription;
    assert.match(atsText(data),/Led digital product delivery\. Coordinated 40 engineers\./);
    assert.doesNotMatch(atsText(data),/Full description stays/);
});

test('ATS drops decorative language flags and references without changing visual data',()=>{
    const source={languages:{flagTheme:'flags.svg',languages:[
        {name:'🇪🇸 Spanish',code:'Native',flag:'🇪🇸',flagUrl:'es.svg',pct:100},
        {name:'English 🇬🇧',code:'C1',countryFlag:'🇬🇧',pct:90},
        {name:'🇫🇷 French',level:'A1',emoji:'🇫🇷',pct:10,certificate:'DELF'}
    ]},references:{text:'References available upon request'},future:{achievement:'Independent future field'}};
    const original=structuredClone(source),out=atsText(source);
    assert.match(out,/Spanish - Native; English - C1; French - A1 - Certificate: DELF/);
    assert.doesNotMatch(out,/\p{Regional_Indicator}|flag|emoji|\.svg|References|upon request/iu);
    assert.deepEqual(atsContentIds(source),['languages','future']);
    assert.ok(out.includes('Independent future field'));
    assert.deepEqual(source,original);
});

test('essential ATS keeps all positions and degrees, but removes secondary detail without mutating the draft',()=>{
    const data=structuredClone(sectionsData);
    data.about.description='First summary sentence. SECOND SUMMARY DETAIL.';
    data.experience.experience[4].atsDescription='CUSTOM OLD ROLE';
    data.iniciatives.initiatives[0].role='SECONDARY INITIATIVE';
    const original=structuredClone(data);
    const essential=atsText(data,{scope:'essential'});
    const complete=atsText(data,{scope:'complete',experienceDetail:'full'});
    for(let i=0;i<6;i++)assert.ok(essential.includes('Role '+i));
    for(const word of ['Degree marker','Last degree','Impact marker','Detail 0','Detail 2','CUSTOM OLD ROLE','Spanish - Native'])assert.ok(essential.includes(word),word);
    for(const word of ['Detail 3','Detail 5','SECOND SUMMARY DETAIL','Study marker','SECONDARY INITIATIVE','Skill 5'])assert.ok(!essential.includes(word),word);
    for(const word of ['Detail 3','Detail 5','SECOND SUMMARY DETAIL','Study marker','SECONDARY INITIATIVE','Skill 5'])assert.ok(complete.includes(word),word);
    assert.ok(atsText(data,{scope:'essential',showInitiatives:true}).includes('SECONDARY INITIATIVE'));
    assert.equal(buildATS(data,{scope:'essential'}).filter(row=>row.compactEntry).length,4);
    assert.deepEqual(data,original);
});

test('one ATS headline and one combined summary heading in essential mode',()=>{
    const source=structuredClone(sectionsData),original=structuredClone(source);
    for(const scope of ['essential','complete']){
        const out=buildATS(source,{scope,headline:'Senior Product Owner'});
        assert.deepEqual(out.filter(row=>row.kind==='headline').map(row=>row.text),['Senior Product Owner']);
        const skills=out.slice(out.findIndex(row=>row.kind==='section'&&row.sectionId==='methods-tools')+1);
        assert.ok(skills.some(row=>row.text.includes('Digital Lead')&&row.text.includes('Product Owner')&&row.text.includes('Technical Lead')));
        assert.equal(out.some(row=>row.kind==='section'&&row.sectionId==='executive-highlights'),scope==='complete');
        assert.ok(out.some(row=>row.text.includes('Impact marker')));
    }
    assert.deepEqual(buildATS(source,{scope:'essential'}).filter(row=>row.kind==='headline').map(row=>row.text),['Digital Lead']);
    assert.deepEqual(source,original);
});
test('visual-only achievement microcopy never duplicates the full ATS evidence',()=>{
    const draft=structuredClone(sectionsData);
    draft['executive-highlights'].highlights[0].visualText='Visual only marker';
    for(const scope of ['essential','complete']){
        const out=atsText(draft,{scope});
        assert.ok(out.includes('Impact detail'));
        assert.ok(!out.includes('Visual only marker'));
        assert.ok(!out.includes('Visual Text'));
    }
});

test('parser-safe roles isolate employer and dates, preserving specialization as context',()=>{
    const item={role:'Technical Product Owner – Digital Twin / Aircraft Mock-Up',company:'Example DS',dates:'Apr 2024 – Present',description:'Lead a product.'};
    const jobs=[{key:atsJobKey(item),employer:'Example Defence and Space',location:'Example City, Spain'}];
    const records=buildATS({experience:{experience:[item]}},{scope:'essential',jobs});
    assert.deepEqual(records.filter(x=>x.kind!=='section').map(x=>[x.kind,x.text]),[
        ['entry','Technical Product Owner'],['job-company','Example Defence and Space'],['job-location','Example City, Spain'],['job-date','04/2024 - Present'],['paragraph','Focus: Digital Twin / Aircraft Mock-Up. Lead a product.']
    ]);
    assert.equal(item.role,'Technical Product Owner – Digital Twin / Aircraft Mock-Up');
    assert.equal(atsJobFields({role:'In-Service Structural Support Engineer',dates:'Sept 2017 – Dec 2020'}).title,'In-Service Structural Support Engineer');
    assert.equal(normalizeATSJobDates('Sept 2017 – Dec 2020'),'09/2017 - 12/2020');
    assert.equal(normalizeATSJobDates('2024 – Present'),'2024 - Present');
    assert.equal(normalizeATSJobDates('2024-04 – 2025-03'),'04/2024 - 03/2025');
});

test('curated ATS employment fields survive title, employer and date edits, reload and export',()=>{
    const item={role:'Product Owner – Digital Twin',company:'Example DS',dates:'Apr 2024 – Present'};
    const other={role:'Other role',company:'Other Co',dates:'Jan 2022 – Apr 2024'};
    const draft={masterConfig:{layout:{atsJobFields:[{key:atsJobKey(item),title:'Technical Product Owner',employer:'Example Defence and Space',location:'Example City, Spain'}]}},
        sectionsData:{experience:{experience:[item,other]}}};
    const layout=draft.masterConfig.layout,roles=draft.sectionsData.experience.experience;
    assert.equal(editATSJobIdentity(layout,item,'dates','Mar 2024 – Present',roles),true);
    assert.equal(editATSJobIdentity(layout,item,'role','Product Owner – Aircraft Mock-Up',roles),true);
    assert.equal(editATSJobIdentity(layout,item,'company','Example DS Ltd',roles),true);
    assert.equal(setATSJobOverride(layout,item,'context','Aircraft digital twin'),true);
    assert.equal(layout.atsJobFields.length,1);
    const reloaded=JSON.parse(JSON.stringify(draft)),job=atsJobFields(reloaded.sectionsData.experience.experience[0],reloaded.masterConfig.layout.atsJobFields);
    assert.deepEqual(job,{title:'Technical Product Owner',employer:'Example Defence and Space',location:'Example City, Spain',dates:'03/2024 - Present',context:'Aircraft digital twin'});
    const exported=atsText(reloaded.sectionsData,{scope:'essential',jobs:reloaded.masterConfig.layout.atsJobFields});
    assert.match(exported,/Technical Product Owner\nExample Defence and Space\nExample City, Spain\n03\/2024 - Present\nFocus: Aircraft digital twin/);
    assert.equal(reloaded.sectionsData.experience.experience[0].role,'Product Owner – Aircraft Mock-Up');
});
test('editing one role cannot steal a different role ATS override',()=>{
    const first={role:'Lead',company:'Demo',dates:'2024'},second={role:'Lead',company:'Demo',dates:'2025'};
    const layout={atsJobFields:[{key:atsJobKey(first),location:'City A'},{key:atsJobKey(second),location:'City B'}]};
    assert.equal(editATSJobIdentity(layout,first,'dates','2025',[first,second]),false);
    assert.equal(first.dates,'2024');assert.equal(atsJobFields(second,layout.atsJobFields).location,'City B');
});

test('employment qualifiers from line breaks or presentation separators stay outside the employer; dates support Spanish months',()=>{
    for(const role of ['Technical Product Owner · Digital Twin','Technical Product Owner\nDigital Twin','Technical Product Owner – Digital Twin']){
        const fields=atsJobFields({role,company:'Example Defence\nand Space',location:'Example City,\nSpain',dates:'Abr 2024 – Actualidad'});
        assert.deepEqual(fields,{title:'Technical Product Owner',employer:'Example Defence and Space',location:'Example City, Spain',dates:'04/2024 - Present',context:'Digital Twin'});
    }
    assert.equal(normalizeATSJobDates('01/2022-04/2024'),'01/2022 - 04/2024');
    assert.equal(normalizeATSJobDates('2024 - Actual'),'2024 - Present');
});
test('education fields and complete profile URL are separate canonical ATS records',()=>{
    const records=buildATS({profile:{name:'Example Person',email:'example@example.test',linkedin:'linkedin.com/in/example-person'},education:{education:[{degree:'Master 4.0',school:'Example University',year:'2018'}]}});
    const index=records.findIndex(x=>x.sectionId==='education');
    assert.deepEqual(records.slice(index+1,index+4).map(x=>[x.kind,x.text]),[['entry','Master 4.0'],['education-school','Example University'],['education-date','2018']]);
    assert.ok(records.some(x=>x.kind==='contact-link'&&x.text==='https://linkedin.com/in/example-person'));
});

test('legacy curated titles cannot put the specialization back into the job title line',()=>{
    const role={role:'Product Owner – Digital Twin',company:'Example Company',dates:'04/2024 - Present'};
    const fields=atsJobFields(role,[{key:atsJobKey(role),title:'Technical Product Owner – Digital Twin / Aircraft Mock-Up',context:'Digital Twin / Aircraft Mock-Up'}]);
    assert.deepEqual(fields,{title:'Technical Product Owner',employer:'Example Company',location:'',dates:'04/2024 - Present',context:'Digital Twin / Aircraft Mock-Up'});
});

test('application defaults are automatic for existing saved drafts; explicit custom mode remains available',async()=>{
    const {atsOptionsFromLayout,applicationDates}=await import('../jss/ats-model.js');
    const old={atsScope:'essential',atsExperienceDetail:'brief'};
    assert.deepEqual(atsOptionsFromLayout(old),{application:true,scope:'complete',experienceDetail:'full',showInitiatives:false,headline:'',jobs:[]});
    const opt=atsOptionsFromLayout({...old,atsApplicationMode:false});
    assert.equal(opt.scope,'essential');assert.equal(opt.experienceDetail,'brief');assert.equal(opt.application,false);
    assert.equal(applicationDates('Abr 2024 - Actualidad'),'April 2024 - Present');
    assert.equal(applicationDates('2024-04 - 2025-03'),'April 2024 - March 2025');
    assert.equal(applicationDates('2016 - 2017'),'2016 - 2017');
});
