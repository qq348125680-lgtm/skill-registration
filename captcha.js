// Turnstile public site key only. Server-side validation remains in Supabase Auth.
const captchaState={student:{},teacher:{}};
let captchaReady=false;
function renderActiveCaptcha(){
 if(!captchaReady)return;
 const role=document.getElementById('teacherLogin').hidden?'student':'teacher';
 const state=captchaState[role], other=captchaState[role==='student'?'teacher':'student'];
 if(other.id!==undefined){window.turnstile.remove(other.id);delete other.id;other.token='';}
 if(state.id!==undefined)return;
 const host=document.getElementById('captcha-'+role);
 host.textContent='';
 try{
 state.id=window.turnstile.render(host,{sitekey:CONFIG.captchaSiteKey,appearance:'always',callback:token=>{state.token=token;msg('');},'expired-callback':()=>{state.token='';msg('人机验证已过期，请重新验证。');},'error-callback':code=>{state.token='';msg('人机验证失败（'+code+'），请检查域名配置或网络后刷新。');}});
 }catch(e){msg('人机验证组件初始化失败：'+e.message);}
}
function initCaptcha(){
 if(CONFIG.captchaEnabled===false){for(const role of ['student','teacher']){const host=document.getElementById('captcha-'+role);host.hidden=true;}return;}

 const key=CONFIG.captchaSiteKey;
 if(!key||key.startsWith('YOUR_'))throw Error('未配置人机验证站点密钥，请先完成部署配置。');
 for(const role of ['student','teacher']){
 const host=document.getElementById('captcha-'+role);host.style.minHeight='66px';host.style.margin='8px 0';host.textContent='正在加载人机验证…';
 }
 for(const id of ['tabStudent','tabTeacher'])document.getElementById(id).addEventListener('click',()=>requestAnimationFrame(renderActiveCaptcha));
 const script=document.createElement('script');
 script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
 script.onload=()=>{if(!window.turnstile?.ready){msg('人机验证服务未正确加载，请刷新重试。');return;}window.turnstile.ready(()=>{captchaReady=true;renderActiveCaptcha();});};
 script.onerror=()=>msg('人机验证服务无法访问，请检查网络、浏览器扩展后刷新。');
 document.head.appendChild(script);
 setTimeout(()=>{if(!captchaReady)msg('人机验证加载超时，请检查网络或关闭拦截扩展后刷新。');},20000);
}
function requireCaptcha(role){if(CONFIG.captchaEnabled===false)return undefined;const token=captchaState[role].token;if(!token)throw Error('请先完成人机验证，再登录。');return token;}
function resetCaptcha(role){if(CONFIG.captchaEnabled===false)return;const state=captchaState[role];state.token='';if(state.id!==undefined)window.turnstile?.reset(state.id);}
