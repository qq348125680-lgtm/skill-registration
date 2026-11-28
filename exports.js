/* Native DOCX export: original school template, XML-safe substitution. */
const xmlEscape=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
async function fillWord(number,data,photo){const response=await fetch(`templates/attachment${number}.docx`);if(!response.ok)throw Error('无法加载附件'+number);const z=await JSZip.loadAsync(await response.arrayBuffer());let xml=await z.file('word/document.xml').async('string');xml=xml.replace(/\{\{([A-Za-z0-9]+)\}\}/g,(_,key)=>xmlEscape(data[key]));if(new DOMParser().parseFromString(xml,'application/xml').querySelector('parsererror'))throw Error('Word XML无效');z.file('word/document.xml',xml);if(photo){if(!/^data:image\/jpeg;base64,/.test(photo))throw Error('照片格式错误');const b=photo.split(',')[1];if(atob(b).length>=20000)throw Error('照片超过20KB');z.file('word/media/image1.jpg',b,{base64:true})}return z.generateAsync({type:'uint8array'});}
function filePart(s){return String(s??'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,100)}
function chineseDate(s,day=true){const m=/^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(s||'');return m?`${m[1]}年${Number(m[2])}月${day&&m[3]?Number(m[3])+'日':''}`:s||''}
async function nativeBundle(output){const fresh=await check(db.from('skill_forms').select('*').order('updated_at',{ascending:false}));const selected=fresh.filter(r=>['approved','locked'].includes(r.status)),a=selected.filter(r=>r.data.choice==='参加考试'),z=attachment5Zip();if(!selected.length)throw Error('暂无已审核记录');validateBatch(selected);const groups=new Map();for(const r of a){const d=r.data;if(!validID(d.id)||!d.photo)throw Error(d.name+'：身份证或照片不完整');const n=filePart(d.name)+'_'+d.id;const values={...d,birth:chineseDate(d.birth),enroll:chineseDate(d.enroll,false)};z.file('附件3考评表/'+n+'.docx',await bundleWord(3,values,d.photo));z.file('电子证件照/'+d.id+'.jpg',Uint8Array.from(atob(d.photo.split(',')[1]),x=>x.charCodeAt(0)));if(!groups.has(d.className))groups.set(d.className,[]);groups.get(d.className).push(d)}for(const [name,list] of groups){for(let i=0;i<list.length;i+=10){const values={className:name,classSize:roster.filter(r=>r.class_name===name).length||'（实填）',count:list.length,total:''};list.slice(i,i+10).forEach((d,j)=>{for(const [k,v] of Object.entries({...d,seq:i+j+1,fee:''}))values[k+(j+1)]=v});z.file(`附件2班级汇总/${filePart(name)}_${i/10+1}.docx`,await bundleWord(2,values))}}for(const r of selected.filter(r=>r.data.choice==='自愿放弃'))z.file('附件4告知书/'+filePart(r.data.name)+'_'+filePart(r.data.id)+'.docx',await bundleWord(4,r.data));if(a.length){const f=await attachment5File(a);z.file(f.name,f.bytes);}const counts={roster:roster.length,submitted:fresh.length,approved:selected.length,participants:a.length,waived:selected.filter(r=>r.data.choice==='自愿放弃').length,exempt:selected.filter(r=>r.data.choice==='已有证书免申报').length};const records=roster.map(x=>{const r=fresh.find(y=>y.uid===x.uid);return [x.name,x.student_no,x.class_name,r?.data.choice||'',r?.status||'未提交']});const safeCell=v=>'"'+String(v??'').replace(/^[\s]*[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"';z.file('内部核对/全班报名状态.csv','\uFEFF'+[['姓名','学籍号','班级','报名意向','审核状态'],...records].map(r=>r.map(safeCell).join(',')).join('\r\n'));z.file('内部核对/人数核对.txt',`班级人数：${counts.roster}\n已提交：${counts.submitted}\n未提交：${counts.roster-counts.submitted}\n已审核或锁定：${counts.approved}\n待处理：${counts.submitted-counts.approved}\n已审核参加：${counts.participants}\n已审核放弃：${counts.waived}\n已审核免申报：${counts.exempt}\n仅供班主任内部核对；未审核记录不进入正式附件。`);z.file('打印说明.txt','附件3每人打印两份；附件2每10人一页，各页显示同一班级总人数；本次不涉及缴费，原表费用栏留空；线下签字及盖章；附件4家长和学生本人签字。附件5字段编码尚未确认，不可直接正式申报。所有材料须复核。');showMaterialSave(output,new Blob([await z.generateAsync()],{type:'application/zip'}),'职业技能认定_整班报名材料.zip')}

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
 // Always produce an offline-capable, genuine XLSX check copy; original XLS remains separately selectable after format verification.
 return {name:'附件5报名信息汇总表_核对稿.xlsx',bytes:await build5Fallback(selected),mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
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
 const bytes=await build5Fallback(selected,reviewOnly);
 const name=reviewOnly?'附件5_全部参加考试报名信息_待核对.xlsx':'附件5_已审核报名信息_核对稿.xlsx';
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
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
 if(!selected.length)throw Error('暂无该类别的已审核记录');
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
  if(kind==='2'){const values={className:d.className,classSize:roster.length,count:1,total:''};for(const [k,v] of Object.entries({...d,seq:1,fee:''}))values[k+'1']=v;return {name:'附件2_个人申报汇总_'+n+'.docx',bytes:await fillWord(2,values),mime:word};}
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
 if(kind==='all'){const z=attachment5Zip(),kinds=personalKinds(fresh.data);if(!kinds.length)throw Error('无适用材料');for(const k of kinds){let f;try{f=await personalMaterial(fresh,k)}catch(e){throw Error('材料 '+k+' 生成失败：'+(e.message||String(e)))}z.file(f.name,f.bytes);}z.file('使用说明.txt','附件2个人版仅供核对，正式申报使用整班汇总。附件3打印两份。签字盖章须线下完成。附件5如标注备用核对稿或编码待核对，请先复核，不能直接正式申报。费用栏留空。');showMaterialSave(output,new Blob([await z.generateAsync()],{type:'application/zip'}),filePart(fresh.data.name)+'_个人报名材料.zip');}
 else {const f=await personalMaterial(fresh,kind);showMaterialSave(output,new Blob([f.bytes],{type:f.mime}),f.name);}
}
function wirePersonalMaterials(r){
 const b=$('singleExport');if(!b)return;const area=document.createElement('div');area.className='overview-quick';b.before(area);const output=document.createElement('div');output.setAttribute('role','status');area.after(output);const kinds=personalKinds(r.data),labels={'2':'附件2 · 个人汇总核对','3':'附件3 · 考评表','4':'附件4 · 告知书','5':'附件5 · 报名信息','photo':'电子证件照','record':'免申报核对记录','all':'一键下载全部适用材料 ZIP'};const enabled=['approved','locked'].includes(r.status);
 b.hidden=true;for(const k of [...kinds,...(kinds.length?['all']:[])]){const item=document.createElement('button');item.type='button';item.textContent=labels[k];item.className=k==='all'?'':'secondary';item.disabled=!enabled;item.onclick=async()=>{const buttons=[...area.querySelectorAll('button')];buttons.forEach(x=>x.disabled=true);clearMaterialSave(output);output.textContent='正在生成材料…';try{await downloadPersonalMaterial(r,k,output)}catch(e){output.textContent='下载失败：'+(e.message||String(e))}finally{buttons.forEach(x=>x.disabled=!enabled)}};area.append(item);}
 const hint=document.createElement('p');hint.textContent=enabled?'个人汇总仅供核对；正式申报请使用整班材料。':'审核通过后可下载个人材料。';output.after(hint);
}

async function bundleWord(number,data,photo){try{return await fillWord(number,data,photo)}catch(e){throw Error('附件'+number+'生成失败：'+(e.message||String(e)));}}
function clearMaterialSave(output){if(!output)return;const old=output.querySelector('a');if(old?.href?.startsWith('blob:'))URL.revokeObjectURL(old.href);output.replaceChildren();}
function showMaterialSave(output,blob,name){if(!output)throw Error('下载区域不存在，请刷新页面');clearMaterialSave(output);const p=document.createElement('p');p.textContent='文件已生成，请点击下方链接保存。';const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;link.textContent='点击保存 '+name;link.style.cssText='display:inline-block;padding:12px 16px;background:#16786e;color:white;border-radius:8px;text-decoration:none;overflow-wrap:anywhere';output.append(p,link);}
async function prepareNativeBundle(){const b=$('zip'),output=$('bundleResult');if(b.disabled)return;b.disabled=true;clearMaterialSave(output);output.textContent='正在读取最新审核记录并生成全部材料…';try{await nativeBundle(output)}catch(e){output.textContent='整班打包失败：'+(e.message||String(e))+'。请先核对该附件或使用分类下载，未生成的材料不会冒充完整压缩包。';}finally{b.disabled=false}}
