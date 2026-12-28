/* Canonical, sequential ATS content. The visual fitting configuration never
   limits this view: every stored professional entry is represented as text.
   The ATS-specific experience option is deliberately independent. */
// Strip invisible PDF/parser artifacts without altering the stored draft.
export const cleanATSText=value=>String(value??'').normalize('NFC')
    .replace(/[\uFB00-\uFB06]/g,c=>c.normalize('NFKC'))
    .replace(/\r\n?/g,'\n').replace(/\t/g,' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g,'')
    .replace(/[\u00A0\u202F]/g,' ').replace(/[\u2010-\u2015\u2212]/g,'-').trim();
const text=value=>{
    if(value===null||value===undefined)return '';
    if(Array.isArray(value))return value.map(text).filter(Boolean).join('; ');
    if(typeof value==='object')return Object.entries(value).map(([key,v])=>text(v)?key+': '+text(v):'').filter(Boolean).join('; ');
    return cleanATSText(value);
};
const join=(values,separator=' | ')=>values.map(text).filter(Boolean).join(separator);
const unique=values=>[...new Set(values.map(text).filter(Boolean))];
const fieldLabel=key=>key.replace(/[_-]/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
const extras=(value,known)=>Object.entries(value||{}).filter(([key,v])=>!known.includes(key)&&!['photo','photo_fallback','icon','image'].includes(key)&&text(v)).map(([key,v])=>fieldLabel(key)+': '+text(v));
const rows=value=>Array.isArray(value)?value:[];
const canonicalUrl=value=>{
    const v=text(value);if(!v)return '';
    const candidate=v.match(/^\[[^\]]+\]\((https?:\/\/[^\s)]+)\)$/i)?.[1]||v;
    if(/^[a-z][a-z0-9+.-]*:/i.test(candidate)&&!/^https?:\/\//i.test(candidate))return v;
    try{
        const u=new URL(/^https?:\/\//i.test(candidate)?candidate:'https://'+candidate);
        return ['http:','https:'].includes(u.protocol)&&u.hostname.includes('.')&&!u.username&&!u.password?u.href:v;
    }catch{return v;}
};
const normalizeDates=value=>text(value).replace(/\s*-\s*(?=(?:[A-Za-z]{3,9}\.?\s+\d{4}|Present\b|Current\b|Actualidad\b|Presente\b|Actual\b|Now\b|\d{1,2}[/.]\d{4}\b|\d{4}\b))/gi,' - ');
const singleLine=value=>text(value).replace(/\s+/gu,' ').trim();
// Workday-style parsers can split a role on a spaced dash and mistake the
// specialization for the employer. Keep title, employer, dates and context
// distinct. Month/year is deterministic and never invents an unknown month.
export function atsJobKey(item){return JSON.stringify([String(item?.role||''),String(item?.company||''),String(item?.dates||'')]);}
// Source identifiers are editable. Move a curated ATS override together with
// the exact source edit, without writing new metadata into the visual CV.
export function editATSJobIdentity(layout,item,field,value,roles=[]){
    if(!['role','company','dates'].includes(field))return false;
    const before=atsJobKey(item),after=atsJobKey({...item,[field]:value});
    const overrides=Array.isArray(layout?.atsJobFields)?layout.atsJobFields:[];
    if(before!==after){
        // Never overwrite another job's customization or ambiguously attach it.
        const hasOld=overrides.some(x=>x?.key===before),hasNew=overrides.some(x=>x?.key===after);
        if((hasOld||hasNew)&&roles.some(role=>role!==item&&atsJobKey(role)===after))return false;
        if(hasOld&&hasNew)return false;
        if(hasOld){
            // Preserve a previous key if another identical source entry still
            // uses it; in all other cases migrate rather than duplicate.
            const shared=roles.some(role=>role!==item&&atsJobKey(role)===before);
            layout.atsJobFields=overrides.flatMap(x=>x?.key===before
                ?(shared?[x,{...x,key:after}]:[{...x,key:after}]):[x]);
        }
    }
    item[field]=value;
    return true;
}
export function setATSJobOverride(layout,item,field,value){
    if(!['title','employer','location','context'].includes(field))return false;
    const key=atsJobKey(item),list=Array.isArray(layout.atsJobFields)?layout.atsJobFields:[];
    const previous=list.find(x=>x?.key===key)||{key};
    layout.atsJobFields=[...list.filter(x=>x?.key!==key),{...previous,[field]:String(value??'').trim()}];
    return true;
}

const monthNames=[['jan','ene'],['feb'],['mar'],['apr','abr'],['may'],['jun'],['jul'],['aug','ago'],['sep','set'],['oct'],['nov'],['dec','dic']];
function monthYear(value){
    const v=text(value).trim();if(/^(present|current|now|presente|actualidad|actual)$/i.test(v))return 'Present';
    let m=v.match(/^([A-Za-z]+)\.?\s+(\d{4})$/);
    if(m){const i=monthNames.findIndex(names=>names.includes(m[1].slice(0,3).toLowerCase()));if(i>=0)return String(i+1).padStart(2,'0')+'/'+m[2];}
    m=v.match(/^(\d{1,2})[/.](\d{4})$/);if(m&&+m[1]>=1&&+m[1]<=12)return m[1].padStart(2,'0')+'/'+m[2];
    m=v.match(/^(\d{4})-(\d{2})$/);if(m&&+m[2]>=1&&+m[2]<=12)return m[2]+'/'+m[1];
    return v;
}
export function normalizeATSJobDates(value){
    const v=normalizeDates(singleLine(value)),range=v.split(/\s+-\s+/);
    return range.length===2?range.map(monthYear).join(' - '):monthYear(v);
}
export function atsJobFields(item,overrides=[]){
    const custom=(Array.isArray(overrides)?overrides:[]).find(x=>x?.key===atsJobKey(item))||{};
    const role=text(item?.role),split=value=>text(value).split(/\s+(?:-|\||·)\s+|\n+/).map(singleLine).filter(Boolean);
    const parts=split(role),curated=split(custom.title);
    const title=curated[0]||parts[0]||singleLine(role);
    // Apply parser-safe separation to curated titles too. Otherwise a legacy
    // override containing 'Title - Specialization' can reintroduce the bug.
    const contextParts=typeof custom.context==='string'?[singleLine(custom.context)].filter(Boolean):parts.slice(1);
    for(const qualifier of curated.slice(1))if(!contextParts.some(v=>v.toLowerCase()===qualifier.toLowerCase()))contextParts.push(qualifier);
    const context=contextParts.join(' / ');
    return {title,employer:singleLine(custom.employer)||singleLine(item?.company),location:singleLine(custom.location)||singleLine(item?.location),
        dates:normalizeATSJobDates(item?.dates),context};
}
const skillValues=value=>Array.isArray(value)?value.flatMap(skillValues):text(value).split(/[,;]\s*/).map(v=>v.trim()).filter(Boolean);
const skillKey=value=>text(value).toLocaleLowerCase('en').replace(/\s+/g,' ');
// Language flags are presentation metadata, not language proficiency. Strip
// regional indicator flags, flag glyphs and subdivision tag sequences from
// names/levels as well as avoiding visual metadata fields entirely.
const languageText=value=>text(value)
    .replace(/[\p{Regional_Indicator}\u{1F3F3}\u{1F3F4}\uFE0E\uFE0F\u{E0020}-\u{E007F}]/gu,'')
    .replace(/\s+/g,' ').trim();
export const isLanguageDecoration=key=>/flag|emoji|icon|image|badge|color|photo/i.test(key);
const languageExtras=(obj,known)=>Object.entries(obj||{}).filter(([key,v])=>!known.includes(key)&&!isLanguageDecoration(key)&&languageText(v)).map(([key,v])=>fieldLabel(key)+': '+languageText(v));

export const atsOrder=['profile','header','about','executive-highlights','experience','methods-tools','education','iniciatives','languages'];
export const atsExcludedSections=new Set(['references']);
export const atsScopeMode=value=>value==='complete'?'complete':'essential';
export const atsRecentRoleLimit=3;
const includesSection=(id,options)=>!atsExcludedSections.has(id)&&(id!=='iniciatives'||options.scope!=='essential'||options.showInitiatives===true);
export function atsContentIds(data={},options={}){const order=options.editorial?['profile','header','about','experience','iniciatives','methods-tools','education','languages','executive-highlights']:options.application?['profile','header','about','experience','education','methods-tools','languages','executive-highlights','iniciatives']:atsOrder;return [...new Set([...order,...Object.keys(data)])].filter(id=>Object.hasOwn(data,id)&&includesSection(id,options));}
export const atsNames={profile:'Professional Profile',header:'Contact Information',about:'Professional Summary',experience:'Professional Experience',education:'Education and Training','methods-tools':'Skills','executive-highlights':'Key Achievements',iniciatives:'Initiatives and Awards',languages:'Languages'};

// The brief option uses a verbatim extract, never invented responsibilities.
export const atsExperienceModes=['brief','full','none'];
export const experienceDetailMode=value=>atsExperienceModes.includes(value)?value:'brief';
// The editor preview and native export use the exact same configured records.
export function atsOptionsFromLayout(layout={}){
    const editorial=layout.atsPresentation==='editorial';
    // Existing drafts may have the old default Essential/Brief persisted.
    // The automatic application mode is now the default, without a DB migration.
    const application=editorial||layout.atsApplicationMode!==false;
    return {...(editorial?{editorial:true}:{}),application,scope:application?'complete':atsScopeMode(layout.atsScope),experienceDetail:application?'full':experienceDetailMode(layout.atsExperienceDetail),
        showInitiatives:layout.atsShowInitiatives===true,headline:typeof layout.atsHeadline==='string'?layout.atsHeadline:'',
        jobs:Array.isArray(layout.atsJobFields)?layout.atsJobFields:[]};
}
export function suggestATSDescription(value){
    const original=text(value).replace(/\s+/g,' ');if(!original)return '';
    const sentences=typeof Intl.Segmenter==='function'
        ?[...new Intl.Segmenter('en',{granularity:'sentence'}).segment(original)].map(s=>s.segment.trim()).filter(Boolean)
        :original.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ü])/);
    let first=sentences[0]||original;
    // Prefer a complete sentence; if it is very long, a self-contained
    // opening clause delimited by a semicolon is a safe extract.
    if(first.length>230){const clause=first.split(';')[0].trim();if(clause.length>=50&&clause.length<=230)first=clause+'.';}
    const evidence=sentences.slice(1).find(s=>/\b\d+(?:[.,]\d+)?%?\s*\+?\s*(?:engineers|people|users|clients|teams|programs|projects|hours|months|days|years|%|clientes|personas|equipos|proyectos)\b/i.test(s));
    if(evidence&&first.length+evidence.length+1<=230)return first+' '+evidence;
    return first;
}
export function atsRoleDescription(item,mode='brief'){
    if(item?.atsOmitDescription===true||experienceDetailMode(mode)==='none')return '';
    if(experienceDetailMode(mode)==='full')return text(item?.description);
    return text(item?.atsDescription)||suggestATSDescription(item?.description);
}

const professionalTitles=(data={})=>{
    const profile=data.profile||{},header=data.header||{};
    return unique([...rows(profile.roles),profile.headline,header.headline,...rows(header.roles)]);
};
export function suggestATSHeadline(data={}){return professionalTitles(data)[0]||'';}

const applicationNames={experience:'Work Experience',education:'Education',certifications:'Certifications and Training',about:'Professional Summary',...Object.fromEntries(Object.entries(atsNames).filter(([id])=>!['experience','education','about'].includes(id)))};
const fullMonthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];
export function applicationDates(value){return normalizeATSJobDates(value).replace(/\b(0[1-9]|1[0-2])\/(\d{4})\b/g,(_,m,y)=>fullMonthNames[Number(m)-1]+' '+y);}
// Treat explicitly named non-degree credentials as training, not university degrees.
const isCredential=item=>{
    if(!item||typeof item!=='object')return false;
    const credential=/\b(?:nanodegree|certificate|certification|certificado|certificación|microcredential|microcredencial)\b/i;
    if(credential.test(text(item.degree))||credential.test(text(item.type)))return true;
    return !/\b(?:degree|bachelor|master|doctorate|phd|grado|máster|licenciatura)\b/i.test(text(item.degree))&&credential.test(text(item.tags));
};
export function buildATS(data={},options={}){
    const application=options.application===true;
    const detailMode=experienceDetailMode(options.experienceDetail),essential=options.scope==='essential';
    const records=[];
    const add=(kind,value,parts)=>{const t=text(value);if(t)records.push({kind,text:t,...(parts?.length?{parts}: {})});};
    // Keep literal reading order and separators, while exposing semantic runs
    // to the document renderer for typographic hierarchy.
    const styled=(kind,values,separator=' | ')=>{
        const parts=[];
        for(const [value,style] of values){
            const t=text(value);if(!t)continue;
            if(parts.length)parts.push({text:separator,style:'separator'});
            parts.push({text:t,style});
        }
        add(kind,parts.map(p=>p.text).join(''),parts);
    };
    const itemRecord=work=>{
        const start=records.length;work();
        if(records.length>start)records[start].entryStart=true;
    };
    const sectionExtras=(value,known)=>extras(value,known).forEach(v=>add('section-detail',v));
    const section=(id,work)=>{
        if(!includesSection(id,options))return;
        const start=records.length;work();
        if(records.length>start)records.splice(start,0,{kind:'section',text:(application?applicationNames:atsNames)[id],sectionId:id});
    };
    const profile=data.profile||{},header=data.header||{};
    // The alternate header is a legacy presentation of the same identity.
    // Prefer profile contact values and fall back to the header when missing.
    // Do not display two copies of the same name/contact.
    add('name',text(profile.name)||text(header.name));
    const titles=professionalTitles(data),headline=text(options.headline)||titles[0]||'';
    add('headline',headline);
    // Keep alternative professional keywords without repeating multiple
    // titles in the header. They belong with the skills, not the identity.
    const contactKeys=['email','phone','location'];
    if(options.editorial){
        add('contact',contactKeys.map(key=>singleLine(profile[key])||singleLine(header[key])).filter(Boolean).join(' | '));
    }else if(application){
        for(const key of contactKeys)add('contact',singleLine(profile[key])||singleLine(header[key]));
    }else styled('contact',contactKeys.map(k=>[singleLine(profile[k])||singleLine(header[k]),'detail']),', ');
    // Keep web addresses complete, independently selectable and clickable.
    for(const key of ['linkedin','github','website']){
        const url=canonicalUrl(singleLine(profile[key])||singleLine(header[key]));
        if(url)styled('contact-link',[[url,/^https?:\/\//i.test(url)?'link':'detail']]);
    }
    const profileExtras=unique([...extras(profile,['name','roles','headline','email','phone','location','linkedin','github','website']),...extras(header,['name','roles','headline','email','phone','location','linkedin','github','website'])]);
    for(const entry of profileExtras)add('paragraph',entry);
    const addHighlights=()=>{
        rows(data['executive-highlights']?.highlights).forEach(item=>{
            if(typeof item!=='object'||!item){add('paragraph',item);return;}
            styled('paragraph',[[item.label,'label'],[essential?suggestATSDescription(item.text):item.text,'detail']],': ');
            extras(item,['label','text','visualText']).forEach(v=>add('paragraph',v));
        });
        extras(data['executive-highlights'],['highlights']).forEach(v=>add('paragraph',v));
    };
    section('about',()=>{
        add('paragraph',essential?suggestATSDescription(data.about?.description):data.about?.description);
        extras(data.about,['description']).forEach(v=>add('paragraph',v));
        if(essential)addHighlights();
    });
    if(!essential&&!application)section('executive-highlights',addHighlights);
    const roleSkills=titles.filter(title=>skillKey(title)!==skillKey(headline));
    section('experience',()=>{
        rows(data.experience?.experience).forEach((item,index)=>itemRecord(()=>{
            if(typeof item!=='object'||!item){add('paragraph',item);return;}
            // The profile is maintained in newest-first order. Keep all jobs,
            // but give descriptions to the three newest and any expressly
            // customized older ATS paragraph. Never rewrite the source.
            const detailed=!essential||index<atsRecentRoleLimit||!!text(item.atsDescription);
            const description=detailed?atsRoleDescription(item,detailMode):'';
            const compact=essential&&!description;
            const start=records.length,job=atsJobFields(item,options.jobs);
            styled('entry',[[job.title,'title']]);
            if(compact&&records.length>start)records[start].compactEntry=true;
            // Do not concatenate job metadata on the heading or description line.
            // Each appears exactly once, in normal left-to-right reading order.
            add('job-company',job.employer);
            add('job-location',job.location);
            add('job-date',application?applicationDates(item.dates):job.dates);
            const context=job.context?'Focus: '+job.context.replace(/[.!?]$/,'')+'.':'';
            add('paragraph',[context,description].filter(Boolean).join(' '));
            if(!essential||index<atsRecentRoleLimit||text(item.atsDescription))roleSkills.push(...skillValues(item.tags));
            if(application&&text(item.tags))add('keywords','Tools and competencies: '+skillValues(item.tags).join('; '));
            if(detailed)extras(item,['role','company','dates','location','description','tags','atsDescription','atsOmitDescription']).forEach(v=>add('paragraph',v));
        }));
        sectionExtras(data.experience,['experience']);
    });
    section('methods-tools',()=>{
        const seen=new Set();
        rows(data['methods-tools']?.skills).forEach(item=>{
            if(typeof item!=='object'||!item){add('paragraph',item);return;}
            const localSeen=new Set();
            const items=skillValues(item.items).filter(v=>{const key=skillKey(v);seen.add(key);if(localSeen.has(key))return false;localSeen.add(key);return true;});
            if(options.editorial){add('skill-category',item.category?text(item.category)+':':'');add('paragraph',items.join('; '));}
            else styled('paragraph',[[item.category,'label'],[items.join('; '),'detail']],': ');
            extras(item,['category','items']).forEach(v=>add('paragraph',v));
        });
        const skillBase=v=>skillKey(v).replace(/\s*\([^)]*\)\s*$/,'').trim();
        const bases=new Set([...seen].map(skillBase));
        const additional=roleSkills.filter(v=>{const key=skillKey(v),base=skillBase(v);if(seen.has(key)||(essential&&bases.has(base)))return false;seen.add(key);bases.add(base);return true;});
        if(additional.length){if(options.editorial){add('skill-category','Role-related competencies:');add('paragraph',additional.join('; '));}else styled('paragraph',[['Role-related competencies','label'],[additional.join('; '),'detail']],': ');}
        extras(data['methods-tools'],['skills']).forEach(v=>add('paragraph',v));
    });
    const educationRecord=item=>itemRecord(()=>{
            if(typeof item!=='object'||!item){add('paragraph',item);return;}
            const start=records.length;
            // Workday also maps education into separate fields. Do not mix a
            // course title, school and completion year on one line.
            styled('entry',[[singleLine(item.degree),'title']]);
            add('education-school',singleLine(item.school));
            add('education-date',application?applicationDates(item.year):singleLine(item.year));
            if(essential&&records.length>start)records[start].compactEntry=true;
            if(!essential){
                add('paragraph',item.description);
                if(text(item.tags))add('keywords','Topics: '+text(item.tags));
                extras(item,['degree','school','year','description','tags']).forEach(v=>add('paragraph',v));
            }
        });
    section('education',()=>{
        rows(data.education?.education).filter(item=>!application||!isCredential(item)).forEach(educationRecord);
        sectionExtras(data.education,['education']);
    });
    if(application)section('certifications',()=>rows(data.education?.education).filter(isCredential).forEach(educationRecord));
    if(application&&!essential)section('executive-highlights',addHighlights);
    section('iniciatives',()=>{
        rows(data.iniciatives?.initiatives).forEach(item=>itemRecord(()=>{
            if(typeof item!=='object'||!item){add('paragraph',item);return;}
            styled('entry',[[item.role,'title'],[item.organization,'organization']]);
            extras(item,['role','organization']).forEach(v=>add('paragraph',v));
        }));
        sectionExtras(data.iniciatives,['initiatives']);
    });
    section('languages',()=>{
        const languages=rows(data.languages?.languages).map(item=>typeof item==='object'&&item
            ?join([languageText(item.name),languageText(item.code)||languageText(item.level)||languageText(item.pct===undefined?'':item.pct+'%'),...languageExtras(item,['name','code','level','pct'])],' - ')
            :languageText(item));
        if(application)languages.filter(Boolean).forEach(value=>add('paragraph',value));
        else add('paragraph',languages.filter(Boolean).join('; '));
        languageExtras(data.languages,['languages']).forEach(v=>add('paragraph',v));
    });
    // Future section keys are never silently dropped from the export.
    for(const [id,value] of Object.entries(data))if(!atsOrder.includes(id)&&!atsExcludedSections.has(id)){
        const content=text(value);if(content){add('section',fieldLabel(id));add('paragraph',content);}
    }
    if(application){
        const order=['about','experience','education','certifications','methods-tools','languages','executive-highlights','iniciatives'];
        const first=records.findIndex(r=>r.kind==='section');
        if(first>=0){
            const groups=[];for(const r of records.slice(first)){
                if(r.kind==='section')groups.push({id:r.sectionId,records:[r]});else groups.at(-1).records.push(r);
            }
            const rank=id=>order.includes(id)?order.indexOf(id):order.length;
            groups.sort((a,b)=>rank(a.id)-rank(b.id));
            const ordered=[...records.slice(0,first),...groups.flatMap(g=>g.records)];
            if(options.editorial){
                const regions=atsEditorialRegions(ordered);
                return [...regions.header,...regions.left,...regions.right];
            }
            return ordered;
        }
    }
    return records;
}
export function atsText(data,options){return buildATS(data,options).map(row=>row.text).join('\n');}

// The two-column design still emits one contiguous reading sequence: header,
// entire left column, entire right column. Do not interleave rows across columns.
export function atsEditorialRegions(records=[]){
    const header=[],groups=[];let current=null;
    for(const record of records){
        if(record.kind==='section'){current={id:record.sectionId,records:[record]};groups.push(current);}
        else if(current)current.records.push(record);else header.push(record);
    }
    const rightOrder=['methods-tools','education','certifications','languages','executive-highlights'];
    const left=groups.filter(group=>!rightOrder.includes(group.id)).flatMap(group=>group.records);
    const right=groups.filter(group=>rightOrder.includes(group.id)).sort((a,b)=>rightOrder.indexOf(a.id)-rightOrder.indexOf(b.id)).flatMap(group=>group.records);
    return {header,left,right};
}
export function atsPresentationFormat(layout={}){return layout.atsMode===true?(layout.atsPresentation==='editorial'?'ats-editorial':'ats'):'visual';}
