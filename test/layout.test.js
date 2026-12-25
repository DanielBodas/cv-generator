import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context = vm.createContext({window:{addEventListener(){}},document:{addEventListener(){}}});
vm.runInContext(fs.readFileSync(new URL('../jss/app.js',import.meta.url),'utf8'),context);
const allocate=(entries,budget)=>Array.from(context.distributeSectionSpace(entries,budget));

test('small blocks release unused allocation to longer blocks while preserving weights',()=>{
    const entries=[{natural:90,minimum:40,weight:1,expandable:true},{natural:550,minimum:80,weight:6,expandable:true},{natural:280,minimum:80,weight:3,expandable:true}];
    const heights=allocate(entries,800);
    assert.ok(Math.abs(heights.reduce((s,n)=>s+n,0)-800)<.01);
    assert.equal(heights[0],90);
    assert.ok(heights[1]>heights[2]);
    assert.ok(heights[2]>200);
});
test('with adequate space, all natural content fits before distributing free space',()=>{
    const heights=allocate([{natural:80,minimum:80,weight:1,expandable:true},{natural:180,minimum:180,weight:2,expandable:true}],320);
    assert.deepEqual(heights,[100,220]);
});
test('section scripts load as native modules without unsafe-eval',async()=>{
    assert.doesNotMatch(fs.readFileSync(new URL('../jss/app.js',import.meta.url),'utf8'),/new Function\(/);
    for(const dir of ['experience','education','executive-highlights','iniciatives','methods-tools','languages/components/bars']){
        const m=await import('../sections/'+dir+'/script.js');
        assert.equal(typeof m.init,'function');
        assert.equal(typeof m.onOverflow,'function');
    }
});

test('fit mode keeps the whole page within the viewport and starts centered',()=>{
    const r=context.computeCVZoomLayout(794,1123,600,700,null,0,0);
    assert.ok(r.w<=600&&r.h<=700);
    assert.equal(r.x,0); assert.equal(r.y,0);
});
test('manual zoom clamps panning to page edges and maximum magnification',()=>{
    const r=context.computeCVZoomLayout(794,1123,600,700,4,99999,-99999);
    assert.equal(r.scale,3); assert.equal(r.x,r.maxX); assert.equal(r.y,-r.maxY);
});
test('pointer-anchored zoom preserves the location under the cursor',()=>{
    const r=context.zoomPanAt(20,30,100,150,1,2);
    assert.equal(r.x,-60); assert.equal(r.y,-90);
});

test('direct pan uses unused margins even when the page fits',()=>{
    const r=context.computeCVZoomLayout(794,1123,1000,700,null,90,90);
    assert.ok(r.maxX>90);
    assert.equal(r.x,90);
    assert.equal(r.y,0);
    const edge=context.computeCVZoomLayout(794,1123,1000,700,null,99999,0);
    assert.equal(edge.x,edge.maxX);
});

test('open dock uses available blank margin before shrinking the fitted paper',()=>{
    const full=context.computeCVZoomLayout(794,1123,390,602,null,0,0);
    const safe=context.computeDockSafeHeight(794,1123,390,602,{left:35,right:355,top:548});
    const next=context.computeCVZoomLayout(794,1123,390,safe,null,0,0);
    assert.ok((safe+next.h)/2<=542+.01);assert.ok(next.scale<=full.scale);
    const roomy=context.computeDockSafeHeight(794,1123,390,796,{left:35,right:355,top:742});
    assert.equal(roomy,796);
});
test('collapsed dock can occupy blank margin without covering any document content',()=>{
    const dock={left:7,right:45,top:548},open=context.computeDockSafeHeight(794,1123,390,602,dock);
    const hidden=context.computeDockSafeHeight(794,1123,390,602,dock,1070);
    const h=context.computeCVZoomLayout(794,1123,390,hidden,null,0,0);
    assert.ok(hidden>open);assert.ok((hidden-h.h)/2+1070*h.scale<=542+.01);
    assert.equal(context.computeDockSafeHeight(794,1123,1000,700,{left:7,right:45,top:646}),700);
});

test('education always reports the exact number of omitted qualifications',()=>{
    assert.equal(context.sectionOverflowLabel('education','education',2,undefined),'+2 more qualifications');
    assert.equal(context.sectionOverflowLabel('education','education',1,undefined),'+1 more qualification');
    assert.equal(context.sectionOverflowLabel('education','education',0,'indicator'),'');
    assert.equal(context.sectionOverflowLabel('experience','experience',2,undefined),'');
    assert.equal(context.sectionOverflowLabel('experience','experience',2,'indicator'),'+2 additional professional roles');
});

test('editorial sidebar improves legibility only within measured available height',()=>{
    assert.equal(context.chooseSidebarComfort(300,n=>320+20*n),0);
    assert.equal(context.chooseSidebarComfort(500,n=>300+20*n),6);
    const comfort=context.chooseSidebarComfort(390,n=>300+20*n);
    assert.ok(comfort>4.4&&comfort<=4.5);
    assert.ok(300+comfort*20<=390);
});

test('content-aware fitting protects complete short sections even with a heavily weighted neighbour',()=>{
    const entries=[{natural:780,minimum:310,weight:14,expandable:false},{natural:140,minimum:140,weight:1,expandable:false}];
    const h=allocate(entries,760);
    assert.equal(h[1],140);assert.equal(h[0],620);
});

test('format preview creates a separate configuration and leaves workspace unchanged',async()=>{
    context.structuredClone=structuredClone;
    context.window.CVConfig={layout:{atsMode:false,debugLayout:0},sections:[{id:'experience',display:'list',disabled:false},{id:'education',display:'cards'}]};
    context.window.CVSectionsData={experience:{experience:[{role:'Example role'}]}};
    const original=structuredClone(context.window.CVConfig),source=structuredClone(context.window.CVSectionsData);
    let args;
    const previous=context.renderVisualPaper;
    context.renderVisualPaper=async (...values)=>{args=values;values[1].sections[0].display='temporary';values[2].experience.experience[0].role='temporary';return true;};
    try{
        await context.window.renderCVFormatPreview({},'experience','duration');
        assert.equal(args[3],true);assert.deepEqual(context.window.CVConfig,original);assert.deepEqual(context.window.CVSectionsData,source);
    }finally{context.renderVisualPaper=previous;}
});

test('each visual section has exactly one edit entry point',()=>{
    for(const id of ['experience','education','languages','profile']){
        const html=context.sectionEditorToolbar(id);
        assert.equal((html.match(/<button\b/g)||[]).length,1);
        assert.match(html,/btn-edit-section/);
        assert.ok(html.includes('data-section="'+id+'"'));
        assert.match(html,/aria-label="Editar sección"/);
        assert.doesNotMatch(html,/toolbar-divider|btn-change-layout/);
    }
});
