#!/usr/bin/env python3
"""Local functional checks; no build and no CI runner."""
import json
from pathlib import Path
import sys
import unittest
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
(ROOT/'.tmp').mkdir(exist_ok=True)
suite=unittest.defaultTestLoader.discover(str(ROOT/'tests'))
result=unittest.TextTestRunner(verbosity=2).run(suite)
if not result.wasSuccessful():sys.exit(1)
for name in ['sample','report']:
    p=ROOT/f'data/{name}.json'
    if not p.exists():continue
    d=json.loads(p.read_text(encoding='utf-8'));s=d['summary']
    assert sum(s['categories'].values())==s['messages']
    assert s['profanityMessages']<=s['messages']
    assert s['matMessages']<=s['profanityMessages']
    assert sum(x['messages'] for x in d['monthly'])==s['messages']
    assert len({e['id'] for e in d['events']})==len(d['events'])
    assert not any('password' in e['excerpt'].lower() and '[скрыто]' not in e['excerpt'] and 'скрыт' not in e['excerpt'] for e in d['events'])
    print(f'{name}: snapshot invariants OK')
