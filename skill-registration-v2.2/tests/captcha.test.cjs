const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const ctx=vm.createContext({CONFIG:{captchaSiteKey:'YOUR_TURNSTILE_SITE_KEY'},window:{}});vm.runInContext(fs.readFileSync('captcha.js','utf8'),ctx);
assert.throws(()=>vm.runInContext('initCaptcha()',ctx),/未配置/);
assert.throws(()=>vm.runInContext('requireCaptcha("student")',ctx),/人机验证/);
vm.runInContext('captchaState.student.token="synthetic-test-token"',ctx);
assert.equal(vm.runInContext('requireCaptcha("student")',ctx),'synthetic-test-token');
assert.throws(()=>vm.runInContext('requireCaptcha("teacher")',ctx));
vm.runInContext('resetCaptcha("student")',ctx);assert.throws(()=>vm.runInContext('requireCaptcha("student")',ctx));
console.log('5 CAPTCHA state assertions passed');
