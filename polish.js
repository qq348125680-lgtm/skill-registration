/* Local UI enhancements; no additional data access. */
function loginTab(role){for(const r of ['Student','Teacher']){const active=r===role;document.getElementById('tab'+r).setAttribute('aria-pressed',String(active));document.getElementById(r.toLowerCase()+'Login').hidden=!active;}}
document.getElementById('tabStudent').onclick=()=>loginTab('Student');document.getElementById('tabTeacher').onclick=()=>loginTab('Teacher');
function enhanceChoice(){const f=$('form');if(!f||f.querySelector('fieldset').disabled)return;const keep=new Set(['choice','name','id','gender','birth','className','studentNo']);const fieldsList=[...f.querySelectorAll('.wizard-page [name]')];const original=new Map(fieldsList.map(c=>[c,c.required]));function apply(){const choice=f.elements.choice.value,participate=choice==='参加考试',certificate=choice==='已有证书免申报';for(const c of fieldsList){const visible=participate||keep.has(c.name)||(certificate&&['oldJob','oldLevel','oldCert'].includes(c.name));c.closest('label').hidden=!visible;c.required=visible&&(original.get(c)||certificate&&c.name==='oldCert');}const pic=$('pic');pic.closest('label').hidden=!participate;$('preview').hidden=!participate;}
f.elements.choice.addEventListener('change',apply);apply();}
let activeTeacherPage='overview';
function polishTeacher(){
 const app=$('app'), panels=[...app.children], top=panels.shift();
 if(!top||panels.length!==5)return;
 top.classList.add('sessionbar');app.classList.add('teacher-workspace');
 const items=[['overview','报名概览',2,'掌握全班填报进度'],['review','申报审核',4,'审核、退回及锁定'],['roster','班级花名册',1,'导入名单及签发报名码'],['materials','材料中心',3,'下载申报材料'],['settings','班级参数',0,'设置统一填报信息']];
 const shell=document.createElement('div');shell.className='teacher-shell';
 const nav=document.createElement('nav');nav.className='teacher-sidebar';nav.setAttribute('aria-label','班主任功能导航');
 const brand=document.createElement('div');brand.className='sidebar-brand';brand.textContent='报名管理';nav.append(brand);
 const content=document.createElement('div');content.className='teacher-content';
 const buttons=new Map();
 function show(key){if(!items.some(x=>x[0]===key))key='overview';activeTeacherPage=key;for(const [k,,i] of items){panels[i].hidden=k!==key;buttons.get(k).setAttribute('aria-pressed',String(k===key));}}
 for(const [key,label,i,desc] of items){const b=document.createElement('button');b.type='button';b.className='teacher-nav-item';const title=document.createElement('strong');title.textContent=label;const small=document.createElement('small');small.textContent=desc;b.append(title,small);b.onclick=()=>show(key);buttons.set(key,b);nav.append(b);panels[i].classList.add('dashboard-panel');content.append(panels[i]);}
 shell.append(nav,content);app.append(shell);
 const total=roster.length, matched=new Map(rows.map(r=>[r.uid,r])), submitted=roster.filter(r=>r.uid&&matched.has(r.uid)).length, missing=total-submitted;
 const overview=panels[2],stats=overview.querySelector('.stats');
 if(stats){stats.replaceChildren();for(const [label,n] of [['班级总人数',total],['已提交',submitted],['未提交',missing],['待审核',rows.filter(r=>r.status==='submitted').length],['已审核',rows.filter(r=>['approved','locked'].includes(r.status)).length],['已锁定',rows.filter(r=>r.status==='locked').length]]){const card=document.createElement('div');card.textContent=label;const value=document.createElement('b');value.textContent=String(n);card.append(value);stats.append(card);}}
 const progress=document.createElement('div');progress.className='overview-progress';const rate=total?Math.round(submitted/total*1000)/10:0;const label=document.createElement('strong');label.textContent='填报完成率 '+rate+'%';const bar=document.createElement('progress');bar.max=100;bar.value=rate;bar.setAttribute('aria-label','填报完成率');progress.append(label,bar);overview.append(progress);
 const quick=document.createElement('div');quick.className='overview-quick';for(const [key,label] of [['roster','导入花名册 / 报名码'],['review','进入申报审核'],['materials','下载材料'],['settings','设置班级参数']]){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;b.onclick=()=>show(key);quick.append(b);}overview.append(quick);
 for(const b of document.querySelectorAll('.review'))b.addEventListener('click',()=>requestAnimationFrame(()=>$('detail')?.scrollIntoView({block:'start',behavior:'smooth'})));
 show(activeTeacherPage);
}
