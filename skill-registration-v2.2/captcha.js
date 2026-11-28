// Turnstile public site key only. Secret is configured in Supabase Auth.
const captchaState={student:{},teacher:{}};
function initCaptcha(){
 const key=CONFIG.captchaSiteKey;
 if(!key||key.startsWith('YOUR_'))throw Error('未配置人机验证站点密钥，请先完成部署配置。');
 const script=document.createElement('script');
 script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
 script.onload=()=>{if(!window.turnstile?.ready){msg("人机验证服务未正确加载，请刷新重试。");return;}window.turnstile.ready(()=>{for(const role of ['student','teacher']){
 const state=captchaState[role];state.id=window.turnstile.render('#captcha-'+role,{sitekey:key,callback:token=>state.token=token,'expired-callback':()=>state.token='', 'error-callback':()=>{state.token='';msg('人机验证加载失败，请检查网络后刷新。');}});
 }});};
 script.onerror=()=>msg('人机验证服务无法访问，请检查网络。');document.head.appendChild(script);
}
function requireCaptcha(role){const token=captchaState[role].token;if(!token)throw Error('请先完成人机验证，再登录。');return token;}
function resetCaptcha(role){const state=captchaState[role];state.token='';if(state.id!==undefined)window.turnstile?.reset(state.id);}
