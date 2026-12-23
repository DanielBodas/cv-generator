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

test('fit mode keeps the whole page within the viewport and clamps pan',()=>{
    const r=context.computeCVZoomLayout(794,1123,600,700,null,300,-400);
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

test('hand mode allows intentional movement within unused margins even when the page fits',()=>{
    const r=context.computeCVZoomLayout(794,1123,1000,700,null,90,90,true);
    assert.ok(r.maxX>90);
    assert.equal(r.x,90);
    assert.equal(r.y,0);
    const normal=context.computeCVZoomLayout(794,1123,1000,700,null,90,90,false);
    assert.equal(normal.x,0);
});
