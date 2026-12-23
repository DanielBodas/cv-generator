import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({window:{matchMedia:()=>({addEventListener(){}}),addEventListener(){},visualViewport:{addEventListener(){}}},document:{addEventListener(){}},structuredClone});
vm.runInContext(fs.readFileSync(new URL('../jss/inline-editor.js',import.meta.url),'utf8'),context);
test('shared section weight semantics retain fixed, flexible and exact proportional weights',()=>{
    for(const [weight,mode,summary] of [[0,'fixed','Fijo'],[true,'auto','Flexible'],[7,'proportional','Peso 7']]){
        assert.equal(context.weightMode({weight}),mode);
        assert.equal(context.weightSummary({weight}),summary);
    }
});
test('add to empty lists retains canonical CV field structure',()=>{
    assert.deepEqual(JSON.parse(JSON.stringify(context.newArrayItem('languages',[]))),{name:'',code:'',pct:0});
    assert.deepEqual(JSON.parse(JSON.stringify(context.newArrayItem('experience',[]))),{role:'',company:'',dates:'',description:'',tags:''});
    assert.equal(context.newArrayItem('roles',[]),'');
    const original=[{category:'Digital',items:['Data'],rank:2,active:true}];
    assert.deepEqual(JSON.parse(JSON.stringify(context.newArrayItem('skills',original))),{category:'',items:[],rank:0,active:false});
    assert.deepEqual(original,[{category:'Digital',items:['Data'],rank:2,active:true}]);
});
test('panel tabs communicate the active selection and meaningful labels',()=>{
    const tabs=context.editorTabs([['data','Contenido'],['presentation','Presentación']],'presentation');
    assert.match(tabs,/data-panel-tab="data" aria-pressed="false"/);
    assert.match(tabs,/data-panel-tab="presentation" aria-pressed="true"/);
    assert.equal(context.fieldLabel('description'),'Descripción');
});
