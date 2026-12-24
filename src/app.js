'use strict';
const $=id=>document.getElementById(id);
const {PDFDocument,PDFName,PDFDict,PDFArray,PDFRef,PDFRawStream,PDFHexString,PDFInvalidObject}=PDFLib;
const N=key=>PDFName.of(key);
const state={tab:'merge', merge:[], split:[], busy:false, drag:null, result:null, names:{merge:'PDFs_unidos',split:'PDF_separado'}};
let seq=0;
const fmt=n=>n.toLocaleString('pt-BR');
const filesize=n=>{if(n<1024)return fmt(n)+' B';const units=['KB','MB','GB'];let k=n/1024,i=0;while(k>=1024&&i<2){k/=1024;i++}return k.toLocaleString('pt-BR',{maximumFractionDigits:1})+' '+units[i]};
const list=()=>state[state.tab];
const tick=()=>new Promise(r=>setTimeout(r,0));
const baseName=n=>n.replace(/\.pdf$/i,'');
function safeName(s,fallback='PDF'){let v=String(s).replace(/[\x00-\x1f<>:"/\\|?*]/g,'_').replace(/^[.\s]+|[.\s]+$/g,'').slice(0,150);if(/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(v))v='_'+v;return v||fallback;}
function el(tag,cls,content){const e=document.createElement(tag);if(cls)e.className=cls;if(content!=null)e.textContent=content;return e;}
function button(txt,title,cls,fn,disabled=false){const b=el('button',cls,txt);b.type='button';b.title=title;b.setAttribute('aria-label',title);b.disabled=disabled;b.addEventListener('click',fn);return b;}
function notify(message='',type=''){ $('status').textContent=message;$('status').dataset.type=type; }
function setProgress(value){$('progress').hidden=false;$('progress').setAttribute('aria-valuenow',String(value));$('progress').firstElementChild.style.width=value+'%';}
function invalidate(){state.result=null;$('result').hidden=true;notify();}
function markChanged(){invalidate();render();}
function setBusy(v){state.busy=v;render();}
function isEncryptedError(e){return /encrypted|encrypt|password/i.test(String(e?.message||e))}
const LOAD={updateMetadata:false,throwOnInvalidObject:true,ignoreEncryption:false,parseSpeed:100};
async function loadPdf(bytes){return PDFDocument.load(bytes,LOAD);}
function getDict(ctx,o){const a=ctx.lookup(o);return a instanceof PDFDict?a:null}
function getValue(d,k){return d?.get(N(k));}
function detect(doc,bytes){
  const c=doc.context, root=doc.catalog;
  const flags=new Set();
  const any=(keys,d=root)=>keys.some(k=>!!getValue(d,k));
  if(any(['AcroForm']))flags.add('Formulários interativos');
  if(any(['Perms','DSS']))flags.add('Assinatura digital ou certificação');
  if(any(['Outlines','PageLabels','Dests']))flags.add('Marcadores, rótulos ou destinos internos');
  if(any(['StructTreeRoot','MarkInfo']))flags.add('Estrutura de acessibilidade');
  if(any(['OCProperties']))flags.add('Camadas opcionais');
  if(any(['OutputIntents']))flags.add('Perfis de cor ou conformidade PDF/A');
  if(any(['OpenAction','AA','Collection','AF','Threads']))flags.add('Recursos especiais de documento');
  const names=getDict(c,getValue(root,'Names'));
  if(any(['EmbeddedFiles'],names))flags.add('Anexos existentes');
  if(any(['Dests','JavaScript'],names))flags.add('Destinos internos ou ações');
  for(const [,obj] of c.enumerateIndirectObjects()){
    if(obj instanceof PDFInvalidObject)throw new Error('O arquivo contém um objeto PDF inválido.');
    const d=obj instanceof PDFDict?obj:obj instanceof PDFRawStream?obj.dict:null;if(!d)continue;
    const type=String(getValue(d,'Type')||''), ft=String(getValue(d,'FT')||''), sub=String(getValue(d,'Subtype')||'');
    if(type==='/Sig'||type==='/DocTimeStamp'||ft==='/Sig'||any(['ByteRange'],d))flags.add('Assinatura digital ou certificação');
    if(sub==='/Widget')flags.add('Formulários interativos');
    if(sub==='/Link')flags.add('Links ou ações em páginas');
    if(sub==='/FileAttachment'||type==='/EmbeddedFile')flags.add('Anexos existentes');
  }
  for(const p of doc.getPages()){
    const ann=c.lookup(p.node.get(N('Annots')));
    if(ann instanceof PDFArray&&ann.size()>0){flags.add('Anotações ou elementos interativos em páginas');}
  }
  const version=String.fromCharCode(...bytes.subarray(0,Math.min(1024,bytes.length))).match(/%PDF-(\d+\.\d+)/);
  if((version&&Number(version[1])>1.7)||String(getValue(root,'Version')||'')==='/2.0')flags.add('PDF 2.0 (estrutura pode não ser compatível)');
  return [...flags].sort((a,b)=>Number(b.includes('Assinatura'))-Number(a.includes('Assinatura')));
}
async function addFiles(files){
  if(state.busy||!files.length)return;
  const tab=state.tab;
  if(tab==='split'&&files.length!==1){notify('Selecione somente um PDF para separar.','error');return;}
  const invalid=files.filter(file=>!/\.pdf$/i.test(file.name)&&file.type!=='application/pdf');
  if(invalid.length){notify('Seleção não adicionada: os seguintes arquivos não são PDFs: '+invalid.map(f=>f.name).join(', ')+'.','error');return;}
  invalidate();
  const rows=[];
  for(const file of files){
    rows.push({id:++seq,file,name:file.name,size:file.size,doc:null,bytes:null,pages:0,flags:[],error:'',loading:true,url:null});
  }
  if(!rows.length)return;
  if(tab==='split'){state.split.forEach(release);state.split=rows;state.names.split=safeName(baseName(rows[0].name)+'_separado');$('output-name').value=state.names.split;$('range-input').value='';}
  else state.merge.push(...rows);
  setBusy(true);
  try {
    for(const row of rows){
      notify('Lendo '+row.name+'…','working');await tick();
      try{
        row.bytes=new Uint8Array(await row.file.arrayBuffer());
        row.doc=await loadPdf(row.bytes);
        row.pages=row.doc.getPageCount();if(!row.pages)throw new Error('PDF sem páginas.');
        row.flags=detect(row.doc,row.bytes);
      }catch(e){row.doc=null;row.bytes=null;row.pages=0;row.flags=[];row.error=isEncryptedError(e)?'PDF protegido por senha ou criptografia. Não será processado.':'Não foi possível ler o PDF com segurança. Verifique se está íntegro.';console.warn(row.name,e);}
      finally{row.loading=false;render();}
    }
    const bad=rows.filter(x=>x.error).length;
    notify(bad?fmt(bad)+' arquivo(s) com erro. Remova ou substitua antes de continuar.':'',bad?'error':'');
  }finally{setBusy(false);}
}
function release(row){if(row.url)URL.revokeObjectURL(row.url);}
function removeAt(idx){if(state.busy)return;const [row]=list().splice(idx,1);if(row)release(row);markChanged();}
function move(idx,to){if(state.busy||idx===to||to<0||to>=list().length)return;const [item]=list().splice(idx,1);list().splice(to,0,item);markChanged();const row=$('file-list').querySelector('[data-id="'+item.id+'"]');row?.querySelector('.drag-handle')?.focus({preventScroll:true});}
function openOriginal(row){if(!row.url)row.url=URL.createObjectURL(row.file);return row.url;}
function renderFiles(){
  const host=$('file-list');host.replaceChildren();
  const arr=list();
  if(!arr.length){host.append(el('div','empty',state.tab==='merge'?'Nenhum documento selecionado.':'Nenhum PDF selecionado.'));return;}
  arr.forEach((row,i)=>{
    const item=el('div','file-row');item.dataset.id=String(row.id);
    if(state.tab==='merge'){
      const handle=button('⠿','Arrastar para reordenar; use Alt + seta para mover','drag-handle',()=>{},state.busy);handle.draggable=!state.busy;handle.addEventListener('dragstart',e=>{state.drag=row.id;item.classList.add('dragging');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(row.id));});
      handle.addEventListener('dragend',()=>{state.drag=null;document.querySelectorAll('.dragging,.drag-target').forEach(x=>x.classList.remove('dragging','drag-target'));});
      handle.addEventListener('keydown',e=>{if(e.altKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();move(i,i+(e.key==='ArrowUp'?-1:1));}});
      item.addEventListener('dragover',e=>{if(state.drag==null||state.drag===row.id)return;e.preventDefault();e.dataTransfer.dropEffect='move';item.classList.add('drag-target');});
      item.addEventListener('dragleave',e=>{if(!item.contains(e.relatedTarget))item.classList.remove('drag-target');});
      item.addEventListener('drop',e=>{if(state.drag==null)return;e.preventDefault();e.stopPropagation();const from=arr.findIndex(x=>x.id===state.drag);state.drag=null;if(from>=0)move(from,i);});
      item.append(handle,el('span','position',String(i+1).padStart(2,'0')));
    }
    item.append(el('div','pdf-icon','PDF'));
    const info=el('div','file-info'), title=el('div','file-name',row.name);title.title=row.name;info.append(title);
    const detail=el('div','file-detail');
    detail.append(el('span','',row.loading?'Lendo…':row.doc?fmt(row.pages)+(row.pages===1?' página':' páginas'):'Não processado'),el('span','','·'),el('span','',filesize(row.size)));
    if(row.doc){const a=el('a','preview-link','Ver original');a.href=openOriginal(row);a.target='_blank';a.rel='noopener noreferrer';a.title='Abrir PDF de origem em nova aba';detail.append(el('span','','·'),a);}
    info.append(detail);
    if(row.flags.length){const flag=el('div','file-warning','Atenção: '+row.flags.join('; '));info.append(flag);}
    if(row.error)info.append(el('div','file-error',row.error));
    item.append(info);const ops=el('div','row-actions');
    if(state.tab==='merge')ops.append(button('↑','Mover para cima','icon-btn',()=>move(i,i-1),state.busy||i===0),button('↓','Mover para baixo','icon-btn',()=>move(i,i+1),state.busy||i===arr.length-1));
    ops.append(button('×','Remover '+row.name,'icon-btn danger',()=>removeAt(i),state.busy));item.append(ops);host.append(item);
  });
}
function parsePages(str,count){
  const fields=str.trim().split(',');
  if(!str.trim())throw new Error('Informe as páginas ou os intervalos.');
  const seen=new Set(),out=[];
  const add=n=>{if(!Number.isSafeInteger(n)||n<1||n>count)throw new Error('Página '+n+' fora do intervalo de 1 a '+count+'.');if(seen.has(n))throw new Error('Página '+n+' repetida no mesmo arquivo.');seen.add(n);out.push(n-1);};
  for(const field of fields){
    const s=field.trim(),m=s.match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if(!m)throw new Error('Intervalo inválido: '+(s||'(vazio)')+'. Use números, vírgulas e hífens.');
    let a=Number(m[1]),b=m[2]?Number(m[2]):a;
    if(a>b)throw new Error('Intervalo invertido: '+s+'.');
    if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<1||b>count)throw new Error('O intervalo '+s+' deve estar entre 1 e '+count+'.');
    for(let n=a;n<=b;n++)add(n);
  }return out;
}
function splitPlan(){
  const row=state.split[0];if(!row?.doc)return {groups:[],error:'Selecione um PDF válido para começar.',total:0};
  const n=row.pages, mode=$('split-mode').value;let groups=[];
  try{
    if(mode==='extract')groups=[parsePages($('range-input').value,n)];
    else if(mode==='ranges')groups=$('range-input').value.split(';').map(s=>parsePages(s,n));
    else if(mode==='single')groups=Array.from({length:n},(_,i)=>[i]);
    else {const size=Number($('every-input').value);if(!Number.isSafeInteger(size)||size<1)throw new Error('Informe um número inteiro de páginas por arquivo.');for(let i=0;i<n;i+=size)groups.push(Array.from({length:Math.min(size,n-i)},(_,j)=>i+j));}
    if(groups.length>65535)throw new Error('A quantidade de arquivos ultrapassa o limite do ZIP comum (65.535).');
    return {groups,total:groups.reduce((a,g)=>a+g.length,0),error:''};
  }catch(e){return {groups:[],error:e.message,total:0};}
}
function setSplitMode(){
  const mode=$('split-mode').value,range=mode==='extract'||mode==='ranges';
  $('range-field').hidden=!range;$('every-field').hidden=mode!=='every';
  $('range-label').textContent=mode==='ranges'?'Intervalos (separe os arquivos com ;)':'Páginas a extrair';
  $('range-input').placeholder=mode==='ranges'?'Ex.: 1-3; 4-6; 7, 9-10':'Ex.: 1-3, 5, 8-10';
  $('range-hint').textContent=mode==='ranges'?'Cada grupo separado por ponto e vírgula gera um PDF. Vírgulas selecionam páginas no mesmo grupo.':'Use vírgulas e hífens. As páginas seguirão a ordem indicada.';
}
function render(){
  const merge=state.tab==='merge',arr=list(),valid=arr.filter(x=>x.doc),pages=valid.reduce((s,x)=>s+x.pages,0),size=arr.reduce((s,x)=>s+x.size,0),bad=arr.some(x=>x.error);
  $('heading').textContent=merge?'Juntar PDFs':'Separar PDF';$('subheading').textContent=merge?'Organize a ordem dos documentos e gere um único PDF, sem recomprimir as páginas.':'Extraia páginas ou divida um documento em vários PDFs, sem recomprimir as páginas.';
  for(const tab of ['merge','split']){$('tab-'+tab).setAttribute('aria-selected',String(state.tab===tab));$('tab-'+tab).disabled=state.busy;}
  $('workspace').setAttribute('aria-labelledby','tab-'+state.tab);
  $('file-heading').textContent=merge?'Documentos de origem':'Documento de origem';$('order-hint').textContent=merge?'Arraste pela alça ou use as setas':'Um arquivo por vez';
  $('drop-title').textContent=merge?'Arraste seus PDFs para cá':'Arraste um PDF para cá';$('drop-description').textContent=merge?'ou selecione os arquivos no computador':'ou selecione o arquivo no computador';$('choose').textContent=merge?'Selecionar PDFs':arr.length?'Substituir PDF':'Selecionar PDF';$('choose').disabled=state.busy;$('file-input').multiple=merge;$('file-input').disabled=state.busy;
  $('list-label').textContent=merge?'Arquivos na fila':'Arquivo selecionado';$('sort').hidden=!merge;$('sort').disabled=state.busy||arr.length<2;$('clear').disabled=state.busy||!arr.length;
  renderFiles();
  $('total').hidden=!arr.length;$('total').replaceChildren(el('span','',fmt(arr.length)+' '+(arr.length===1?'arquivo':'arquivos')+' · '+fmt(pages)+' '+(pages===1?'página':'páginas')),el('span','',filesize(size)));
  $('split-options').hidden=merge;$('attachment-field').hidden=!merge;setSplitMode();
  const plan=merge?null:splitPlan(), count=merge?valid.length:plan.groups.length, outPages=merge?pages:plan.total;
  $('stat-files').textContent=fmt(count);$('stat-files-label').textContent=merge?'Arquivos de origem':'Arquivos de saída';$('stat-pages').textContent=fmt(outPages);
  if(!merge){$('split-preview').textContent=plan.error||fmt(count)+' '+(count===1?'PDF':'PDFs')+' · '+fmt(plan.total)+' páginas de saída'+(count>1?' · Download em ZIP sem compressão':'');$('split-preview').classList.toggle('invalid',!!plan.error&&!!valid.length);}
  $('output-label').textContent=merge?'Nome do PDF final':'Nome do arquivo de saída';$('suffix').textContent=!merge&&count>1?'.zip':'.pdf';
  $('run').textContent=state.busy?'Processando…':merge?'Juntar e baixar PDF':count>1?'Separar e baixar ZIP':'Extrair e baixar PDF';
  $('run').disabled=state.busy||bad||!valid.length||(!merge&&!!plan.error);
  for(const id of ['output-name','attach-originals','split-mode','range-input','every-input'])$(id).disabled=state.busy;
  const risks=valid.filter(x=>x.flags.length);
  $('preflight').hidden=!risks.length;
  if(risks.length)$('preflight').textContent=fmt(risks.length)+' arquivo(s) com características especiais. Revise os avisos na lista antes de gerar o resultado.';
}
function switchTab(tab){if(state.busy||tab===state.tab)return;state.names[state.tab]=$('output-name').value;state.tab=tab;$('output-name').value=state.names[tab];markChanged();}
$('tab-merge').onclick=()=>switchTab('merge');$('tab-split').onclick=()=>switchTab('split');
$('choose').onclick=()=>$('file-input').click();$('file-input').onchange=e=>{const files=[...e.target.files];e.target.value='';addFiles(files);};
$('drop').addEventListener('dragover',e=>{if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();if(!state.busy){$('drop').classList.add('active');e.dataTransfer.dropEffect='copy';}});
$('drop').addEventListener('dragleave',e=>{if(!$('drop').contains(e.relatedTarget))$('drop').classList.remove('active');});
$('drop').addEventListener('drop',e=>{e.preventDefault();$('drop').classList.remove('active');addFiles([...e.dataTransfer.files]);});
window.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault();});
window.addEventListener('drop',e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault();});
$('sort').onclick=()=>{if(state.busy)return;list().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR',{numeric:true,sensitivity:'base'}));markChanged();};
$('clear').onclick=()=>{if(state.busy)return;list().forEach(release);list().length=0;markChanged();};
for(const id of ['range-input','every-input','split-mode'])$(id).addEventListener('input',()=>{invalidate();render();});
$('attach-originals').addEventListener('change',()=>{invalidate();render();});
$('output-name').addEventListener('input',()=>{state.names[state.tab]=$('output-name').value;invalidate();});
function confirmRisk(rows,attach){
  const flagged=rows.filter(r=>r.flags.length);if(!flagged.length)return Promise.resolve(true);
  const dlg=$('risk-dialog'),ul=$('risk-list');ul.replaceChildren();
  flagged.forEach(r=>{let li=el('li','');const bold=el('strong','',r.name+': ');li.append(bold,document.createTextNode(r.flags.join('; ')));ul.append(li);});
  $('risk-extra').textContent=attach?'Os originais serão incorporados como anexos, byte a byte. As assinaturas originais serão preservadas somente dentro dos respectivos arquivos anexados, não nas páginas do PDF consolidado.':'Se houver assinatura digital, guarde o PDF de origem. O PDF resultante não é uma cópia assinada válida.';
  return new Promise(resolve=>{let done=false;function onCancel(e){e.preventDefault();finish(false);}function finish(value){if(done)return;done=true;dlg.removeEventListener('cancel',onCancel);dlg.close();resolve(value);} $('risk-cancel').onclick=()=>finish(false);$('risk-accept').onclick=()=>finish(true);dlg.addEventListener('cancel',onCancel);dlg.showModal();$('risk-cancel').focus();});
}
function bytesEqual(a,b){if(a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true;}
function compareGraph(c1,a,c2,b,seen){
  // Compare copied content/resource graphs using resolved references and raw stream bytes.
  if(a==null||b==null){if(a==null&&b==null)return;throw new Error('Recurso de página ausente no resultado.');}
  if(a instanceof PDFRef)a=c1.lookup(a);if(b instanceof PDFRef)b=c2.lookup(b);
  if(a==null||b==null){if(a==null&&b==null)return;throw new Error('Referência de recurso ausente no resultado.');}
  let targets=seen.get(a);if(!targets){targets=new Set();seen.set(a,targets);}if(targets.has(b))return;targets.add(b);
  if(a instanceof PDFRawStream){
    if(!(b instanceof PDFRawStream)||!bytesEqual(a.getContents(),b.getContents()))throw new Error('Os bytes de um fluxo PDF não foram preservados.');
    compareDict(c1,a.dict,c2,b.dict,seen,true);
  }else if(a instanceof PDFDict){
    if(!(b instanceof PDFDict))throw new Error('Dicionário de recursos divergente.');compareDict(c1,a,c2,b,seen,false);
  }else if(a instanceof PDFArray){
    if(!(b instanceof PDFArray)||a.size()!==b.size())throw new Error('Lista de recursos divergente.');
    for(let i=0;i<a.size();i++)compareGraph(c1,a.get(i),c2,b.get(i),seen);
  }else if(a.toString()!==b.toString())throw new Error('Propriedade de recurso divergente.');
}
function compareDict(c1,a,c2,b,seen,stream){
  const keys=d=>d.keys().filter(k=>!stream||k.toString()!=='/Length');
  const ka=keys(a),kb=keys(b);if(ka.length!==kb.length)throw new Error('Dicionário de recursos modificado.');
  for(const key of ka)compareGraph(c1,a.get(key),c2,b.get(key),seen);
}
function geometry(p){const boxes=['getMediaBox','getCropBox','getBleedBox','getTrimBox','getArtBox'];return JSON.stringify([p.getRotation().angle,...boxes.map(k=>p[k]()),p.doc.context.lookup(p.node.get(N('UserUnit')))?.toString()||'']);}
async function verifyPdf(bytes,segments,originals,progress){
  const doc=await loadPdf(bytes);const expected=segments.reduce((s,seg)=>s+seg.indices.length,0);
  if(doc.getPageCount()!==expected)throw new Error('A verificação encontrou uma quantidade inesperada de páginas.');
  const output=doc.getPages();let i=0;const verified=new Map();
  for(const seg of segments){
    const input=seg.row.doc.getPages();
    const c1=seg.row.doc.context,c2=doc.context;let seen=verified.get(c1);if(!seen){seen=new Map();verified.set(c1,seen);}
    for(const index of seg.indices){
      const source=input[index],target=output[i++];
      if(geometry(source)!==geometry(target))throw new Error('A geometria de uma página foi alterada.');
      compareGraph(c1,source.node.get(N('Contents')),c2,target.node.get(N('Contents')),seen);
      compareGraph(c1,source.node.getInheritableAttribute(N('Resources')),c2,target.node.getInheritableAttribute(N('Resources')),seen);
      if(i%12===0){progress?.(i/expected);await tick();}
    }
  }
  if(originals.length){const ctx=doc.context;const names=getDict(ctx,doc.catalog.get(N('Names')));const embedded=getDict(ctx,names?.get(N('EmbeddedFiles')));const arr=ctx.lookup(embedded?.get(N('Names')));if(!(arr instanceof PDFArray)||arr.size()!==originals.length*2)throw new Error('Não foi possível verificar os anexos originais.');
    originals.forEach((row,j)=>{const spec=getDict(ctx,arr.get(j*2+1)),ef=getDict(ctx,spec?.get(N('EF'))),raw=ctx.lookup(ef?.get(N('F')));if(!(raw instanceof PDFRawStream)||!bytesEqual(raw.getContents(),row.bytes)||raw.dict.get(N('Filter')))throw new Error('Um anexo original não foi preservado byte a byte.');});
  }
  progress?.(1);
}
function attachRaw(doc,rows){
  const ctx=doc.context, pairs=[],width=Math.max(3,String(rows.length).length);
  rows.forEach((row,i)=>{
    const name=String(i+1).padStart(width,'0')+'_'+safeName(baseName(row.name))+'.pdf';
    const stream=ctx.stream(row.bytes,{Type:'EmbeddedFile',Subtype:'application/pdf',Params:{Size:row.bytes.length}});
    const streamRef=ctx.register(stream), s=PDFHexString.fromText(name);
    const spec=ctx.obj({Type:'Filespec',F:s,UF:s,Desc:PDFHexString.fromText('PDF de origem, sem alteração dos bytes.'),EF:{F:streamRef,UF:streamRef}});
    pairs.push(s,ctx.register(spec));
  });
  doc.catalog.set(N('Names'),ctx.register(ctx.obj({EmbeddedFiles:ctx.register(ctx.obj({Names:pairs}))})));
}
function whole(row,indices){return indices.length===row.pages&&indices.every((v,i)=>v===i)}
async function makePdf(segments,originals,progress){
  if(segments.length===1&&whole(segments[0].row,segments[0].indices)&&originals.length===0){progress(1);return segments[0].row.bytes;}
  const out=await PDFDocument.create({updateMetadata:false});let copied=0,total=segments.reduce((acc,s)=>acc+s.indices.length,0);
  for(const seg of segments){
    const pages=await out.copyPages(seg.row.doc,seg.indices);
    for(const p of pages)out.addPage(p);
    copied+=pages.length;progress(.45*copied/total);await tick();
  }
  if(originals.length)attachRaw(out,originals);
  progress(.5);
  const bytes=await out.save({useObjectStreams:false,updateFieldAppearances:false,addDefaultPage:false,objectsPerTick:50});
  progress(.65);
  await verifyPdf(bytes,segments,originals,p=>progress(.65+.35*p));
  return bytes;
}
// ZIP "store" (sem compressão), UTF-8, CRC-32; ZIP32.
const crcTable=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc32(bytes){let c=0xffffffff;for(let i=0;i<bytes.length;i++)c=crcTable[(c^bytes[i])&255]^(c>>>8);return(c^0xffffffff)>>>0;}
const U32=0xffffffff;
function buildZip(entries){
  if(entries.length>65535)throw new Error('Muitos arquivos para o formato ZIP.');
  let offset=0;const records=[],central=[],encoder=new TextEncoder();
  for(const {name,data} of entries){
    const n=encoder.encode(name);if(n.length>65535||data.length>U32||offset+30+n.length+data.length>U32)throw new Error('O ZIP ultrapassaria o limite de 4 GB. Separe menos páginas por vez.');
    const crc=crc32(data),now=new Date(),date=((Math.max(1980,Math.min(2107,now.getFullYear()))-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate(),time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
    const local=new Uint8Array(30+n.length),v=new DataView(local.buffer),u16=(p,x)=>v.setUint16(p,x,true),u32=(p,x)=>v.setUint32(p,x,true);u32(0,0x04034b50);u16(4,20);u16(6,0x800);u16(8,0);u16(10,time);u16(12,date);u32(14,crc);u32(18,data.length);u32(22,data.length);u16(26,n.length);local.set(n,30);
    const cd=new Uint8Array(46+n.length),cv=new DataView(cd.buffer),s16=(p,x)=>cv.setUint16(p,x,true),s32=(p,x)=>cv.setUint32(p,x,true);s32(0,0x02014b50);s16(4,20);s16(6,20);s16(8,0x800);s16(10,0);s16(12,time);s16(14,date);s32(16,crc);s32(20,data.length);s32(24,data.length);s16(28,n.length);s32(42,offset);cd.set(n,46);
    records.push(local,data);central.push(cd);offset+=local.length+data.length;
  }
  const cdSize=central.reduce((s,a)=>s+a.length,0);if(offset+cdSize+22>U32)throw new Error('O ZIP ultrapassaria o limite de 4 GB.');
  const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,cdSize,true);v.setUint32(16,offset,true);return new Blob([...records,...central,end],{type:'application/zip'});
}
function download(blob,name){const url=URL.createObjectURL(blob),a=el('a','');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);}
function showResult(blob,name,txt){state.result={blob,name};$('result').hidden=false;$('result-text').textContent=name+' · '+filesize(blob.size);notify(txt,'success');download(blob,name);}
$('redownload').onclick=()=>{if(state.result)download(state.result.blob,state.result.name);};
$('run').onclick=async()=>{
  if(state.busy||$('run').disabled)return;
  const merge=state.tab==='merge',rows=[...list()],plan=merge?null:splitPlan();if(!merge&&plan.error)return;
  const shouldAttach=merge&&$('attach-originals').checked,originals=shouldAttach?rows:[];
  const passthrough=merge?rows.length===1&&!shouldAttach:plan.groups.length===1&&whole(rows[0],plan.groups[0]);
  if(!passthrough&&!await confirmRisk(rows,shouldAttach))return;
  const filename=safeName($('output-name').value.replace(/\.(pdf|zip)$/i,''),merge?'PDFs_unidos':'PDF_separado');
  invalidate();setBusy(true);setProgress(0);
  try{
    if(merge){
      notify('Copiando e verificando as páginas…','working');
      const segments=rows.map(row=>({row,indices:Array.from({length:row.pages},(_,i)=>i)}));
      const bytes=await makePdf(segments,originals,p=>setProgress(Math.round(p*100)));
      showResult(new Blob([bytes],{type:'application/pdf'}),filename+'.pdf',passthrough?'Arquivo original baixado sem nenhuma alteração.':fmt(segments.reduce((s,a)=>s+a.indices.length,0))+' páginas reunidas e verificadas.'+(shouldAttach?' Originais incorporados e verificados.':''));
    }else{
      const groups=plan.groups,entries=[],width=Math.max(3,String(groups.length).length);
      for(let i=0;i<groups.length;i++){
        notify('Gerando e verificando PDF '+fmt(i+1)+' de '+fmt(groups.length)+'…','working');
        const bytes=await makePdf([{row:rows[0],indices:groups[i]}],[],p=>setProgress(Math.round((i+p)/groups.length*95)));
        entries.push({data:bytes,name:filename+'_'+String(i+1).padStart(width,'0')+'.pdf'});await tick();
      }
      if(groups.length===1)showResult(new Blob([entries[0].data],{type:'application/pdf'}),filename+'.pdf',passthrough?'Arquivo original baixado sem nenhuma alteração.':fmt(plan.total)+' páginas extraídas e verificadas.');
      else {notify('Montando ZIP sem compressão…','working');await tick();const zip=buildZip(entries);showResult(zip,filename+'.zip',fmt(groups.length)+' PDFs gerados e verificados.');}
    }
    setProgress(100);
  }catch(e){console.error(e);notify('A operação foi interrompida. Nenhum resultado parcial foi baixado. '+(e?.message||'Não foi possível gerar o PDF.'),'error');}
  finally{$('progress').hidden=true;setBusy(false);}
};
render();
