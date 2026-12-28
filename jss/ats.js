import {buildATS,atsContentIds,isLanguageDecoration,suggestATSDescription,atsOptionsFromLayout,atsRecentRoleLimit,suggestATSHeadline,atsJobKey,atsJobFields,editATSJobIdentity,setATSJobOverride,atsEditorialRegions} from './ats-model.js';

import {visibleCVData} from './content-visibility.js';

const isActive=()=>window.CVConfig?.layout?.atsMode===true;
const page=()=>document.getElementById('cv-page');
let fitted=null;
function settings(){return atsOptionsFromLayout(window.CVConfig?.layout||{});}
function fit(){
    const host=page(),content=host?.querySelector('.ats-content');
    if(!content||host.hidden||!host.clientHeight)return fitted;
    const style=getComputedStyle(host);
    const available=Math.max(1,host.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)-6);
    content.style.transform='none';
    const editorial=content.dataset.editorial==='true';
    const set=(n,density,ratio=.60)=>{content.style.setProperty('--ats-size',n+'px');content.dataset.density=density;content.style.setProperty('--ats-main-ratio',ratio+'fr');content.style.setProperty('--ats-side-ratio',(1-ratio)+'fr');return content.scrollHeight<=available&&content.scrollWidth<=content.clientWidth+1;};
    const bestSize=(density,ratio=.60)=>{
        let low=4,high=16;
        if(set(high,density,ratio))return high;
        if(!set(low,density,ratio))return low;
        for(let i=0;i<(editorial?10:14);i++){const mid=(low+high)/2;if(set(mid,density,ratio))low=mid;else high=mid;}
        return Math.floor(low*100)/100;
    };
    // Balance size against breathing room. Readable, well-separated groups are
    // preferred to a maximally dense document at essentially the same size.
    let density='compact',size,ratio=.60;
    if(editorial){
        let best=null;
        for(const candidateDensity of ['balanced','compact'])for(const r of [.56,.58,.60,.62,.64,.66]){
            const n=bestSize(candidateDensity,r),score=n+(candidateDensity==='balanced'?.35:0)-Math.abs(r-.60)*.55;
            if(!best||score>best.score)best={n,ratio:r,density:candidateDensity,score};
        }
        ({n:size,ratio,density}=best);
    }else{
        const compact=bestSize('compact'),balanced=bestSize('balanced'),roomy=bestSize('roomy');
        size=compact;
        if(balanced>=Math.min(compact-.52,13)&&balanced>=compact-.9){density='balanced';size=balanced;}
        if(roomy>=13&&roomy>=size-.65){density='roomy';size=roomy;}
    }
    set(size,density,ratio);
    let scale=1;
    if(content.scrollHeight>available||content.scrollWidth>content.clientWidth+1){
        // Even exceptionally large drafts retain every character on one page.
        // Warn the owner if the resulting type is impractically small.
        scale=Math.min(1,available/Math.max(1,content.scrollHeight),content.clientWidth/Math.max(1,content.scrollWidth))*.998;
        content.style.transform='scale('+scale+')';
    }
    const pointSize=parseFloat(getComputedStyle(content).fontSize)*scale*.75;
    fitted={pointSize,small:pointSize<9,records:content.querySelectorAll('[data-ats-record]').length};
    host.dataset.atsFontPt=pointSize.toFixed(1);
    document.dispatchEvent(new CustomEvent('cv-ats-fitted',{detail:fitted}));
    return fitted;
}
function appendReadableText(node,value){
    // CSS can break ordinary hyphenated keywords at the hyphen. Keep these
    // short exact terms together so that PDF readers recover the whole word.
    const fragments=value.split(/([\p{L}\p{N}]+(?:[-/][\p{L}\p{N}]+)+)/gu);
    for(const fragment of fragments){
        if(!fragment)continue;
        if(/^[\p{L}\p{N}]+(?:[-/][\p{L}\p{N}]+)+$/u.test(fragment)&&fragment.length<55){
            const keep=document.createElement('span');keep.className='ats-whole-word';keep.textContent=fragment;node.append(keep);
        }else node.append(document.createTextNode(fragment));
    }
}
function partNode(part){
    const span=document.createElement(part.style==='link'?'a':part.style==='title'||part.style==='label'?'strong':'span');
    if(part.style==='link'){span.href=part.text;span.target='_blank';span.rel='noopener noreferrer';}
    span.className='ats-run-'+part.style;
    if(part.style==='link')span.textContent=part.text;else appendReadableText(span,part.text);
    return span;
}
async function render(){
    const host=page();
    host.className='page-a4 cv-ats-page';host.removeAttribute('data-layout');
    for(const property of ['grid-template-columns','grid-template-rows','grid-template-areas'])host.style.removeProperty(property);
    const options=settings(),content=document.createElement('article');content.className='ats-content';content.dataset.scope=options.scope;content.dataset.application=String(options.application);content.dataset.editorial=String(options.editorial===true);
    const tags={name:'h1',headline:'p',contact:'p',section:'h2',entry:'h3',paragraph:'p','section-detail':'p',keywords:'p'};
    const records=buildATS(visibleCVData(window.CVConfig,window.CVSectionsData),options);
    function renderRegion(rows,parent,header=false){
        let section=parent,entry=null;
        if(header){section=document.createElement('header');section.className='ats-header';parent.append(section);}
        for(const record of rows){
            if(record.kind==='section'){
                section=document.createElement('section');section.className='ats-section';section.dataset.atsSection=record.sectionId||'';
                parent.append(section);entry=null;
            }else if(record.kind==='section-detail'){entry=null;
            }else if(record.entryStart||record.kind==='entry'){
                entry=document.createElement('div');entry.className='ats-entry-group';section.append(entry);
            }
            const node=document.createElement(tags[record.kind]||'p');
            node.className='ats-'+(record.kind==='section-detail'?'paragraph':record.kind);node.dataset.atsRecord=record.kind;
            if(record.compactEntry)entry?.classList.add('ats-compact-entry');
            if(record.parts?.length){
                for(const part of record.parts)node.append(partNode(part));
            }else if(record.kind==='keywords'){
                const split=record.text.indexOf(':');
                if(split>=0){const label=document.createElement('strong');label.textContent=record.text.slice(0,split+1)+' ';node.append(label);appendReadableText(node,record.text.slice(split+1).trimStart());}
                else node.textContent=record.text;
            }else appendReadableText(node,record.text);
            (entry||section).append(node);
        }
    }
    if(options.editorial){
        const regions=atsEditorialRegions(records);renderRegion(regions.header,content,true);
        const columns=document.createElement('div');columns.className='ats-editorial-columns';content.append(columns);
        columns.dataset.single=String(!regions.left.length||!regions.right.length);
        for(const [role,rows] of [['main',regions.left],['side',regions.right]])if(rows.length){
            const col=document.createElement('div');col.className='ats-editorial-column';col.dataset.column=role;columns.append(col);renderRegion(rows,col);
        }
    }else renderRegion(records,content,true);
    host.replaceChildren(content);
    await document.fonts.ready;
    fit();
    requestAnimationFrame(()=>window.adjustCVScale?.());
}
function readingOrder(){const names={about:'Resumen profesional',experience:'Experiencia',education:'Formación',certifications:'Certificaciones', 'methods-tools':'Competencias',languages:'Idiomas','executive-highlights':'Logros destacados',iniciatives:'Iniciativas y premios'};return buildATS(visibleCVData(window.CVConfig,window.CVSectionsData),settings()).filter(r=>r.kind==='section').map(r=>names[r.sectionId]||r.text);}
function contentIds(){return atsContentIds(window.CVSectionsData||{},settings());}
window.CVATS={isActive,render,fit,contentIds,readingOrder,settings,jobKey:atsJobKey,jobFields:item=>atsJobFields(item,settings().jobs),editJobIdentity:(item,field,value)=>editATSJobIdentity(window.CVConfig.layout,item,field,value,window.CVSectionsData?.experience?.experience||[]),setJobOverride:(item,field,value)=>setATSJobOverride(window.CVConfig.layout,item,field,value),suggestHeadline:()=>suggestATSHeadline(visibleCVData(window.CVConfig,window.CVSectionsData)),recentRoleLimit:atsRecentRoleLimit,isLanguageDecoration,suggestDescription:suggestATSDescription,experienceDetail:()=>settings().experienceDetail,info:()=>fitted};
