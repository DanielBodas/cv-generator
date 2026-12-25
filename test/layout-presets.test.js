import test from 'node:test';
import assert from 'node:assert/strict';
import {designs,resolveLayout,selectDesign,moveSection,reorderSection,setDimension} from '../jss/layouts.js';
import {validDraft} from '../server/model.js';
const example=()=>({theme:{primaryColor:'#123456'},layout:{columns:'200px 1fr',gridAreas:['sidebar main'],sectionGap:'12px'},sections:[{id:'profile',area:'sidebar',weight:0},{id:'languages',area:'sidebar',weight:1,component:'bars'},{id:'about',area:'main',weight:true},{id:'experience',area:'main',weight:6,maxItems:5},{id:'education',area:'main',weight:3,disabled:true}]});
test('all four layout plans use the same sections and keep legacy content and config unchanged',()=>{
    const c=example(),before=structuredClone(c);
    assert.deepEqual(resolveLayout(c).gridAreas,before.layout.gridAreas);
    for(const d of designs){
        selectDesign(c,d.id);
        const plan=resolveLayout(c);
        assert.equal(plan.sections.length,c.sections.length);
        assert.deepEqual(plan.sections.map(e=>e.section.id).sort(),c.sections.map(s=>s.id).sort());
        assert.ok(plan.sections.every(e=>plan.areaNames.includes(e.area)));
        assert.deepEqual(c.sections,before.sections);
        assert.deepEqual(c.theme,before.theme);
        assert.deepEqual(c.layout.gridAreas,before.layout.gridAreas);
        assert.equal(c.layout.columns,before.layout.columns);
    }
});
test('placements, order and dimensions are independent per design and persist after round trip',()=>{
    const c=example();
    selectDesign(c,'header');
    assert.equal(resolveLayout(c).sections.find(e=>e.section.id==='profile').area,'top');
    moveSection(c,'languages','main');reorderSection(c,'experience',-1);
    setDimension(c,'width',268);setDimension(c,'topHeight',174);
    const header=resolveLayout(c);
    assert.equal(header.width,268);assert.equal(header.rows,'174px minmax(0,1fr)');
    assert.deepEqual(header.sections.map(e=>e.section.id),['profile','languages','experience','about','education']);
    selectDesign(c,'original');assert.equal(resolveLayout(c).sections.find(e=>e.section.id==='languages').area,'sidebar');
    assert.equal(resolveLayout(c).width,200);
    selectDesign(c,'header');
    assert.deepEqual(resolveLayout(JSON.parse(JSON.stringify(c))),header);
    assert.ok(validDraft({masterConfig:c,sectionsData:Object.fromEntries(c.sections.map(s=>[s.id,{}]))}));
});
test('legacy single-area layout still renders all sections; invalid design, zone and size safely fall back or clamp',()=>{
    const c=example();c.layout.gridAreas=['main'];delete c.layout.columns;
    assert.ok(resolveLayout(c).sections.every(e=>e.area==='main'));
    assert.equal(selectDesign(c,'unknown'),false);assert.equal(moveSection(c,'profile','invalid'),false);
    selectDesign(c,'right');setDimension(c,'width',9999);assert.equal(resolveLayout(c).width,320);
    setDimension(c,'width',-5);assert.equal(resolveLayout(c).width,160);
    c.layout.variant='deleted-variant';assert.equal(resolveLayout(c).variant.id,'original');
});
import {sectionRenderer} from '../jss/section-registry.js';
test('renderer registry resolves component capabilities rather than outdated flags or arbitrary paths',()=>{
    assert.equal(sectionRenderer({id:'languages',component:'pills',hasScript:true}).script,false);
    assert.equal(sectionRenderer({id:'languages',component:'bars',hasScript:false}).script,true);
    assert.equal(sectionRenderer({id:'languages',component:'../../unsafe'}).path,'./sections/languages/components/bars');
    assert.equal(sectionRenderer({id:'__proto__'}),null);
    assert.equal(sectionRenderer({id:'experience',component:'fake'}).path,'./sections/experience');
});
import fs from 'node:fs';
test('language components use the same canonical section data',()=>{
    for(const dir of ['bars','pills']){
        const html=fs.readFileSync(new URL('../sections/languages/components/'+dir+'/template.html',import.meta.url),'utf8');
        assert.match(html,/{{#languages}}/);
        assert.match(html,/{{name}}/);
        assert.match(html,/{{code}}/);
    }
});

test('editorial infographic header has light content zones and space for the metric band',()=>{
    const c=example();selectDesign(c,'header');setDimension(c,'topHeight',320);
    c.layout.visualStyle='infographic';const plan=resolveLayout(c);
    assert.equal(plan.rows,'320px minmax(0,1fr)');
    assert.ok(plan.areas.every(a=>a.tone==='light'));
    c.layout.visualStyle='classic';assert.equal(resolveLayout(c).areas.find(a=>a.id==='sidebar').tone,'dark');
    setDimension(c,'topHeight',500);assert.equal(resolveLayout(c).topHeight,340);
});

test('infographic layout and dimensions are independent of classic and preserve older clients',()=>{
    const c=example();selectDesign(c,'single');c.layout.visualStyle='infographic';
    selectDesign(c,'header');setDimension(c,'topHeight',320);moveSection(c,'about','top');
    assert.equal(c.layout.variant,'single');assert.equal(resolveLayout(c).topHeight,320);
    assert.equal(resolveLayout(c).variant.id,'header');assert.equal(resolveLayout(c).sections.find(e=>e.section.id==='about').area,'top');
    c.layout.visualStyle='classic';assert.equal(resolveLayout(c).variant.id,'single');
    assert.equal(c.layout.designs?.header,undefined);
    c.layout.visualStyle='infographic';assert.equal(resolveLayout(c).variant.id,'header');
});
