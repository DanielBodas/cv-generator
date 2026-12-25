import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument,PDFArray,PDFName,decodePDFRawStream} from 'pdf-lib';
import {makeATSNativePdf,mergeATSLineRuns} from '../server/ats-pdf.js';
const line={x:34,y:40,width:420,height:16,size:13,bold:false,color:'rgb(30,40,55)',ascent:12};
const words='Eurofighter workflows official configuration restructuring François José España';
test('ATS native PDF uses standard WinAnsi fonts and complete text runs',async()=>{
    const bytes=await makeATSNativePdf({width:794,height:1123,rules:[],runs:[{...line,text:words},{...line,y:65,text:'https://linkedin.com/in/example/',link:'https://linkedin.com/in/example/'}]});
    const pdf=await PDFDocument.load(bytes);
    assert.equal(pdf.getPageCount(),1);
    const page=pdf.getPage(0);
    const content=page.node.Contents();
    assert.ok(content instanceof PDFArray);
    const stream=Buffer.concat(content.asArray().map(ref=>Buffer.from(decodePDFRawStream(pdf.context.lookup(ref)).decode()))).toString('ascii');
    assert.match(stream,new RegExp(Buffer.from(words,'latin1').toString('hex')+'[>] Tj','i'));
    assert.doesNotMatch(stream,/\] TJ/);
    const fonts=page.node.Resources().lookup(PDFName.of('Font'));
    for(const [,ref] of fonts.entries()){
        const font=pdf.context.lookup(ref);
        assert.equal(font.get(PDFName.of('Encoding')).toString(),'/WinAnsiEncoding');
        assert.equal(font.get(PDFName.of('Subtype')).toString(),'/Type1');
    }
    assert.equal(page.node.Annots().size(),1);
});
test('non-Latin script uses Unicode fallback, never silently substitutes',async()=>{
    assert.equal(await makeATSNativePdf({width:794,height:1123,rules:[],runs:[{...line,text:'中文 Русский'}]}),null);
});

test('same-style adjacent hyphen spans preserve spaces in a single PDF text run',async()=>{
    const fragments=[{...line,x:20,width:50,text:'Aircraft '},{...line,x:70,width:52,text:'Mock-Up'},{...line,x:122,width:60,text:'. The end-to-end'}];
    const merged=mergeATSLineRuns(fragments);
    assert.equal(merged.length,1);assert.equal(merged[0].text,'Aircraft Mock-Up. The end-to-end');
    const pdf=await PDFDocument.load(await makeATSNativePdf({width:794,height:1123,runs:fragments}));
    const stream=Buffer.concat(pdf.getPage(0).node.Contents().asArray().map(ref=>Buffer.from(decodePDFRawStream(pdf.context.lookup(ref)).decode()))).toString('ascii');
    assert.match(stream,new RegExp(Buffer.from(merged[0].text,'latin1').toString('hex')+'[>] Tj','i'));
});
