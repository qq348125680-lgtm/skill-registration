"""Rebuild two converted school templates with readable fixed-width layout; retains original text."""
from docx import Document
from docx.shared import Cm,Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT,WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'templates'
def base():
 d=Document();s=d.sections[0];s.page_width=Cm(21);s.page_height=Cm(29.7);s.top_margin=Cm(2.1);s.bottom_margin=Cm(2);s.left_margin=Cm(1.7);s.right_margin=Cm(1.7);return d
def para(parent,text,size=11,align=None,bold=False,after=4,before=0,leading=1.2):
 p=parent.add_paragraph() if hasattr(parent,'add_paragraph') else parent;p.alignment=align;p.paragraph_format.space_after=Pt(after);p.paragraph_format.space_before=Pt(before);p.paragraph_format.line_spacing=leading;r=p.add_run(text);r.font.name='Noto Serif CJK SC';r._element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'),'Noto Serif CJK SC');r.font.size=Pt(size);r.bold=bold;return p
C=WD_ALIGN_PARAGRAPH.CENTER
for n in [2,4]:
 path=root/f'attachment{n}.docx';old=Document(path);texts=[p.text for p in old.paragraphs];d=base();para(d,texts[0],12);para(d,texts[1],18,C,True);para(d,texts[2],15,C,True,after=14)
 if n==2:
  t=d.add_table(rows=11,cols=8);t.style='Table Grid';t.alignment=WD_TABLE_ALIGNMENT.CENTER;t.autofit=False
  widths=[.85,1.65,3.05,3.05,3.15,1.45,1.65,2.4]
  for c,w in zip(t.columns,widths):c.width=Cm(w)
  keys=['seq','name','id','studentNo','job','level','fee','signature'];headers=['序号','姓名','身份证号','学籍号','申报工种','申报级别','交费金额（元）','本人签字']
  for i,row in enumerate(t.rows):
   row.height=Cm(1.12 if i else 1.25);pr=row._tr.get_or_add_trPr();pr.append(OxmlElement('w:cantSplit'))
   for j,c in enumerate(row.cells):
    c.width=Cm(widths[j]);c.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER;para(c.paragraphs[0],headers[j] if i==0 else '{{'+keys[j]+str(i)+'}}',9 if j in [2,3,4] else 10,C,i==0,after=0,leading=1.05)
  para(d,texts[3],11,after=8,before=10);para(d,texts[5],11,after=8);para(d,texts[6],10,after=0,leading=1.3)
 else:
  for text in [texts[4],texts[5]]:
   p=para(d,text,14,after=12,leading=1.65);p.paragraph_format.first_line_indent=Cm(.95)
  para(d,texts[7],12,after=15,before=20);para(d,texts[9],12,WD_ALIGN_PARAGRAPH.RIGHT)
 d.save(path)
