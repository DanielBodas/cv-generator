import test from 'node:test';
import assert from 'node:assert/strict';
import {buildATS,atsText} from '../jss/ats-model.js';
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
    for(let i=0;i<6;i++)for(const marker of ['Role '+i,'Company '+i,'Period '+i,'Detail '+i,'Skill '+i,'Another '+i,'Extra '+i])assert.ok(full.includes(marker),marker);
    for(const marker of ['Digital Lead','Product Owner','Technical Lead','Summary marker','Degree marker','Last degree','Study marker','Tool marker','Second tool','Impact marker','Impact detail','Initiative marker','Organization marker','Spanish: Native','English: C1','French: A1','References marker','linkedin.example/person','github.example/person','example.test'])assert.ok(full.includes(marker),marker);
    assert.ok(full.indexOf('Professional Experience')<full.indexOf('Education and Training'));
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
    assert.deepEqual(role.parts.filter(part=>part.style!=='separator').map(part=>part.style),['title','organization','date']);
    assert.ok(records.some(row=>row.kind==='section'&&row.sectionId==='education'));
    assert.ok(records.some(row=>row.parts?.[0].style==='label'));
});
test('incomplete entries and section-wide data retain their own grouping',()=>{
    const records=buildATS({experience:{experience:[{role:'First',tags:['A']},{description:'Second detail only'},'Third entry'],note:'Section note'}});
    assert.deepEqual(records.filter(row=>row.entryStart).map(row=>row.text),['First','Second detail only','Third entry']);
    assert.equal(records.at(-1).kind,'section-detail');
    assert.match(records.at(-1).text,/Section note/);
});
