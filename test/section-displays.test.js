import test from 'node:test';
import assert from 'node:assert/strict';
import {displayOptions,displayMode,validDisplay,summarySentences,skillItems,languageLevel,educationChronology,groupRecords} from '../jss/section-displays.js';
import {sectionVisualKind} from '../jss/infographic.js';
import {SECTION_IDS,validDraft} from '../server/model.js';
test('every configured section has distinct meaningful options and legacy automatic fallback',()=>{
    for(const id of SECTION_IDS){
        const opts=displayOptions(id);assert.ok(opts.length>=2,id);
        assert.equal(opts[0].id,'auto');assert.equal(new Set(opts.map(x=>x.id)).size,opts.length);
        assert.equal(displayMode({id}), 'auto');
        for(const opt of opts)assert.equal(displayMode({id,display:opt.id}),opt.id);
        assert.equal(displayMode({id,display:'../../invalid'}),'auto');
    }
    assert.equal(validDisplay('languages','duration'),false);
});
test('derived visuals never invent scores, credentials, or dates',()=>{
    assert.deepEqual(languageLevel('C1'),{level:5,native:false});
    assert.deepEqual(languageLevel('Native'),{level:6,native:true});
    assert.equal(languageLevel('Intermediate'),null);
    const items=[{year:'2018'},{year:'2024'},{year:'2020'}];assert.deepEqual(educationChronology(items).map(x=>x.year),['2024','2020','2018']);assert.equal(items[0].year,'2018');
    assert.deepEqual(educationChronology([{year:'Unknown'},{year:'2024'}]).map(x=>x.year),['Unknown','2024']);
    assert.deepEqual(skillItems(['Python','SQL','C++']),['Python','SQL','C++']);
    assert.deepEqual(skillItems('Java, HTML, SQL'),['Java, HTML','SQL']);
    assert.equal(summarySentences('First sentence. Second sentence.').join(' '),'First sentence. Second sentence.');
});
test('section format persists in the draft without changing source information',()=>{
    const draft={masterConfig:{theme:{},layout:{gridAreas:['main']},sections:[{id:'experience',display:'duration',mode:'compact'}]},sectionsData:{experience:{experience:[{role:'Example',dates:'Apr 2024 – Present'}]}}};
    assert.ok(validDraft(draft));
    assert.deepEqual(JSON.parse(JSON.stringify(draft)),draft);
});

test('grouped views preserve all records and their exact original indices without inventing fields',()=>{
    const entries=[{company:'A',role:'Second'},{company:'B',role:'First'},{company:'A',role:'Earlier'},{role:'Unknown'}];
    const groups=groupRecords(entries,'company');
    assert.deepEqual(groups.map(g=>g.label),['A','B','']);
    assert.deepEqual(groups[0].entries.map(x=>x.index),[0,2]);
    assert.equal(groups.flatMap(g=>g.entries).length,entries.length);
    assert.equal(entries[2].role,'Earlier');
    assert.ok(validDisplay('experience','company'));assert.ok(validDisplay('education','institution'));
});

test('visual symbols describe actual category labels and use neutral fallback when unclear',()=>{
    assert.equal(sectionVisualKind('Data & AI'),'ai');
    assert.equal(sectionVisualKind('Change Enablement & Communities'),'people');
    assert.equal(sectionVisualKind('Cloud-Native Labs'),'cloud');
    assert.equal(sectionVisualKind('Transformation & Product'),'strategy');
    assert.equal(sectionVisualKind('Unknown','initiative'),'initiative');
});
