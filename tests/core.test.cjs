// Dados de teste inteiramente sintéticos; nenhum PDF real é necessário.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

function stub() {
  return {
    hidden: false, disabled: false, value: 'extract', dataset: {}, style: {},
    firstElementChild: { style: {} }, classList: { toggle() {}, add() {}, remove() {} },
    replaceChildren() {}, append() {}, addEventListener() {}, setAttribute() {},
  };
}
const nodes = new Map();
globalThis.document = {
  getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, stub());
    return nodes.get(id);
  },
  createElement: stub, createTextNode: t => t,
  querySelectorAll: () => [], body: { append() {} },
};
globalThis.addEventListener = () => {};
globalThis.window = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(root, 'vendor/pdf-lib.bundle.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(root, 'src/app.js'), 'utf8'));
const { PDFDocument, PDFName, degrees, StandardFonts } = globalThis.PDFLib;
const { loadPdf, makePdf, parsePages, detect, buildZip, bytesEqual } =
  vm.runInThisContext('({loadPdf, makePdf, parsePages, detect, buildZip, bytesEqual})');

async function fixture(name, dimensions) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  dimensions.forEach(([w,h,angle], i) => {
    const p = doc.addPage([w,h]);
    p.setRotation(degrees(angle || 0));
    p.drawText(name + ' ' + (i+1), { x: 25, y: 30, font, size: 14 });
  });
  const bytes = await doc.save({ useObjectStreams: false });
  const parsed = await loadPdf(bytes);
  return { name: name+'.pdf', bytes, doc: parsed, pages: parsed.getPageCount() };
}
let a,b;
before(async () => {
  a = await fixture('A', [[595,842,0],[842,595,90]]);
  b = await fixture('B', [[400,600,0]]);
});
const noProgress = () => {};
test('une, reordena e mantém geometria/rotação sem recomprimir os fluxos', async () => {
  const result = await makePdf([{row:b,indices:[0]},{row:a,indices:[1,0]}],[],noProgress);
  const pdf = await loadPdf(result);
  assert.equal(pdf.getPageCount(),3);
  const pages=pdf.getPages();
  assert.deepEqual(Array.from(pages,p=>p.getWidth()),[400,842,595]);
  assert.deepEqual(Array.from(pages,p=>p.getHeight()),[600,595,842]);
  assert.deepEqual(Array.from(pages,p=>p.getRotation().angle),[0,90,0]);
  for(const [i,source] of [[0,b.doc.getPage(0)],[1,a.doc.getPage(1)],[2,a.doc.getPage(0)]]) {
    const streams = (doc,p) => {
      const contents = doc.context.lookup(p.node.get(PDFName.of('Contents')));
      return doc.context.lookup(contents.get(0)).getContents();
    };
    assert.ok(bytesEqual(streams(pdf,pages[i]),streams(source.doc,source)));
  }
});
test('extrai somente a página selecionada', async () => {
  const result=await makePdf([{row:a,indices:[1]}],[],noProgress);
  const pdf=await loadPdf(result);
  assert.equal(pdf.getPageCount(),1);
  assert.equal(pdf.getPage(0).getWidth(),842);
  assert.equal(pdf.getPage(0).getRotation().angle,90);
});
test('seleção integral sem anexos retorna exatamente os bytes de origem', async () => {
  const result=await makePdf([{row:a,indices:[0,1]}],[],noProgress);
  assert.ok(bytesEqual(result,a.bytes));
});
test('incorpora originais de forma binariamente idêntica, sem filtro', async () => {
  const result=await makePdf([{row:b,indices:[0]},{row:a,indices:[0,1]}],[b,a],noProgress);
  const pdf=await loadPdf(result), ctx=pdf.context;
  const get=(obj,key)=>ctx.lookup(obj.get(PDFName.of(key)));
  const pairs=get(get(get(pdf.catalog,'Names'),'EmbeddedFiles'),'Names');
  assert.equal(pairs.size(),4);
  for(const [i,original] of [b,a].entries()){
    const spec=ctx.lookup(pairs.get(i*2+1));
    const raw=get(get(spec,'EF'),'F');
    assert.ok(bytesEqual(raw.getContents(),original.bytes));
    assert.equal(raw.dict.get(PDFName.of('Filter')),undefined);
  }
});
test('seleção aceita ordem personalizada e rejeita erros', () => {
  assert.deepEqual(Array.from(parsePages('2, 1',2)),[1,0]);
  assert.deepEqual(Array.from(parsePages('1-2',2)),[0,1]);
  for(const str of ['0','3','1,1','2-1','1,','1-x','']) assert.throws(()=>parsePages(str,2));
});
test('avisa sobre marcador estrutural de assinatura (não valida criptografia)', async () => {
  const pdf=await PDFDocument.create({ updateMetadata:false });
  pdf.addPage();
  pdf.context.register(pdf.context.obj({Type:'Sig',ByteRange:[0,10,30,50]}));
  const bytes=await pdf.save({useObjectStreams:false});
  const parsed=await loadPdf(bytes);
  assert.ok(detect(parsed,bytes).some(x=>x.includes('Assinatura')));
});
test('ZIP utiliza método STORE e inclui os bytes do PDF intactos', async () => {
  const blob=buildZip([{name:'a.pdf',data:a.bytes},{name:'b.pdf',data:b.bytes}]);
  const bytes=new Uint8Array(await blob.arrayBuffer()), view=new DataView(bytes.buffer);
  let pos=0;
  for(const row of [a,b]){
    assert.equal(view.getUint32(pos,true),0x04034b50);
    assert.equal(view.getUint16(pos+8,true),0); // STORE: sem compressão
    assert.equal(view.getUint32(pos+18,true),row.bytes.length);
    const start=pos+30+view.getUint16(pos+26,true)+view.getUint16(pos+28,true);
    assert.ok(bytesEqual(bytes.subarray(start,start+row.bytes.length),row.bytes));
    pos=start+row.bytes.length;
  }
  assert.equal(view.getUint32(pos,true),0x02014b50);
  assert.equal(view.getUint32(bytes.length-22,true),0x06054b50);
  assert.equal(view.getUint16(bytes.length-12,true),2);
});
