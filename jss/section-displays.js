import {careerTimeline,parseMetricLabel,parseInitiativeMetric,cefrLevel,editorialDotGeometry,decorateSectionHeading,infographicEnabled} from './infographic.js';

// The option is independent of page layout, density and underlying CV data.
// A missing option preserves exactly the previous renderer.
const auto=['auto','Actual','Diseño del perfil','auto'];
const catalog={
    profile:[auto,['portrait','Retrato','Foto y datos','profile'],['contact','Contacto','Identidad compacta','list'],['text','Sin fotografía','Nombre y contacto','text']],
    header:[auto,['center','Centrado','Identidad centrada','profile'],['aligned','Alineado','Encabezado y contacto','list']],
    about:[auto,['paragraph','Párrafo','Texto continuo','text'],['bullets','Puntos clave','Frases del texto','list'],['callout','Destacado','Bloque editorial','cards']],
    experience:[auto,['list','Listado','Puestos y fechas','list'],['timeline','Línea temporal','Trayectoria por puesto','timeline'],['duration','Duración','Barras por periodo real','chart'],['cards','Tarjetas','Puesto por bloque','cards'],['company','Por empresa','Agrupa puestos por empresa','group']],
    education:[auto,['list','Listado','Títulos y centros','list'],['timeline','Cronología','Años de formación','timeline'],['cards','Tarjetas','Títulos por bloque','cards'],['institution','Por centro','Agrupa títulos por centro','group']],
    'executive-highlights':[auto,['metrics','Indicadores','Cifras y gráficos reales','chart'],['cards','Tarjetas','Impactos destacados','cards'],['list','Listado','Logros y contexto','list']],
    'methods-tools':[auto,['tags','Etiquetas','Agrupadas por categoría','tags'],['list','Listado','Competencias en líneas','list'],['distribution','Distribución','Recuento por categoría','chart'],['cards','Tarjetas','Grupos de competencias','cards']],
    iniciatives:[auto,['list','Listado','Función y organización','list'],['cards','Tarjetas','Iniciativas por bloque','cards'],['metrics','Hitos','Cifras explícitas si existen','chart']],
    languages:[auto,['bars','Barras','Nivel CEFR o nativo','chart'],['badges','Etiquetas','Idioma y nivel','tags'],['list','Listado','Idioma y nivel textual','list']],
    references:[auto,['text','Texto','Nota al pie','text'],['callout','Destacado','Nota delimitada','cards']]
};
export function displayOptions(id){return (catalog[id]||[auto]).map(([id,label,description,diagram])=>({id,label,description,diagram}));}
export function displayMode(cfg){return displayOptions(cfg?.id).some(v=>v.id===cfg?.display)?cfg.display:'auto';}
export const validDisplay=(id,value)=>displayOptions(id).some(x=>x.id===value);
const array=v=>Array.isArray(v)?v:[];
const txt=v=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
function node(tag,cls,value){const n=document.createElement(tag);if(cls)n.className=cls;if(txt(value))n.textContent=txt(value);return n;}
function appendText(parent,tag,cls,value){if(txt(value))parent.append(node(tag,cls,value));}
export function skillItems(items){
    if(Array.isArray(items))return items.map(txt).filter(Boolean);
    const raw=txt(items);
    if(raw.startsWith('[')){try{const parsed=JSON.parse(raw);if(Array.isArray(parsed))return parsed.map(txt).filter(Boolean);}catch{}}
    return raw.replace(/Java,\s*HTML/gi,'Java__COMMA__HTML').split(/[,;]+/).map(x=>x.replace('__COMMA__',', ').trim()).filter(Boolean);
}
export function summarySentences(value){
    const text=txt(value);if(!text)return [];
    // Preserve the actual text, including punctuation. Paragraph breaks take
    // priority; sentence segmentation does not infer achievements.
    const lines=text.split(/\n+/).map(s=>s.trim()).filter(Boolean);
    return lines.flatMap(line=>typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('en',{granularity:'sentence'}).segment(line)].map(x=>x.segment.trim()).filter(Boolean):[line]);
}
export function languageLevel(code){
    const value=txt(code),cefr=cefrLevel(value);
    if(cefr)return {level:cefr,native:false};
    if(/^(native|nativo|nativa|mother tongue|lengua materna)$/i.test(value))return {level:6,native:true};
    return null;
}
export function educationChronology(items){
    return items.every(item=>/^\d{4}$/.test(txt(item.year)))?[...items].sort((a,b)=>Number(b.year)-Number(a.year)):[...items];
}
// Keep each original record, exact label and original index. Grouping never
// merges roles, manufactures periods or changes the stored list.
export function groupRecords(items,field){
    const groups=new Map();
    items.forEach((item,index)=>{
        const label=txt(item[field]);
        if(!groups.has(label))groups.set(label,[]);
        groups.get(label).push({item,index});
    });
    return [...groups].map(([label,entries])=>({label,entries}));
}
function groupTarget(list,label){
    const group=node('div','sd-record-group');
    appendText(group,'h3','sd-group-label',label);
    const entries=node('div','sd-group-entries');group.append(entries);list.append(group);
    return entries;
}
function selectedList(cfg,list){const limit=Number(cfg.maxItems);return Number.isSafeInteger(limit)&&limit>0?list.slice(0,limit):list;}
function omitted(list,selected,label){
    const n=list.length-selected.length;
    return n>0?node('div','sd-more',`+${n} more ${n===1?label[0]:label[1]}`):null;
}
function tags(parent,items,optional=false){if(!items.length)return;const wrap=node('div','sd-tags');if(optional)wrap.dataset.sdDetail='tags';for(const t of items)wrap.append(node('span','sd-tag',t));parent.append(wrap);}
function detail(parent,value,defaultHidden=false){
    if(!txt(value))return;const p=node('p','sd-description',value);p.dataset.sdDetail='description';if(defaultHidden)p.dataset.sdDefaultHidden='true';parent.append(p);
}
function line(parent,name,meta,date){
    const header=node('div','sd-row-head'),text=node('div','sd-row-title');appendText(text,'h3','sd-title',name);appendText(text,'div','sd-meta',meta);header.append(text);appendText(header,'span','sd-date',date);parent.append(header);return header;
}
function progress(parent,value,label){
    const track=node('div','sd-progress');track.setAttribute('role','img');track.setAttribute('aria-label',label);
    const fill=node('i');fill.style.width=Math.max(0,Math.min(100,value))+'%';track.append(fill);parent.append(track);
}
function countDots(parent,n){
    const geometry=editorialDotGeometry(n);if(!geometry)return;
    const dots=node('div','sd-dots');dots.setAttribute('aria-hidden','true');
    dots.style.gridTemplateColumns='repeat('+geometry.columns+','+geometry.size+'px)';
    dots.style.gap=geometry.gap+'px';dots.style.setProperty('--sd-dot-size',geometry.size+'px');
    for(let i=0;i<n;i++)dots.append(node('i'));parent.append(dots);
}
function renderExperience(root,cfg,data,mode){
    const full=array(data.experience),items=selectedList(cfg,full);
    const time=careerTimeline(items),ranges=time?new Map(time.ranges.map(r=>[r.index,r])):new Map();
    const list=node('div','sd-stack '+(mode==='cards'?'sd-grid':mode==='timeline'?'sd-timeline':''));
    if(mode==='duration'&&time){
        const caption=node('div','sd-chart-caption',`${time.startYear} – ${time.endLabel} · Duration by role`);root.append(caption);
    }
    const order=mode==='timeline'&&time?[...time.ranges].sort((a,b)=>b.start-a.start).map(r=>r.index):items.map((_,i)=>i);
    const renderRow=(item,i,target,grouped=false)=>{
        const row=node('article','sd-entry');line(row,item.role,grouped?'':item.company,item.dates);
        if(mode==='duration'&&time){
            const r=ranges.get(i),track=node('div','sd-duration-track'),bar=node('i');
            bar.style.left=(r.left*100)+'%';bar.style.width=(r.width*100)+'%';track.append(bar);track.setAttribute('role','img');track.setAttribute('aria-label',txt(item.dates));
            row.append(track);const months=r.end-r.start,years=Math.floor(months/12),rest=months%12;
            appendText(row,'span','sd-small',[(years?years+' yr':''),(rest?rest+' mo':'')].filter(Boolean).join(' '));
        }
        const recentLimit=Number.isFinite(Number(cfg.infographicDetailCount))&&cfg.infographicDetailCount!=null?Math.max(0,Number(cfg.infographicDetailCount)):3;
        const concise=cfg.mode==='compact'&&i>=recentLimit;
        detail(row,item.description,concise);tags(row,skillItems(item.tags),true);
        if(concise||cfg.mode==='compact'&&cfg.infographicShowRoleTags===false){const t=row.querySelector('.sd-tags');if(t)t.dataset.sdDefaultHidden='true';}
        target.append(row);
    };
    if(mode==='company'){
        for(const group of groupRecords(items,'company')){
            const target=groupTarget(list,group.label);
            for(const {item,index} of group.entries)renderRow(item,index,target,true);
        }
    }else for(const i of order)renderRow(items[i],i,list);
    root.append(list);const more=omitted(full,items,['professional role','professional roles']);if(more)root.append(more);
}
function renderEducation(root,cfg,data,mode){
    const full=array(data.education),shown=selectedList(cfg,full),items=mode==='timeline'?educationChronology(shown):shown;
    const list=node('div','sd-stack '+(mode==='cards'?'sd-grid':mode==='timeline'?'sd-timeline':''));
    const renderRow=(item,target,grouped=false)=>{const row=node('article','sd-entry');line(row,item.degree,grouped?'':item.school,item.year);tags(row,skillItems(item.tags),true);target.append(row);};
    if(mode==='institution'){
        for(const group of groupRecords(items,'school')){
            const target=groupTarget(list,group.label);
            for(const {item} of group.entries)renderRow(item,target,true);
        }
    }else for(const item of items)renderRow(item,list);
    root.append(list);const more=omitted(full,shown,['qualification','qualifications']);if(more)root.append(more);
}
function renderHighlights(root,cfg,data,mode){
    const full=array(data.highlights),items=selectedList(cfg,full),list=node('div','sd-stack '+(mode!=='list'?'sd-grid':''));
    for(const item of items){
        const row=node('article','sd-entry'),metric=mode==='metrics'?parseMetricLabel(item.label):null;
        if(metric){
            const head=node('div','sd-metric-head'),copy=node('div','sd-metric-copy');
            head.append(node('strong','sd-metric-value',metric.primary.display));
            appendText(copy,'h3','sd-title',metric.primary.unit);
            for(const s of metric.secondary)appendText(copy,'span','sd-small',s.display+' '+s.unit);
            head.append(copy);row.append(head);
            if(metric.primary.kind==='percent')progress(row,metric.primary.value,metric.primary.display+' '+metric.primary.unit);
            else countDots(row,metric.primary.value);
        }else appendText(row,'h3','sd-title',item.label);
        const brief=array(cfg.infographicMetricBriefs).find(x=>x.label===item.label)?.text||item.visualText;
        detail(row,txt(brief)?brief:item.text);list.append(row);
    }
    root.append(list);const more=omitted(full,items,['highlight','highlights']);if(more)root.append(more);
}
function renderSkills(root,cfg,data,mode){
    const full=array(data.skills),items=selectedList(cfg,full),lists=items.map(x=>skillItems(x.items)),max=Math.max(1,...lists.map(l=>l.length));
    const list=node('div','sd-stack '+(mode==='cards'?'sd-grid':''));
    if(mode==='distribution')appendText(root,'div','sd-chart-caption','Number of listed competencies');
    items.forEach((item,i)=>{
        const row=node('article','sd-entry'),skills=lists[i];line(row,item.category,'',mode==='distribution'?String(skills.length):'');
        if(mode==='distribution')progress(row,skills.length/max*100,skills.length+' listed competencies');
        if(mode==='tags'||mode==='cards')tags(row,skills);else appendText(row,'p','sd-description',skills.join(' · '));
        list.append(row);
    });
    root.append(list);const more=omitted(full,items,['competency group','competency groups']);if(more)root.append(more);
}
function renderInitiatives(root,cfg,data,mode){
    const full=array(data.initiatives),items=selectedList(cfg,full),list=node('div','sd-stack '+(mode==='cards'?'sd-grid':''));
    for(const item of items){
        const row=node('article','sd-entry'),m=mode==='metrics'?parseInitiativeMetric(item.role):null;
        if(m){const head=node('div','sd-metric-head');head.append(node('strong','sd-metric-value',m.metric.display));const copy=node('div','sd-metric-copy');appendText(copy,'h3','sd-title',m.name);appendText(copy,'span','sd-small',m.metric.unit);head.append(copy);row.append(head);appendText(row,'p','sd-meta',item.organization);}
        else line(row,item.role,item.organization,'');
        detail(row,item.description,cfg.mode==='compact'||cfg.mode==='visual');list.append(row);
    }
    root.append(list);const more=omitted(full,items,['initiative','initiatives']);if(more)root.append(more);
}
function renderLanguages(root,cfg,data,mode){
    const full=array(data.languages),items=selectedList(cfg,full),list=node('div',mode==='badges'?'sd-language-badges':'sd-stack');
    for(const item of items){
        const row=node('div','sd-language-row'),level=languageLevel(item.code);
        appendText(row,'strong','sd-title',item.name);
        if(mode==='bars'&&level){
            const scale=node('span','sd-cefr '+(level.native?'sd-native':''));scale.setAttribute('aria-hidden','true');
            for(let i=0;i<6;i++)scale.append(node('i',i<level.level?'filled':''));
            row.append(scale);
        }
        appendText(row,'span','sd-level',item.code);
        list.append(row);
    }
    root.append(list);const more=omitted(full,items,['language','languages']);if(more)root.append(more);
}
const headings={about:'Professional Summary',experience:'Professional Experience',education:'Education & Training','executive-highlights':'Strategic Impact Highlights','methods-tools':'Core Competencies',iniciatives:'Initiatives & Awards',languages:'Languages'};
/** Returns true only for independent formats. Identity/reference styles retain
 * the existing semantic templates and simply adapt their layout. */
export function applySectionDisplay(section,cfg,data,layout=window.CVConfig?.layout){
    const mode=displayMode(cfg);
    section.dataset.sectionDisplay=mode;
    if(mode==='auto')return false;
    if(['profile','header','references'].includes(cfg.id))return false;
    const heading=node('h2','',headings[cfg.id]),root=node('div','sd-content');
    section.replaceChildren(...Array.from(section.children).filter(x=>x.classList.contains('inline-toolbar')),heading,root);
    section.classList.add('sd-section');section.style.removeProperty('--sd-fit');
    if(infographicEnabled(layout))decorateSectionHeading(cfg.id,section);
    if(cfg.id==='about'){
        if(mode==='bullets'){const list=node('ul','sd-summary-list');summarySentences(data.description).forEach(s=>list.append(node('li','',s)));root.append(list);}
        else appendText(root,'p','sd-summary '+(mode==='callout'?'sd-callout':''),data.description);
    }else if(cfg.id==='experience')renderExperience(root,cfg,data,mode);
    else if(cfg.id==='education')renderEducation(root,cfg,data,mode);
    else if(cfg.id==='executive-highlights')renderHighlights(root,cfg,data,mode);
    else if(cfg.id==='methods-tools')renderSkills(root,cfg,data,mode);
    else if(cfg.id==='iniciatives')renderInitiatives(root,cfg,data,mode);
    else if(cfg.id==='languages')renderLanguages(root,cfg,data,mode);
    const optional=[...root.querySelectorAll('[data-sd-detail]')],descriptions=optional.filter(n=>n.dataset.sdDetail==='description');
    const originals=new Map(descriptions.map(n=>[n,n.textContent]));
    const reset=()=>{
        section.style.setProperty('--sd-fit','1');delete section.dataset.fitCondensed;
        optional.forEach(n=>{n.hidden=n.dataset.sdDefaultHidden==='true';if(originals.has(n))n.textContent=originals.get(n);});
    };
    const height=()=>window.cvSectionContentHeight(section);
    section.__measureMinimum=()=>{
        reset();section.style.setProperty('--sd-fit','.84');optional.forEach(n=>n.hidden=true);
        const minimum=Math.ceil(height())+2;reset();return minimum;
    };
    section.__fitContent=()=>{
        reset();
        if(section.__measuring)return;
        const fits=()=>height()<=section.clientHeight+1;
        if(fits())return;
        // Tighten type and padding first, prioritising the full visible text.
        for(const factor of [.96,.92,.88,.84]){
            section.style.setProperty('--sd-fit',String(factor));if(fits())return;
        }
        // Optional tags and verbatim first-sentence summaries give space back
        // to the actual roles, qualifications, labels and dates. Never erase
        // source text or hide a whole selected item.
        for(const n of [...optional].reverse().filter(n=>n.dataset.sdDetail==='tags'&&!n.hidden)){
            n.hidden=true;section.dataset.fitCondensed='true';if(fits())return;
        }
        for(const n of [...descriptions].reverse().filter(n=>!n.hidden)){
            const first=summarySentences(originals.get(n))[0];if(first&&first.length<n.textContent.length){n.textContent=first;section.dataset.fitCondensed='true';if(fits())return;}
        }
        for(const n of [...descriptions].reverse().filter(n=>!n.hidden)){
            n.hidden=true;section.dataset.fitCondensed='true';if(fits())return;
        }
        // Last resort for core content: limited extra reduction, with a real
        // overflow warning still possible if even essential records cannot fit.
        for(const factor of [.80,.76,.72]){
            section.style.setProperty('--sd-fit',String(factor));if(fits())return;
        }
    };
    reset();
    return true;
}
if(typeof window!=='undefined')window.CVDisplays={options:displayOptions,mode:displayMode,apply:applySectionDisplay};
