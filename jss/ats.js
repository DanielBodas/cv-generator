import {buildATS,atsContentIds,isLanguageDecoration,experienceDetailMode,suggestATSDescription,atsScopeMode,atsRecentRoleLimit,suggestATSHeadline,atsJobKey,atsJobFields,editATSJobIdentity,setATSJobOverride} from './ats-model.js';

import {visibleCVData} from './content-visibility.js';

const isActive=()=>window.CVConfig?.layout?.atsMode===true;
const page=()=>document.getElementById('cv-page');
let fitted=null;
function settings(){const layout=window.CVConfig?.layout||{};return {scope:atsScopeMode(layout.atsScope),experienceDetail:experienceDetailMode(layout.atsExperienceDetail),showInitiatives:layout.atsShowInitiatives===true,headline:typeof layout.atsHeadline==='string'?layout.atsHeadline:'',jobs:Array.isArray(layout.atsJobFields)?layout.atsJobFields:[]};}
function fit(){
    const host=page(),content=host?.querySelector('.ats-content');
    if(!content||host.hidden||!host.clientHeight)return fitted;
    const style=getComputedStyle(host);
    const available=Math.max(1,host.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)-6);
    content.style.transform='none';
    const set=(n,density)=>{content.style.setProperty('--ats-size',n+'px');content.dataset.density=density;return content.scrollHeight<=available&&content.scrollWidth<=content.clientWidth+1;};
    const bestSize=density=>{
        let low=4,high=16;
        if(set(high,density))return high;
        if(!set(low,density))return low;
        for(let i=0;i<14;i++){const mid=(low+high)/2;if(set(mid,density))low=mid;else high=mid;}
        return Math.floor(low*100)/100;
    };
    // Balance size against breathing room. Readable, well-separated groups are
    // preferred to a maximally dense document at essentially the same size.
    const compact=bestSize('compact'),balanced=bestSize('balanced'),roomy=bestSize('roomy');
    let density='compact',size=compact;
    if(balanced>=Math.min(compact-.52,13)&&balanced>=compact-.9){density='balanced';size=balanced;}
    if(roomy>=13&&roomy>=size-.65){density='roomy';size=roomy;}
    set(size,density);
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
function renderEntryHeading(node,parts,sectionId,compact=false){
    const dated=sectionId==='experience'||sectionId==='education';
    if(!dated){
        for(const part of parts)node.append(partNode(part.style==='separator'?{...part,text:' · '}:part));
        return null;
    }
    const title=parts.find(p=>p.style==='title'),date=parts.find(p=>p.style==='date'),org=parts.find(p=>p.style==='organization');
    const left=document.createElement('span');left.className='ats-entry-main';
    if(title)left.append(partNode(title));
    if(compact&&org){
        if(title)left.append(document.createTextNode(' · '));
        left.append(partNode(org));
    }
    else if(!title&&!date&&org){left.append(partNode(org));node.append(left);return null;}
    node.append(left);
    if(date){
        node.classList.add('ats-has-date');
        const dateNode=partNode(date);dateNode.classList.add('ats-entry-date');
        node.append(document.createTextNode(' '),dateNode);
    }
    if(!org||compact)return null;
    const metadata=document.createElement('p');metadata.className='ats-entry-detail';
    metadata.append(partNode(org));return metadata;
}
async function render(){
    const host=page();
    host.className='page-a4 cv-ats-page';host.removeAttribute('data-layout');
    for(const property of ['grid-template-columns','grid-template-rows','grid-template-areas'])host.style.removeProperty(property);
    const content=document.createElement('article');content.className='ats-content';content.dataset.scope=settings().scope;
    const tags={name:'h1',headline:'p',contact:'p',section:'h2',entry:'h3',paragraph:'p','section-detail':'p',keywords:'p'};
    let section=document.createElement('header'),entry=null,sectionId='',metadata=null;
    section.className='ats-header';content.append(section);
    for(const record of buildATS(visibleCVData(window.CVConfig,window.CVSectionsData),settings())){
        if(record.kind==='section'){
            section=document.createElement('section');section.className='ats-section';section.dataset.atsSection=record.sectionId||'';
            content.append(section);entry=null;sectionId=record.sectionId||'';metadata=null;
        }else if(record.kind==='section-detail'){entry=null;metadata=null;
        }else if(record.entryStart||record.kind==='entry'){
            entry=document.createElement('div');entry.className='ats-entry-group';
            section.append(entry);metadata=null;
        }
        const node=document.createElement(tags[record.kind]||'p');
        node.className='ats-'+(record.kind==='section-detail'?'paragraph':record.kind);node.dataset.atsRecord=record.kind;
        if(record.kind==='entry'&&record.parts?.length){
            metadata=renderEntryHeading(node,record.parts,sectionId,record.compactEntry===true);
            if(record.compactEntry)entry.classList.add('ats-compact-entry');
        }
        else if(record.parts?.length){
            for(const part of record.parts)node.append(partNode(part));
        }else if(record.kind==='keywords'){
            const split=record.text.indexOf(':');
            if(split>=0){
                const label=document.createElement('strong');label.textContent=record.text.slice(0,split+1)+' ';
                node.append(label);appendReadableText(node,record.text.slice(split+1).trimStart());
            }else node.textContent=record.text;
        }else appendReadableText(node,record.text);
        if(record.kind==='entry'){
            if(node.textContent.trim())(entry||section).append(node);
            if(metadata)entry.append(metadata);
        }else if(entry&&metadata&&(record.kind==='paragraph'||record.kind==='keywords')){
            // Company / institution stays directly below its role or degree.
            // An adjacent description uses the same line where space allows.
            const inline=document.createElement('span');inline.dataset.atsRecord=record.kind;inline.className=node.className;
            inline.append(...node.childNodes);
            metadata.append(document.createTextNode(' | '),inline);
            metadata=null;
        }else (entry||section).append(node);
    }
    host.replaceChildren(content);
    await document.fonts.ready;
    fit();
    requestAnimationFrame(()=>window.adjustCVScale?.());
}
function contentIds(){return atsContentIds(window.CVSectionsData||{},settings());}
window.CVATS={isActive,render,fit,contentIds,settings,jobKey:atsJobKey,jobFields:item=>atsJobFields(item,settings().jobs),editJobIdentity:(item,field,value)=>editATSJobIdentity(window.CVConfig.layout,item,field,value,window.CVSectionsData?.experience?.experience||[]),setJobOverride:(item,field,value)=>setATSJobOverride(window.CVConfig.layout,item,field,value),suggestHeadline:()=>suggestATSHeadline(visibleCVData(window.CVConfig,window.CVSectionsData)),recentRoleLimit:atsRecentRoleLimit,isLanguageDecoration,suggestDescription:suggestATSDescription,experienceDetail:()=>experienceDetailMode(window.CVConfig?.layout?.atsExperienceDetail),info:()=>fitted};
