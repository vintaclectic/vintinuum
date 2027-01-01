#!/usr/bin/env python3
"""Work out time and AI cost per ticket from the recorded logs. usage: results.py <out folder> <log folder>  -> results.json"""
import json,os,sys,re
O,L=sys.argv[1:3]; here=os.path.dirname(os.path.abspath(__file__))
PRICE=dict(inp=2.0,cached=0.1,out=10.0)   # gpt-6.2-sol, $ per million tokens, council price list checked 2026-12-21
WPM=200; LINES=12                         # assumed reading speed: words a minute, lines of script a minute
FIXED=dict(sort_and_write_what_fixed_means=5, messages_with_the_agency=10, try_the_fix_by_hand_on_computer_and_phone=6, look_at_the_pictures=3, log_and_hand_over=3)  # assumed minutes
words=lambda s:len(re.findall(r'\S+',s)); R=[]
for n in range(1,6):
    d=f'{O}/T{n}'; t=json.load(open(f'{L}/fix-T{n}-1.time.json')); u=t['usage']
    fix=((u['input_tokens']-u['cached_input_tokens'])*PRICE['inp']+u['cached_input_tokens']*PRICE['cached']+u['output_tokens']*PRICE['out'])/1e6
    s=json.load(open(f'{d}/second-look.json')); ver=json.load(open(f'{d}/verify/time.json'))['automatic_seconds']
    scripts=[f for f in os.listdir(d) if f.endswith(('.sh','.php','.py')) or f=='expected.json']; lines=sum(len(open(f'{d}/{f}').read().splitlines()) for f in scripts)
    text=words(open(f'{here}/../tickets/T{n}.md').read())+words(open(f'{d}/report.json').read())+words(json.dumps([s.get('tests'),s.get('notes'),s.get('must_fix')]))
    person=sum(FIXED.values())+text/WPM+lines/LINES; machine=(t['seconds']+ver+s['seconds'])/60
    R.append(dict(ticket=n,tries=1,words_to_read=text,script_lines_to_read=lines,person_minutes_estimate=round(person,1),machine_minutes_measured=round(machine,1),if_someone_watched_it_all=round(person+machine,1),fix_tokens=u['input_tokens']+u['output_tokens'],fix_cost=round(fix,2),second_look_cost=round(s['cost_usd'],2),ai_cost_per_try=round(fix+s['cost_usd'],2),second_look=s['verdict']))
k=lambda f:round(sum(r[f] for r in R)/len(R),2)
json.dump(dict(assumed_minutes=FIXED,assumed_speed=dict(words_a_minute=WPM,script_lines_a_minute=LINES),price_per_million=PRICE,tickets=R,average={f:k(f) for f in('person_minutes_estimate','machine_minutes_measured','if_someone_watched_it_all','ai_cost_per_try')}),open(f'{here}/../results.json','w'),indent=1)
for r in R: print(r)
print({f:k(f) for f in('person_minutes_estimate','machine_minutes_measured','if_someone_watched_it_all','ai_cost_per_try')})
