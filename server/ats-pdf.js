import {PDFDocument,StandardFonts,rgb,PDFString} from 'pdf-lib';
import {buildATS,atsOptionsFromLayout,atsEditorialRegions} from '../jss/ats-model.js';
import {visibleCVData} from '../jss/content-visibility.js';

// A4 and the existing ATS palette/margins. Visual CV export is unchanged.
const PAGE={width:595.28,height:841.89,left:27,right:27,top:24,bottom:23};
const palette={body:'#243143',name:'#142f4b',heading:'#193c5b',title:'#172e47',organization:'#355975',metadata:'#415b73',link:'#315877',band:'#eef3f7',rule:'#356181'};
const color=hex=>rgb(...hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255));
const lineText=value=>String(value??'').replace(/\s+/gu,' ').trim();
const fullLine=new Set(['name','headline','contact-link','entry','job-company','job-location','job-date','education-school','education-date']);
const styleFor=(record)=>{
    switch(record.kind){
        case 'name':return {size:2.22,bold:true,color:palette.name,center:true,leading:1.10};
        case 'headline':return {size:1.06,bold:true,color:palette.link,center:true,leading:1.20};
        case 'contact':case 'contact-link':return {size:.94,color:record.kind==='contact-link'?palette.link:palette.body,center:true,leading:1.18};
        case 'section':return {size:1.06,bold:true,color:palette.heading,leading:1.20};
        case 'entry':return {size:record.compactEntry?1.00:1.10,bold:true,color:palette.title,leading:1.17};
        case 'job-company':case 'education-school':return {size:.98,bold:true,color:palette.organization,leading:1.15};
        case 'job-location':case 'job-date':case 'education-date':return {size:.94,color:palette.metadata,leading:1.17};
        case 'skill-category':return {size:.99,bold:true,color:palette.organization,leading:1.2};
        default:return {size:1,color:palette.body,leading:1.23};
    }
};
function wrap(text,font,size,width,single){
    if(single)return [text];
    // Prefer entire words; never insert hyphens or split compound keywords.
    const lines=[];let row='';
    for(const word of text.split(' ')){
        const candidate=row?row+' '+word:word;
        if(row&&font.widthOfTextAtSize(candidate,size)>width){lines.push(row);row=word;}
        else row=candidate;
    }
    if(row)lines.push(row);
    return lines;
}
function arrange(records,fonts,base,density,application=false){
    const lines=[],bands=[],rules=[];
    const width=PAGE.width-PAGE.left-PAGE.right;
    const space=density==='compact'?{section:.70,entry:.43,paragraph:.10,band:.16,leading:.95}:{section:1.0,entry:.65,paragraph:.16,band:.24,leading:1};
    let y=PAGE.height-PAGE.top,previous=null,sectionSeen=false;
    for(const record of records){
        const text=lineText(record.kind==='section'?record.text.toUpperCase():record.text);
        if(!text)continue;
        const style=styleFor(record),font=style.bold?fonts.bold:fonts.regular,nominal=base*style.size;
        if(record.kind==='section'){
            y-=base*space.section;
            if(!application&&!sectionSeen&&previous){rules.push({x:PAGE.left,y:y+base*.35,width});y-=base*.2;}
            sectionSeen=true;
        }else if(record.entryStart&&previous&&previous.kind!=='section')y-=base*space.entry;
        else if(record.kind==='paragraph'&&previous?.kind==='paragraph')y-=base*space.paragraph;
        const isBand=!application&&record.kind==='section';
        const inset=isBand?base*.46:0;
        const available=width-inset*2;
        const rows=wrap(text,font,nominal,available,fullLine.has(record.kind));
        const bandTop=y;
        if(isBand)y-=base*space.band;
        for(const row of rows){
            // Single-line fields and long URLs must be physically on one line;
            // fit the font itself, not a graphics matrix or separated glyphs.
            const natural=font.widthOfTextAtSize(row,nominal);
            const size=natural>available?nominal*available/natural:nominal;
            const actual=font.widthOfTextAtSize(row,size);
            const x=style.center&&!application?(PAGE.width-actual)/2:PAGE.left+inset;
            const baseline=y-size*.88;
            const link=record.kind==='contact-link'&&record.parts?.[0]?.style==='link'&&/^https?:\/\//i.test(row)?row:null;
            lines.push({text:row,kind:record.kind,x,y:baseline,size,bold:!!style.bold,color:application&&record.kind!=='contact-link'?'#202020':style.color,width:actual,link});
            y-=nominal*style.leading*space.leading;
        }
        if(isBand){y-=base*space.band;bands.push({x:PAGE.left,y,width,height:bandTop-y});y-=base*.32;}
        previous=record;
    }
    return {lines,bands,rules,bottom:y,base,density};
}
function fit(records,fonts,application){
    const best=density=>{
        let lo=3,hi=12,result=arrange(records,fonts,lo,density,application);
        if(result.bottom<PAGE.bottom)return null;
        for(let i=0;i<18;i++){
            const size=(lo+hi)/2,layout=arrange(records,fonts,size,density,application);
            if(layout.bottom>=PAGE.bottom){lo=size;result=layout;}else hi=size;
        }
        return result;
    };
    const compact=best('compact'),balanced=best('balanced');
    if(!compact){const e=new Error('Selected ATS content exceeds one A4 page');e.code='A4_OVERFLOW';throw e;}
    return balanced&&balanced.base>=compact.base-.55?balanced:compact;
}
// A distinct ATS editorial design, not a reconstruction of another service's
// template. Native text emission follows complete columns rather than rows.
// Layout is fitted against BOTH column heights, and the ratio adapts to the
// actual content instead of leaving space unused or dropping older positions.
const EDITORIAL={left:24,right:24,top:25,bottom:23,gap:16};
function editorialRegion(records,fonts,base,{x,width,top,header=false,density}){
    const lines=[],rules=[];
    const spacing=density==='compact'?{section:.70,entry:.56,body:1.11,skill:.30}:{section:1.02,entry:.78,body:1.19,skill:.44};
    let y=top,previous=null;
    for(const record of records){
        const kind=record.kind,value=lineText(kind==='section'?record.text.toUpperCase():record.text);if(!value)continue;
        let style={size:1,leading:spacing.body,color:'#25323e',bold:false};
        if(kind==='name')style={size:2.28,leading:1.09,bold:true,color:'#193143'};
        else if(kind==='headline')style={size:1.15,leading:1.28,bold:true,color:'#28627a'};
        else if(kind==='contact'||kind==='contact-link')style={size:.87,leading:1.23,color:'#42515d'};
        else if(kind==='section')style={size:1.10,leading:1.16,bold:true,color:'#193143'};
        else if(kind==='entry')style={size:1.04,leading:1.17,bold:true,color:'#172f40'};
        else if(['job-company','education-school','skill-category'].includes(kind))style={size:.98,leading:1.14,bold:true,color:'#28627a'};
        else if(['job-date','job-location','education-date'].includes(kind))style={size:.88,leading:1.15,color:'#50616b'};
        else if(kind==='keywords')style={size:.92,leading:spacing.body,color:'#42515d'};
        if(kind==='section'&&previous)y-=base*spacing.section;
        else if(record.entryStart&&previous&&previous.kind!=='section')y-=base*spacing.entry;
        else if(kind==='skill-category'&&previous?.kind!=='section')y-=base*spacing.skill;
        const nominal=base*style.size,font=style.bold?fonts.bold:fonts.regular;
        const single=['name','contact-link','job-date','education-date'].includes(kind);
        for(const row of wrap(value,font,nominal,width,single)){
            const natural=font.widthOfTextAtSize(row,nominal),size=Math.min(nominal,nominal*width/Math.max(.001,natural));
            lines.push({text:row,kind,x,y:y-size*.88,size,bold:!!style.bold,color:style.color,width:font.widthOfTextAtSize(row,size),link:kind==='contact-link'&&/^https?:\/\//i.test(row)?row:null});
            y-=nominal*style.leading;
        }
        if(kind==='section'){
            y-=base*.10;rules.push({x,y,width,thickness:.8,color:'#7293a2'});y-=base*.40;
        }
        previous=record;
    }
    if(header&&records.length){y-=base*.6;rules.push({x,y,width,thickness:.95,color:'#28627a'});y-=base*.85;}
    return {lines,rules,bottom:y};
}
function arrangeEditorial(regions,fonts,base,ratio,density){
    const width=PAGE.width-EDITORIAL.left-EDITORIAL.right;
    const header=editorialRegion(regions.header,fonts,base,{x:EDITORIAL.left,width,top:PAGE.height-EDITORIAL.top,header:true,density});
    const available=width-(regions.right.length&&regions.left.length?EDITORIAL.gap:0);
    const leftWidth=regions.right.length?(regions.left.length?available*ratio:0):available;
    const rightWidth=available-leftWidth;
    const left=editorialRegion(regions.left,fonts,base,{x:EDITORIAL.left,width:leftWidth,top:header.bottom,density});
    const right=editorialRegion(regions.right,fonts,base,{x:EDITORIAL.left+leftWidth+(regions.right.length&&regions.left.length?EDITORIAL.gap:0),width:rightWidth,top:header.bottom,density});
    return {lines:[...header.lines,...left.lines,...right.lines],rules:[...header.rules,...left.rules,...right.rules],bands:[],bottom:Math.min(header.bottom,left.bottom,right.bottom),base,ratio,density};
}
function fitEditorial(records,fonts){
    const regions=atsEditorialRegions(records);let best=null;
    for(const density of ['balanced','compact'])for(const ratio of [.56,.58,.60,.62,.64,.66]){
        let lo=3,hi=11.5,result=arrangeEditorial(regions,fonts,lo,ratio,density);
        if(result.bottom<EDITORIAL.bottom)continue;
        for(let i=0;i<18;i++){
            const size=(lo+hi)/2,layout=arrangeEditorial(regions,fonts,size,ratio,density);
            if(layout.bottom>=EDITORIAL.bottom){lo=size;result=layout;}else hi=size;
        }
        // Prefer breathing room and a roughly 60:40 division if differences
        // in font size are marginal. Never truncate any semantic record.
        const score=result.base+(density==='balanced'?.26:0)-Math.abs(ratio-.60)*.40;
        if(!best||score>best.score)best={...result,score};
    }
    if(!best){const e=new Error('Selected editorial ATS content exceeds one A4 page');e.code='A4_OVERFLOW';throw e;}
    return best;
}
export function atsRecordsForDraft(draft){
    const config=draft.masterConfig||{};
    return buildATS(visibleCVData(config,draft.sectionsData||{}),atsOptionsFromLayout(config.layout||{}));
}

// Write directly from semantic records in source order. Never re-extract from
// the rendered HTML or rely on text box coordinates, glyph transforms, flex
// layout, or a PDF-to-Word conversion to decide which text represents a job.
export async function makeATSNativePdf(records,{application=false,editorial=false}={}){
    if(!Array.isArray(records)||!records.some(r=>lineText(r.text)))return null;
    const doc=await PDFDocument.create();
    const fonts={regular:await doc.embedFont(StandardFonts.Helvetica),bold:await doc.embedFont(StandardFonts.HelveticaBold)};
    try{for(const r of records)(styleFor(r).bold?fonts.bold:fonts.regular).encodeText(lineText(r.kind==='section'?r.text.toUpperCase():r.text));}
    catch{return null;} // Preserve non-WinAnsi content using the Unicode HTML fallback.
    const layout=editorial?fitEditorial(records,fonts):fit(records,fonts,application),page=doc.addPage([PAGE.width,PAGE.height]);
    doc.setTitle('Curriculum Vitae');doc.setCreator('CV Studio');
    // Background artwork is exclusively non-text; it cannot pollute parsing.
    for(const band of layout.bands){
        page.drawRectangle({...band,color:color(palette.band)});
        page.drawRectangle({x:band.x,y:band.y,width:2,height:band.height,color:color(palette.rule)});
    }
    for(const rule of layout.rules)page.drawLine({start:{x:rule.x,y:rule.y},end:{x:rule.x+rule.width,y:rule.y},thickness:rule.thickness??1,color:color(rule.color||palette.rule)});
    // One ordinary complete Tj per physical text line; no character-level TJ
    // arrays, horizontal stretching, hidden copy of the CV, or duplicate text.
    for(const line of layout.lines){
        const font=line.bold?fonts.bold:fonts.regular;
        page.drawText(line.text,{x:line.x,y:line.y,size:line.size,font,color:color(line.color)});
        if(line.link){
            const annotation=doc.context.obj({Type:'Annot',Subtype:'Link',Rect:[line.x,line.y-line.size*.22,line.x+line.width,line.y+line.size],Border:[0,0,0],A:{Type:'Action',S:'URI',URI:PDFString.of(line.link)}});
            page.node.addAnnot(doc.context.register(annotation));
        }
    }
    return Buffer.from(await doc.save({useObjectStreams:false}));
}
