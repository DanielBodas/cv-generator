/* Optional visual layer: it derives graphics from explicit data, not inferred ratings.
   All charts have text labels; ATS and other designs remain untouched. */
import {normalizeATSJobDates} from './ats-model.js';
const NS='http://www.w3.org/2000/svg';
export const infographicEnabled=layout=>layout?.visualStyle==='infographic'&&layout?.atsMode!==true;
export function parseMetricLabel(label){
    const parts=String(label||'').trim().split(/\s*[·•]\s*/);
    const parse=part=>{
        const m=part.match(/^(~|≈)?\s*(\d+(?:[.,]\d+)?)\s*(%|\+)?\s+(.+)$/);
        if(!m)return null;
        const value=Number(m[2].replace(',','.')),percent=m[3]==='%';
        if(!Number.isFinite(value)||value<0||percent&&value>100)return null;
        return {value,kind:percent?'percent':'count',approximate:!!m[1],lowerBound:m[3]==='+',unit:m[4].trim(),display:(m[1]?'≈':'')+m[2]+(m[3]||'')};
    };
    const primary=parse(parts[0]);
    if(!primary)return null;
    const secondary=parts.slice(1).map(parse);
    if(secondary.some(x=>!x))return null;
    return {primary,secondary};
}
// A metric suffix is optional and remains plain text in classic and ATS layouts.
export function parseInitiativeMetric(title){
    const value=String(title||'').trim();
    const parts=value.split(/\s*[·•]\s*/);
    if(parts.length<2)return null;
    const metric=parseMetricLabel(parts.at(-1));
    if(!metric||metric.primary.kind!=='count'||metric.secondary.length)return null;
    const name=parts.slice(0,-1).join(' · ');
    return name?{name,metric:metric.primary}:null;
}
export function comparableBubbleSize(value,max){return max>0&&value>=0?Math.sqrt(value/max):0;}
export function dotMatrixGeometry(n){
    if(!Number.isInteger(n)||n<1||n>60)return null;
    return {columns:Math.min(n,n>12?8:4),size:n>48?4:n>12?5:n>4?10:n>2?12:21,gap:n>12?2:n>2?3:5};
}

const spanishMonths=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
function dateMonth(value,now){
    const raw=String(value||'').trim();
    const v=normalizeATSJobDates(raw);
    if(v==='Present')return {month:now.getUTCFullYear()*12+now.getUTCMonth(),year:now.getUTCFullYear(),current:true};
    const numeric=v.match(/^(\d{2})\/(\d{4})$/);
    if(numeric&&Number(numeric[1])>=1&&Number(numeric[1])<=12)return {month:Number(numeric[2])*12+Number(numeric[1])-1,year:Number(numeric[2])};
    const named=raw.toLowerCase().match(/^([a-z]+)\.?\s+(\d{4})$/);
    if(named){
        const i=spanishMonths.findIndex(m=>named[1]===m||named[1]===m.slice(0,3));
        if(i>=0)return {month:Number(named[2])*12+i,year:Number(named[2])};
    }
    return null; // year-only/unknown dates aren't precise enough for month-length graphics
}
export function careerTimeline(items,now=new Date()){
    const ranges=items.map((item,index)=>{
        const parts=String(item.dates||'').split(/\s+[–—-]\s+|[–—]/);if(parts.length!==2)return null;
        const start=dateMonth(parts[0],now),end=dateMonth(parts[1],now);
        if(!start||!end||start.current||end.month<start.month)return null;
        return {index,role:String(item.role||''),dates:String(item.dates||''),start:start.month,end:end.month,startYear:start.year,endYear:end.year,current:end.current===true,sameMonth:start.month===end.month};
    }).filter(Boolean);
    if(!ranges.length)return null;
    ranges.sort((a,b)=>a.start-b.start||a.end-b.end);const start=ranges[0].start,end=Math.max(...ranges.map(r=>r.end)),span=Math.max(1,end-start);
    const lanes=[];for(const r of ranges){let lane=lanes.findIndex(last=>last<=r.start);if(lane<0)lane=lanes.length;lanes[lane]=r.sameMonth?r.end+0.01:r.end;r.lane=lane;r.left=(r.start-start)/span;r.width=(r.end-r.start)/span;}
    return {startYear:ranges[0].startYear,endLabel:ranges.some(r=>r.current)?'Present':String(Math.floor(end/12)),lanes:lanes.length,ranges,omitted:items.length-ranges.length};
}
// A same-month role is a point, not an invented one-month duration.
export function positionCareerRange(element,range){
    const left=range.left*100+'%';
    element.style.left=range.sameMonth?'min('+left+', calc(100% - 4px))':left;
    element.style.width=range.sameMonth?'4px':range.width*100+'%';
    if(range.sameMonth)element.style.borderRadius='50%';
}
export const careerChartCoverage=(time,label)=>time.omitted?label+' · '+time.ranges.length+'/'+(time.ranges.length+time.omitted)+' roles charted':label;
export function cefrLevel(code){return ['A1','A2','B1','B2','C1','C2'].indexOf(String(code).toUpperCase())+1;}
function el(tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;}
const paths={building:'M4 21V4h12v17M16 9h4v12M2 21h20M8 8h1m3 0h1M8 12h1m3 0h1M8 16h1m3 0h1',calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18',award:'M12 2a7 7 0 1 0 0 14 7 7 0 0 0 0-14M8 15l-2 7 6-3 6 3-2-7',book:'M3 5h7a3 3 0 0 1 3 3v12a3 3 0 0 0-3-3H3zM21 5h-5a3 3 0 0 0-3 3v12a3 3 0 0 1 3-3h5z',globe:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M2 12h20M12 2c-7 6-7 14 0 20m0-20c7 6 7 14 0 20',clock:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 6v6l4 2',competencies:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',impact:'M12 2v3m0 14v3M2 12h3m14 0h3M12 12l5-5M12 12v-4',briefcase:'M3 7h18v13H3zM8 7V4h8v3M3 12h18M10 12v2h4v-2',strategy:'M3 17l6-6 4 4 8-8M15 7h6v6',data:'M3 6c0-4 18-4 18 0v12c0 4-18 4-18 0zM3 6c0 4 18 4 18 0M3 12c0 4 18 4 18 0',cloud:'M7 18h11a4 4 0 0 0 .3-8A6 6 0 0 0 7 8a5 5 0 0 0 0 10z',people:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-4M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M17 3a4 4 0 0 1 0 8',ai:'M12 2l2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8z',code:'M8 6l-6 6 6 6m8-12 6 6-6 6M14 4l-4 16',education:'M2 9l10-5 10 5-10 5zM6 11v6l6 3 6-3v-6',language:'M2 4h20v13H9l-5 4v-4H2zM7 9h10M7 13h7',profile:'M3 5h18v14H3zM7 9h4M7 13h10M7 16h10',initiative:'M12 2l3 6 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1z'};
function icon(kind){const svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.classList.add('info-icon');const p=document.createElementNS(NS,'path');p.setAttribute('d',paths[kind]||paths.impact);svg.append(p);return svg;}
function kindFor(text){const s=String(text).toLowerCase();if(/communit|team|people|adoption|facilitat|enablement/.test(s))return 'people';if(/cloud|kubernetes|platform|delivery/.test(s))return 'cloud';if(/agents?|\bai\b|llm/.test(s))return 'ai';if(/data|analytics|intelligence/.test(s))return 'data';if(/web|api|code|product development/.test(s))return 'code';return 'strategy';}
// The section display catalog can reuse the same icon set without changing
// classic / automatic rendering. Meaning is always backed by adjacent text.
export function sectionVisualIcon(kind){return icon(kind);}
export function sectionVisualKind(text,fallback='competencies'){
    const s=String(text||'').toLowerCase();
    if(/communit|comunidad|team|equipo|people|adoption|facilitat|enablement|speaker|ponencia/.test(s))return 'people';
    if(/award|premio|certificat|certificad|recognition|reconocimiento/.test(s))return 'award';
    if(/cloud|kubernetes|platform|delivery|devops|nube/.test(s))return 'cloud';
    if(/agents?|\bai\b|\bia\b|llm|artificial intelligence/.test(s))return 'ai';
    if(/data|analytics|intelligence|datos|analítica/.test(s))return 'data';
    if(/web|api|code|programming|software|coding/.test(s))return 'code';
    if(/strategy|estrategia|product|agile|roadmap|management|gestión/.test(s))return 'strategy';
    if(/education|training|formación|learning|aprendizaje|university/.test(s))return 'education';
    return fallback;
}
function ring(metric){const wrap=el('span','metric-ring');wrap.setAttribute('aria-hidden','true');const svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox','0 0 56 56');svg.setAttribute('aria-hidden','true');for(const className of ['ring-track','ring-fill']){const c=document.createElementNS(NS,'circle');c.setAttribute('cx','28');c.setAttribute('cy','28');c.setAttribute('r','23');c.setAttribute('pathLength','100');c.setAttribute('class',className);if(className==='ring-fill')c.setAttribute('stroke-dasharray',`${metric.value} ${100-metric.value}`);svg.append(c);}wrap.append(svg);return wrap;}
function dots(metric,max){const wrap=el('span','metric-dots');wrap.setAttribute('aria-hidden','true');if(max!==undefined&&max>0){const bubble=el('i','metric-bubble');bubble.style.width=bubble.style.height=(46*comparableBubbleSize(metric.value,max))+'px';wrap.append(bubble);return wrap;}
    const matrix=dotMatrixGeometry(metric.value);
    if(matrix){
        const n=metric.value,{columns,size,gap}=matrix;
        wrap.style.gridTemplateColumns=`repeat(${columns}, ${size}px)`;
        wrap.style.gap=gap+'px';wrap.style.setProperty('--metric-dot-size',size+'px');
        for(let i=0;i<n;i++)wrap.append(el('i'));
    }else wrap.append(icon('impact'));return wrap;}
// A compact count matrix is read as units, not a percentage or an arbitrary rating.
export function editorialDotGeometry(n){
    if(!Number.isInteger(n)||n<1||n>60)return null;
    const columns=Math.min(n,n>50?12:n>15?10:5),size=n>15?2.8:n>5?4:6,gap=n>15?1.1:2;
    return {columns,size,gap};
}
function editorialGraph(metric,max){
    if(metric.kind==='percent'){
        const track=el('span','metric-mini-progress');track.setAttribute('aria-hidden','true');
        const fill=el('i');fill.style.width=metric.value+'%';track.append(fill);return track;
    }
    const graph=el('span','metric-mini-count');graph.setAttribute('aria-hidden','true');
    if(max!==undefined&&max>0){
        const bubble=el('i');bubble.className='metric-mini-bubble';
        bubble.style.width=bubble.style.height=(13*comparableBubbleSize(metric.value,max))+'px';graph.append(bubble);return graph;
    }
    const matrix=editorialDotGeometry(metric.value);
    if(!matrix){graph.append(icon('impact'));return graph;}
    graph.style.gridTemplateColumns='repeat('+matrix.columns+','+matrix.size+'px)';
    graph.style.gap=matrix.gap+'px';graph.style.setProperty('--mini-unit-size',matrix.size+'px');
    for(let i=0;i<metric.value;i++)graph.append(el('i'));
    return graph;
}
function decorateHighlights(section,data,cfg){
    const metrics=(data.highlights||[]).map(h=>parseMetricLabel(h.label));
    const cards=[...section.querySelectorAll('.highlight-card')];
    const editorial=section.closest('#cv-page,.cv-display-preview-paper')?.dataset.layout==='header'&&!!section.closest('.area-top');
    const units=new Map();
    metrics.forEach(m=>{if(m?.primary.kind==='count'){const key=m.primary.unit.toLowerCase();const values=units.get(key)||[];values.push(m.primary.value);units.set(key,values);}});
    cards.forEach((card,index)=>{
        const metric=metrics[index],label=card.querySelector('.card-label');if(!metric||!label)return;
        const p=metric.primary,values=units.get(p.unit.toLowerCase()),max=values?.length>1?Math.max(...values):undefined;
        const short=(Array.isArray(cfg.infographicMetricBriefs)?cfg.infographicMetricBriefs.find(x=>x.label===data.highlights[index]?.label)?.text:undefined)??data.highlights[index]?.visualText;
        const description=card.querySelector('.card-text');
        if(section.closest('#cv-page,.cv-display-preview-paper')?.dataset.layout==='header'&&typeof short==='string'&&short.trim()&&description)description.textContent=short.trim();
        const value=el('b','metric-value',p.display),unit=el('span','metric-unit',p.unit),
            secondary=metric.secondary.map(second=>el('span','metric-secondary',second.display+' '+second.unit));
        card.classList.add('info-metric-card');
        if(editorial){
            // Pair each number with its own small evidence graphic, beside the explanation.
            const stat=el('div','metric-stat'),detail=el('div','metric-detail'),title=el('div','metric-detail-title');
            stat.append(value,editorialGraph(p,max));title.append(unit,...secondary);detail.append(title);
            label.replaceWith(stat,detail);if(description)detail.append(description);
            card.classList.add('metric-editorial');
        }else{
            const head=el('div','metric-head'),copy=el('div','metric-copy');
            copy.append(value,unit,...secondary);
            head.append(copy,p.kind==='percent'?ring(p):dots(p,max));label.replaceWith(head);
        }
    });
}
const careerColors=['#176b83','#2d8591','#477c9d','#7794b0','#a2b3c5','#c1cbd6'];
function decorateCareer(section,data,cfg){
    const rows=[...section.querySelectorAll('.exp-item')];const items=(data.experience||[]).slice(0,rows.length);const timeline=careerTimeline(items);if(!timeline)return;
    const chart=el('div','info-career-timeline'),label=el('div','info-career-caption');label.append(el('b','',String(timeline.startYear)),el('span','',careerChartCoverage(timeline,'Career timeline · duration by role')),el('b','',timeline.endLabel));chart.append(label);const track=el('div','info-career-track');track.style.height=(timeline.lanes*9+2)+'px';
    for(const range of timeline.ranges){const color=careerColors[Math.min(range.index,careerColors.length-1)];const segment=el('span','info-career-segment');positionCareerRange(segment,range);segment.style.top=(range.lane*9+1)+'px';segment.style.backgroundColor=color;segment.title=range.role+' · '+range.dates;track.append(segment);rows[range.index]?.style.setProperty('--info-role-color',color);}
    track.setAttribute('role','img');track.setAttribute('aria-label',timeline.ranges.map(r=>r.role+' '+r.dates).join('; '));chart.append(track);const existing=section.querySelector('.experience-journey');if(existing)existing.replaceWith(chart);else section.querySelector('.experience-list')?.before(chart);
}
export function decorateSectionHeading(id,section){
    const heading=section.querySelector(':scope > h2'),headIcon={about:'profile','executive-highlights':'impact',experience:'briefcase','methods-tools':'competencies',iniciatives:'initiative',education:'education',languages:'language'}[id];if(heading&&headIcon){if(id==='methods-tools'&&section.closest('#cv-page,.cv-display-preview-paper')?.dataset.layout==='header')heading.textContent='Core Competencies';heading.prepend(icon(headIcon));}
}
export function decorateInfographic(id,section,data,cfg){
    decorateSectionHeading(id,section);
    if(id==='executive-highlights')decorateHighlights(section,data,cfg);
    if(id==='experience'){
        // For the editorial composition earlier history is deliberately condensed,
        // never clipped: all titles, employers and dates remain visible.
        if(section.closest('#cv-page,.cv-display-preview-paper')?.dataset.layout==='header'&&cfg.mode==='compact'){
            const entries=[...section.querySelectorAll('.exp-item')];
            const configured=Number(cfg.infographicDetailCount);
            const count=cfg.infographicDetailCount==null||!Number.isFinite(configured)?3:Math.max(0,Math.min(99,Math.round(configured)));
            section.classList.toggle('info-hide-role-tags',cfg.infographicShowRoleTags!==true);
            entries.forEach((row,index)=>{
                if(index>=count)row.classList.add('info-earlier');
                else row.classList.add('info-recent');
            });
        }
        if(cfg.infographicTimeline!==false)decorateCareer(section,data,cfg);
        else section.querySelector('.experience-journey')?.remove();
    }
    if(id==='methods-tools')section.querySelectorAll('.sidebar-skill-title').forEach(title=>title.prepend(icon(kindFor(title.textContent))));
    if(id==='iniciatives')section.querySelectorAll('.iniciatives-card').forEach(card=>{
        const title=card.querySelector('.iniciatives-role'),org=card.querySelector('.iniciatives-org');if(!title||!org)return;
        const parsed=parseInitiativeMetric(title.textContent);
        const visual=el('span','initiative-symbol');
        visual.setAttribute('aria-hidden','true');
        if(parsed){
            title.textContent=parsed.name;
            visual.classList.add('initiative-symbol-count');
            visual.append(el('b','info-initiative-count',parsed.metric.display));
            // The complete quantity remains real, readable text as well as a visual badge.
            const count=el('span','info-initiative-metric',parsed.metric.display+' '+parsed.metric.unit);
            if(org.textContent.trim())org.append(document.createTextNode(' · '));
            org.append(count);
        }else visual.append(icon(kindFor(title.textContent)));
        card.prepend(visual);
    });
    if(id==='languages')section.querySelectorAll('.lang-pill').forEach(pill=>{
        const badge=pill.querySelector('.lang-level-badge');if(!badge)return;
        const code=badge.textContent.trim(),level=cefrLevel(code);
        const scale=el('span','info-cefr');scale.setAttribute('aria-hidden','true');
        if(level){
            scale.title='CEFR '+code;
            for(let i=1;i<=6;i++)scale.append(el('i',i<=level?'filled':''));
        }else if(/^(native|nativo|nativa|mother tongue|lengua materna)$/i.test(code)){
            // Full visual bar denotes native proficiency, not a C2 certificate.
            scale.classList.add('info-cefr-native');
            scale.title='Native proficiency (not a CEFR certificate)';
            for(let i=1;i<=6;i++)scale.append(el('i','filled'));
        }else{
            scale.classList.add('info-cefr-na');
            scale.textContent='—';scale.title='Not rated on CEFR';
        }
        pill.classList.add('info-language-row');pill.append(scale);
    });
}
if(typeof window!=='undefined')window.CVInfographic={enabled:infographicEnabled,decorate:decorateInfographic};
