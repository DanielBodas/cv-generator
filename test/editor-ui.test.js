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


test('design separates CV family from templates and remembers each family on switching',()=>{
    const layout={variant:'right',visualStyle:'infographic',infographicVariant:'header',designs:{right:{width:210}},atsScope:'essential'};
    const original=structuredClone(layout);
    assert.match(context.cvDesignFamilySelector(layout),/data-cv-family="complete" aria-pressed="true"><strong>Completo/);
    assert.match(context.cvDesignFamilySelector(layout),/data-cv-family="ats" aria-pressed="false"><strong>ATS/);
    assert.doesNotMatch(context.cvDesignFamilySelector(layout),/Lineal|Editorial/);
    assert.equal(context.selectCVDesign(layout,'ats'),true);
    assert.match(context.atsTemplateGallery(layout),/data-ats-template="linear" aria-pressed="true"/);
    assert.equal(context.selectCVDesign(layout,'ats','editorial'),true);
    assert.match(context.atsTemplateGallery(layout),/data-ats-template="editorial" aria-pressed="true"/);
    assert.equal(context.selectCVDesign(layout,'complete'),true);
    assert.equal(layout.atsPresentation,'editorial');
    assert.equal(context.selectCVDesign(layout,'ats'),true);
    assert.equal(context.atsTemplate(layout),'editorial');
    assert.equal(context.selectCVDesign(layout,'ats','editorial'),false);
    assert.equal(context.selectCVDesign(layout,'complete','linear'),false);
    const {atsMode,atsPresentation,...visual}=layout;
    assert.deepEqual(visual,original);
});


test('design navigation exposes concrete settings and a full-document preview without changing data',()=>{
    const row=context.designRow('style','Colores y tipografía','Inter','appearance');
    assert.match(row,/data-design-page="style"/);
    assert.match(row,/Colores y tipografía/);
    assert.match(row,/Inter/);
    const footer=context.designFooter();
    assert.match(footer,/data-design-preview/);
    assert.match(footer,/Vista previa/);
    assert.match(footer,/Listo/);
});
