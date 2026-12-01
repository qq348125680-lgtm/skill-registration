/* Attachment 2 student handwriting: separate from registration status and Attachment 4 waiver. */
function attachment2SignatureOK(value){
 return typeof validWaiverImage==='function'&&validWaiverImage(value);
}
async function fetchAttachment2Signatures(uids){
 const result=new Map();
 const unique=[...new Set((uids||[]).filter(Boolean))];
 for(let i=0;i<unique.length;i+=50){
  const found=await check(db.from('skill_student_signatures').select('uid,class_name,signature_data,signed_at').in('uid',unique.slice(i,i+50)));
  for(const row of found)if(row.class_name===member.class_name)result.set(row.uid,row);
 }
 return result;
}
function wireAttachment2StudentSignature(form,existing){
 if(!form||form._attachment2SignatureWired)return;
 form._attachment2SignatureWired=true;
 form._attachment2SignatureRecord=existing||null;
 const page=form.querySelectorAll('.wizard-page')[3];
 const pane=document.createElement('section');pane.id='attachment2SignaturePanel';
 pane.style.cssText='margin:12px 0;padding:16px;border:1px solid #a9c9c5;border-radius:12px;background:#fff';
 if(page){const submit=$('registrationSubmit');page.insertBefore(pane,submit);}else form.after(pane);
 const h=document.createElement('h3');h.textContent='附件2 · 本人手写签字';pane.append(h);
 const desc=document.createElement('p');desc.textContent='学校附件2的“本人签字”必须由参加考试的学生本人手写。请先核对姓名、身份证号、学籍号和申报工种，再签名保存。原有报名资料及审核状态不受补签影响。';pane.append(desc);
 const existingArea=document.createElement('div');pane.append(existingArea);
 const editing=document.createElement('div');pane.append(editing);
 const confirmLabel=document.createElement('label');const consent=document.createElement('input');
 consent.type='checkbox';consent.style.cssText='width:auto;margin-right:8px';
 confirmLabel.append(consent,document.createTextNode('我已核对本人报名资料，确认由本人亲笔签字。'));
 editing.append(confirmLabel);
 const canvas=document.createElement('canvas');canvas.width=520;canvas.height=170;
 canvas.style.cssText='display:block;width:100%;max-width:520px;height:auto;touch-action:none;background:white;border:1px dashed #96aab0;border-radius:8px';
 canvas.setAttribute('aria-label','附件2本人手写签字板');editing.append(canvas);
 const ctx=canvas.getContext('2d');ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#173445';
 let ink=0,active=null,last;
 function clear(){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ink=0;}
 clear();
 function pos(ev){const r=canvas.getBoundingClientRect();return [(ev.clientX-r.left)*canvas.width/r.width,(ev.clientY-r.top)*canvas.height/r.height];}
 canvas.addEventListener('pointerdown',ev=>{if(active!==null||!consent.checked)return;ev.preventDefault();active=ev.pointerId;canvas.setPointerCapture(active);last=pos(ev);});
 canvas.addEventListener('pointermove',ev=>{if(active!==ev.pointerId)return;ev.preventDefault();const pt=pos(ev);ctx.beginPath();ctx.moveTo(...last);ctx.lineTo(...pt);ctx.stroke();ink+=Math.hypot(pt[0]-last[0],pt[1]-last[1]);last=pt;});
 const stop=ev=>{if(active===ev.pointerId)active=null;};for(const e of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(e,stop);
 const controls=document.createElement('div');controls.className='overview-quick';
 const erase=document.createElement('button');erase.type='button';erase.className='secondary';erase.textContent='清空重写';erase.onclick=clear;
 const save=document.createElement('button');save.type='button';save.textContent='保存本人签字';
 const status=document.createElement('p');status.setAttribute('role','status');
 controls.append(erase,save);editing.append(controls,status);
 async function submit(){
  if(!consent.checked)throw Error('请先勾选本人签字确认');
  if(ink<45)throw Error('请在签名板中亲笔签字，不能只点一下');
  if(form.elements.choice.value!=='参加考试')throw Error('当前未选择参加考试');
  const data=canvas.toDataURL('image/jpeg',.76);
  if(!attachment2SignatureOK(data))throw Error('签字图片保存失败，请清空后重签');
  if(!confirm('确认这是你本人签署的附件2手写签字并保存？'))return;
  const result=await check(db.from('skill_student_signatures').upsert({
   uid:me.id,class_name:member.class_name,signature_data:data
  },{onConflict:'uid'}).select('uid,class_name,signature_data,signed_at').single());
  if(!result||result.uid!==me.id||!attachment2SignatureOK(result.signature_data))throw Error('签字没有保存成功，请重试');
  form._attachment2SignatureRecord=result;
  clear();consent.checked=false;paint();
  status.textContent='已保存签字。现在可以提交报名；如果此前已经审核，审核状态保持不变。';
 }
 save.onclick=async()=>{if(save.disabled)return;save.disabled=true;status.textContent='正在保存签字…';try{await submit();}catch(e){status.textContent='保存失败：'+(e.message||String(e));}finally{save.disabled=false;}};
 function paint(){
  existingArea.replaceChildren();
  const s=form._attachment2SignatureRecord;
  if(s&&attachment2SignatureOK(s.signature_data)){
   const line=document.createElement('p');line.style.color='#16786e';line.textContent='本人签字已保存 · '+new Date(s.signed_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'});
   const img=document.createElement('img');img.src=s.signature_data;img.alt='本人已保存的手写签字';img.style.cssText='display:block;max-width:100%;width:230px;border:1px solid #e4e9ed;border-radius:6px';
   const revise=document.createElement('button');revise.type='button';revise.className='secondary';revise.textContent='重新签字';
   revise.onclick=()=>{if(!confirm('已保存的签字会被本人的新签字替换，确定重签？'))return;editing.hidden=false;revise.hidden=true;clear();};
   existingArea.append(line,img,revise);editing.hidden=true;
  }else{
   const line=document.createElement('p');line.style.color='#995015';line.textContent='尚未签署附件2。本次参加考试的学生需要完成本人签字。';
   existingArea.append(line);editing.hidden=false;
  }
 }
 function toggle(){const yes=form.elements.choice.value==='参加考试';pane.hidden=!yes;}
 form.elements.choice.addEventListener('change',toggle);
 paint();toggle();
}
function showAttachment2TeacherSignature(r){
 const detail=$('detail');if(!detail||r.data.choice!=='参加考试')return;
 const panel=document.createElement('div');panel.style.cssText='padding:10px 12px;border-radius:8px;background:#f0f7f6;border:1px solid #d5e4e3;margin:12px 0';
 const header=document.createElement('strong');header.textContent='附件2 · 本人签字核验';panel.append(header);
 const content=document.createElement('div');content.textContent='正在读取签字记录…';panel.append(content);
 const actions=$('reviewActions');if(actions)actions.before(panel);else detail.prepend(panel);
 fetchAttachment2Signatures([r.uid]).then(map=>{
  if(!panel.isConnected)return;
  const record=map.get(r.uid);content.replaceChildren();
  if(record&&attachment2SignatureOK(record.signature_data)){
   const text=document.createElement('p');text.textContent='已签字（北京时间）：'+new Date(record.signed_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+'；请核实本人签署。';
   const img=document.createElement('img');img.src=record.signature_data;img.alt='附件2本人签字';img.style.cssText='display:block;width:230px;max-width:100%;height:auto;border:1px solid #ddd';
   content.append(text,img);
  }else{
   content.textContent='尚未签字：请通知学生登录系统，在“附件2 · 本人手写签字”补签；审核状态无需调整。';
  }
 }).catch(e=>{if(panel.isConnected)content.textContent='签字记录加载失败：'+(e.message||String(e));});
}
