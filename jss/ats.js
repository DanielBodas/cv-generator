import {buildATS,atsOrder} from './ats-model.js';

const isActive=()=>window.CVConfig?.layout?.atsMode===true;
const page=()=>document.getElementById('cv-page');
let fitted=null;
function fit(){
    const host=page(),content=host?.querySelector('.ats-content');
    if(!content||host.hidden||!host.clientHeight)return fitted;
    const style=getComputedStyle(host);
    const available=Math.max(1,host.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)-6);
    content.style.transform='none';
    let low=4,high=15;
    function set(n,density){content.style.setProperty('--ats-size',n+'px');content.dataset.density=density;return content.scrollHeight<=available&&content.scrollWidth<=content.clientWidth+1;}
    // First protect reading size by using compact spacing. Then choose the most
    // open editorial spacing that still fits at essentially the same type size.
    let density='compact';
    if(!set(high,density)){
        if(set(low,density)){
            for(let i=0;i<15;i++){const mid=(low+high)/2;if(set(mid,density))low=mid;else high=mid;}
            high=Math.floor(low*100)/100;
        }else high=low;
    }
    const size=high;
    for(const candidate of ['roomy','balanced','compact']){
        if(set(size,candidate)){density=candidate;break;}
    }
    // Reserve room for section hierarchy where a small reduction is enough.
    if(density==='compact'&&size>=10.8&&set(size-.35,'balanced')){density='balanced';}
    else set(size,density);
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
async function render(){
    const host=page();
    host.className='page-a4 cv-ats-page';host.removeAttribute('data-layout');
    for(const property of ['grid-template-columns','grid-template-rows','grid-template-areas'])host.style.removeProperty(property);
    const content=document.createElement('article');content.className='ats-content';
    const tags={name:'h1',headline:'p',contact:'p',section:'h2',entry:'h3',paragraph:'p','section-detail':'p',keywords:'p'};
    let section=document.createElement('header'),entry=null,sectionId='',metadata=null;
    section.className='ats-header';content.append(section);
    for(const record of buildATS(window.CVSectionsData)){
        if(record.kind==='section'){
            section=document.createElement('section');section.className='ats-section';
            content.append(section);entry=null;sectionId=record.sectionId||'';metadata=null;
        }else if(record.kind==='section-detail'){entry=null;metadata=null;
        }else if(record.entryStart||record.kind==='entry'){
            entry=document.createElement('div');entry.className='ats-entry-group';
            section.append(entry);metadata=null;
        }
        const node=document.createElement(tags[record.kind]||'p');
        node.className='ats-'+(record.kind==='section-detail'?'paragraph':record.kind);node.dataset.atsRecord=record.kind;
        if(record.parts?.length){
            for(const part of record.parts){
                const span=document.createElement(part.style==='title'||part.style==='label'?'strong':'span');
                span.className='ats-run-'+part.style;span.textContent=part.text;node.append(span);
            }
        }else if(record.kind==='keywords'){
            const split=record.text.indexOf(':');
            if(split>=0){
                const label=document.createElement('strong');label.textContent=record.text.slice(0,split+1);
                node.append(label,document.createTextNode(record.text.slice(split+1)));
            }else node.textContent=record.text;
        }else node.textContent=record.text;
        // An entry's heading, description and skills share a visual group;
        // every text run remains in normal sequential document flow.
        if(sectionId==='education'&&record.kind==='keywords'&&entry?.lastElementChild?.matches('h3')){
            // Short education metadata shares the title line when space allows,
            // keeping each credential together without wasting a full row.
            node.classList.add('ats-inline-topics');
            const inline=document.createElement('span');inline.className=node.className;
            inline.dataset.atsRecord=record.kind;
            inline.append(...node.childNodes);
            entry.lastElementChild.append(document.createTextNode(' | '),inline);
        }else if(entry&&sectionId==='experience'&&record.kind==='paragraph'&&metadata){
            // Extra fields follow the skills on a shared metadata line.
            // No text is removed, and DOM order is unchanged.
            const inline=document.createElement('span');inline.dataset.atsRecord=record.kind;
            inline.className='ats-extra-field';inline.append(...node.childNodes);
            metadata.append(document.createTextNode(' | '),inline);
        }else{
            (entry||section).append(node);
            if(sectionId==='experience'&&record.kind==='keywords'&&entry)metadata=node;
        }
    }
    host.replaceChildren(content);
    await document.fonts.ready;
    fit();
    requestAnimationFrame(()=>window.adjustCVScale?.());
}
function contentIds(){return [...atsOrder,...Object.keys(window.CVSectionsData||{}).filter(id=>!atsOrder.includes(id))].filter(id=>Object.hasOwn(window.CVSectionsData||{},id));}
window.CVATS={isActive,render,fit,contentIds,info:()=>fitted};
