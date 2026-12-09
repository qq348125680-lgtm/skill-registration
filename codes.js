/* Student identity login — V31.
   A bound anonymous session may be reused only if its identity matches the
   name and ID suffix just entered. Never silently show another student's data. */
async function studentSession(){
  const response=await db.auth.getUser();
  const user=response?.data?.user;
  if(user&&!user.is_anonymous)throw Error('当前是教师账号，请切换到学生报名入口');
  if(!user){
    try{
      await check(db.auth.signInAnonymously({options:{captchaToken:requireCaptcha('student')}}));
    }finally{resetCaptcha('student');}
  }
}
function isMatchingStudent(row,name,tail){
  return !!row&&String(row.name||'').trim()===name&&String(row.student_no||'').slice(-6).toUpperCase()===tail;
}
function explainStudentLoginResult(result){
  const messages={
    invalid:'姓名或身份证后6位不匹配，请仔细核对。',
    limited:'登录尝试较多，请15分钟后再试；同一校园网络集中登录也可能触发限流。',
    invalid_session:'登录会话已失效，请点击“切换账号”后重试。',
    pending:'当前网页与数据库版本不一致，请刷新后重试。',
    already_bound:'当前设备已经登录其他学生，请点击“切换账号”重试。'
  };
  return messages[result]||'登录未完成，请刷新页面或联系班主任。';
}
async function claimCode(){
  const b=$('claim');
  if(b.disabled)return;
  b.disabled=true;
  const old=b.textContent;
  b.textContent='正在登录…';
  try{
    const name=$('studentName').value.trim();
    const tail=$('studentTail').value.trim().toUpperCase();
    if(!name||!/^[0-9]{5}[0-9X]$/.test(tail))throw Error('请输入本人姓名及身份证后6位');
    msg('');
    await studentSession();
    let result=await check(db.rpc('skill_claim_identity',{p_name:name,p_tail:tail}));
    if(result==='already_bound'){
      const current=(await db.auth.getUser()).data.user;
      const assigned=current
        ?await check(db.from('skill_roster').select('name,student_no').eq('uid',current.id).maybeSingle())
        :null;
      if(isMatchingStudent(assigned,name,tail)){
        $('studentTail').value='';
        await start();
        if(!$('app').hidden)return;
        throw Error('身份已匹配，但报名资料未能加载。请刷新页面重试。');
      }
      // The student explicitly entered a *different* identity.
      // Clear only the student session; leave the separate teacher session intact.
      await check(db.auth.signOut({scope:'local'}));
      await studentSession();
      result=await check(db.rpc('skill_claim_identity',{p_name:name,p_tail:tail}));
    }
    if(result!=='ok')throw Error(explainStudentLoginResult(result));
    $('studentTail').value='';
    await start();
    if($('app').hidden)throw Error('登录成功，但页面未显示。请刷新页面后重试。');
  }catch(e){fail(e);}
  finally{b.disabled=false;b.textContent=old;}
}