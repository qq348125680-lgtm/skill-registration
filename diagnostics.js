/* Registration workbench V31 diagnostics: no student name, ID, token or keys are logged. */
(function(){
  const button=document.getElementById('diagnose');
  const result=document.getElementById('diagnoseResult');
  if(!button||!result)return;
  button.addEventListener('click',async()=>{
    button.disabled=true;
    result.hidden=false;
    result.textContent='正在检查…';
    const notes=['网页版本：V31'];
    notes.push('登录组件：'+(typeof window.supabase?.createClient==='function'?'已就绪':'未能加载'));
    if(!navigator.onLine)notes.push('设备状态：浏览器提示离线，请检查 Wi-Fi 或移动网络');
    if(typeof window.supabase?.createClient!=='function'){
      notes.push('建议：刷新或从最新报名链接进入；如仍失败，请截取此诊断结果。');
      result.textContent=notes.join('\n');
      button.disabled=false;
      return;
    }
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),8000);
    try{
      const response=await fetch(CONFIG.url.replace(/\/$/,'')+'/auth/v1/health',{
        method:'GET',
        headers:{'apikey':CONFIG.key},
        cache:'no-store',
        signal:controller.signal
      });
      notes.push('认证服务：'+(response.ok?'连接正常':('HTTP '+response.status+'（可能是服务或访问策略限制）')));
      if(response.ok)notes.push('建议：如仍无法登录，重点检查姓名、后6位、账号状态和访问频率。');
      else notes.push('建议：切换 Wi-Fi/移动网络后重试，并向班主任提供此错误码。');
    }catch(e){
      notes.push('认证服务：'+(e?.name==='AbortError'?'连接超时':'网络请求失败'));
      notes.push('建议：切换网络或关闭可能拦截访问的浏览器扩展后重试。');
    }finally{
      clearTimeout(timeout);
      result.textContent=notes.join('\n');
      button.disabled=false;
    }
  });
})();