import test from 'node:test';
import assert from 'node:assert/strict';
import {hiddenPaths,setHiddenPaths,toggleContent,visibleSectionData,visibleCVData,pathsAfterArrayDelete,allSectionItemsHidden} from '../jss/content-visibility.js';
import {atsText} from '../jss/ats-model.js';

test('individual and nested visibility are reversible without mutating content or leaking into ATS',()=>{
    const sec={id:'experience'},skills={id:'methods-tools'};
    const data={experience:{experience:[{role:'Visible role',company:'Example'},{role:'Hidden role',company:'Private'}]},'methods-tools':{skills:[{category:'Digital',items:['Public skill','Hidden skill']}]}};
    const original=JSON.stringify(data);
    assert.equal(toggleContent(sec,data.experience,['experience',1]),true);
    toggleContent(skills,data['methods-tools'],['skills',0,'items',1]);
    const visible=visibleCVData({sections:[sec,skills]},data);
    assert.deepEqual(visible.experience.experience.map(r=>r.role),['Visible role']);
    assert.deepEqual(visible['methods-tools'].skills[0].items,['Public skill']);
    assert.doesNotMatch(atsText(visible,{scope:'complete'}),/Hidden role|Private|Hidden skill/);
    assert.equal(JSON.stringify(data),original);
    assert.equal(toggleContent(sec,data.experience,['experience',1]),false);
    assert.equal(visibleSectionData(sec,data.experience).experience.length,2);
});
test('editing or deleting an earlier item preserves hidden selection and restores exact records',()=>{
    const section={id:'education'},data={education:[{degree:'A'},{degree:'B'},{degree:'C'}]};
    toggleContent(section,data,['education',1]);
    const before=hiddenPaths(section,data);data.education[1].degree='B edited';setHiddenPaths(section,data,before);
    assert.deepEqual(visibleSectionData(section,data).education.map(r=>r.degree),['A','C']);
    const paths=hiddenPaths(section,data);data.education.splice(0,1);setHiddenPaths(section,data,pathsAfterArrayDelete(paths,['education'],0));
    assert.deepEqual(hiddenPaths(section,data),[['education',0]]);
    assert.deepEqual(visibleSectionData(section,data).education.map(r=>r.degree),['C']);
    toggleContent(section,data,['education',1]);assert.ok(allSectionItemsHidden(section,data));
    assert.equal(allSectionItemsHidden({id:'profile'}, {roles:['A']}),false);
});
test('stale configuration can relocate an exact entry but never hides a replacement',()=>{
    const section={id:'education'},data={education:[{degree:'A'},{degree:'B'}]};
    toggleContent(section,data,['education',1]);data.education.unshift({degree:'New'});
    assert.deepEqual(hiddenPaths(section,data),[['education',2]]);
    data.education[2]={degree:'Replacement'};
    assert.deepEqual(hiddenPaths(section,data),[]);
    assert.equal(visibleSectionData(section,data).education.length,3);
});
