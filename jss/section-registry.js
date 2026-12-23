/** Available section renderers. Persisted configuration describes content and
 *  presentation preferences, never filesystem paths or script availability. */
const simple=(id,script=false)=>({id,path:'./sections/'+id,script});
const sections=Object.freeze({
    profile:simple('profile'),header:simple('header',true),about:simple('about',true),
    experience:simple('experience',true),education:simple('education',true),
    'executive-highlights':simple('executive-highlights',true),
    iniciatives:simple('iniciatives',true),'methods-tools':simple('methods-tools',true),
    references:simple('references'),
    languages:{id:'languages',components:{
        bars:{path:'./sections/languages/components/bars',script:true},
        pills:{path:'./sections/languages/components/pills',script:false}
    }}
});
export function sectionRenderer(cfg){
    if(!Object.hasOwn(sections,cfg?.id))return null;
    const def=sections[cfg.id];
    if(!def.components)return def;
    return Object.hasOwn(def.components,cfg.component)?def.components[cfg.component]:def.components.bars;
}
if(typeof window!=='undefined')window.CVSections={sectionRenderer};
