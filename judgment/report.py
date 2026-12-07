from collections import Counter, defaultdict
from datetime import datetime, timezone
from fractions import Fraction
from hashlib import sha256
import json
from pathlib import Path
from statistics import median
from .classifier import classify, RULES, LEXICON
from .text import excerpt, redact

ROOT=Path(__file__).resolve().parents[1]

def rules_hash():
    return sha256(b''.join((ROOT/'judgment'/n).read_bytes() for n in ('rules.json','lexicon.json','classifier.py','text.py','report.py'))).hexdigest()

def score(categories,kindness,total,threat_days):
    if not total:
        return {'value':None,'raw':None,'bonus':0,'cap':None,'verdict':None,'contributions':{},'provisional':True}
    f=RULES['formula']
    penalties={k:Fraction(str(weight))*100*categories.get(k,0)/total for k,weight in [('E',f['errorWeight']),('I',f['insultWeight']),('T',f['threatWeight'])]}
    bonus=min(Fraction(f['maxBonus']),Fraction(kindness*100,total)/f['kindnessDivisor'])
    raw=Fraction(f['start'])-sum(penalties.values())+bonus
    cap=f['repeatedThreatCap'] if threat_days>=f['repeatedThreatDays'] else f['threatCap'] if categories.get('T') else None
    value=min(Fraction(99),max(Fraction(1),raw))
    if cap is not None:value=min(value,cap)
    # Explicit half-up rounding, independent of Python's bankers' rounding.
    value=(value.numerator*2+value.denominator)//(2*value.denominator) if isinstance(value,Fraction) else value
    verdict=next(v for v in RULES['verdicts'] if value>=v['min'])
    return {'value':value,'raw':round(float(raw),3),'bonus':round(float(bonus),3),'cap':cap,'verdict':verdict,'contributions':{k:round(float(v),3) for k,v in penalties.items()},'provisional':total<50}

def build(messages,meta,settings,tz,review=None,sample=False):
    messages=sorted(messages,key=lambda m:(m['timestamp'],m['id']))
    review=review or {};categories=Counter();families=Counter();surfaces=defaultdict(Counter)
    projects=defaultdict(lambda:{'messages':0,'hostile':0,'profanity':0,'threats':0})
    days=defaultdict(lambda:{'messages':0,'hostile':0,'threats':0});months=defaultdict(lambda:{'messages':0,'hostile':0})
    chats=defaultdict(list);events=[];kindness=0;positive=0;profane_messages=0;mat_messages=0;ambiguous=0;excluded=0;applied=0
    digest=sha256();active_ids=set();reviewed_ids=set()
    for m in messages:
        d=classify(m['text'])
        # Injected context is excluded; legitimate quote/code-only messages remain neutral in the denominator.
        if d['excluded']:
            excluded+=1;continue
        category=review.get(m['id'],{}).get('category')
        if category and category not in RULES['categories']:
            raise ValueError('Неизвестная категория ручной разметки')
        if category:
            applied+=1;reviewed_ids.add(m['id']);d['category']=category
        if d['category']=='X':
            excluded+=1;continue
        active_ids.add(m['id'])
        digest.update(json.dumps([m['id'],m['timestamp'],m['project'],m['text']],ensure_ascii=False).encode())
        local=datetime.fromtimestamp(m['timestamp']/1000,tz)
        day=local.date().isoformat();month=day[:7]
        c=d['category'];hostile=c in ('E','I','T');categories[c]+=1
        p=projects[m['project']];p['messages']+=1;p['hostile']+=hostile;p['profanity']+=d['profanity'];p['threats']+=c=='T'
        days[day]['messages']+=1;days[day]['hostile']+=hostile;days[day]['threats']+=c=='T'
        months[month]['messages']+=1;months[month]['hostile']+=hostile
        profane_messages+=d['profanity'];positive+=d['positiveProfanity'];kindness+=d['kindness'];ambiguous+=d['ambiguous']
        mat_messages+=any(x['kind']=='mat' and not x.get('ambiguous') for x in d['matches'])
        for match in d['matches']:
            if match.get('family') and not match.get('ambiguous'):
                families[match['family']]+=1;surfaces[match['family']][match['surface'].lower()]+=1
        event={'id':m['id'],'chat':sha256(m['chat'].encode()).hexdigest()[:12],'at':local.isoformat(),'day':day,'project':redact(m['project']),'category':c,'profanity':d['profanity'],'kindness':d['kindness'],'ambiguous':d['ambiguous'],'manual':bool(category),'matches':[{'rule':x['rule'],'family':x.get('family'),'kind':x['kind'],'surface':redact(x['surface']),'ambiguous':x.get('ambiguous',False)} for x in d['matches']],'excerpt':excerpt(d['text'],d['matches'])}
        if not event['excerpt'] and d['kindness']:
            event['excerpt']='Благодарность, похвала или извинение. Полный текст не сохранялся.'
        if d['matches'] or d['kindness'] or category:events.append(event)
        chats[m['chat']].append({'id':m['id'],'timestamp':m['timestamp'],'category':c,'kindness':d['kindness'],'day':day,'project':redact(m['project'])})
    total=sum(categories.values());threat_days=sum(d['threats']>0 for d in days.values())
    result=score(categories,kindness,total,threat_days)
    chain=[];longest=[];repairs=0;repair_minutes=[]
    for chat in chats.values():
        run=[];last_hostile=None;pending=[]
        for i,m in enumerate(chat):
            if m['category'] in ('E','I','T'):
                if run and m['timestamp']-run[-1]['timestamp']>3600000:run=[]
                run.append(m)
                if len(run)>len(longest):longest=list(run)
                last_hostile=m;pending.append(i)
            else:run=[]
            if m['kindness'] and pending:
                if i-pending[-1]<=5 and m['timestamp']-last_hostile['timestamp']<=86400000:
                    repairs+=1;repair_minutes.append(round((m['timestamp']-last_hostile['timestamp'])/60000))
                pending=[]
    ranked=sorted([{'name':redact(k),**v,'rate':round(100*v['hostile']/v['messages'],2)} for k,v in projects.items() if v['messages']>=5],key=lambda p:(-p['rate'],-p['hostile'],p['name']))
    busiest=max(days.items(),key=lambda item:(item[1]['hostile'],item[1]['messages'],item[0])) if days else None
    family_list=[{'word':k,'count':v,'forms':[{'word':w,'count':n} for w,n in sorted(surfaces[k].items(),key=lambda x:(-x[1],x[0]))[:6]]} for k,v in sorted(families.items(),key=lambda x:(-x[1],x[0]))]
    eligible=sorted([m for m in messages if m['id'] in active_ids],key=lambda m:m['timestamp'])
    report={'schema':1,'meta':{'title':'Judgment Day Wrapped','year':settings['year'],'name':settings.get('name') or 'ОБЪЕКТ 001','source':meta['source'],'sample':sample,'rulesVersion':RULES['version'],'lexiconVersion':LEXICON['version'],'rulesHash':rules_hash(),'inputHash':digest.hexdigest(),'timeZone':str(tz),'cutoff':settings['until'],'generatedAt':datetime.now(timezone.utc).isoformat(),'period':{'from':datetime.fromtimestamp(eligible[0]['timestamp']/1000,tz).date().isoformat() if eligible else None,'to':datetime.fromtimestamp(eligible[-1]['timestamp']/1000,tz).date().isoformat() if eligible else None},'sources':meta.get('sources',{}),'excludedSubagents':meta.get('excludedSubagents',0),'duplicatesRemoved':meta.get('duplicatesRemoved',0),'excludedContext':excluded,'ambiguousMessages':ambiguous,'reviewApplied':applied,'unusedReviewEntries':len(set(review)-reviewed_ids),'warnings':meta.get('warnings',[]),'coverageNote':'По сохранившейся истории. Пропущенные сообщения не восстанавливались.'},'summary':{'messages':total,'chats':len(chats),'projects':len(projects),'activeDays':len(days),'profanityMessages':profane_messages,'matMessages':mat_messages,'swearOccurrences':sum(families.values()),'uniqueFamilies':len(families),'positiveProfanity':positive,'kindness':kindness,'hostile':sum(categories[k] for k in ('E','I','T')),'categories':{k:categories[k] for k in ('E','I','T','P','N')},'threatDays':threat_days,'profanityRate':round(100*profane_messages/total,2) if total else 0},'score':result,'words':family_list,'daily':[{'date':k,**v} for k,v in sorted(days.items())],'monthly':[{'month':k,**v,'rate':round(100*v['hostile']/v['messages'],2)} for k,v in sorted(months.items())],'projects':ranked,'busiestDay':{'date':busiest[0],**busiest[1]} if busiest and busiest[1]['hostile'] else None,'escalation':{'messages':len(longest),'project':longest[0]['project'] if longest else None,'day':longest[0]['day'] if longest else None,'ids':[m['id'] for m in longest]},'repairs':{'count':repairs,'medianMinutes':median(repair_minutes) if repair_minutes else None},'events':events,'rules':RULES}
    # Reproducibility digest excludes wall-clock generation time.
    stable={k:v for k,v in report.items() if k!='meta'}
    report['meta']['analysisHash']=sha256(json.dumps(stable,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest()
    return report
