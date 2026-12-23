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
    function set(n){content.style.setProperty('--ats-size',n+'px');return content.scrollHeight<=available&&content.scrollWidth<=content.clientWidth+1;}
    // Fit by typography and em-based spacing, never by hiding or shortening text.
    if(!set(high)){
        if(set(low)){for(let i=0;i<15;i++){const mid=(low+high)/2;if(set(mid))low=mid;else high=mid;}set(Math.floor(low*100)/100);}
        else set(low);
    }
    let scale=1;
    if(content.scrollHeight>available||content.scrollWidth>content.clientWidth+1){
        // Even exceptionally large drafts retain every character on one page.
        // Warn the owner if the resulting type is impractically small.
        scale=Math.min(1,available/Math.max(1,content.scrollHeight),content.clientWidth/Math.max(1,content.scrollWidth))*.998;
        content.style.transform='scale('+scale+')';
    }
    const pointSize=parseFloat(getComputedStyle(content).fontSize)*scale*.75;
    fitted={pointSize,small:pointSize<9,records:content.children.length};
    host.dataset.atsFontPt=pointSize.toFixed(1);
    document.dispatchEvent(new CustomEvent('cv-ats-fitted',{detail:fitted}));
    return fitted;
}
async function render(){
    const host=page();
    host.className='page-a4 cv-ats-page';host.removeAttribute('data-layout');
    for(const property of ['grid-template-columns','grid-template-rows','grid-template-areas'])host.style.removeProperty(property);
    const content=document.createElement('article');content.className='ats-content';
    const tags={name:'h1',headline:'p',contact:'p',section:'h2',entry:'h3',paragraph:'p',keywords:'p'};
    for(const record of buildATS(window.CVSectionsData)){
        const node=document.createElement(tags[record.kind]||'p');
        node.className='ats-'+record.kind;
        node.textContent=record.text;content.append(node);
    }
    host.replaceChildren(content);
    await document.fonts.ready;
    fit();
    requestAnimationFrame(()=>window.adjustCVScale?.());
}
function contentIds(){return [...atsOrder,...Object.keys(window.CVSectionsData||{}).filter(id=>!atsOrder.includes(id))].filter(id=>Object.hasOwn(window.CVSectionsData||{},id));}
window.CVATS={isActive,render,fit,contentIds,info:()=>fitted};
