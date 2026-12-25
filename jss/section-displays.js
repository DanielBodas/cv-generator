import {careerTimeline,positionCareerRange,careerChartCoverage,parseMetricLabel,parseInitiativeMetric,cefrLevel,editorialDotGeometry,decorateSectionHeading,sectionVisualIcon,sectionVisualKind} from './infographic.js';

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
function symbol(kind,cls='sd-symbol'){
    const span=node('span',cls);span.setAttribute('aria-hidden','true');span.append(sectionVisualIcon(kind));return span;
}
function iconTitle(parent,value,kind,tag='h3'){
    if(!txt(value))return;
    const title=node(tag,'sd-title sd-icon-title');
    if(kind)title.append(symbol(kind));
    title.append(node('span','sd-title-text',value));parent.append(title);
}
function countBadge(value,description){const badge=node('span','sd-count-badge',value);badge.setAttribute('aria-label',description);return badge;}
function groupTarget(list,label,count,kind,noun){
    const group=node('div','sd-record-group');
    if(label){
        const header=node('div','sd-group-label');
        header.append(symbol(kind),node('strong','sd-group-name',label),countBadge(count,count+' '+noun));group.append(header);
    }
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
function line(parent,name,meta,date,kind=null,dateChip=false){
    const header=node('div','sd-row-head'),text=node('div','sd-row-title');iconTitle(text,name,kind);appendText(text,'div','sd-meta',meta);header.append(text);
    if(txt(date))header.append(node('span','sd-date'+(dateChip?' sd-date-chip':''),date));
    parent.append(header);return header;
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
// A compact overview uses the same real month ranges as the duration bars.
function timelineOverview(root,time){
    if(!time)return;
    const overview=node('div','sd-career-overview'),caption=node('div','sd-career-axis');
    caption.append(node('b','',String(time.startYear)),node('span','',careerChartCoverage(time,'Career timeline')),node('b','',time.endLabel));
    const track=node('div','sd-career-track');track.setAttribute('role','img');
    track.setAttribute('aria-label',time.ranges.map(r=>r.role+' · '+r.dates).join('; '));
    track.style.height=(time.lanes*7+2)+'px';
    for(const range of time.ranges){
        const bar=node('i','sd-career-segment');positionCareerRange(bar,range);bar.style.top=(range.lane*7+1)+'px';bar.dataset.roleColor=String(range.index%6);track.append(bar);
    }
    overview.append(caption,track);root.append(overview);
}
function durationLabel(months){
    if(months===0)return 'Same month';
    const years=Math.floor(months/12),rest=months%12;
    return [years?years+' yr':'',rest?rest+' mo':''].filter(Boolean).join(' ');
}
function renderExperience(root,cfg,data,mode){
    const full=array(data.experience),items=selectedList(cfg,full);
    const time=careerTimeline(items),ranges=time?new Map(time.ranges.map(r=>[r.index,r])):new Map();
    const list=node('div','sd-stack '+(mode==='cards'?'sd-grid':mode==='timeline'?'sd-timeline':''));
    if(mode==='timeline'&&time)timelineOverview(root,time);
    if(mode==='duration'&&time){
        const caption=node('div','sd-chart-caption',careerChartCoverage(time,`${time.startYear} – ${time.endLabel} · Duration by role`));root.append(caption);
    }
    if((mode==='timeline'||mode==='duration')&&!time&&items.length)root.append(node('div','sd-chart-caption','Month-level dates needed for chart'));
    const order=mode==='timeline'&&time?[...[...time.ranges].sort((a,b)=>b.start-a.start).map(r=>r.index),...items.map((_,i)=>i).filter(i=>!ranges.has(i))]:items.map((_,i)=>i);
    const renderRow=(item,i,target,grouped=false)=>{
        const row=node('article','sd-entry');line(row,item.role,grouped?'':item.company,item.dates,mode==='cards'?'briefcase':null,mode==='timeline'||mode==='cards'||grouped);
        if(mode==='timeline'&&ranges.has(i))row.dataset.roleColor=String(i%6);
        if(mode==='duration'&&ranges.has(i)){
            const r=ranges.get(i),chart=node('div','sd-duration-row'),track=node('div','sd-duration-track'),bar=node('i');
            positionCareerRange(bar,r);bar.dataset.roleColor=String(i%6);track.append(bar);track.setAttribute('role','img');track.setAttribute('aria-label',txt(item.dates));
            chart.append(track,node('span','sd-duration-label',r.sameMonth&&r.current?'Current month':durationLabel(r.end-r.start)));row.append(chart);
        }else if((mode==='timeline'||mode==='duration')&&time&&!ranges.has(i)){
            row.append(node('span','sd-duration-label','Dates not charted'));
        }
        const recentLimit=Number.isFinite(Number(cfg.infographicDetailCount))&&cfg.infographicDetailCount!=null?Math.max(0,Number(cfg.infographicDetailCount)):3;
        const concise=cfg.mode==='compact'&&i>=recentLimit;
        detail(row,item.description,concise);tags(row,skillItems(item.tags),true);
        if(concise||cfg.mode==='compact'&&cfg.infographicShowRoleTags===false){const t=row.querySelector('.sd-tags');if(t)t.dataset.sdDefaultHidden='true';}
        target.append(row);
    };
    if(mode==='company'){
        for(const group of groupRecords(items,'company')){
            const target=groupTarget(list,group.label,group.entries.length,'building','roles');
            for(const {item,index} of group.entries)renderRow(item,index,target,true);
        }
    }else for(const i of order)renderRow(items[i],i,list);
    root.append(list);const more=omitted(full,items,['professional role','professional roles']);if(more)root.append(more);
}
function renderEducation(root,cfg,data,mode){
    const full=array(data.education),shown=selectedList(cfg,full),items=mode==='timeline'?educationChronology(shown):shown;
    const list=node('div','sd-stack '+(mode==='cards'?'sd-grid':mode==='timeline'?'sd-timeline':''));
    const renderRow=(item,target,grouped=false)=>{const row=node('article','sd-entry');line(row,item.degree,grouped?'':item.school,item.year,mode==='timeline'||grouped?null:'education',mode==='timeline'||mode==='cards'||grouped);tags(row,skillItems(item.tags),true);target.append(row);};
    if(mode==='institution'){
        for(const group of groupRecords(items,'school')){
            const target=groupTarget(list,group.label,group.entries.length,'education','qualifications');
            for(const {item} of group.entries)renderRow(item,target,true);
        }
    }else for(const item of items)renderRow(item,list);
    root.append(list);const more=omitted(full,shown,['qualification','qualifications']);if(more)root.append(more);
}
function metricGraphic(metric){
    const graphic=node('span','sd-stat-graphic');graphic.setAttribute('aria-hidden','true');
    if(metric.kind==='percent'){
        // Real percentage on a 100-unit SVG ring; the numeric text is separate.
        const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 36 36');svg.classList.add('sd-metric-ring');
        for(const cls of ['sd-ring-track','sd-ring-fill']){
            const c=document.createElementNS(ns,'circle');c.setAttribute('cx','18');c.setAttribute('cy','18');c.setAttribute('r','14');c.setAttribute('pathLength','100');c.setAttribute('class',cls);
            if(cls==='sd-ring-fill')c.setAttribute('stroke-dasharray',metric.value+' '+(100-metric.value));svg.append(c);
        }
        graphic.append(svg);
    }else if(editorialDotGeometry(metric.value))countDots(graphic,metric.value);
    else graphic.append(symbol('impact'));
    return graphic;
}
function renderHighlights(root,cfg,data,mode){
    const full=array(data.highlights),items=selectedList(cfg,full),list=node('div','sd-stack '+(mode!=='list'?'sd-grid':''));
    for(const item of items){
        const row=node('article','sd-entry sd-impact-entry'),metric=parseMetricLabel(item.label),copy=node('div','sd-impact-copy');
        const brief=array(cfg.infographicMetricBriefs).find(x=>x.label===item.label)?.text||item.visualText;
        if(metric){
            const stat=node('div','sd-stat-tile');
            stat.dataset.statLength=metric.primary.display.length>5?'wide':metric.primary.display.length>3?'medium':'short';
            stat.append(node('strong','sd-metric-value',metric.primary.display));
            if(mode!=='list')stat.append(metricGraphic(metric.primary));
            appendText(copy,'h3','sd-title',metric.primary.unit);
            for(const s of metric.secondary)appendText(copy,'span','sd-small',s.display+' '+s.unit);
            row.classList.add('sd-has-metric');row.append(stat,copy);
        }else{
            row.append(symbol(sectionVisualKind(item.label,'impact'),'sd-impact-symbol'),copy);
            iconTitle(copy,item.label,null);
        }
        detail(copy,txt(brief)?brief:item.text);
        // A non-quantified achievement is meaningless with its explanation
        // stripped away. Protect at least its first original sentence.
        if(!metric){const description=copy.querySelector('[data-sd-detail="description"]');if(description)description.dataset.sdEssential='true';}
        list.append(row);
    }
    root.append(list);const more=omitted(full,items,['highlight','highlights']);if(more)root.append(more);
}
function renderSkills(root,cfg,data,mode){
    const full=array(data.skills),items=selectedList(cfg,full),lists=items.map(x=>skillItems(x.items)),max=Math.max(1,...lists.map(l=>l.length));
    const list=node('div','sd-stack '+(mode==='cards'?'sd-grid':''));
    if(mode==='distribution')appendText(root,'div','sd-chart-caption','Listed competencies by category');
    items.forEach((item,i)=>{
        const row=node('article','sd-entry'),skills=lists[i];const head=line(row,item.category,'','',sectionVisualKind(item.category));
        if(mode==='distribution'||mode==='cards')head.append(countBadge(skills.length,skills.length+' listed competencies'));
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
        if(m){
            const head=node('div','sd-initiative-metric'),value=node('span','sd-initiative-stat',m.metric.display),copy=node('div','sd-metric-copy');
            iconTitle(copy,m.name,sectionVisualKind(m.name,'initiative'));appendText(copy,'span','sd-small',m.metric.unit);
            head.append(value,copy);row.append(head);appendText(row,'p','sd-meta',item.organization);
        }else line(row,item.role,item.organization,'',sectionVisualKind(item.role,'initiative'));
        detail(row,item.description,cfg.mode==='compact'||cfg.mode==='visual');list.append(row);
    }
    root.append(list);const more=omitted(full,items,['initiative','initiatives']);if(more)root.append(more);
}
function renderLanguages(root,cfg,data,mode){
    const full=array(data.languages),items=selectedList(cfg,full),list=node('div',mode==='badges'?'sd-language-badges':'sd-stack');
    for(const item of items){
        const row=node('div','sd-language-row'),level=languageLevel(item.code);
        appendText(row,'strong','sd-title',item.name);
        if(level)row.dataset.knownLevel='true';
        if(mode==='bars'&&level){
            const scale=node('span','sd-cefr '+(level.native?'sd-native':''));scale.setAttribute('aria-hidden','true');
            for(let i=0;i<6;i++)scale.append(node('i',i<level.level?'filled':''));
            row.append(scale);
        }
        appendText(row,'span','sd-level'+(mode==='badges'||mode==='bars'?' sd-level-chip':''),item.code);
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
    decorateSectionHeading(cfg.id,section);
    if(cfg.id==='about'){
        if(mode==='bullets'){const list=node('ul','sd-summary-list');summarySentences(data.description).forEach(s=>list.append(node('li','',s)));root.append(list);}
        else if(mode==='callout'){
            const block=node('div','sd-callout sd-summary-callout');block.append(symbol('profile'));appendText(block,'p','sd-summary',data.description);root.append(block);
        }else appendText(root,'p','sd-summary',data.description);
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
        reset();section.style.setProperty('--sd-fit','.84');optional.forEach(n=>{
            if(n.dataset.sdEssential==='true'){n.textContent=summarySentences(originals.get(n))[0]||originals.get(n);n.hidden=false;}
            else n.hidden=true;
        });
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
        for(const n of [...descriptions].reverse().filter(n=>!n.hidden&&n.dataset.sdEssential!=='true')){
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
