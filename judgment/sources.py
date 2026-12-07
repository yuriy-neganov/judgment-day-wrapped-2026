"""Local Codex / portable JSON readers. No source database or transcript is copied."""
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
import sqlite3


def timestamp(value):
    if isinstance(value, (int,float)):
        return round(value if value > 10**11 else value*1000)
    dt=datetime.fromisoformat(str(value).replace('Z','+00:00'))
    if dt.tzinfo is None:raise ValueError('timestamp должен включать часовой пояс')
    return round(dt.timestamp()*1000)


def canonical_project(cwd, aliases):
    if not cwd:
        return 'Без папки'
    path = str(cwd).replace('\\','/').rstrip('/')
    path = re.split(r'/\.(?:worktrees|tmp)/',path)[0]
    name = Path(path).name or 'Без папки'
    return aliases.get(path,aliases.get(name,name))


def connection(path):
    conn = sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True)
    conn.row_factory = sqlite3.Row
    return conn


def tables(conn):
    return {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}


def read_codex(base, start, end, aliases):
    meta = {'source':'Codex','sources':{},'excludedSubagents':0,'skippedMalformed':0,'warnings':[]}
    threads, children = {}, set()
    state = base/'state_5.sqlite'
    if state.is_file():
        with connection(state) as c:
            if 'threads' in tables(c):
                threads = {r['id']:dict(r) for r in c.execute('SELECT id,cwd,source,rollout_path FROM threads')}
            if 'thread_spawn_edges' in tables(c):
                children = {r[0] for r in c.execute('SELECT child_thread_id FROM thread_spawn_edges')}
    excluded = {sid for sid,t in threads.items() if sid in children or 'subagent' in str(t['source']).lower()}
    meta['excludedSubagents'] = len(excluded)
    messages, covered = [], set()

    def add(sid, ts, text, source, mid=None):
        if sid in excluded or not start <= ts <= end:
            return
        rawid = f'{sid}:{mid or str(ts)+":"+text}'
        project = canonical_project(threads.get(sid,{}).get('cwd'),aliases)
        messages.append({'id':sha256(rawid.encode()).hexdigest()[:20], 'chat':sid, 'timestamp':ts, 'text':text, 'project':project, 'source':source})

    projection = base/'thread_history_1.sqlite'
    if projection.is_file():
        with connection(projection) as c:
            if 'thread_items' in tables(c):
                # Query only user items: never read reasoning, encrypted content or tool outputs.
                for r in c.execute("SELECT thread_id,item_id,created_at_ms,item_json FROM thread_items WHERE item_type IN ('userMessage','user_message') AND created_at_ms BETWEEN ? AND ? ORDER BY created_at_ms,thread_id,item_id",(start,end)):
                    sid = r['thread_id']
                    if sid in excluded:
                        continue
                    covered.add(sid)
                    try:
                        q = json.loads(r['item_json'])
                        text = '\n'.join(b.get('text','') for b in q.get('content',[]) if b.get('type') in ('text','input_text'))
                        add(sid,r['created_at_ms'],text,'Codex SQLite',r['item_id'])
                    except (ValueError,TypeError):
                        meta['skippedMalformed'] += 1
    # Journals are a fallback for chats without canonical user items in SQLite.
    paths = {Path(t['rollout_path']) for sid,t in threads.items() if sid not in covered and sid not in excluded and t.get('rollout_path')}
    for folder in ('sessions','archived_sessions'):
        if (base/folder).is_dir():
            paths.update((base/folder).rglob('*.jsonl'))
    for path in sorted(paths):
        if not path.is_file() or path.suffix != '.jsonl':
            continue
        sid, cwd, sub = None, None, False
        event_messages, responses, legacy = [], [], []
        with path.open(encoding='utf-8',errors='replace') as f:
            for line in f:
                try:
                    d=json.loads(line);q=d.get('payload',{})
                    if d.get('type')=='session_meta':
                        sid=q.get('id') or q.get('session_id');cwd=q.get('cwd')
                        sub='subagent' in str(q.get('source','')).lower()
                        if sid in covered or sid in excluded or sub:
                            break
                    if sid is None:
                        continue
                    ts=timestamp(d['timestamp']) if d.get('timestamp') else None
                    if ts is None or not start<=ts<=end:
                        continue
                    item=q.get('item',{}) if d.get('type')=='event_msg' and q.get('type')=='item_completed' else {}
                    if item.get('type') in ('UserMessage','userMessage'):
                        text='\n'.join(b.get('text','') for b in item.get('content',[]) if b.get('type') in ('text','input_text'))
                        event_messages.append((ts,text,item.get('id')))
                    elif d.get('type')=='event_msg' and q.get('type')=='user_message':
                        legacy.append((ts,q.get('message',''),None))
                    elif d.get('type')=='response_item' and q.get('type')=='message' and q.get('role')=='user':
                        text='\n'.join(b.get('text','') for b in q.get('content',[]) if b.get('type') in ('text','input_text'))
                        responses.append((ts,text,q.get('id')))
                except (ValueError,TypeError,KeyError):
                    meta['skippedMalformed'] += 1
        if sid and sid not in covered and sid not in excluded and not sub:
            threads.setdefault(sid,{'cwd':cwd})
            for ts,text,mid in event_messages or legacy or responses:
                add(sid,ts,text,'Codex JSONL',mid)
    known = {m['chat'] for m in messages}
    history=base/'history.jsonl'
    if history.is_file():
        with history.open(encoding='utf-8',errors='replace') as f:
            for line in f:
                try:
                    q=json.loads(line);sid=q.get('session_id');ts=timestamp(q.get('ts',0))
                    if sid and sid not in known and sid not in excluded:
                        add(sid,ts,q.get('text',''),'Codex CLI')
                except (ValueError,TypeError):
                    meta['skippedMalformed']+=1
    # A canonical message ID and exact source duplicates are never counted twice.
    unique={}
    fingerprints=set()
    for m in messages:
        fp=(m['chat'],m['timestamp'],m['text'])
        if fp in fingerprints or m['id'] in unique:
            continue
        fingerprints.add(fp);unique[m['id']]=m
    result=sorted(unique.values(),key=lambda m:(m['timestamp'],m['id']))
    meta['duplicatesRemoved']=len(messages)-len(result)
    meta['sources']=dict(Counter(m['source'] for m in result))
    if not result:
        meta['warnings'].append('Локальные сообщения Codex не найдены. Можно использовать переносимый JSON-экспорт.')
    return result,meta


def read_portable(path, start, end, aliases):
    payload=json.loads(path.read_text(encoding='utf-8'))
    rows=payload if isinstance(payload,list) else payload.get('messages',[])
    out={};non_user=0;child_chats=set();fingerprints=set();duplicates=0
    for i,r in enumerate(rows):
        if r.get('role','user')!='user':
            non_user+=1;continue
        if r.get('subagent'):
            child_chats.add(str(r.get('chat') or r.get('sessionId') or i));continue
        ts=timestamp(r['timestamp'])
        if not start<=ts<=end:
            continue
        text=str(r.get('text',''));chat=str(r.get('chat') or r.get('sessionId') or 'import')
        mid=sha256(f"{chat}:{r.get('id') or str(ts)+':'+text}".encode()).hexdigest()[:20]
        fp=(chat,ts,text)
        if mid in out or fp in fingerprints:
            duplicates+=1;continue
        fingerprints.add(fp)
        out[mid]={'id':mid,'chat':chat,'timestamp':ts,'text':text,'project':canonical_project(r.get('project'),aliases),'source':'JSON-импорт'}
    return sorted(out.values(),key=lambda m:(m['timestamp'],m['id'])),{'source':'JSON-импорт','sources':{'JSON-импорт':len(out)},'excludedSubagents':len(child_chats),'excludedNonUserMessages':non_user,'duplicatesRemoved':duplicates,'warnings':[]}
