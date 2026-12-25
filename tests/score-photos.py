import pymupdf, json, re, html, difflib, glob, os, collections
def blocks(n): return [b for d in json.load(open(f"test-data/responses/{n}.json",encoding="utf-8"))["documents"] for p in d["pages"] for b in p["blocks"]]
sp = lambda s: re.sub(r"\s+"," ",html.unescape(s)).strip()
def lines(bs):
    o=[]
    for b in bs:
        if "<tr" in b["text"]:
            for r in re.findall(r"<tr.*?>(.*?)</tr>",b["text"],re.S): o.append(tuple(sp(re.sub("<[^>]+>"," ",c)) for c in re.findall(r"<t[dh].*?>(.*?)</t[dh]>",r,re.S)))
        else: o.append((sp(b["text"]),))
    return o
pg=pymupdf.open("samples/sample-1-four-differ.pdf")[1]; pdf=pg.get_text()
rows=collections.defaultdict(list)
for x0,y0,x1,y1,word,*_ in pg.get_text("words"): rows[round((y0+y1)/2/6)].append((x0,word))
split=min(x for r in rows.values() for x,word in r if word=="Yearly" and x>200)-3   # left edge of the value column
T=[(" ".join(x[1] for x in sorted(r) if x[0]<split)," ".join(x[1] for x in sorted(r) if x[0]>=split)) for r in rows.values()]
L=["Date of commencement","Policy term","Premium paying term","Number of yearly premiums payable","Yearly premium","Total premiums payable over the premium paying term","Sum assured on death (life cover)","Guaranteed sum assured on maturity","Maturity Date"]
want=[t for l in L for t in T if t[0]==l]; assert len(want)==9,want; print('PDF reference:',want)
m=re.search(r"Premiums are due.*?2035\.",pdf,re.S); want.append((sp(m[0]),))
for n in ("good","angled","dim"):
    got=lines(blocks(f"simulated-{n}.jpg")); bad=[w for w in want if w not in got]
    print("SIMULATED",n,f"{10-len(bad)}/10 exact","| printed page no.", ("Page 2 of 4",) in got, "| terms", [g for g in got if g[0] in("Policy term","Premium paying term")])
    for w in bad: print("   want",w,"\n   near",difflib.get_close_matches(" ".join(w),[" ".join(g) for g in got],1,0))
for t in sorted(glob.glob("test-data/smartdoc/*.txt")):
    k=os.path.basename(t)[:-4]; q=lambda s:s.replace("\u2019","'").replace("\u2018","'").replace("\u201c",'"').replace("\u201d",'"').replace("\u2013","-").replace("\u2014","-").replace("\ufeff","").replace("\ufb01","fi").replace("\ufb02","fl")
    ref=re.sub(r"-\s*\n\s*","",q(open(t,encoding="utf-8").read())); hyp="\n".join(" ".join(x) for x in lines(blocks(f"smartdoc-{k}.jpg"))); hyp=re.sub(r"[*_#]","",q(hyp))
    w=lambda s:re.findall(r"[a-z0-9]+",s.lower()); a,b=w(ref),w(hyp); N=lambda s:collections.Counter(re.findall(r"\d+(?:[.,]\d+)*",s))
    hit=sum(x.size for x in difflib.SequenceMatcher(None,a,b,False).get_matching_blocks()); A,B=N(ref),N(hyp)
    print("REAL",k,f"words in order {hit}/{len(a)} = {hit/len(a):.1%}","output words",len(b),"| numbers",sum((A&B).values()),"/",sum(A.values()),"missing",dict(A-B),"extra",dict(B-A))
    for op,i,j,x,y in difflib.SequenceMatcher(None,a,b,False).get_opcodes():
        if op!="equal": print("    ",op,ascii(" ".join(a[i:j])[:110]),"->",ascii(" ".join(b[x:y])[:110]))
B=blocks("insurer-schedule-page4.png")
for b in lines(B): print("INSURER",b)
