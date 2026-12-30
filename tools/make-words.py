# Tyndale House / STEPBible data -> one small file per book: original words, and parsing.
import json,re,sys,collections,unicodedata as U
S,W=sys.argv[1:3]   # make-words.py <STEPBible files> <folder with out/ in it> <bible.json>: the Bible whose verses are counted
AB='Gen Exo Lev Num Deu Jos Jdg Rut 1Sa 2Sa 1Ki 2Ki 1Ch 2Ch Ezr Neh Est Job Psa Pro Ecc Sng Isa Jer Lam Ezk Dan Hos Jol Amo Oba Jon Mic Nam Hab Zep Hag Zec Mal Mat Mrk Luk Jhn Act Rom 1Co 2Co Gal Eph Php Col 1Th 2Th 1Ti 2Ti Tit Phm Heb Jas 1Pe 2Pe 1Jn 2Jn 3Jn Jud Rev'.split()
NICE='Gen Exod Lev Num Deut Josh Judg Ruth 1 Sam|2 Sam|1 Kings|2 Kings|1 Chron|2 Chron|Ezra|Neh|Esther|Job|Ps|Prov|Eccl|Song|Isa|Jer|Lam|Ezek|Dan|Hosea|Joel|Amos|Obad|Jonah|Micah|Nahum|Hab|Zeph|Hag|Zech|Mal|Matt|Mark|Luke|John|Acts|Rom|1 Cor|2 Cor|Gal|Eph|Phil|Col|1 Thess|2 Thess|1 Tim|2 Tim|Titus|Philem|Heb|James|1 Pet|2 Pet|1 John|2 John|3 John|Jude|Rev'
NICE=NICE.split('|'); NICE=NICE[0].split(' ')[:8]+['1 Sam']+NICE[1:]; assert len(NICE)==66,len(NICE)
ix={a:i for i,a in enumerate(AB)}
for a,b in {'Ezek':'Ezk','Joel':'Jol','Song':'Sng','Nah':'Nam','Mark':'Mrk','John':'Jhn','Phil':'Php','Judg':'Jdg','Mar':'Mrk','Joh':'Jhn','Jude':'Jud','Eze':'Ezk','Joe':'Jol','Sol':'Sng','Phi':'Php','Jam':'Jas'}.items(): ix.setdefault(a,ix[b])
rows=lambda f:(l.rstrip('\n').split('\t') for l in open(f'{S}/{f}.txt',encoding='utf-8-sig'))
prime=json.load(open(sys.argv[3])); has=lambda k:k[1]<=len(prime[k[0]]) and 0<k[2]<=len(prime[k[0]][k[1]-1]) and prime[k[0]][k[1]-1][k[2]-1]
# ---- lexicon
d2e={}; lex={}
def clean(s):
    s=re.sub(r"<ref='[^']*'>(.*?)</ref>",r'\1',s,flags=re.S)
    s=re.sub(r'\b([1-3]?[A-Z][a-z]{1,3})\.\s?(\d+)[:.](\d+)',lambda m:f'{NICE[ix[m[1]]]} {m[2]}:{m[3]}' if m[1] in ix else m[0],s)
    s=re.sub(r'\s*<note>.*?</note>','',s,flags=re.S); s=re.sub(r'<br ?/?>','\n',s,flags=re.I); s=s.replace('__','')
    s=re.sub(r'<(/?)(b|i)>',lambda m:f'<{m[1]}{m[2].lower()}>',s,flags=re.I); s=re.sub(r'<(?!/?[bi]>)[^>]*>','',s)
    s=re.sub(r'^\s*: [^\n]*\n','',s); s=re.sub(r'[ \t]+',' ',s); s=re.sub(r' *\n\s*','\n',s).strip(); return s
TY={'N':'noun','V':'verb','A':'adjective','ADV':'adverb','Adv':'adverb','PREP':'preposition','Prep':'preposition','CONJ':'conjunction','Conj':'conjunction','Part':'particle','PRT':'particle','T':'article','Intj':'interjection','INJ':'interjection'}
for f in ('TBESG','TBESH'):
    for r in rows(f):
        if len(r)<8 or not re.match(r'^[GH]\d{4}',r[0]): continue
        d=re.split(r'\s*=',r[1])[0].strip(); e=r[0].strip(); d2e[d]=e
        ty=r[5].split(':')[-1]; pos='name' if r[5].startswith('N:') or re.search(r'-[LPT]G?$',ty) else TY.get(ty.split('-')[0],'')
        g=re.sub(r'^[^:]*: ','',r[6]) if ': ' in r[6] else r[6]
        lex.setdefault(d,[U.normalize('NFC',r[3]).strip(),r[4].replace('.','').strip(),g.strip(),pos,clean(r[7]),e])
print('lexicon rows',len(lex)); base={}
for d in lex: base.setdefault(d[:5],d)
# ---- parsing in plain words
OD={'Tense':0,'Voice':1,'Mood':2,'Stem':0,'Form':2,'Person':4,'Case':5,'Gender':6,'Number':7,'State':8}
def words(code,desc):
    d=dict(x.split('=',1) for x in re.split(r'\s*;\s*',re.sub(r'\([^)]*\)','',desc).strip()) if '=' in x); d={k.strip():v.strip() for k,v in d.items()}
    fn=d.pop('Function','').lower(); P=[]
    if fn=='verb':
        a=[d.get(k,'') for k in (('Stem','Form') if 'Stem' in d else ('Tense','Voice','Mood','Form'))]
        b=[d.get('Person','') and d['Person'].lower().replace('first','1st').replace('second','2nd').replace('third','3rd')+' person',*(d.get(k,'').lower() for k in ('Case','Gender','Number','State'))]
        P=['verb',' '.join(x if x[:1].isupper() and 'Stem' in d and i==0 else x.lower() for i,x in enumerate(a) if x),' '.join(x for x in b if x)]
    else:
        b=[(d.get('Form','').lower()+' ' if d.get('Form') and d['Form'].lower() not in('common',) else '')+fn, ' '.join(x for x in [d.get('Person','') and re.sub('first','1st',re.sub('second','2nd',re.sub('third','3rd',d['Person'].lower())))+' person',*(d.get(k,'').lower() for k in ('Case','Gender','Number','State'))] if x)]
        P=b
    return ', '.join(x for x in P if x)
mor={}
for f in ('TEGMC','TEHMC'):
    for r in rows(f):
        r=[x for x in r if x.strip()]
        if len(r)>1 and r[1].startswith('Function='): mor[r[0].strip()]=words(r[0],r[1])
print('parsing codes',len(mor),[(k,mor.get(k)) for k in ('V-AAI-3S','N-DSF','V-RPP-NPM','HNcfsa','HVqp3ms','HVqrmsc','T-DSF','P-1GS')])
# ---- original text
toks=collections.defaultdict(list); extra=collections.defaultdict(list); miss=collections.Counter(); nolex=collections.Counter()
REF=re.compile(r'^([1-3A-Z][A-Za-z]{2})\.(\d+)\.(\d+)[^#]*#(\d+)=(\S+)')
for f in ('TAGNT_Mat-Jhn','TAGNT_Act-Rev'):
    for r in rows(f):
        m=REF.match(r[0])
        if not m: continue
        na=m[5][0] in 'Nn'
        g=re.match(r'^(.*?)\s*\((.*)\)\s*$',r[1]); w,t=(g[1],g[2]) if g else (r[1],'')
        s,_,c=r[3].partition('='); s=re.match(r'G\d+\w?',s.strip())[0]; c=c.split(' ')[0].split('+')[0].strip()
        if c not in mor: miss[c]+=1
        (toks if na else extra)[(ix[m[1]],int(m[2]),int(m[3]))].append([U.normalize('NFC',w.replace('¶','')).strip(),t.strip(' .,;·?!'),s,mor.get(c,''),r[2].strip()])
for k in extra:
    if k not in toks: toks[k]=extra[k]
print('verses outside NA28 text',sum(1 for k in extra if toks[k] is extra[k]))
# 2 Corinthians ends one verse later in this Bible than in this numbering
a=toks[(46,13,12)]; assert len(a)==10 and a[4][1].startswith('phil')
toks[(46,13,14)]=toks[(46,13,13)]; toks[(46,13,13)]=a[5:]; toks[(46,13,12)]=a[:5]
for f in ('TAHOT_Gen-Deu','TAHOT_Jos-Est','TAHOT_Job-Sng','TAHOT_Isa-Mal'):
    for r in rows(f):
        m=REF.match(r[0])
        if not m: continue
        w=''.join(ch for ch in U.normalize('NFC',r[1].replace('/','').replace('\\','')) if not('\u0591'<=ch<='\u05af' or ch in '\u05bd\u05c0\u05c4\u05c5\u034f\u200d')).strip()
        st=r[4].replace('\\','/').split('/'); gr=r[5].split('/'); i=next((i for i,x in enumerate(st) if '{' in x),0); s=re.search(r'H\d+\w?',st[i]); s=s[0] if s else ''
        lang=gr[0][:1]; c=gr[i] if i<len(gr) else ''; c=c if i==0 else lang+c
        if c not in mor: miss[c]+=1
        toks[(ix[m[1]],int(m[2]),int(m[3]))].append([w,re.sub(r'[/.\\]','',r[2]).lower().strip(),s,mor.get(c,''),re.sub(r'\s*/\s*',' ',r[3]).strip()])
for v in toks.values():
    for t in v:
        t[4]=t[4].replace('<obj.>','[object]').replace('<','[').replace('>',']').replace('] [',' ')
        if t[2] not in lex:
            b=base.get(t[2][:5]); nolex[t[2]]+=not b
            if b: t[2]=b
gk=sum(len(v) for k,v in toks.items() if k[0]>38); hb=sum(len(v) for k,v in toks.items() if k[0]<39)
print('Greek words',gk,'Hebrew words',hb,'no parse',sum(miss.values()),miss.most_common(6),'no lexicon',sum(nolex.values()),nolex.most_common(6))
allv={(b,c+1,v+1) for b,B in enumerate(prime) for c,C in enumerate(B) for v,t in enumerate(C) if t}
print('original not in the Bible',[k for k in sorted(toks) if k not in allv and k[2]][:12],' Bible without original',sorted(allv-set(toks))[:12])
# ---- write
use=collections.Counter(); ids=set()
for b in range(66):
    F={};G={};P={}; idx=lambda d,x:d.setdefault(x,len(d)); C=[]; Z={}
    for c,ch in enumerate(prime[b]):
        out=[]
        z=toks.get((b,c+1,0))
        def flat(T):
            o=[]
            for w,t,s,p,g in T: o+= [idx(F,(w,t,s,idx(P,p))),idx(G,g)]; ids.add(s); use[d2e.get(s,s)]+=1
            return o
        if z: Z[c+1]=flat(z)
        for v in range(len(ch)):
            k=(b,c+1,v+1); out.append([flat(toks.get(k,[])),[]])
        C.append(out)
    json.dump({'f':list(F),'g':list(G),'p':list(P),'c':C,**({'z':Z} if Z else {})},open(f'{W}/out/{b+1:02d}.json','w'),ensure_ascii=False,separators=(',',':'))
L={i:lex[i]+[use[lex[i][5]]] for i in sorted(ids) if i in lex}
json.dump(L,open(W+'/out/lexicon.json','w'),ensure_ascii=False,separators=(',',':'))
import os; print('files',sum(os.path.getsize(W+'/out/'+f) for f in os.listdir(W+'/out'))/1e6,'MB; lexicon',len(L),os.path.getsize(W+'/out/lexicon.json')/1e6)
