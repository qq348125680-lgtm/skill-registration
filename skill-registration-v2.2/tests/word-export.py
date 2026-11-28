"""Execute actual browser Word exporter with synthetic data; JSZIP_PATH may override local library."""
import os, base64, io, zipfile
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]; out=Path(os.environ.get('EXPORT_QA_DIR','/tmp/skill-word-qa'));out.mkdir(parents=True,exist_ok=True)
img=Image.new('RGB',(280,360),'white');draw=ImageDraw.Draw(img);draw.ellipse((70,55,210,195),fill='#bac3cc');draw.rectangle((55,215,225,355),fill='#65778a');b=io.BytesIO();img.save(b,'JPEG',quality=80);photo='data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode();assert len(b.getvalue())<20000
jszip=os.environ.get('JSZIP_PATH','/usr/local/slides_js/node_modules/jszip/dist/jszip.min.js')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']);page=browser.new_page();page.goto('about:blank');page.add_script_tag(path=jszip);page.add_script_tag(path=str(root/'exports.js'))
 templates={str(n):base64.b64encode((root/f'templates/attachment{n}.docx').read_bytes()).decode() for n in [2,3,4]};page.evaluate('t=>{window.fetch=async url=>({ok:true,arrayBuffer:async()=>Uint8Array.from(atob(t[url.match(/attachment(\\d+)/)[1]]),c=>c.charCodeAt(0)).buffer})}',templates)
 data=dict(name='测试学生甲',gender='男',birth='2000年1月1日',education='中技',politics='群众',nation='汉族',id='000000200001010011',enroll='2024年9月',className='测试计算机应用与维修班',duration='3年',studentNo='G000000200001010011',phone='00000000000',address='测试地址（非真实学生资料）',job='信息通信网络运行管理员',level='四级',resume='2024年9月至今在枣庄技师学院学习。')
 summary=dict(className=data['className'],classSize=34,count=10,total=2000)
 for i in range(1,11):
  for k,v in dict(seq=i,name=f'测试学生{i:02}',id=data['id'],studentNo=data['studentNo'],job=data['job'],level='四级',fee=200).items():summary[k+str(i)]=v
 for n,d,ph in [(2,summary,None),(3,data,photo),(4,data,None)]:
  raw=bytes(page.evaluate('async ([n,d,p])=>Array.from(await fillWord(n,d,p))',[n,d,ph]));path=out/f'attachment{n}.docx';path.write_bytes(raw)
  with zipfile.ZipFile(path) as z:
   assert z.testzip() is None;xml=z.read('word/document.xml').decode();assert '{{' not in xml;assert '测试' in xml
   if n==3:assert z.read('word/media/image1.jpg')==b.getvalue()
  print('PASS actual browser Word export',n,path)
 browser.close()
