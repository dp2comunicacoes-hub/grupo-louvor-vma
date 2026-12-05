#!/usr/bin/env python3
"""Cria base SQLite da Bíblia Livre (BLIVRE) para Android 4.2.2.
Texto original: https://github.com/blivre/BibliaLivre (CC BY 3.0 Brasil).
"""
import io, re, json, zipfile, urllib.request, sqlite3, pathlib, unicodedata, struct, zlib, math
ROOT=pathlib.Path(__file__).resolve().parent
ASSETS=ROOT/'app/src/main/assets'
RES=ROOT/'app/src/main/res/drawable-nodpi'
ASSETS.mkdir(parents=True,exist_ok=True)
RES.mkdir(parents=True,exist_ok=True)
REV='a315a15e9f4d01883b62206fe441d57762f126b3'
URL='https://codeload.github.com/blivre/BibliaLivre/zip/'+REV
BOOKS=[
 ('gen','Gênesis','Gn'),('exod','Êxodo','Êx'),('lev','Levítico','Lv'),('num','Números','Nm'),
 ('deut','Deuteronômio','Dt'),('jos','Josué','Js'),('juiz','Juízes','Jz'),('rute','Rute','Rt'),
 ('1sa','1 Samuel','1Sm'),('2sa','2 Samuel','2Sm'),('1rs','1 Reis','1Rs'),('2rs','2 Reis','2Rs'),
 ('1crn','1 Crônicas','1Cr'),('2crn','2 Crônicas','2Cr'),('esd','Esdras','Ed'),('nee','Neemias','Ne'),
 ('est','Ester','Et'),('jo','Jó','Jó'),('sal','Salmos','Sl'),('prov','Provérbios','Pv'),
 ('ecl','Eclesiastes','Ec'),('cant','Cânticos','Ct'),('isa','Isaías','Is'),('jer','Jeremias','Jr'),
 ('lam','Lamentações','Lm'),('eze','Ezequiel','Ez'),('dan','Daniel','Dn'),('ose','Oseias','Os'),
 ('joel','Joel','Jl'),('amos','Amós','Am'),('oba','Obadias','Ob'),('jon','Jonas','Jn'),
 ('miq','Miqueias','Mq'),('naum','Naum','Na'),('hab','Habacuque','Hc'),('sof','Sofonias','Sf'),
 ('ageu','Ageu','Ag'),('zac','Zacarias','Zc'),('mal','Malaquias','Ml'),
 ('mat','Mateus','Mt'),('mar','Marcos','Mc'),('luc','Lucas','Lc'),('joao','João','Jo'),
 ('atos','Atos','At'),('rom','Romanos','Rm'),('1cor','1 Coríntios','1Co'),('2cor','2 Coríntios','2Co'),
 ('gal','Gálatas','Gl'),('efes','Efésios','Ef'),('fil','Filipenses','Fp'),('col','Colossenses','Cl'),
 ('1tes','1 Tessalonicenses','1Ts'),('2tes','2 Tessalonicenses','2Ts'),
 ('1tim','1 Timóteo','1Tm'),('2tim','2 Timóteo','2Tm'),('tito','Tito','Tt'),
 ('flm','Filemom','Fm'),('heb','Hebreus','Hb'),('tiag','Tiago','Tg'),
 ('1ped','1 Pedro','1Pe'),('2ped','2 Pedro','2Pe'),('1joao','1 João','1Jo'),
 ('2joao','2 João','2Jo'),('3joao','3 João','3Jo'),('jud','Judas','Jd'),('apo','Apocalipse','Ap')
]
def parse_book(raw):
    matches=list(re.finditer(r'(?m)^\\v\s+[\w-]+\.(\d+)\.(\d+)\s*$',raw))
    out=[]
    for i,m in enumerate(matches):
        block=raw[m.end():matches[i+1].start() if i+1<len(matches) else len(raw)]
        block=re.sub(r'\\fn\b.*?\\\*fn\b',' ',block,flags=re.S)
        block=re.sub(r'\\f\b.*?\\\*f\b',' ',block,flags=re.S)
        lines=[]
        for line in block.splitlines():
            s=line.strip()
            if not s or s.startswith('\\'):continue
            s=re.sub(r'\\[a-zA-Z*+-]+','',s).strip()
            if s:lines.append(s)
        verse=' '.join(lines).replace('\u00ad','')
        verse=re.sub(r'\s+',' ',verse).strip()
        if verse:out.append((int(m.group(1)),int(m.group(2)),verse))
    return out
def icon():
    W=192;H=192;pix=[[(0,0,0,0) for x in range(W)] for y in range(H)]
    def pixel(x,y,rgb):
        if 0<=x<W and 0<=y<H:pix[y][x]=rgb
    def rr(x0,y0,x1,y1,r,fill):
        for y in range(y0,y1):
            for x in range(x0,x1):
                dx=max(x0+r-x-1,0,x-(x1-r));dy=max(y0+r-y-1,0,y-(y1-r))
                if dx*dx+dy*dy <= r*r:pixel(x,y,fill)
    G=(181,128,22,255); WHITE=(255,255,255,255); CREAM=(250,242,215,255)
    rr(9,9,183,183,35,G)
    # Folhas de um livro aberto e sua encadernação.
    for y in range(55,137):
        shift=int(4*math.sin((y-55)*math.pi/82))
        for x in range(39,95-shift):pixel(x,y,WHITE)
        for x in range(98+shift,154):pixel(x,y,WHITE)
    for y in range(55,140):
        for x in range(93,100):pixel(x,y,G)
    for x in range(30,164):
        for y in range(141,147):pixel(x,y,CREAM)
    for n in range(3):
        for x in range(46,88):
            y=69+n*16+int((x-46)*.06);pixel(x,y,G)
        for x in range(106,146):
            y=69+n*16-int((x-106)*.06);pixel(x,y,G)
    raw=b''.join(b'\x00'+bytes(v for c in row for v in c) for row in pix)
    def chunk(t,b):return struct.pack('!I',len(b))+t+b+struct.pack('!I',zlib.crc32(t+b)&0xffffffff)
    png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',W,H,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b'')
    (RES/'ic_launcher.png').write_bytes(png)

print('Baixando Bíblia Livre (fontes oficiais; licença CC BY 3.0 BR)...')
req=urllib.request.Request(URL,headers={'User-Agent':'BibliaOfflineLenovo/1.0'})
with urllib.request.urlopen(req,timeout=110) as resp:
    z=zipfile.ZipFile(io.BytesIO(resp.read()))
contents={path.name:path for path in (pathlib.PurePosixPath(k) for k in z.namelist() if '/textos/f4/tr/' in k and k.endswith('.txt'))}
assert len(contents)==66, ('Esperados 66 arquivos',len(contents))
dbpath=ASSETS/'biblia.sqlite'
if dbpath.exists():dbpath.unlink()
db=sqlite3.connect(dbpath)
db.executescript('''
 PRAGMA journal_mode=DELETE;
 CREATE TABLE books(id INTEGER PRIMARY KEY, name TEXT NOT NULL, abbr TEXT NOT NULL, chapter_count INT NOT NULL);
 CREATE TABLE verses(book_id INT NOT NULL, chapter INT NOT NULL, verse INT NOT NULL, text TEXT NOT NULL,
   PRIMARY KEY(book_id,chapter,verse));
 CREATE TABLE favorites(book_id INT NOT NULL, chapter INT NOT NULL, verse INT NOT NULL,
   PRIMARY KEY(book_id,chapter,verse));
 CREATE INDEX ix_verses_ref ON verses(book_id,chapter,verse);
''')
counts=[]
for number,(filename,title,abbr) in enumerate(BOOKS,1):
    txt=z.read(str(contents[filename+'.txt'])).decode('utf-8-sig')
    verses=parse_book(txt)
    if filename=='mar':
        # O arquivo-fonte marcou Marcos 5:19 como continuação de 5:18.
        corrected=[]
        for chap,v,t in verses:
            if chap==5 and v==18 and 'Porém Jesus' in t:
                before,after=t.split('Porém Jesus',1)
                corrected.extend([(5,18,before.strip()),(5,19,('Porém Jesus'+after).strip())])
            else:corrected.append((chap,v,t))
        verses=corrected
    assert verses and all(ch>=1 and v>=1 and t for ch,v,t in verses),(filename,len(verses))
    maxch=max(ch for ch,v,t in verses)
    db.execute('INSERT INTO books VALUES(?,?,?,?)',(number,title,abbr,maxch))
    db.executemany('INSERT INTO verses VALUES(?,?,?,?)',((number,ch,v,t) for ch,v,t in verses))
    counts.append((title,maxch,len(verses)))
    print(f'{number:02d}. {title:<18} capítulos: {maxch:3d}, versículos: {len(verses):4d}')
# A edição F4/TR não traz conteúdo textual no marcador Atos 28:29.
# Texto BLIVRE da edição online citada em FONTE_E_LICENCA.txt.
db.execute('INSERT INTO verses VALUES(?,?,?,?)',(
    44,28,29,'E havendo ele dito isto, os judeus foram embora, havendo entre eles grande discussão.'
))
db.commit()
total=db.execute('SELECT COUNT(*) FROM verses').fetchone()[0]
chapter_count=db.execute('SELECT COUNT(*) FROM (SELECT book_id,chapter FROM verses GROUP BY book_id,chapter)').fetchone()[0]
assert total==31102,(total,counts)
for b,c,maxv in db.execute('SELECT book_id,chapter,MAX(verse) FROM verses GROUP BY book_id,chapter').fetchall():
    vs={x[0] for x in db.execute('SELECT verse FROM verses WHERE book_id=? AND chapter=?',(b,c)).fetchall()}
    assert vs==set(range(1,maxv+1)),('Lacuna de versículos',b,c,sorted(set(range(1,maxv+1))-vs))
assert chapter_count>=1180,chapter_count
assert db.execute('SELECT COUNT(*) FROM books').fetchone()[0]==66
j316=db.execute('SELECT text FROM verses WHERE book_id=43 AND chapter=3 AND verse=16').fetchone()
assert j316 and len(j316[0])>30,j316
assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
db.close();icon()
print(f'VALIDADO: {len(BOOKS)} livros / {chapter_count} capítulos / {total} versículos.')
print('João 3:16:',j316[0][:160])
print('DB bytes:',dbpath.stat().st_size)
(ASSETS/'FONTE_E_LICENCA.txt').write_text(
  'Todas as Escrituras em português citadas são da Bíblia Livre (BLIVRE),\n'
  'Copyright © Diego Santos, Mario Sérgio, e Marco Teles,\n'
  'http://sites.google.com/site/biblialivre/ - fevereiro de 2018.\n'
  'Licença Creative Commons Atribuição 3.0 Brasil (CC BY 3.0 BR).\n'
  'Fonte https://github.com/blivre/BibliaLivre revisão '+REV+'.\n'
  'Notas de preparação: Marcos 5:19 separado de 5:18 do texto-fonte F4; Atos 28:29 da edição BLIVRE consultada em https://macaibagospel.com.br/biblia/blivre/atos/28/29 (e https://www.centraldodia.com.br/biblia/atos/28/).\n',encoding='utf-8'
)
