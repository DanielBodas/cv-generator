import {PDFDocument,StandardFonts,rgb,PDFString,pushGraphicsState,popGraphicsState,concatTransformationMatrix} from 'pdf-lib';

// Called inside the isolated browser after the same CV layout has fitted.
// Read normal text flow in DOM order, grouping contiguous characters into
// complete line runs instead of writing individual shaped glyphs to the PDF.
export function captureATSPage(){
    const host=document.querySelector('#cv-page.cv-ats-page');
    const content=host?.querySelector('.ats-content');
    if(!content)return null;
    const sheet=host.getBoundingClientRect();
    const scale=content.getBoundingClientRect().width/content.offsetWidth;
    const ctx=document.createElement('canvas').getContext('2d');
    const walker=document.createTreeWalker(content,NodeFilter.SHOW_TEXT);
    const runs=[],rules=[],fills=[];
    const relative=r=>({x:r.left-sheet.left,y:r.top-sheet.top,width:r.width,height:r.height});
    const range=document.createRange();
    for(let node=walker.nextNode();node;node=walker.nextNode()){
        if(!node.nodeValue)continue;
        const el=node.parentElement,style=getComputedStyle(el),fontSize=parseFloat(style.fontSize);
        const bold=parseInt(style.fontWeight,10)>=600;
        ctx.font=(bold?'bold ':'')+fontSize+'px Arial';
        const ascent=(ctx.measureText('Hg').fontBoundingBoxAscent||fontSize*.9)*scale;
        let row=null;
        const finish=()=>{
            if(row?.text&&row.width>0){
                const transformed=style.textTransform==='uppercase'?row.text.toUpperCase():row.text;
                runs.push({...row,text:transformed,size:fontSize*scale,bold,color:style.color,ascent,link:el.closest('a[href]')?.href||null});
            }
            row=null;
        };
        let offset=0;
        for(const char of node.nodeValue){
            range.setStart(node,offset);offset+=char.length;range.setEnd(node,offset);
            if(char==='\n'){finish();continue;}
            const rect=range.getBoundingClientRect();
            if(!rect.height)continue;
            const r=relative(rect);
            if(row&&Math.abs(row.y-r.y)>.65)finish();
            if(!row)row={...r,text:char};
            else{row.text+=char;row.width=Math.max(row.width,r.x+r.width-row.x);}
        }
        finish();
    }
    for(const element of content.querySelectorAll('.ats-header,h2')){
        const style=getComputedStyle(element),width=parseFloat(style.borderBottomWidth)*scale;
        const r=relative(element.getBoundingClientRect());
        if(style.backgroundColor!=='rgba(0, 0, 0, 0)'&&style.backgroundColor!=='transparent')fills.push({...r,color:style.backgroundColor});
        const left=parseFloat(style.borderLeftWidth)*scale;
        if(left)fills.push({x:r.x,y:r.y,width:left,height:r.height,color:style.borderLeftColor});
        if(width)rules.push({x:r.x,y:r.y+r.height-width/2,width:r.width,thickness:width,color:style.borderBottomColor});
    }
    return {width:sheet.width,height:sheet.height,runs,rules,fills};
}
const color=value=>{
    const numbers=String(value).match(/[\d.]+/g)?.slice(0,3).map(Number)||[30,40,55];
    return rgb(...numbers.map(v=>Math.max(0,Math.min(255,v))/255));
};
// DOM word-protection spans and adjacent text nodes have the same appearance.
// Unite their contiguous line runs before PDF emission; otherwise some ATS/PDF
// readers discard the trailing space of one Tj and concatenate the next word.
export function mergeATSLineRuns(runs){
    const merged=[];
    for(const input of runs){
        const r={...input},p=merged.at(-1),gap=p?r.x-(p.x+p.width):Infinity;
        if(p&&Math.abs(p.y-r.y)<.65&&Math.abs(p.size-r.size)<.05&&p.bold===r.bold&&p.color===r.color&&
            (p.link||null)===(r.link||null)&&Math.abs(p.ascent-r.ascent)<.1&&gap>=-1&&gap<=Math.max(1,r.size*.30)){
            p.text+=r.text;p.width=Math.max(p.width,r.x+r.width-p.x);p.height=Math.max(p.height,r.height);
        }else merged.push(r);
    }
    return merged;
}
export async function makeATSNativePdf(snapshot){
    if(!snapshot?.runs?.length||!(snapshot.width>0&&snapshot.height>0))return null;
    const runs=mergeATSLineRuns(snapshot.runs);
    const doc=await PDFDocument.create();
    const regular=await doc.embedFont(StandardFonts.Helvetica);
    const bold=await doc.embedFont(StandardFonts.HelveticaBold);
    // Standard PDF fonts deliberately avoid CID/ligature glyph maps for Latin
    // resumes. For scripts outside WinAnsi, use the Chromium Unicode fallback
    // rather than transliterating or dropping any professional information.
    try{for(const r of runs)(r.bold?bold:regular).encodeText(r.text);}
    catch{return null;}
    const width=595.28,height=841.89,page=doc.addPage([width,height]);
    const sx=width/snapshot.width,sy=height/snapshot.height;
    doc.setTitle('Curriculum Vitae');doc.setCreator('CV Studio');
    // Paint only the same subtle section bands and rules as the preview.
    for(const r of snapshot.fills||[])page.drawRectangle({x:r.x*sx,y:height-(r.y+r.height)*sy,width:r.width*sx,height:r.height*sy,color:color(r.color)});
    for(const r of snapshot.rules||[]){
        page.drawLine({start:{x:r.x*sx,y:height-r.y*sy},end:{x:(r.x+r.width)*sx,y:height-r.y*sy},thickness:r.thickness*sy,color:color(r.color)});
    }
    for(const run of runs){
        const font=run.bold?bold:regular,size=run.size*sy;
        const natural=font.widthOfTextAtSize(run.text,size);
        if(!natural||!run.width)continue;
        // Match the exact preview line width while emitting a single Tj
        // text operation per run, with no character-level positioning arrays.
        const fittedWidth=run.width*sx;
        const x=run.x*sx,y=height-(run.y+run.ascent)*sy;
        page.pushOperators(pushGraphicsState(),concatTransformationMatrix(fittedWidth/natural,0,0,1,x,y));
        page.drawText(run.text,{x:0,y:0,font,size,color:color(run.color)});
        page.pushOperators(popGraphicsState());
        if(run.link&&/^https?:\/\//i.test(run.link)){
            const annotation=doc.context.obj({Type:'Annot',Subtype:'Link',Rect:[x,height-(run.y+run.height)*sy,x+fittedWidth,height-run.y*sy],Border:[0,0,0],A:{Type:'Action',S:'URI',URI:PDFString.of(run.link)}});
            page.node.addAnnot(doc.context.register(annotation));
        }
    }
    return Buffer.from(await doc.save({useObjectStreams:false}));
}
