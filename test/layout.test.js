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
