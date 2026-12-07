#!/usr/bin/env python3
"""Collect locally. No network, no source writes, no raw transcript export."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
from zoneinfo import ZoneInfo

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from judgment.sources import read_codex,read_portable
from judgment.report import build


def main():
    p=argparse.ArgumentParser(description='Локальный сбор Judgment Day Wrapped')
    p.add_argument('--input',type=Path,help='Переносимый JSON сообщений вместо локального Codex')
    p.add_argument('--year',type=int)
    p.add_argument('--until',help='ISO cutoff, например 2026-12-07T10:00:00Z')
    p.add_argument('--verify',action='store_true',help='Повторить расчёт одного ввода и сравнить результат')
    args=p.parse_args()
    settings={'year':2026,'timezone':'UTC','name':'','codexHome':'~/.codex','projectAliases':{}}
    local=ROOT/'settings.local.json'
    if local.exists():settings.update(json.loads(local.read_text(encoding='utf-8')))
    if args.year:settings['year']=args.year
    zone=settings['timezone']
    if zone.upper()=='UTC':tz=timezone.utc
    else:tz=ZoneInfo(zone)
    until=args.until or settings.get('until') or datetime.now(timezone.utc).isoformat()
    cutoff=datetime.fromisoformat(until.replace('Z','+00:00'))
    if cutoff.tzinfo is None:raise ValueError('--until должен включать часовой пояс')
    settings['until']=cutoff.isoformat()
    start=int(datetime(settings['year'],1,1,tzinfo=tz).timestamp()*1000)
    end=min(int(cutoff.timestamp()*1000),int(datetime(settings['year']+1,1,1,tzinfo=tz).timestamp()*1000)-1)
    if args.input:messages,meta=read_portable(args.input.expanduser(),start,end,settings['projectAliases'])
    else:messages,meta=read_codex(Path(settings['codexHome']).expanduser(),start,end,settings['projectAliases'])
    review_path=ROOT/'.local/review.json'
    review=json.loads(review_path.read_text(encoding='utf-8')) if review_path.exists() else {}
    result=build(messages,meta,settings,tz,review)
    if args.verify:
        again=build(messages,meta,settings,tz,review)
        assert again['meta']['analysisHash']==result['meta']['analysisHash'],'Расчёт не воспроизвёлся'
    target=ROOT/'data/report.json';target.parent.mkdir(parents=True,exist_ok=True)
    temporary=target.with_suffix('.tmp');temporary.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');temporary.replace(target)
    print(json.dumps({'report':'data/report.json','period':result['meta']['period'],'summary':result['summary'],'score':result['score']['value'],'status':result['score']['verdict']['title'] if result['score']['verdict'] else None,'rulesVersion':result['meta']['rulesVersion'],'analysisHash':result['meta']['analysisHash'],'reproduced':bool(args.verify),'ambiguous':result['meta']['ambiguousMessages']},ensure_ascii=False,indent=2))

if __name__=='__main__':
    main()
