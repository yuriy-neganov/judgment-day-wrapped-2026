"""Structural exclusions before classification; redaction only for display."""
import re
import unicodedata

SYSTEM_PREFIX = re.compile(r'^\s*(?:# AGENTS\.md instructions|<send_user_message_question_reply>|<INSTRUCTIONS>|<system(?:>|\s)|<developer(?:>|\s)|<environment_context>)', re.I)

def user_text(text):
    text = unicodedata.normalize('NFKC', str(text)).replace('\r\n', '\n')
    # These are generated context messages, not the owner's authored requests.
    if SYSTEM_PREFIX.search(text):
        return ''
    for tag in ('environment_context', 'system-reminder', 'turn_aborted', 'file', 'image'):
        text = re.sub(fr'<{tag}(?:\s[^>]*)?>[\s\S]*?</{tag}>', ' ', text, flags=re.I)
    text = re.sub(r'```[\s\S]*?(?:```|\Z)', ' ', text)
    text = re.sub(r'`[^`\n]*`', ' ', text)
    text = re.sub(r'(?m)^\s*>.*$', ' ', text)
    # Quoted speech is not attributed to the author; code and foreign text are excluded.
    text = re.sub(r'«[^»]*»|“[^”]*”|"[^"\n]*"', ' ', text)
    text = re.sub(r'https?://\S+', ' ', text)
    text = re.sub(r'(?im)^# Files (?:mentioned|pasted) by the user:.*?(?=\n\n[^#\n]|\Z)', ' ', text, flags=re.S)
    text = re.sub(r'(?m)^## [^\n]*:\s*(?:/|[A-Za-z]:\\)[^\n]*$', ' ', text)
    return text.strip()

def normalized(text):
    # Confusable Latin glyphs only inside mixed Cyrillic words. Do not transliterate code.
    table = str.maketrans({'a':'а','b':'в','c':'с','e':'е','o':'о','p':'р','x':'х','y':'у','k':'к'})
    def token(m):
        w = m.group()
        return w.translate(table) if re.search('[а-яё]', w, re.I) else w
    return re.sub(r'[\w*]+', token, text.lower()).replace('ё', 'е')

def redact(text):
    text = re.sub(r'https?://\S+', '[ссылка]', text)
    text = re.sub(r'(?<!\w)(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?', '[адрес]', text)
    text = re.sub(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}', '[почта]', text)
    text = re.sub(r'(?i)\b(?:sk-[\w-]{8,}|gh[pousr]_[\w]{8,}|eyJ[\w.-]{20,})', '[скрыто]', text)
    text = re.sub(r'(?:~|/Users/|/home/|[A-Za-z]:\\)[^\s,;]+', '[путь]', text)
    text = re.sub(r'(?i)(пароль|password|token|токен|secret|api[_-]?key)\s*[:=]?\s*\S+', r'\1 [скрыто]', text)
    # Conservative masking for identifiers/passwords that mix Latin letters and digits.
    text = re.sub(r'(?<!\w)(?=[^\s<>]{8,}(?:\s|$))(?=[^\s<>]*[A-Za-z])(?=[^\s<>]*\d)[^\s<>]+', '[скрыто]', text)
    return re.sub(r'\s+', ' ', text).strip()

def excerpt(text, matches):
    if not matches:
        return ''
    # Credential-bearing messages show only the classified words, never nearby secrets.
    if re.search(r'(?i)\b(?:ssh|root|password|token|secret|api[_-]?key)\b|парол|токен', text):
        return 'Контекст с данными доступа скрыт. Совпадения: ' + ', '.join(dict.fromkeys(redact(m['surface']) for m in matches))
    start = min(m['start'] for m in matches)
    end = max(m['end'] for m in matches)
    a, b = max(0, start-48), min(len(text), max(end+48, start+120))
    return ('…' if a else '') + redact(text[a:b])[:240] + ('…' if b < len(text) else '')
