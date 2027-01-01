#!/usr/bin/env python3
"""List every database row and file that differs between two saved states. usage: statediff.py <snapA> <snapB> [--json]
Rows WordPress and Elementor rebuild by themselves (caches, timestamps of generated CSS) are listed apart."""
import sys,re,collections,json
S='/tmp/p4/snap/'; a,b=sys.argv[1:3]
CACHE=re.compile(r"'(_transient_|_site_transient_|_elementor_css|_elementor_element_cache|_elementor_page_assets|_elementor_inline_svg|elementor-custom-breakpoints|_edit_lock|cron'|rewrite_rules'|_elementor_global_css|elementor_css|_elementor_assets_data|elementor_element_cache|session_tokens)")
def rows(n):
    out={}
    for l in open(S+n+'/db.sql',encoding='utf8',errors='surrogateescape'):
        m=re.match(r"INSERT INTO `(\w+)` VALUES \((\d+|'[^']*'),(.*)",l)
        if m: out[(m[1],m[2])]=l.rstrip('\n')
    return out
def schema(n): return [l for l in open(S+n+'/db.sql',encoding='utf8',errors='surrogateescape') if not l.startswith('INSERT') and not l.startswith('/*')]
def files(n): return {l[66:].strip():l[:64] for l in open(S+n+'/files.txt')}
A,B=rows(a),rows(b); real=[];cache=[]
def label(k,l):
    t=k[0]
    if t=='wp_options': return f"{t}: {re.match(r'INSERT INTO `wp_options` VALUES .\d+,.([^,]*?).,',l)[1]}"
    if t.endswith('meta'): m=re.match(r"INSERT INTO `\w+` VALUES \(\d+,(\d+),'([^']*)'",l); return f"{t}: {m[2]} (item {m[1]})"
    if t=='wp_posts': m=re.search(r"VALUES \((\d+),.*?'(publish|inherit|private|draft|auto-draft|trash)'",l); return f"{t}: item {m[1]} ({m[2]})"
    return f"{t}: row {k[1]}"
for k in sorted(set(A)|set(B)):
    if A.get(k)!=B.get(k):
        how='changed' if k in A and k in B else 'added' if k in B else 'removed'; l=B.get(k) or A.get(k)
        (cache if CACHE.search(l[:260]) else real).append(f"{how} {label(k,l)}")
if schema(a)!=schema(b): real.append('table structure changed')
F,G=files(a),files(b)
for f in sorted(set(F)|set(G)):
    if F.get(f)!=G.get(f):
        how='changed' if f in F and f in G else 'added' if f in G else 'removed'
        (cache if '/uploads/elementor/css/' in f else real).append(f"{how} file {f}")
if '--json' in sys.argv: print(json.dumps({'real':real,'cache':cache}))
else: print('REAL:',*(real or ['none']),sep='\n  '); print('REBUILT BY ITSELF:',*(cache or ['none']),sep='\n  ')
