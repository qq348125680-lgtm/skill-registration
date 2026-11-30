/* Local UI enhancements; no additional data access. */
function loginTab(role){const wanted=role==='Teacher'?'teacher':'student',url=new URL(location.href),current=url.searchParams.get('role')==='teacher'?'teacher':'student';if(current!==wanted){url.searchParams.set('role',wanted);url.hash='';location.assign(url.href);return;}for(const r of ['Student','Teacher']){const active=r===role;document.getElementById('tab'+r).setAttribute('aria-pressed',String(active));document.getElementById(r.toLowerCase()+'Login').hidden=!active;}}
loginTab(new URLSearchParams(location.search).get('role')==='teacher'?'Teacher':'Student');
document.getElementById('tabStudent').onclick=()=>loginTab('Student');document.getElementById('tabTeacher').onclick=()=>loginTab('Teacher');
function enhanceChoice(){const f=$('form');if(!f||f.querySelector('fieldset').disabled)return;const keep=new Set(['choice','name','id','gender','birth','className','studentNo']);const fieldsList=[...f.querySelectorAll('.wizard-page [name]')];const original=new Map(fieldsList.map(c=>[c,c.required]));function apply(){const choice=f.elements.choice.value,participate=choice==='参加考试',certificate=choice==='已有证书免申报';for(const c of fieldsList){const visible=choice==='自愿放弃'?c.name==='choice':participate||keep.has(c.name)||(certificate&&['oldJob','oldLevel','oldCert'].includes(c.name));c.closest('label').hidden=!visible;c.required=visible&&(original.get(c)||certificate&&c.name==='oldCert');}const pic=$('pic');pic.closest('label').hidden=!participate;$('preview').hidden=!participate;}
f.elements.choice.addEventListener('change',apply);apply();}
function overviewMetricRoute(key){
 const routes={
  total:{page:'roster',status:''},
  submitted:{page:'review',status:''},
  missing:{page:'roster',status:'missing'},
  pending:{page:'review',status:'submitted'},
  reviewed:{page:'review',status:'reviewed'},
  locked:{page:'review',status:'locked'}
 };
 return routes[key]||null;
}
let activeTeacherPage='overview';
function polishTeacher(){
 const app=$('app'), panels=[...app.children], top=panels.shift();
 if(!top||panels.length!==5)return;
 const audit=document.createElement('section');audit.innerHTML='<h2>操作日志</h2><p>仅显示本班数据库自动记录的操作，不包含身份证号码、照片及报名码。历史操作不会补录。</p><div class="filter-tools"><select id="auditAction" aria-label="操作类型"><option value="">全部操作</option><option value="form_submit">首次提交</option><option value="form_submitted">重新提交</option><option value="form_edit">资料修改</option><option value="form_approved">审核通过</option><option value="form_returned">退回修改</option><option value="form_locked">锁定申报</option><option value="roster_add">新增学生</option><option value="roster_bind">绑定账号</option><option value="registration_window">报名控制</option><option value="settings_edit">修改班级设置</option></select><button id="auditRefresh">刷新日志</button></div><div class="scroll"><table><thead><tr><th>时间（北京时间）</th><th>操作身份</th><th>业务操作</th><th>对象</th><th>状态变化</th></tr></thead><tbody id="auditBody"></tbody></table></div><div class="wizard-nav"><button class="secondary" id="auditPrev">上一页</button><span id="auditPage"></span><button class="secondary" id="auditNext">下一页</button></div>';
 panels.push(audit);let auditPage=0,auditBusy=false;
 const labels={form_submit:'首次提交',form_submitted:'重新提交',form_edit:'资料修改',form_approved:'审核通过',form_returned:'退回修改',form_locked:'锁定申报',roster_add:'新增学生',roster_bind:'绑定或恢复账号',roster_edit:'修改花名册',settings_create:'创建班级设置',settings_edit:'修改班级设置',registration_window:'报名控制'};
 async function loadAudit(){if(auditBusy)return;auditBusy=true;const body=$('auditBody');body.innerHTML='<tr><td colspan="5">正在加载…</td></tr>';try{let q=db.from('skill_audit_log').select('id,created_at,actor_uid,actor_role,target_uid,action,previous_status,new_status',{count:'exact'}).eq('class_name',member.class_name);const a=$('auditAction').value;if(a)q=q.eq('action',a);const result=await q.order('created_at',{ascending:false}).order('id',{ascending:false}).range(auditPage*20,auditPage*20+19);if(result.error)throw result.error;const data=result.data||[],total=result.count||0;body.innerHTML=data.map(r=>{const who=roster.find(s=>s.uid===r.actor_uid)?.name, target=roster.find(s=>s.uid===r.target_uid)?.name;return '<tr><td>'+esc(new Date(r.created_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}))+'</td><td>'+esc(r.actor_role==='teacher'?'班主任':who||'学生')+'</td><td>'+esc(labels[r.action]||r.action)+'</td><td>'+esc(target||(r.target_uid?'原账号':'班级或名单'))+'</td><td>'+esc((rosterStatus[r.previous_status]||'—')+' → '+(rosterStatus[r.new_status]||'—'))+'</td></tr>'}).join('')||'<tr><td colspan="5">暂无操作日志</td></tr>';$('auditPage').textContent=total+' 条 · '+(auditPage+1)+'/'+Math.max(1,Math.ceil(total/20))+' 页';$('auditPrev').disabled=auditPage===0;$('auditNext').disabled=(auditPage+1)*20>=total;}catch(e){body.innerHTML='<tr><td colspan="5">'+esc(e.message||'加载失败')+'</td></tr>'}finally{auditBusy=false;}}

 top.classList.add('sessionbar');app.classList.add('teacher-workspace');
 const items=[['overview','报名概览',2,'掌握全班填报进度'],['review','申报审核',4,'审核、退回及锁定'],['roster','班级花名册',1,'导入名单及报名进度'],['materials','材料中心',3,'下载申报材料'],['settings','班级参数',0,'设置统一填报信息'],['audit','操作日志',5,'查询业务操作记录']];
 const shell=document.createElement('div');shell.className='teacher-shell';
 const nav=document.createElement('nav');nav.className='teacher-sidebar';nav.setAttribute('aria-label','班主任功能导航');
 const brand=document.createElement('div');brand.className='sidebar-brand';brand.textContent='报名管理';nav.append(brand);
 const content=document.createElement('div');content.className='teacher-content';
 const buttons=new Map();
 function show(key){if(!items.some(x=>x[0]===key))key='overview';activeTeacherPage=key;for(const [k,,i] of items){panels[i].hidden=k!==key;buttons.get(k).setAttribute('aria-pressed',String(k===key));}if(key==='audit')loadAudit();}
 for(const [key,label,i,desc] of items){const b=document.createElement('button');b.type='button';b.className='teacher-nav-item';const title=document.createElement('strong');title.textContent=label;const small=document.createElement('small');small.textContent=desc;b.append(title,small);b.onclick=()=>show(key);buttons.set(key,b);nav.append(b);panels[i].classList.add('dashboard-panel');content.append(panels[i]);}
 shell.append(nav,content);app.append(shell);$('auditRefresh').onclick=()=>loadAudit();$('auditAction').onchange=()=>{auditPage=0;loadAudit()};$('auditPrev').onclick=()=>{if(!auditBusy&&auditPage>0){auditPage--;loadAudit()}};$('auditNext').onclick=()=>{if(!auditBusy){auditPage++;loadAudit()}};
 const total=roster.length, matched=new Map(rows.map(r=>[r.uid,r])), submitted=roster.filter(r=>r.uid&&matched.has(r.uid)).length, missing=total-submitted;
 const overview=panels[2],stats=overview.querySelector('.stats');
 if(stats){
  stats.replaceChildren();
  const metrics=[
   ['total','班级总人数',total],
   ['submitted','已提交',submitted],
   ['missing','未提交',missing],
   ['pending','待审核',rows.filter(r=>r.status==='submitted').length],
   ['reviewed','已审核',rows.filter(r=>['approved','locked'].includes(r.status)).length],
   ['locked','已锁定',rows.filter(r=>r.status==='locked').length]
  ];
  for(const [key,name,n] of metrics){
   const route=overviewMetricRoute(key);
   const card=document.createElement('button');
   card.type='button';card.className='metric-card';card.dataset.metric=key;
   card.setAttribute('aria-label','查看'+name+'，共'+n+'人');
   const title=document.createElement('span');title.textContent=name;
   const value=document.createElement('b');value.textContent=String(n);
   const hint=document.createElement('small');hint.textContent='查看详情 ›';
   card.append(title,value,hint);
   card.onclick=()=>{
    show(route.page);
    const select=route.page==='roster'?$('rosterFilter'):$('reviewStatusFilter');
    const search=route.page==='roster'?$('rosterSearch'):$('reviewSearch');
    if(search){search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));}
    if(select){select.value=route.status;select.dispatchEvent(new Event('change',{bubbles:true}));}
    const target=panels[route.page==='roster'?1:4];
    requestAnimationFrame(()=>target.scrollIntoView({behavior:'smooth',block:'start'}));
   };
   stats.append(card);
  }
 }
 const progress=document.createElement('div');progress.className='overview-progress';const rate=total?Math.round(submitted/total*1000)/10:0;const label=document.createElement('strong');label.textContent='填报完成率 '+rate+'%';const bar=document.createElement('progress');bar.max=100;bar.value=rate;bar.setAttribute('aria-label','填报完成率');progress.append(label,bar);overview.append(progress);
 const quick=document.createElement('div');quick.className='overview-quick';for(const [key,label] of [['roster','班级花名册'],['review','进入申报审核'],['materials','下载材料'],['settings','设置班级参数']]){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;b.onclick=()=>show(key);quick.append(b);}overview.append(quick);
 for(const b of document.querySelectorAll('.review'))b.addEventListener('click',()=>requestAnimationFrame(()=>$('detail')?.scrollIntoView({block:'start',behavior:'smooth'})));
 show(activeTeacherPage);
}
