/* Native DOCX export: original school template, XML-safe substitution. */
const xmlEscape=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function assertOriginalWordLayout(original,modified,number){
 // The application is a data filler, never a page/table reformatter.
 const count=(xml,tag)=>(xml.match(new RegExp('<w:'+tag+'(?=[\\s>])','g'))||[]).length;
 for(const tag of ['p','pPr','tbl','tblPr','tr','trPr','tc','tcPr','sectPr','tblGrid','gridCol']){
  if(count(original,tag)!==count(modified,tag))throw Error('附件'+number+'原版'+tag+'结构发生变化，已拒绝导出');
 }
 const properties=(xml,tag)=>[...xml.matchAll(new RegExp('<w:'+tag+'(?:\\s[^>]*)?>[\\s\\S]*?</w:'+tag+'>','g'))].map(m=>m[0]).join('');
 for(const tag of ['pPr','tblPr','trPr','tcPr','sectPr']){
  if(properties(original,tag)!==properties(modified,tag))throw Error('附件'+number+'原版'+tag+'版式发生变化，已拒绝导出');
 }
}
// School attachment 2 is one A4 page. Hide only unused template rows to keep
// the original columns, borders, instructions, signatures and footer on-page.
const ATTACHMENT2_PAGE_SIZE=6;
function prepareAttachment2Page(xml,values){
 const count=Object.keys(values).filter(k=>/^seq[1-9][0-9]*$/.test(k)&&String(values[k]??'').trim()).length;
 if(count<1||count>ATTACHMENT2_PAGE_SIZE)throw Error('附件2每页仅支持1至'+ATTACHMENT2_PAGE_SIZE+'名学生，请按页导出');
 let trimmed=0;
 xml=xml.replace(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g,row=>{
  const m=row.match(/\{\{seq([1-9][0-9]*)\}\}/);
  if(!m||Number(m[1])<=count)return row;
  trimmed++;return '';
 });
 if(trimmed!==10-count)throw Error('附件2表格模板与预期不符，为防止版式错乱已停止导出');
 // The class name already ends in 班; don't print a duplicate 班 in the title.
 if(String(values.className||'').trim().endsWith('班'))
  xml=xml.replace('{{className}} 班职业技能等级认定申报汇总表','{{className}}职业技能等级认定申报汇总表');
 return xml;
}
async function ensureAttachment2Footer(zip,xml){
 // School-provided DOC has a centered —7— in its footer.
 if(zip.file('word/footerSchool2.xml'))return xml;
 const relationship='word/_rels/document.xml.rels';
 const relfile=zip.file(relationship);
 if(!relfile)throw Error('附件2缺少原始Word关系文件');
 let rel=await relfile.async('string');
 const id='rIdSchoolFooter2';
 if(rel.includes('Id="'+id+'"'))throw Error('附件2页脚关系冲突');
 rel=rel.replace('</Relationships>','<Relationship Id="'+id+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footerSchool2.xml"/></Relationships>');
 if(!rel.includes('Id="'+id+'"'))throw Error('附件2页脚写入失败');
 zip.file(relationship,rel);
 const path='[Content_Types].xml',typefile=zip.file(path);
 if(!typefile)throw Error('附件2缺少Word内容类型声明');
 let types=await typefile.async('string');
 if(!types.includes('/word/footerSchool2.xml'))
  types=types.replace('</Types>','<Override PartName="/word/footerSchool2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>');
 zip.file(path,types);
 const footer='<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="宋体" w:hAnsi="宋体" w:eastAsia="宋体"/><w:sz w:val="18"/></w:rPr><w:t>—7—</w:t></w:r></w:p></w:ftr>';
 zip.file('word/footerSchool2.xml',footer);
 const pattern=/<w:sectPr\b[^>]*>/;
 if(!pattern.test(xml))throw Error('附件2原始页面布局缺失');
 return xml.replace(pattern,m=>m+'<w:footerReference w:type="default" r:id="'+id+'"/>');
}
async function embedAttachment2Signatures(zip,xml,data){
 const relpath='word/_rels/document.xml.rels',relfile=zip.file(relpath);
 if(!relfile)throw Error('附件2缺少原始图片关系文件');
 let rel=await relfile.async('string');
 const ns='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 let found=0,images=0;
 xml=xml.replace(/<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g,run=>{
  const matched=run.match(/<w:t(?:\s[^>]*)?>\{\{signature([1-9][0-9]*)\}\}<\/w:t>/);
  if(!matched)return run;
  found++;
  const n=Number(matched[1]),image=data['signature'+n];
  if(!image)return run; // existing text substitution leaves unsigned cell blank
  if(!validWaiverImage(image))throw Error('附件2第'+n+'位学生签字图片无效，已停止生成');
  if(n>ATTACHMENT2_PAGE_SIZE)throw Error('附件2签字行数超出页面容量');
  images++;
  const id='rIdAttachment2Signature'+n;
  const path='word/media/attachment2_personal_'+n+'.jpeg';
  if(rel.includes('Id="'+id+'"'))throw Error('附件2签字图片关系重复');
  zip.file(path,image.split(',')[1],{base64:true});
  rel=rel.replace('</Relationships>','<Relationship Id="'+id+'" Type="'+ns+'/image" Target="media/attachment2_personal_'+n+'.jpeg"/></Relationships>');
  const originalStyle=run.match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0]||'';
  const drawing='<w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1220000" cy="420000"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="'+(1300+n)+'" name="Attachment2PersonalSignature'+n+'"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="attachment2_personal_'+n+'.jpeg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="'+ns+'" r:embed="'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1220000" cy="420000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>';
  return '<w:r>'+originalStyle+drawing+'</w:r>';
 });
 const expected=Object.keys(data).filter(k=>/^seq[1-9][0-9]*$/.test(k)&&String(data[k]??'').trim()).length;
 if(found!==expected)throw Error('附件2签字列结构数量异常，已拒绝生成');
 if(images){
  if(!rel.includes('rIdAttachment2Signature'))throw Error('附件2图片关系写入失败');
  zip.file(relpath,rel);
  const path='[Content_Types].xml',file=zip.file(path);
  if(!file)throw Error('附件2缺少文件类型定义');
  let types=await file.async('string');
  if(!/Extension="jpeg"/i.test(types))types=types.replace('</Types>','<Default Extension="jpeg" ContentType="image/jpeg"/></Types>');
  zip.file(path,types);
 }
 return xml;
}
async function fillWord(number,data,photo){
 if(![2,3,4].includes(number))throw Error('不支持此Word附件编号');
 const response=await fetch(number===4?'templates/attachment4_school_nobox.b64':'templates/attachment'+number+'.docx',{cache:'no-store'});
 if(!response.ok)throw Error('无法加载原版附件'+number);
 const z=number===4?await JSZip.loadAsync((await response.text()).trim(),{base64:true}):await JSZip.loadAsync(await response.arrayBuffer());
 const document=z.file('word/document.xml');if(!document)throw Error('附件'+number+'原始Word正文缺失');
 const original=await document.async('string');
 const structuralBaseline=number===2?await ensureAttachment2Footer(z,prepareAttachment2Page(original,data)):original;
 const date=String(data.waiverSignedAt||'').match(/^(\d{4})-(\d{2})-(\d{2})/);const payload=number===4?{...data,waiverDate:date?date[1]+'年'+Number(date[2])+'月'+Number(date[3])+'日':'____年__月__日'}:data;const withSignatures=number===2?await embedAttachment2Signatures(z,structuralBaseline,data):structuralBaseline;let xml=withSignatures.replace(/\{\{([A-Za-z0-9]+)\}\}/g,(_,key)=>xmlEscape(payload[key]));
 if(new DOMParser().parseFromString(xml,'application/xml').querySelector('parsererror'))throw Error('Word XML无效');
 if(number===4)xml=await signWaiverWord(z,xml,data);
 assertOriginalWordLayout(structuralBaseline,xml,number);
 z.file('word/document.xml',xml);
 if(photo){
  if(!/^data:image\/jpeg;base64,/.test(photo))throw Error('照片格式错误');
  const b=photo.split(',')[1];if(atob(b).length>=20000)throw Error('照片超过20KB');
  z.file('word/media/image1.jpg',b,{base64:true});
 }
 return z.generateAsync({type:'uint8array',compression:'DEFLATE',compressionOptions:{level:6}});
}
function filePart(s){return String(s??'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,100)}
function chineseDate(s,day=true){const m=/^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(s||'');return m?`${m[1]}年${Number(m[2])}月${day&&m[3]?Number(m[3])+'日':''}`:s||''}
async function nativeBundle(output){const fresh=await check(db.from('skill_forms').select('*').order('updated_at',{ascending:false}));const selected=fresh.filter(r=>['approved','locked'].includes(r.status)),a=selected.filter(r=>r.data.choice==='参加考试'),z=attachment5Zip();if(!selected.length)throw Error('暂无已审核记录');validateBatch(selected);const attachment2Signatures=await fetchAttachment2Signatures(a.map(r=>r.uid));const missingAttachment2=a.filter(r=>!attachment2SignatureOK(attachment2Signatures.get(r.uid)?.signature_data));const groups=new Map();for(const r of a){const d=r.data;if(!validID(d.id)||!d.photo)throw Error(d.name+'：身份证或照片不完整');const n=filePart(d.name)+'_'+d.id;const values={...d,birth:chineseDate(d.birth),enroll:chineseDate(d.enroll,false)};z.file('附件3考评表/'+n+'.docx',await bundleWord(3,values,d.photo));z.file('电子证件照/'+d.id+'.jpg',Uint8Array.from(atob(d.photo.split(',')[1]),x=>x.charCodeAt(0)));if(!groups.has(d.className))groups.set(d.className,[]);groups.get(d.className).push({...d,signature:attachment2Signatures.get(r.uid)?.signature_data||''})}for(const [name,list] of groups){for(let i=0;i<list.length;i+=ATTACHMENT2_PAGE_SIZE){const values={className:name,classSize:roster.filter(r=>r.class_name===name).length||'（实填）',count:list.length,total:''};list.slice(i,i+ATTACHMENT2_PAGE_SIZE).forEach((d,j)=>{for(const [k,v] of Object.entries({...d,seq:i+j+1,fee:''}))values[k+(j+1)]=v});z.file(`附件2班级汇总/${filePart(name)}_${Math.floor(i/ATTACHMENT2_PAGE_SIZE)+1}.docx`,await bundleWord(2,values))}}for(const r of selected.filter(r=>r.data.choice==='自愿放弃'))z.file('附件4告知书/'+filePart(r.data.name)+'_'+filePart(r.data.id)+'.docx',await bundleWord(4,r.data));if(a.length){const f=await attachment5File(a);z.file(f.name,f.bytes);}if(missingAttachment2.length)z.file('附件2_待本人补签名单.txt','以下学生尚未完成附件2本人签字，汇总表签字栏保持空白，请通知本人补签后重新导出：\n'+missingAttachment2.map(r=>r.data.name+'（'+r.data.className+'）').join('\n'));const counts={roster:roster.length,submitted:fresh.length,approved:selected.length,participants:a.length,waived:selected.filter(r=>r.data.choice==='自愿放弃').length,exempt:selected.filter(r=>r.data.choice==='已有证书免申报').length};const records=roster.map(x=>{const r=fresh.find(y=>y.uid===x.uid);return [x.name,x.student_no,x.class_name,r?.data.choice||'',r?.status||'未提交']});const safeCell=v=>'"'+String(v??'').replace(/^[\s]*[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"';z.file('内部核对/全班报名状态.csv','\uFEFF'+[['姓名','学籍号','班级','报名意向','审核状态'],...records].map(r=>r.map(safeCell).join(',')).join('\r\n'));z.file('内部核对/人数核对.txt',`班级人数：${counts.roster}\n已提交：${counts.submitted}\n未提交：${counts.roster-counts.submitted}\n已审核或锁定：${counts.approved}\n待处理：${counts.submitted-counts.approved}\n已审核参加：${counts.participants}\n已审核放弃：${counts.waived}\n已审核免申报：${counts.exempt}\n仅供班主任内部核对；未审核记录不进入正式附件。`);await addOriginalTemplatesToZip(z);z.file('打印说明.txt','附件3每人打印两份；附件2每6人一页，签字栏自动嵌入已保存的本人手写签字；未签字的单元格留空，需补签后重新导出。系部盖章、班主任签字等其他程序按学校要求完成。本次系统不涉及缴费，费用栏留空；附件4双签独立保存；附件5需复核。');showMaterialSave(output,new Blob([await z.generateAsync()],{type:'application/zip'}),'职业技能认定_整班报名材料.zip');if(missingAttachment2.length){const warning=document.createElement('p');warning.style.color='#a05212';warning.textContent='注意：'+missingAttachment2.length+' 名学生尚未完成附件2本人签字，压缩包含待补签名单。请补签后重新导出正式材料。';output.append(warning);}}

const ORIGINAL_TEMPLATES=[{number:2,ext:'docx'},{number:3,ext:'docx'},{number:4,ext:'docx',schoolCopy:true},{number:5,ext:'xls'}];
async function fetchOriginalTemplate(number,ext){
 const response=await fetch('templates/attachment'+number+'.'+ext,{cache:'no-store'});
 if(!response.ok)throw Error('学校原始附件'+number+'模板加载失败');
 const bytes=new Uint8Array(await response.arrayBuffer());
 if(number===5){const magic=[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1];if(!magic.every((v,i)=>bytes[i]===v))throw Error('原始附件5文件不是有效的XLS二进制模板');}
 else if(!(bytes[0]===0x50&&bytes[1]===0x4b))throw Error('原始附件'+number+'不是DOCX文件');
 return bytes;
}
async function addOriginalTemplatesToZip(zip){
 for(const {number,ext,schoolCopy} of ORIGINAL_TEMPLATES){const bytes=schoolCopy?new Uint8Array(await (async()=>{const response=await fetch('templates/attachment4_school.docx',{cache:'no-store'});if(!response.ok)throw Error('无法加载附件4学校版式固定签名母版');return response.arrayBuffer()})()):await fetchOriginalTemplate(number,ext);zip.file('原始空白模板/附件'+number+(schoolCopy?'_按学校原件制作的固定签名母版':'_原件')+'.'+ext,bytes);}
}
async function downloadOriginalTemplates(){
 if(member.role!=='teacher')throw Error('仅班主任可下载原始模板');
 const box=$('originalTemplatesResult'),btn=$('originalTemplates');btn.disabled=true;box.textContent='正在读取学校原始附件…';
 try{const zip=attachment5Zip();await addOriginalTemplatesToZip(zip);showMaterialSave(box,new Blob([await zip.generateAsync()],{type:'application/zip'}),'附件2_3_5原模板及附件4固定签字母版.zip')}
 catch(e){box.textContent='原始模板下载失败：'+(e.message||String(e));}
 finally{btn.disabled=false;}
}
async function downloadOriginal5(){
 if(member.role!=='teacher')throw Error('仅班主任可下载原始附件5');
 const box=$('original5Result'),btn=$('original5');btn.disabled=true;box.textContent='正在读取原版XLS文件…';
 try{const bytes=await fetchOriginalTemplate(5,'xls');showMaterialSave(box,new Blob([bytes],{type:'application/vnd.ms-excel'}),'附件5_学校原始空白模板_未填数据.xls')}
 catch(e){box.textContent='原版XLS下载失败：'+(e.message||String(e));}
 finally{btn.disabled=false;}
}

function attachment5Row(d){const date=v=>String(v??'').replace(/-/g,'');return [d.name,'1',String(d.id??''),d.gender==='男'?'1':d.gender==='女'?'2':'',date(d.birth),d.nationCode,d.eduCode,d.homeProvince,d.homeCity,d.province,d.city,String(d.phone??''),date(d.enroll),date(d.graduate),d.department,d.major,d.email]}

// Standards-based OOXML fallback; never disguise XLSX as legacy XLS.
const A5_HEADERS=['姓名','证件类型','证件号码','性别','出生日期','民族','文化程度','户籍省','户籍市','所在省','所在市','联系电话','入学时间','毕业时间','所在院系','所学专业','邮箱'];
async function build5Fallback(data=participants(),reviewOnly=false){
 if(!reviewOnly)validateAttachment5(data);
 const sheets=[['报名信息',[['职业技能等级认定报名信息汇总表（核对稿）'],A5_HEADERS,...data.map(r=>attachment5Row(r.data))]],['编码字典',[['类型','名称','编码'],['证件类型','居民身份证','1'],['性别','男','1'],['性别','女','2'],...Object.entries(SKILL_DICT.nation).map(([n,c])=>['民族',n,c]),...Object.entries(SKILL_DICT.education).map(([n,c])=>['文化程度',n,c])]]];
 const z=attachment5Zip(), ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg='http://schemas.openxmlformats.org/package/2006/relationships';
 z.file('[Content_Types].xml',`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
 z.file('_rels/.rels',`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
 z.file('xl/workbook.xml',`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map(([n],i)=>`<sheet name="${n}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`);
 z.file('xl/_rels/workbook.xml.rels',`<Relationships xmlns="${pkg}">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}</Relationships>`);
 sheets.forEach(([name,rows],i)=>{const cols=i===0?'<cols>'+A5_HEADERS.map((_,j)=>`<col min="${j+1}" max="${j+1}" width="${[2,11,14,15,16].includes(j)?25:16}" customWidth="1"/>`).join('')+'</cols>':'';z.file(`xl/worksheets/sheet${i+1}.xml`,`<worksheet xmlns="${ns}">${cols}<sheetData>${rows.map((r,j)=>`<row r="${j+1}">${r.map((v,k)=>`<c r="${String.fromCharCode(65+k)}${j+1}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData>${i===0?'<mergeCells count="1"><mergeCell ref="A1:Q1"/></mergeCells>':''}</worksheet>`)});
 return z.generateAsync();
}
function validateAttachment5(selected){
 if(!selected.length)throw Error('暂无审核通过且参加考试的学生');
 const seen=new Set();
 for(const r of selected){const d=r.data;if(!['approved','locked'].includes(r.status)||d.choice!=='参加考试')throw Error('正式导出仅限审核通过的参加考试学生');checkExportRow(d);if(seen.has(d.id))throw Error('身份证号码重复：'+d.name);seen.add(d.id);}
}
// Independent ZIP (stored entries): avoids CDN, JSZip and network dependency.
function attachment5Zip(){
 const entries=[],encoder=new TextEncoder();
 const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0});
 const crc=b=>{let c=0xffffffff;for(const x of b)c=(c>>>8)^table[(c^x)&255];return (c^0xffffffff)>>>0;};
 return {file(name,xml){entries.push([encoder.encode(name),xml instanceof Uint8Array?xml:encoder.encode(xml)]);},async generateAsync(){
 const parts=[],central=[];let offset=0,centralSize=0;
 for(const [name,data] of entries){const sum=crc(data),local=new Uint8Array(30+name.length),l=new DataView(local.buffer);l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x0800,true);l.setUint16(12,33,true);l.setUint32(14,sum,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,name.length,true);local.set(name,30);parts.push(local,data);
 const cd=new Uint8Array(46+name.length),d=new DataView(cd.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x0800,true);d.setUint16(14,33,true);d.setUint32(16,sum,true);d.setUint32(20,data.length,true);d.setUint32(24,data.length,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);cd.set(name,46);central.push(cd);centralSize+=cd.length;offset+=local.length+data.length;}
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 const result=new Uint8Array(offset+centralSize+22);let pos=0;for(const part of [...parts,...central,end]){result.set(part,pos);pos+=part.length;}return result;
 }};
}
async function attachment5File(selected=participants()){
 validateAttachment5(selected);
 if(typeof XLSX==='undefined'||!XLSX.read||!XLSX.write)throw Error('原始XLS填充组件未加载。请检查网络后刷新，或先下载核对稿；不能把核对稿当成原始模板。');
 const original=await fetchOriginalTemplate(5,'xls');
 const source=XLSX.read(original,{type:'array',cellStyles:true,cellDates:false,raw:true});
 // Legacy WPS XLS contains unsupported OLE property type 19; drop metadata only, never the worksheets.
 delete source.Props;delete source.Custprops;
 const sheet=source.Sheets['Sheet1'],dict=source.Sheets['字典'];
 if(!sheet||!dict)throw Error('学校原版附件5缺少Sheet1或字典工作表，已取消导出');
 const headers=A5_HEADERS;
 for(let col=0;col<headers.length;col++){
  const address=XLSX.utils.encode_cell({r:1,c:col});
  if(String(sheet[address]?.v??'').trim()!==headers[col])throw Error('原版附件5列名发生变化：'+headers[col]);
 }
 if(String(sheet['A1']?.v??'').indexOf('职业技能等级认定报名信息汇总表')<0)throw Error('附件5标题校验失败');
 // Row 1 = original title; row 2 = original headings; row 3 = school's sample.
 // Rows 4..87 are blank formatted rows; write only those data cells.
 if(selected.length>84)throw Error('学校原始附件5预留84名学生，超出容量，不能破坏原模板');
 const sample=Object.fromEntries(['A3','C3','F3','Q3'].map(k=>[k,JSON.stringify(sheet[k]||null)]));
 const originalMerge=JSON.stringify(sheet['!merges']||[]);
 const widths=a=>JSON.stringify((a||[]).slice(0,17).map(v=>[v?.width??null,v?.wch??null,v?.wpx??null]));
 const originalWidths=widths(sheet['!cols']),originalRows=(sheet['!rows']||[]).length;
 const dictionaryRef=dict['!ref'];
 for(let i=0;i<selected.length;i++){
  const row=attachment5Row(selected[i].data);
  if(row.length!==17)throw Error('附件5字段数量错误');
  for(let j=0;j<17;j++){
   const addr=XLSX.utils.encode_cell({r:i+3,c:j});
   // Reuse the original blank styled cell; never replace the workbook/sheet.
   const sampleCell=sheet[XLSX.utils.encode_cell({r:2,c:j})]||{};
   const cell=sheet[addr]||{};
   if(cell.f)throw Error('附件5数据区存在公式，不允许覆盖：'+addr);
   if(cell.s===undefined&&sampleCell.s!==undefined)cell.s=sampleCell.s;
   cell.t='s';cell.v=String(row[j]??'');delete cell.w;delete cell.h;
   sheet[addr]=cell;
  }
 }
 const bytes=new Uint8Array(XLSX.write(source,{bookType:'biff8',type:'array',cellStyles:true,compression:false}));
 const magic=[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1];
 if(!magic.every((x,i)=>bytes[i]===x))throw Error('生成的附件5不是有效的旧版XLS');
 const check=XLSX.read(bytes,{type:'array',cellStyles:true,cellDates:false});
 const verified=check.Sheets['Sheet1'],dict2=check.Sheets['字典'];
 if(!verified||!dict2||dict2['!ref']!==dictionaryRef)throw Error('附件5字典工作表校验失败');
 if(JSON.stringify(verified['!merges']||[])!==originalMerge)throw Error('附件5合并单元格校验失败');
 if(widths(verified['!cols'])!==originalWidths||(verified['!rows']||[]).length!==originalRows)throw Error('附件5实际报名列宽或行高结构发生变化');
 for(const [k,v] of Object.entries(sample))if(JSON.stringify(verified[k]||null)!==v){
  // BIFF writer may adjust cell style metadata; check the sample value and type separately.
  const a=sheet[k],b=verified[k];if(String(a?.v??'')!==String(b?.v??''))throw Error('附件5原范例单元格被改变：'+k);
 }
 for(let i=0;i<selected.length;i++){
  const values=attachment5Row(selected[i].data);
  for(let j=0;j<17;j++){
   const addr=XLSX.utils.encode_cell({r:i+3,c:j});
   if(String(verified[addr]?.v??'')!==String(values[j]??''))throw Error('附件5填写后核对失败：'+addr);
  }
 }
 return {name:'附件5_学校原始格式_已审核报名信息.xls',bytes,mime:'application/vnd.ms-excel'};
}
async function prepareAttachment5(reviewOnly=false){
 const output=$('attachment5Result');if(!output)return;
 const old=output.querySelector('a');if(old?.href?.startsWith('blob:'))URL.revokeObjectURL(old.href);
 output.textContent='正在生成 Excel 文件…';
 const buttons=[$('export5'),$('export5Review')].filter(Boolean);buttons.forEach(b=>b.disabled=true);
 try{
 const fresh=await check(db.from('skill_forms').select('*').order('updated_at',{ascending:false}));
 const selected=fresh.filter(r=>r.data?.choice==='参加考试'&&(reviewOnly||['approved','locked'].includes(r.status)));
 if(!selected.length)throw Error(reviewOnly?'暂无已提交的参加考试记录':'暂无已审核通过的参加考试记录，请先审核或选择核对稿');
 const file=reviewOnly?{name:'附件5_全部报名信息_待核对.xlsx',bytes:await build5Fallback(selected,true),mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}:await attachment5File(selected);
 const {bytes,name}=file;
 const url=URL.createObjectURL(new Blob([bytes],{type:file.mime}));
 output.replaceChildren();const p=document.createElement('p');p.textContent='已生成 '+selected.length+' 人的Excel核对稿，请点击下面链接保存。';const link=document.createElement('a');link.href=url;link.download=name;link.textContent='点击下载 '+name;link.style.cssText='display:inline-block;padding:12px 16px;background:#16786e;color:white;border-radius:8px;text-decoration:none;overflow-wrap:anywhere';output.append(p,link);
 }catch(e){output.textContent='附件5生成失败：'+(e.message||String(e))+'。如为字段校验问题，可先下载全部报名核对稿检查。';}
 finally{buttons.forEach(b=>b.disabled=false)}
}

async function exportRegistrationInfo(){
 if(member.role!=='teacher')throw Error('仅班主任可下载全班核对信息');
 const fresh=await check(db.from('skill_forms').select('*').order('updated_at',{ascending:false}));
 if(!fresh.length)throw Error('暂无已提交的报名信息');
 const columns=fields.map(([k,label])=>[k,label]);
 const state={submitted:'待审核',returned:'已退回',approved:'已审核',locked:'已锁定'};
 const header=['审核状态',...columns.map(x=>x[1])];
 const data=fresh.map(r=>[state[r.status]||r.status,...columns.map(([k])=>String(r.data?.[k]??''))]);
 rosterCSV([header,...data],'全班已提交报名信息_内部核对.csv');
}
async function downloadMaterialCategory(kind){
 if(!['assessment','waiver','photos'].includes(kind))throw Error('未知材料类别');
 const selected=kind==='waiver'?approved().filter(r=>r.data.choice==='自愿放弃'):participants();
 if(!selected.length)throw Error(kind==='waiver'?'暂无审核通过的自愿放弃学生，附件4需要学生与家长签署后提交并审核':'暂无该类别的已审核记录');
 validateBatch(selected);
 const z=new JSZip();
 for(const r of selected){const d=r.data,n=filePart(d.name)+'_'+filePart(d.studentNo);
 if(kind==='assessment')z.file(n+'.docx',await fillWord(3,{...d,birth:chineseDate(d.birth),enroll:chineseDate(d.enroll,false)},d.photo));
 else if(kind==='waiver')z.file(n+'.docx',await fillWord(4,d));
 else z.file(d.id+'.jpg',d.photo.split(',')[1],{base64:true});
 }
 const names={assessment:'附件3考评表',waiver:'附件4告知书',photos:'电子证件照'};
 download(await z.generateAsync({type:'blob'}),names[kind]+'_'+filePart(member.class_name)+'.zip');
}

async function personalMaterial(r,kind){
 if(member.role!=='teacher'||!['approved','locked'].includes(r.status))throw Error('请先审核通过再导出材料');
 if(kind==='5')validateAttachment5([r]);else validateReview(r);
 const d=r.data,n=filePart(d.name),word='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
 if(d.choice==='参加考试'){
  if(kind==='2'){const signatures=await fetchAttachment2Signatures([r.uid]);const values={className:d.className,classSize:roster.length,count:1,total:''};for(const [k,v] of Object.entries({...d,seq:1,fee:'',signature:signatures.get(r.uid)?.signature_data||''}))values[k+'1']=v;return {name:'附件2_个人申报汇总_'+n+'.docx',bytes:await fillWord(2,values),mime:word};}
  if(kind==='3')return {name:'附件3_考评表_'+n+'.docx',bytes:await fillWord(3,{...d,birth:chineseDate(d.birth),enroll:chineseDate(d.enroll,false)},d.photo),mime:word};
  if(kind==='5'){const file=await attachment5File([r]);return {...file,name:file.name.replace(/(\.[^.]+)$/,'_'+n+'$1')};}
  if(kind==='photo')return {name:d.id+'.jpg',bytes:Uint8Array.from(atob(d.photo.split(',')[1]),x=>x.charCodeAt(0)),mime:'image/jpeg'};
 }else if(d.choice==='自愿放弃'&&kind==='4')return {name:'附件4_告知书_'+n+'.docx',bytes:await fillWord(4,d),mime:word};
 else if(d.choice==='已有证书免申报'&&kind==='record')return {name:'免申报核对_'+n+'.txt',bytes:new TextEncoder().encode('姓名：'+d.name+'\n班级：'+d.className+'\n学籍号：'+d.studentNo+'\n原工种：'+(d.oldJob||'')+'\n原等级：'+(d.oldLevel||'')+'\n原证书：'+(d.oldCert||'')+'\n仅供内部核对。'),mime:'text/plain;charset=utf-8'};
 throw Error('该报名意向不适用此附件');
}
function personalKinds(d){return d.choice==='参加考试'?['2','3','5','photo']:d.choice==='自愿放弃'?['4']:d.choice==='已有证书免申报'?['record']:[];}
async function downloadPersonalMaterial(r,kind,output){
 // Re-read to avoid exporting a record that has since been returned or edited.
 const fresh=await check(db.from('skill_forms').select('*').eq('uid',r.uid).single());
 if(fresh.updated_at!==r.updated_at)throw Error('报名记录已变化，请刷新后重新查看');
 if(kind==='all'){const z=attachment5Zip(),kinds=personalKinds(fresh.data);if(!kinds.length)throw Error('无适用材料');for(const k of kinds){let f;try{f=await personalMaterial(fresh,k)}catch(e){throw Error('材料 '+k+' 生成失败：'+(e.message||String(e)))}z.file(f.name,f.bytes);}z.file('使用说明.txt','附件2个人版仅供核对，正式申报使用整班汇总。附件2学生本人已在线签署的笔迹将自动嵌入签字栏，未补签的仍为空白；系部审核、班主任签字及盖章须按学院规定完成。附件3打印两份。附件5须核对，费用栏留空。');showMaterialSave(output,new Blob([await z.generateAsync()],{type:'application/zip'}),filePart(fresh.data.name)+'_个人报名材料.zip');}
 else {const f=await personalMaterial(fresh,kind);showMaterialSave(output,new Blob([f.bytes],{type:f.mime}),f.name);}
}

const materialLabels={'2':'附件2 · 个人汇总及本人签字','3':'附件3 · 考评表','4':'附件4 · 告知书','5':'附件5 · 报名信息','photo':'电子证件照','record':'免申报核对记录'};
function previewTable(headers,records){const wrap=document.createElement('div');wrap.className='scroll';const table=document.createElement('table');table.style.cssText='border-collapse:collapse;width:100%;font-size:14px';const head=table.createTHead().insertRow();for(const label of headers){const th=document.createElement('th');th.textContent=label;th.style.cssText='background:#edf6f5;border:1px solid #d6e3e5;padding:9px;white-space:nowrap';head.append(th)}const body=table.createTBody();for(const values of records){const row=body.insertRow();for(const value of values){const cell=row.insertCell();cell.textContent=String(value??'');cell.style.cssText='border:1px solid #d6e3e5;padding:9px;white-space:normal;overflow-wrap:anywhere';}}wrap.append(table);return wrap;}
async function previewWord(kind,r,target){
 const d=r.data;let values={...d,birth:chineseDate(d.birth),enroll:chineseDate(d.enroll,false)};
 if(kind==='2'){const signatureMap=await fetchAttachment2Signatures([r.uid]);values={className:d.className,classSize:roster.length,count:1,total:''};for(const [k,v] of Object.entries({...d,seq:1,fee:'',signature:signatureMap.get(r.uid)?.signature_data||''}))values[k+'1']=v;}
 const jpg=/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(d.photo||'')&&kind==='3'?d.photo:null;
 const bytes=await fillWord(Number(kind),values,jpg);
 const z=await JSZip.loadAsync(bytes);const file=z.file('word/document.xml');if(!file)throw Error('Word模板正文缺失');
 const xml=new DOMParser().parseFromString(await file.async('string'),'application/xml');if(xml.querySelector('parsererror'))throw Error('无法解析Word正文');
 const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const children=(node,name)=>Array.from(node?.children||[]).filter(x=>x.namespaceURI===ns&&x.localName===name);
 const first=(node,name)=>children(node,name)[0];
 const val=(node,name='val')=>node?.getAttributeNS(ns,name)??node?.getAttribute('w:'+name);
 let photoPlaced=false;
 function paragraph(p){const el=document.createElement('p');el.style.cssText='margin:5px 0;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere';const align=val(first(first(p,'pPr'),'jc'));if(['center','right','left','justify'].includes(align))el.style.textAlign=align;const runs=Array.from(p.getElementsByTagNameNS(ns,'r'));for(const run of runs){const span=document.createElement('span');const prop=first(run,'rPr');if(first(prop,'b')&&val(first(prop,'b'))!=='0')span.style.fontWeight='bold';if(first(prop,'i'))span.style.fontStyle='italic';for(const child of Array.from(run.children)){if(child.localName==='t')span.append(document.createTextNode(child.textContent||''));else if(child.localName==='tab')span.append(document.createTextNode('　'));else if(child.localName==='br')span.append(document.createElement('br'));else if(jpg&&!photoPlaced&&['drawing','pict'].includes(child.localName)){const image=document.createElement('img');image.src=jpg;image.alt='学生证件照';image.style.cssText='width:85px;max-width:100%;height:auto;display:block;margin:6px auto';span.append(image);photoPlaced=true;}}el.append(span);}if(!el.textContent&&!el.querySelector('img'))el.append(document.createTextNode('　'));return el;}
 function wordTable(node){const wrap=document.createElement('div');wrap.className='scroll';const table=document.createElement('table');table.style.cssText='border-collapse:collapse;width:100%;font-size:13px;table-layout:auto';const active=new Map();let rowIndex=0;for(const tr of children(node,'tr')){const row=table.insertRow();let col=Number(val(first(first(tr,'trPr'),'gridBefore')))||0;const next=new Map();for(const tc of children(tr,'tc')){const prop=first(tc,'tcPr'),span=Math.max(1,Number(val(first(prop,'gridSpan')))||1),merge=first(prop,'vMerge'),restart=val(merge)==='restart';if(merge&&!restart&&active.has(col)){const prior=active.get(col);prior.rowSpan++;for(let k=0;k<span;k++)next.set(col+k,prior);}else{const cell=row.insertCell();cell.colSpan=span;cell.style.cssText='border:1px solid #81939b;padding:6px;white-space:normal;vertical-align:middle;overflow-wrap:anywhere';for(const p of children(tc,'p'))cell.append(paragraph(p));if(merge)for(let k=0;k<span;k++)next.set(col+k,cell);}col+=span;}active.clear();for(const [k,v] of next)active.set(k,v);rowIndex++;}wrap.append(table);return wrap;}
 const body=xml.getElementsByTagNameNS(ns,'body')[0];if(!body)throw Error('Word正文为空');
 for(const node of Array.from(body.children)){if(node.localName==='p')target.append(paragraph(node));else if(node.localName==='tbl')target.append(wordTable(node));}
 if(jpg&&!photoPlaced){const image=document.createElement('img');image.src=jpg;image.alt='学生证件照';image.style.cssText='width:85px;height:auto';target.append(image);}
}
async function previewPersonalMaterial(r,kind,target){
 if(member.role!=='teacher')throw Error('仅班主任可预览报名资料');
 const fresh=await check(db.from('skill_forms').select('*').eq('uid',r.uid).single());if(fresh.updated_at!==r.updated_at)throw Error('报名资料已变化，请重新进入审核详情');
 if(!personalKinds(fresh.data).includes(kind))throw Error('该报名意向不适用此材料');
 const d=fresh.data,title=document.createElement('h3'),note=document.createElement('p');title.textContent=materialLabels[kind]+' · 在线预览';note.style.color='#506277';note.textContent=kind==='5'?'下方为当前附件5导出字段与编码，横向滑动查看全部17列；实际打印以下载文件为准。':['2','3','4'].includes(kind)?'从原Word模板读取正文及表格内容，网页用于核对；字体、分页、页眉页脚及打印位置以下载文件为准。':'仅供班主任内部核对。';target.replaceChildren(title,note);
 if(kind==='5'){target.append(previewTable(A5_HEADERS,[attachment5Row(d)]));target.append(previewTable(['字段','当前值'],A5_HEADERS.map((h,i)=>[h,attachment5Row(d)[i]])));}
 else if(kind==='photo'){if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(d.photo||''))throw Error('尚无有效证件照');const image=document.createElement('img');image.src=d.photo;image.alt='电子证件照预览';image.style.cssText='width:180px;max-width:100%;height:auto;display:block;margin:12px 0';const meta=document.createElement('p');meta.textContent='JPG · '+atob(d.photo.split(',')[1]).length+' 字节';target.append(image,meta);}
 else if(kind==='record'){target.append(previewTable(['字段','当前值'],[['姓名',d.name],['班级',d.className],['学籍号',d.studentNo],['原工种',d.oldJob],['原等级',d.oldLevel],['原证书',d.oldCert]]));}
 else {const paper=document.createElement('div');paper.style.cssText='background:#fff;border:1px solid #dce5ec;border-radius:8px;padding:14px;overflow-wrap:anywhere;color:#182b40';target.append(paper);await previewWord(kind,fresh,paper);if(kind==='4')appendWaiverPreview(paper,d);if(kind==='2'){const s=(await fetchAttachment2Signatures([r.uid])).get(r.uid);const message=document.createElement('p');message.textContent=s&&attachment2SignatureOK(s.signature_data)?'附件2本人签字已保存，下载Word将自动写入对应签字栏。':'附件2尚未本人签字，当前Word签字栏留空，请通知学生补签。';paper.append(message);if(s&&attachment2SignatureOK(s.signature_data)){const pic=document.createElement('img');pic.src=s.signature_data;pic.alt='学生本人签字';pic.style.cssText='width:230px;max-width:100%;height:auto';paper.append(pic);}}}
}
function wirePersonalMaterials(r){
 const b=$('singleExport');if(!b)return;const legacy=$('singlePreview');if(legacy)legacy.hidden=true;const legacyArea=$('singlePreviewArea');if(legacyArea)legacyArea.hidden=true;
 const area=document.createElement('div');area.style.cssText='display:grid;gap:8px;margin:12px 0';b.before(area);
 const output=document.createElement('div');output.setAttribute('role','status');area.after(output);
 const preview=document.createElement('div');preview.setAttribute('aria-live','polite');preview.hidden=true;preview.style.cssText='margin:14px 0;padding:14px;border:1px solid #dce5ec;border-radius:10px';output.after(preview);
 const kinds=personalKinds(r.data),enabled=['approved','locked'].includes(r.status);
 b.hidden=true;
 function button(label,secondary=true){const item=document.createElement('button');item.type='button';item.textContent=label;if(secondary)item.className='secondary';return item;}
 async function runDownload(k){const buttons=[...area.querySelectorAll('[data-download]')];buttons.forEach(x=>x.disabled=true);clearMaterialSave(output);output.textContent='正在生成材料…';try{await downloadPersonalMaterial(r,k,output)}catch(e){output.textContent='下载失败：'+(e.message||String(e))}finally{buttons.forEach(x=>x.disabled=!enabled)}}
 for(const k of kinds){const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:8px 10px;border:1px solid #e3e9ee;border-radius:8px';const title=document.createElement('strong');title.textContent=materialLabels[k];title.style.flex='1 1 180px';const view=button('在线预览'),save=button('下载',false);save.dataset.download='true';save.disabled=!enabled;save.onclick=()=>runDownload(k);
 view.onclick=async()=>{const buttons=[...area.querySelectorAll('[data-preview]')];buttons.forEach(x=>x.disabled=true);preview.hidden=false;preview.textContent='正在读取预览…';try{await previewPersonalMaterial(r,k,preview)}catch(e){preview.textContent='预览失败：'+(e.message||String(e))}finally{const close=button('关闭预览');close.onclick=()=>{preview.hidden=true;preview.replaceChildren()};preview.prepend(close);buttons.forEach(x=>x.disabled=false);preview.scrollIntoView({block:'nearest',behavior:'smooth'});}};view.dataset.preview='true';row.append(title,view,save);area.append(row);}
 if(kinds.length){const all=button('一键下载全部适用材料 ZIP',false);all.dataset.download='true';all.disabled=!enabled;all.onclick=()=>runDownload('all');area.append(all);}
 const hint=document.createElement('p');hint.textContent=enabled?'可逐项预览、下载；附件2个人版仅供核对，正式申报使用整班材料。':'待审核资料可预览，审核通过后开放下载。';area.before(hint);
}

async function bundleWord(number,data,photo){try{return await fillWord(number,data,photo)}catch(e){throw Error('附件'+number+'生成失败：'+(e.message||String(e)));}}
function clearMaterialSave(output){if(!output)return;const old=output.querySelector('a');if(old?.href?.startsWith('blob:'))URL.revokeObjectURL(old.href);output.replaceChildren();}
function showMaterialSave(output,blob,name){if(!output)throw Error('下载区域不存在，请刷新页面');clearMaterialSave(output);const p=document.createElement('p');p.textContent='文件已生成，请点击下方链接保存。';const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;link.textContent='点击保存 '+name;link.style.cssText='display:inline-block;padding:12px 16px;background:#16786e;color:white;border-radius:8px;text-decoration:none;overflow-wrap:anywhere';output.append(p,link);}
async function prepareNativeBundle(){const b=$('zip'),output=$('bundleResult');if(b.disabled)return;b.disabled=true;clearMaterialSave(output);output.textContent='正在读取最新审核记录并生成全部材料…';try{await nativeBundle(output)}catch(e){output.textContent='整班打包失败：'+(e.message||String(e))+'。请先核对该附件或使用分类下载，未生成的材料不会冒充完整压缩包。';}finally{b.disabled=false}}

const WAIVER_VERSION='attachment4-2026-v1';
const WAIVER_TEXT=['根据鲁办发〔2019〕9号文件规定，技工院校取得相应等级职业资格（职业技能等级）证书的中级工班、高级工班、预备技师班毕业生在应征入伍、参加公务员招考、专业技术职称评审、执业资格考试、企事业单位招聘、“三支一扶”招募、确定工资起点标准、就业创业扶持等方面，分别按照中专、大专、本科毕业生享受相关待遇。','学院作为技工院校，坚持实行“双证”毕业制度，即“毕业证书+职业资格证书（或职业技能等级证书）,毕业生在获取毕业证书的同时，必须考取以职业能力为基础要求的国家职业资格证书或职业技能等级证书。本人进入学院学习后，班主任已向我及家长告知以上情况，但经本人慎重考虑，并经家长同意，本人不再参加职业技能等级认定考试，故请学院不要为我申报职业技能等级认定考试，即日起本人自愿放弃学院为本人提供职业技能等级认定考试的权利。'];
function validWaiverImage(s){if(typeof s!=='string'||s.length>60000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(s))return false;try{const b=atob(s.split(',')[1]);return b.length>=100&&b.charCodeAt(0)===255&&b.charCodeAt(1)===216&&b.charCodeAt(b.length-2)===255&&b.charCodeAt(b.length-1)===217}catch{return false}}
function validateWaiver(d){if(d.waiverVersion!==WAIVER_VERSION||d.studentConsent!==true||d.guardianConsent!==true)throw Error('附件4需要学生与家长分别阅读并确认');if(!validWaiverImage(d.studentSignature)||!validWaiverImage(d.guardianSignature)||d.studentSignature===d.guardianSignature)throw Error('附件4需要学生与家长分别亲笔签字');}
function wireWaiver(f,existing){
 const page=f.querySelectorAll('.wizard-page')[0]||f.querySelector('fieldset');if(!page)return;
 const panel=document.createElement('section');panel.style.cssText='padding:16px;margin:12px 0;border:1px solid #a9c9c5';panel.hidden=true;
 const title=document.createElement('h2');title.textContent='附件4 · 职业技能等级认定考试告知书';panel.append(title);const identity=document.createElement('p');identity.style.cssText='background:#edf6f5;padding:12px;border-radius:8px';identity.textContent='学生：'+(roster.find(x=>x.uid===me.id)?.name||'')+'　班级：'+member.class_name;panel.append(identity);
 for(const value of WAIVER_TEXT){const p=document.createElement('p');p.style.lineHeight='1.8';p.textContent=value;panel.append(p)}
 const hint=document.createElement('p');hint.textContent='请学生与家长本人分别阅读、确认并在下方签名板亲笔签字，不得代签。请将手机交给家长本人操作；签字记录提交后由班主任核验。';panel.append(hint);
 const pads={};
 for(const [key,label] of [['guardian','家长'],['student','学生']]){
 const block=document.createElement('div');block.style.cssText='border-top:1px solid #dce5ec;padding:12px 0';
 const h=document.createElement('h3');h.textContent=label+'签字';const confirmLabel=document.createElement('label'),consent=document.createElement('input');consent.type='checkbox';consent.style.cssText='width:auto;margin-right:8px';confirmLabel.append(consent,document.createTextNode(label==='guardian'?'本人为学生家长，已阅读告知书并同意学生自愿放弃考试。':'本人已阅读告知书，自愿放弃考试。'));
 const canvas=document.createElement('canvas');canvas.width=560;canvas.height=180;canvas.setAttribute('aria-label',label+'亲笔签名板');canvas.style.cssText='width:100%;max-width:560px;height:auto;display:block;touch-action:none;border:1px dashed #95a9b0;border-radius:6px;background:white';const ctx=canvas.getContext('2d');ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#152635';let active=null,ink=0,last;
 const white=()=>{ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ink=0;};white();
 const point=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height]};
 canvas.addEventListener('pointerdown',e=>{if(active!==null||!consent.checked)return;e.preventDefault();active=e.pointerId;canvas.setPointerCapture(e.pointerId);last=point(e);});
 canvas.addEventListener('pointermove',e=>{if(active!==e.pointerId)return;e.preventDefault();const p=point(e);ctx.beginPath();ctx.moveTo(...last);ctx.lineTo(...p);ctx.stroke();ink+=Math.hypot(p[0]-last[0],p[1]-last[1]);last=p;});
 const stop=e=>{if(active===e.pointerId)active=null};canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);canvas.addEventListener('lostpointercapture',stop);
 const clear=document.createElement('button');clear.type='button';clear.className='secondary';clear.textContent='清空重签';clear.onclick=white;
 consent.onchange=()=>{if(!consent.checked){active=null;white();}canvas.style.opacity=consent.checked?'1':'.5';};canvas.style.opacity='.5';
 block.append(h,confirmLabel,canvas,clear);panel.append(block);
 pads[key]={consent,read:()=>ink>=45?canvas.toDataURL('image/jpeg',.75):'',clear:white};
 }
 const status=document.createElement('p');status.setAttribute('role','alert');panel.append(status);const submit=document.createElement('button');submit.type='submit';submit.textContent='确认提交自愿放弃申请';panel.append(submit);page.append(panel);
 function update(){const show=f.elements.choice.value==='自愿放弃';panel.hidden=!show;submit.disabled=!show;if(!show)for(const p of Object.values(pads)){p.consent.checked=false;p.clear();}}
 f.elements.choice.addEventListener('change',update);update();
 f.collectWaiver=()=>{if(f.elements.choice.value!=='自愿放弃')return {};const d={waiverVersion:WAIVER_VERSION,studentConsent:pads.student.consent.checked,guardianConsent:pads.guardian.consent.checked,studentSignature:pads.student.read(),guardianSignature:pads.guardian.read()};try{validateWaiver(d);status.textContent='';return d}catch(e){status.textContent=e.message;throw e;}};
 if(existing?.choice==='自愿放弃'){const saved=document.createElement('details');saved.style.cssText='margin:12px 0;padding:12px;background:#edf6f5;border-radius:8px';const summary=document.createElement('summary');summary.textContent='查看上次已提交的签字与时间';saved.append(summary);appendWaiverPreview(saved,existing);const p=document.createElement('p');p.textContent='如需重新提交，学生和家长须重新阅读并亲笔签署。';saved.append(p);title.after(saved);}
}
async function signWaiverWord(zip,xml,data){
 if(!validWaiverImage(data.guardianSignature)||!validWaiverImage(data.studentSignature)||data.guardianSignature===data.studentSignature)return xml;
 if(!xml.includes('name="WaiverGuardian"')||!xml.includes('name="WaiverStudent"'))throw Error('附件4固定签字栏缺失，请刷新页面');
 for(const [file,key] of [['word/media/image1.jpg','guardianSignature'],['word/media/image2.jpg','studentSignature']]){
  if(!zip.file(file))throw Error('附件4'+key+'图片位置缺失，停止下载');
  zip.file(file,data[key].split(',')[1],{base64:true});
 }
 // Only substitute the two fixed-size images. No paragraph, font, position or page-break edits.
 return xml;
}
function appendWaiverPreview(target,d){
 const h=document.createElement('h3');h.textContent='在线签署记录';target.append(h);for(const [key,label] of [['guardianSignature','家长签字'],['studentSignature','学生签字']]){const p=document.createElement('p');p.textContent=label;target.append(p);if(validWaiverImage(d[key])){const img=document.createElement('img');img.src=d[key];img.alt=label;img.style.cssText='width:240px;max-width:100%;height:auto;border:1px solid #ddd';target.append(img)}else{p.append(document.createTextNode('：未签署'))}}const date=document.createElement('p');date.textContent='提交签署时间（北京时间）：'+(d.waiverSignedAt||'尚未签署');target.append(date);
}

function waiverSummary(target,d,status){
 const title=document.createElement('h3');title.textContent='附件4 · 已提交的自愿放弃申请';target.append(title);
 const identity=document.createElement('p');identity.textContent='学生：'+(d.name||'')+'　班级：'+(d.className||'');target.append(identity);
 const state=document.createElement('p');state.style.cssText='padding:10px 12px;background:#edf6f5;border-radius:8px;font-weight:600;color:#146e64';
 state.textContent=({submitted:'已提交，等待班主任审核',approved:'审核已通过',locked:'已审核并锁定',returned:'已退回修改，请核对后重新提交'}[status]||'申请已保存');
 target.append(state);
 appendWaiverPreview(target,d);
 const notice=document.createElement('details');notice.style.cssText='border-top:1px solid #dce5ec;padding:12px 0;margin-top:12px';
 const label=document.createElement('summary');label.textContent='查看已签署的告知书原文';notice.append(label);
 for(const value of WAIVER_TEXT){const p=document.createElement('p');p.style.lineHeight='1.8';p.textContent=value;notice.append(p);}
 target.append(notice);
}
function showReadOnlyWaiver(form,d,status,canEdit=false,note=''){
 const fs=form.querySelector('fieldset');if(fs)fs.hidden=true;
 const panel=document.createElement('section');panel.id='savedWaiver';panel.style.cssText='padding:16px;border:1px solid #a9c9c5;background:#fff;margin:12px 0';
 form.after(panel);waiverSummary(panel,d,status);
 if(note){const reason=document.createElement('p');reason.style.cssText='padding:10px;background:#fff5e9';reason.textContent='班主任退回原因：'+note;panel.append(reason);}
 if(canEdit){
  const hint=document.createElement('p');hint.textContent='签字记录已保存，无需重复签署。只有确实需要修改申请时，才重新签字并提交。';panel.append(hint);
  const edit=document.createElement('button');edit.type='button';edit.className='secondary';edit.textContent='修改申请 / 重新签署';panel.append(edit);
  edit.onclick=()=>{if(!confirm('原签字已保存。仅当确需修改时才重新签字并提交，确定进入修改？'))return;panel.hidden=true;fs.hidden=false;wireWaiver(form,d);const choice=form.elements.choice;choice.value='自愿放弃';choice.dispatchEvent(new Event('change',{bubbles:true}));fs.scrollIntoView({block:'start',behavior:'smooth'});};
 }else{const hint=document.createElement('p');hint.textContent='申请暂不可修改。如需更改，请联系班主任退回修改。';panel.append(hint);}
}
function wireWaiverReview(r){
 const d=r.data,approve=$('approve');if(!approve)return;
 const panel=document.createElement('div');panel.style.cssText='padding:14px;margin:12px 0;border:1px solid #a9c9c5;border-radius:8px;background:#f7faf9';
 const h=document.createElement('h3');h.textContent='自愿放弃申请 · 签署核验';panel.append(h);
 let valid=true,error='';try{validateWaiver(d);}catch(e){valid=false;error=e.message;}
 const status=document.createElement('p');status.textContent=valid?'学生及家长签字齐全，请核对是否由本人签署。':'签字或阅读确认不完整：'+error;status.style.color=valid?'#16786e':'#9b3a20';panel.append(status);
 appendWaiverPreview(panel,d);
 const note=document.createElement('p');note.textContent='线上签字图片不能单独证明签署者身份，班主任须核验真实意愿；纸质归档要求按学院规定执行。';panel.append(note);
 approve.before(panel);if(!valid){approve.disabled=true;if($('lock'))$('lock').disabled=true;}
}
