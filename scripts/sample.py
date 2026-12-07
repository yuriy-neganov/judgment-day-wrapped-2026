#!/usr/bin/env python3
from datetime import datetime,timezone
import json
from pathlib import Path
import sys
from zoneinfo import ZoneInfo
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from judgment.report import build

messages=[]
texts=['Добавь фильтр по дате','Проверь сохранение настроек','Обнови описание проекта','Покажи список изменений','Сделай кнопку доступной с клавиатуры']
for i in range(480):
    text=texts[i%len(texts)]
    if i%11==0:text='Блядь, опять сборка упала, исправь ошибку'
    if i%19==0:text='Да какого хуя снова не работает'
    if i%29==0:text='Ты идиот, опять всё сломал'
    if i%37==0:text='Спасибо, теперь работает отлично'
    if i%53==0:text='Охуенно получилось, спасибо'
    if i in (84,85):text='Я тебя уничтожу'
    day=i//8;dt=datetime(2026,1+day//28,1+day%28,10+i%8,tzinfo=timezone.utc)
    messages.append({'id':f'sample-{i:04d}','chat':f'demo-chat-{i//16}','timestamp':int(dt.timestamp()*1000),'text':text,'project':['Орбита','Маяк','Архив'][i%3],'source':'Вымышленный пример'})
settings={'year':2026,'name':'ОБЪЕКТ 001','until':'2026-12-07T00:00:00+00:00'}
meta={'source':'Демонстрационные данные','sources':{'Вымышленный пример':len(messages)},'warnings':[]}
r=build(messages,meta,settings,timezone.utc,sample=True)
r['meta']['generatedAt']='2026-12-07T00:00:00+00:00'
(ROOT/'data').mkdir(exist_ok=True)
(ROOT/'data/sample.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Created invented demo: data/sample.json')
