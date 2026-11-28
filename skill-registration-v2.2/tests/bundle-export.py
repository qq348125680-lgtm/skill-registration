"""Actual browser ZIP + DOCX generation; Actual fallback XLSX without SheetJS."""
import os,io,base64,zipfile
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
b=io.BytesIO();Image.new('RGB',(280,360),'white').save(b,'JPEG');photo='data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']);page=browser.new_page();page.goto('about:blank');page.add_script_tag(path=os.environ.get('JSZIP_PATH',str(root/'vendor/jszip.min.js')));page.add_script_tag(path=str(root/'exports.js'));page.add_script_tag(path=str(root/'dictionary.js'));page.add_script_tag(path=str(root/'defaults.js'));page.add_script_tag(path=str(root/'preflight.js'))
 app=(root/'app.js').read_text();a=app.index('function validID(');c=app.index('async function start(',a);page.add_script_tag(content=app[a:c]);a=app.index('const approved=');c=app.index('async function build5',a);page.add_script_tag(content=app[a:c]);
 templates={str(n):base64.b64encode((root/f'templates/attachment{n}.docx').read_bytes()).decode() for n in [2,3,4]}
 page.evaluate('''({t,photo})=>{window.fetch=async url=>({ok:true,arrayBuffer:async()=>Uint8Array.from(atob(t[url.match(/attachment(\\d+)/)[1]]),c=>c.charCodeAt(0)).buffer});window.roster=[];window.rows=[];window.fields=[['job','工种',['计算机维修工']]];for(let i=0;i<34;i++){let uid='s'+i,no='TEST'+i,name='虚拟学生'+i;roster.push({uid,name,student_no:no,class_name:'测试班'});if(i>=32)continue;let prefix='00000020000101'+String(i+1).padStart(3,'0');let id=prefix+'10X98765432'[[7,9,10,5,8,4,2,1,6,3,7,9,10,5,8,4,2].reduce((a,w,j)=>a+w*Number(prefix[j]),0)%11];let data={name,id,studentNo:no,className:'测试班',gender:Number(id[16])%2?'男':'女',birth:'2000-01-01',choice:i<27?'参加考试':i<29?'自愿放弃':'已有证书免申报',job:'计算机维修工',level:'四级',photo,nation:'汉族',nationCode:'01',eduCode:'50',homeProvince:'370000',homeCity:'370400',province:'370000',city:'370400',phone:'10000000000',enroll:'2024-09-01',graduate:'2027-07-01',department:'测试系',major:'测试专业',email:'test@example.invalid',oldCert:'TEST',education:'中技'};rows.push({uid,data,status:i===31?'submitted':'approved',paid:i<25})}window.download=(blob)=>window.result=blob;}''',{'t':templates,'photo':photo})
 raw=base64.b64decode(page.evaluate('async()=>{await nativeBundle();return await new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result.split(",")[1]);f.onerror=no;f.readAsDataURL(result)})}'))
 mapping=page.evaluate('attachment5Row(rows[0].data)');assert len(mapping)==17 and mapping[2].startswith('000000') and mapping[5]=='01' and mapping[11]=='10000000000'
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  assert z.testzip() is None; names=z.namelist();files=[n for n in names if not n.endswith('/')];
  for prefix,count in [('附件3考评表/',27),('电子证件照/',27),('附件2班级汇总/',3),('附件4告知书/',2)]: assert sum(n.startswith(prefix) for n in files)==count,(prefix,files)
  for n in files:
   if n.endswith('.docx'):
    with zipfile.ZipFile(io.BytesIO(z.read(n))) as doc: assert doc.testzip() is None and b'{{' not in doc.read('word/document.xml')
  report=z.read('内部核对/人数费用核对.txt').decode();assert '班级人数：34' in report and '未提交：2' in report and '已审核免申报：2' in report and '差额：400元' in report;assert len(z.read('内部核对/全班报名状态.csv').decode('utf-8-sig').splitlines())==35
  from xml.etree import ElementTree as ET
  with zipfile.ZipFile(io.BytesIO(z.read('附件5报名信息汇总表_备用核对稿.xlsx'))) as x:
   assert x.testzip() is None
   ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
   sheet=ET.fromstring(x.read('xl/worksheets/sheet1.xml')); cells=sheet.findall('.//s:row',ns)
   assert len(cells)==29 and len(cells[2])==17
   assert cells[2][2].find('.//s:t',ns).text.startswith('000000')
   assert cells[2][5].find('.//s:t',ns).text=='01'
   assert cells[2][11].find('.//s:t',ns).text=='10000000000'
   assert len(ET.fromstring(x.read('xl/worksheets/sheet2.xml')).findall('.//s:row',ns))==74
 print('PASS 34 roster / 32 submitted / 31 approved / 27 participants / 2 waived / 2 exempt / 3 summaries / 27 photos / fee difference 400; 17-column mapping PASS; real fallback XLSX PASS; legacy XLS not tested')
 browser.close()
