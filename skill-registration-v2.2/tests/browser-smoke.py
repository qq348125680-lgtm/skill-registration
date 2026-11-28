"""Run from project root. Browser integration with synthetic Supabase response fixture, no network."""
import os, re
from pathlib import Path
from playwright.sync_api import sync_playwright
mock='''window.supabase={createClient:()=>{let role=window.TEST_ROLE;let uid=role==='teacher'?'teacher':'student';let roster=Array.from({length:12},(_,i)=>({uid:i?'s'+i:'student',name:'测试学生'+(i+1),student_no:'TEST'+(i+1),class_name:'测试班'}));let rows=roster.map((r,i)=>({uid:r.uid,data:{name:r.name,studentNo:r.student_no,className:r.class_name,choice:'参加考试'},status:i%2?'approved':'submitted',paid:false}));return{auth:{getUser:async()=>({data:{user:{id:uid,is_anonymous:role==='student'}}}),signOut:async()=>({})},from(t){let q={select(){return q},eq(){return q},order(){return q},maybeSingle(){return q},then(resolve){let data=t==='skill_members'?{uid,role,class_name:'测试班'}:t==='skill_roster'?(role==='teacher'?roster:[roster[0]]):t==='skill_class_defaults'?null:role==='teacher'?rows:null;return Promise.resolve({data}).then(resolve)}};return q}}}};'''
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for role,viewport in [('student',{'width':390,'height':844}),('teacher',{'width':1366,'height':900})]:
        page=browser.new_page(viewport=viewport); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('https://**/*', lambda route: route.fulfill(status=200, content_type='application/javascript', body=''))
        html=Path('index.html').read_text()
        def inline(m):
            src=m.group(1)
            js=mock if 'supabase-js' in src else "" if src.startswith('https:') else "window.CONFIG={url:'https://example.supabase.co',key:'sb_publishable_test',captchaSiteKey:'test-public-key'};" if src=='config.js' else Path(src).read_text()
            return '<script>'+js+'</script>'
        html=re.sub(r'<script src="([^"]+)"></script>',inline,html)
        html=html.replace('<link rel="stylesheet" href="polish.css">','<style>'+Path('polish.css').read_text()+'</style>')
        page.evaluate('(role)=>window.TEST_ROLE=role',role)
        page.set_content(html);page.locator('#logout').wait_for(timeout=5000)
        if role=='student':
            page.locator('[name=choice]').select_option('自愿放弃');assert page.locator('[name=nation]').is_hidden();assert not page.locator('[name=nation]').evaluate('(e)=>e.required');assert page.locator('[name=id]').is_visible();page.locator('[name=choice]').select_option('参加考试');assert page.locator('[name=nation]').is_visible();assert page.locator('[name=nation]').evaluate('(e)=>e.required');page.locator('[name=choice]').select_option('已有证书免申报');assert page.locator('[name=oldCert]').evaluate('(e)=>e.required');page.locator('[name=choice]').select_option('自愿放弃');page.locator('[name=id]').fill('000000200001010011');page.locator('[name=birth]').fill('2000-01-01');page.locator('[name=gender]').select_option('男');page.get_by_role('button',name='下一步').click();assert '2 / 4' in page.locator('.wizard-bar').inner_text();page.get_by_role('button',name='下一步').click();page.get_by_role('button',name='下一步').click();assert '4 / 4' in page.locator('.wizard-bar').inner_text();assert '报名意向' in page.locator('.review-preview').inner_text();assert '户籍省代码' not in page.locator('.review-preview').inner_text();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');print('PASS mobile: choice, conditional requirements, wizard, preview, viewport')
        else:
            assert page.locator('.dashboard-panel').first.locator('h2').inner_text()=='申报概览';assert page.locator('.dashboard-nav button').count()==5;assert page.locator('.review:visible').count()==10;page.get_by_role('button',name='下一页').click();assert page.locator('.review:visible').count()==2;page.get_by_placeholder('搜索姓名、班级、学籍号').fill('TEST12');assert page.locator('.review:visible').count()==1;page.locator('.review:visible').click();assert '测试学生12' in page.locator('#detail h2').inner_text();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');print('PASS desktop: dashboard, pagination, search, review, viewport')
        assert not errors,errors
        page.close()
    browser.close()

