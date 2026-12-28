import {PDFDocument,StandardFonts,rgb,PDFString} from 'pdf-lib';
import {buildATS,atsOptionsFromLayout} from '../jss/ats-model.js';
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
export function atsRecordsForDraft(draft){
    const config=draft.masterConfig||{};
    return buildATS(visibleCVData(config,draft.sectionsData||{}),atsOptionsFromLayout(config.layout||{}));
}

// Write directly from semantic records in source order. Never re-extract from
// the rendered HTML or rely on text box coordinates, glyph transforms, flex
// layout, or a PDF-to-Word conversion to decide which text represents a job.
export async function makeATSNativePdf(records,{application=false}={}){
    if(!Array.isArray(records)||!records.some(r=>lineText(r.text)))return null;
    const doc=await PDFDocument.create();
    const fonts={regular:await doc.embedFont(StandardFonts.Helvetica),bold:await doc.embedFont(StandardFonts.HelveticaBold)};
    try{for(const r of records)(styleFor(r).bold?fonts.bold:fonts.regular).encodeText(lineText(r.kind==='section'?r.text.toUpperCase():r.text));}
    catch{return null;} // Preserve non-WinAnsi content using the Unicode HTML fallback.
    const layout=fit(records,fonts,application),page=doc.addPage([PAGE.width,PAGE.height]);
    doc.setTitle('Curriculum Vitae');doc.setCreator('CV Studio');
    // Background artwork is exclusively non-text; it cannot pollute parsing.
    for(const band of layout.bands){
        page.drawRectangle({...band,color:color(palette.band)});
        page.drawRectangle({x:band.x,y:band.y,width:2,height:band.height,color:color(palette.rule)});
    }
    for(const rule of layout.rules)page.drawLine({start:{x:rule.x,y:rule.y},end:{x:rule.x+rule.width,y:rule.y},thickness:1,color:color(palette.rule)});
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
