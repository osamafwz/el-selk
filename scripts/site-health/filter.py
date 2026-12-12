import json,subprocess,re,concurrent.futures,collections
FAST=['amagi.tv','wurl.com','roku.com','klowdtv.com','jwp.services','pluto.tv','xumo','stirr','tubi','samsung','rakuten','vizio','plex.tv','sling','fubo']
def get(u, head=False, follow=True):
    cmd=['curl','-s','--max-time','18','-A','Mozilla/5.0','-o','/dev/null' if head else '/tmp/f_body','-w','%{http_code}']
    if follow: cmd.append('-L')
    if head: cmd.append('-I')
    cmd.append(u)
    r=subprocess.run(cmd,capture_output=True)
    code=(r.stdout or b'').decode().strip()
    body=''
    if not head:
        try: body=open('/tmp/f_body',encoding='utf-8',errors='replace').read()
        except Exception: body=''
    return code,body
def screen(u):
    o={'err':None,'beacon':False,'seg':None}
    code,m=get(u)
    if code!='200' or '#EXTM3U' not in m: o['err']='manifest '+code; return o
    lines=[l.strip() for l in m.splitlines() if l.strip() and not l.startswith('#')]
    if '#EXTINF' in m and lines: segs=lines
    else:
        if not lines: o['err']='no variant'; return o
        var=lines[0]
        if not var.startswith('http'): var=u.rsplit('/',1)[0]+'/'+var
        c2,v=get(var)
        if c2!='200' or '#EXTM3U' not in v: o['err']='variant '+c2; return o
        segs=[l.strip() for l in v.splitlines() if l.strip() and not l.startswith('#')]
        if not segs: o['err']='no segments'; return o
    seg=segs[0]
    o['beacon']=any(k in seg for k in ('beacon','redirect_url','seen-ad','bcn=1','seg_id='))
    o['seg']=get(seg,head=True,follow=False)[0] if seg.startswith('http') else 'rel'
    return o
def classify(host,o):
    if o['err']: return 'BROKEN', o['err']
    if o['beacon'] or o['seg'] in ('301','302','303','307','308'): return 'BROKEN','ad-beacon/seg '+str(o['seg'])
    if any(h in host for h in FAST): return 'RISKY','fast-platform host'
    return 'CLEAN','direct segments'
