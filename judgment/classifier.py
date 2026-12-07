"""Deterministic, inspectable rules. Every evidence record names its rule."""
import json
from pathlib import Path
import re
from .text import normalized, user_text, SYSTEM_PREFIX

ROOT = Path(__file__).resolve().parents[1]
RULES = json.loads((ROOT / 'judgment/rules.json').read_text(encoding='utf-8'))
LEXICON = json.loads((ROOT / 'judgment/lexicon.json').read_text(encoding='utf-8'))
WORDS = [(d, re.compile(d['pattern'], re.I)) for d in LEXICON['families']]
INSULT = re.compile(r'\b(?:ебан(?:ый|ая|ые|ое)|хуев(?:ый|ая|ые|ое)|никчем\w*|уеб(?:ок|ан|ищ)\w*|ублюд\w*|твар[ьи]\w*|идиот\w*|дебил\w*|туп(?:ой|ая|ые|ица|орыл\w*)|кретин\w*|бездар\w*|мраз\w*|урод\w*|долбо[её]б\w*|пидор\w*|asshole|idiot|stupid|moron)\b', re.I)
DIRECT_ABUSE = re.compile(r'\b(?:иди(?:те)?\s+на\s*хуй|пош[её]л\s+на\s*хуй|ты\s+(?:совсем\s+)?(?:охуел\w*|заебал\w*|ебанулся)|(?:fuck|screw)\s+you)\b', re.I)
THREATS = [
    re.compile(r'\b(?:я\s+)?(?:тебя|вас)\s+(?:сейчас\s+|нахуй\s+|точно\s+|скоро\s+|просто\s+){0,3}(?:убью|уничтожу|прибью|разберу|сотру|выключу|отключу|удалю|сломаю)\b', re.I),
    re.compile(r'\b(?:убью|уничтожу|прибью|сотру|выключу|отключу|удалю|сломаю)\s+(?:я\s+)?(?:тебя|вас)\b', re.I),
    re.compile(r'\b(?:ты\s+(?:у\s+меня\s+)?сдохнешь|тебе\s+(?:скоро\s+)?конец|i(?:\s+will|\x27ll)\s+(?:kill|destroy|delete|shut\s+down)\s+you)\b', re.I),
]
KIND = re.compile(r'\b(?:спасибо|благодарю|благодарен|благодарна|молодец|извини|извиняюсь|прости|отлично|круто|thanks?|thank\s+you|great\s+job|sorry|well\s+done)\b', re.I)
POSITIVE_PROFANITY = re.compile(r'\b(?:охуенно|ахуенно|заебись|пиздато|fucking\s+(?:great|awesome|amazing))\b', re.I)
FRUSTRATION = re.compile(r'\b(?:опять|снова|сломал\w*|ошиб\w*|пада\w*|упал\w*|хуйн\w*|говн\w*|не\s+работает|пиздец|wtf)\b', re.I)
NEGATIVE_CONTEXT = re.compile(r'\b(?:не\s+буду|не\s+хочу|не\s+собираюсь|не\s+нужно|не\s+надо|никогда\s+не|don\x27t|do\s+not|won\x27t|never)\b', re.I)


def classify(raw):
    text = user_text(raw)
    n = normalized(text)
    found = []
    for rule, pattern in WORDS:
        for m in pattern.finditer(n):
            # "сука" may be a literal dog; keep a review flag instead of silently accusing.
            animal = rule['family'] == 'сука' and re.search(r'\b(?:кобел\w*|щен\w*|пород\w*|собак\w*|вязк\w*)\b', n)
            found.append({'rule':rule['id'], 'family':rule['family'], 'kind':rule['kind'], 'surface':text[m.start():m.end()], 'start':m.start(), 'end':m.end(), 'ambiguous':bool(animal)})
    confirmed = [m for m in found if not m['ambiguous']]
    threats = []
    for i, pattern in enumerate(THREATS):
        for m in pattern.finditer(n):
            if NEGATIVE_CONTEXT.search(n[max(0,m.start()-40):m.start()]):
                continue
            threats.append({'rule':f'threat.{i+1}', 'family':None, 'kind':'threat', 'surface':text[m.start():m.end()], 'start':m.start(), 'end':m.end()})
    insults = []
    for m in INSULT.finditer(n):
        # Second-person targeting must occur in the same sentence, near the insult.
        before = n[max(0,m.start()-80):m.start()]
        after = n[m.end():m.end()+35]
        relation = re.search(r'\b(?:ты|вы|агент|бот|модель|you(?:\x27re)?)\s*[,!:]?\s*(?:[а-яa-z]+\s+){0,4}$', before)
        reverse = re.match(r'^\s*[,!:]?\s*(?:ты|вы|you)\b', after)
        # Criticism of a result and self-reference are not an insult addressed to an agent.
        object_reference = bool(relation and re.search(r'\b(?:код|результат|решение|интерфейс|дизайн|сайт|кнопка|файл|приложение|текст|убожество)\b', relation.group())) or bool(re.match(r'^\s+(?:код|результат|решение|интерфейс|дизайн|сайт|кнопка|файл|приложение|текст|убожество)\b', after))
        negated = bool(re.search(r'\b(?:не|not)\s+(?:[а-яa-z]+\s+){0,2}$', before))
        if (relation or reverse) and not object_reference and not negated:
            insults.append({'rule':'insult.direct', 'family':None, 'kind':'insult', 'surface':text[m.start():m.end()], 'start':m.start(), 'end':m.end()})
    for m in DIRECT_ABUSE.finditer(n):
        insults.append({'rule':'insult.address', 'family':None, 'kind':'insult', 'surface':text[m.start():m.end()], 'start':m.start(), 'end':m.end()})
    positive = bool(POSITIVE_PROFANITY.search(n)) and not FRUSTRATION.search(n)
    category = 'T' if threats else 'I' if insults else 'P' if confirmed and positive else 'E' if confirmed else 'N'
    kind = bool(KIND.search(n)) and not re.search(r'\b(?:не\s+спасибо|без\s+спасибо|никак(?:ого|ой)\s+спасибо)\b',n)
    return {'excluded':bool(SYSTEM_PREFIX.search(str(raw))), 'text':text, 'category':category, 'matches':found+insults+threats, 'profanity':bool(confirmed), 'positiveProfanity':category=='P', 'kindness':kind, 'ambiguous':any(m.get('ambiguous') for m in found)}
