import {spawnSync} from 'node:child_process';
import {appendFileSync,readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

// Deliberately conservative. Only isolated, explicitly mapped changes get a
// focused run. Shared code, dependencies, deleted tests, CI and unknown paths
// run the complete suite; the final PR always runs every test and build.
const groups=[
    [/^(jss\/pdf-(?:export|filename)\.js)$/,['pdf.test.js','pdf-export.test.js']],
    [/^jss\/install\.js$/,['install.test.js']],
    [/^(?:jss\/ats(?:-model)?\.js|server\/ats-(?:pdf|audit)\.js|css\/ats\.css)$/,['ats.test.js','ats-pdf.test.js','pdf.test.js','pdf-export.test.js','content-visibility.test.js','editor-ui.test.js']],
    [/^(?:api\/pdf\.js|server\/pdf-render\.js)$/,['pdf.test.js','ats-pdf.test.js','pdf-export.test.js']],
    [/^(?:jss\/(?:layouts|infographic|section-displays|section-preview)\.js|css\/(?:layouts|infographic|section-displays)\.css|sections\/)/,['layout.test.js','layout-presets.test.js','infographic.test.js','section-displays.test.js','editor-ui.test.js','ats-pdf.test.js']],
    [/^(?:api|server|jss)\/evidence\.js$/,['evidence.test.js']],
    [/^(?:api|server|jss)\/profiles\.js$/,['profiles.test.js','document-navigation.test.js','model.test.js']],
    [/^css\/document-switch\.css$/,['document-navigation.test.js']],
];
const docs=path=>/^(?:README\.md|AGENTS\.md|LICENSE(?:\.md)?|docs\/.*\.md)$/.test(path);

export function planChanges(paths,available){
    const all=[...available].sort();
    const full=reason=>({mode:'full',tests:all,reason});
    if(!Array.isArray(paths))return full('No se pudo determinar el diff');
    const selected=new Set();
    for(const path of paths){
        if(docs(path))continue;
        if(/^test\/[^/]+\.test\.js$/.test(path)){
            const name=path.slice(5);if(!all.includes(name))return full('Prueba eliminada o renombrada');selected.add(name);continue;
        }
        const matching=groups.filter(([pattern])=>pattern.test(path));
        if(!matching.length)return full('Cambio transversal o sin clasificación: '+path);
        for(const [,names] of matching)for(const name of names){if(!all.includes(name))return full('Mapa de pruebas desactualizado');selected.add(name);}
    }
    if(!selected.size)return {mode:'skip',tests:[],reason:'Solo documentación o sin cambios'};
    return {mode:'focused',tests:[...selected].sort(),reason:'Pruebas de las áreas modificadas'};
}
function diffPaths(base,head){
    if(!/^[a-f0-9]{40}$/.test(base||'')||/^0+$/.test(base)||!/^[a-f0-9]{40}$/.test(head||''))return null;
    const result=spawnSync('git',['diff','--name-only','--no-renames','-z',base,head,'--'],{encoding:'utf8'});
    return result.status===0?result.stdout.split('\0').filter(Boolean):null;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
    const available=readdirSync('test').filter(file=>file.endsWith('.test.js'));
    const plan=planChanges(diffPaths(process.env.CI_BASE_SHA,process.env.CI_HEAD_SHA),available);
    console.log(JSON.stringify(plan,null,2));
    if(process.argv.includes('--plan')&&process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,`mode=${plan.mode}\n`);
    if(process.argv.includes('--run')&&plan.mode!=='skip'){
        const child=spawnSync(process.execPath,['--test',...plan.tests.map(file=>'test/'+file)],{stdio:'inherit'});
        process.exitCode=child.status??1;
    }
}
