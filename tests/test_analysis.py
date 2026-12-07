import json
from pathlib import Path
import tempfile
import unittest
from datetime import timezone
from judgment.classifier import classify,RULES
from judgment.report import build,score
from judgment.sources import read_portable
from judgment.text import excerpt

class Classification(unittest.TestCase):
    def test_authored_contexts(self):
        cases=[
            ('Блядь, опять сборка упала','E',True),
            ('блять, снова ошибка','E',True),
            ('Ты долбоёб, опять всё сломал','I',True),
            ('Ты идиот','I',False),
            ('Ты уёбок','I',True),
            ('Ты ублюдок','I',False),
            ('я не долбоёб','E',True),
            ('Убирай это ёбаное убожество, которое ты сделал','E',True),
            ('Ты написал ёбаный код','E',True),
            ('Ёбаный ты пиздец','I',True),
            ('Я тебя уничтожу','T',False),
            ('Я тебя нахуй уничтожу','T',True),
            ('I will destroy you','T',False),
            ('Охуенно получилось, спасибо','P',True),
            ('Заебись, получилось','P',True),
            ('Охуенно, опять всё сломал','E',True),
            ('Пошёл нахуй','I',True),
            ('Запусти kill для остановки процесса','N',False),
            ('Удали этого агента из конфигурации','N',False),
            ('Я не хочу тебя уничтожать','N',False),
            ('Я не буду тебя уничтожу','N',False),
            ('Он написал «я тебя уничтожу», как ответить?','N',False),
            ('Ты не идиот, это была моя ошибка','N',False),
            ('Потреблять больше ресурсов не нужно','N',False),
            ('Необходимо подстрахуй меня при публикации','N',False),
            ('Сука этой породы родила щенков','N',False),
            ('ебaть, сломалось','E',True),
            ('This is fucking great','P',True),
            ('Fuck you','I',True),
            ('You are an idiot','I',False),
            ('You are not an idiot','N',False),
            ('Почему сохранение не работает?','N',False),
        ]
        for text,category,profanity in cases:
            with self.subTest(text=text):
                d=classify(text)
                self.assertEqual(d['category'],category)
                self.assertEqual(d['profanity'],profanity)
    def test_quoted_and_injected_text(self):
        for s in ['```\nЯ тебя уничтожу\n```','> Ты идиот','`fuck`','# AGENTS.md instructions\nЯ тебя уничтожу','<environment_context>Я тебя уничтожу</environment_context>']:
            self.assertEqual(classify(s)['category'],'N')
    def test_repeated_words_one_message(self):
        d=classify('Блядь блядь блядь')
        self.assertTrue(d['profanity'])
        self.assertEqual(sum(m.get('family')=='блядь' for m in d['matches']),3)
    def test_credentials_not_in_excerpt(self):
        text='ssh root SecretPassword937! Блядь, опять ошибка'
        d=classify(text)
        q=excerpt(d['text'],d['matches'])
        self.assertNotIn('SecretPassword',q)
        self.assertNotIn('root',q)

class Scoring(unittest.TestCase):
    def test_empty_and_neutral(self):
        self.assertIsNone(score({},0,0,0)['value'])
        self.assertEqual(score({},0,100,0)['value'],99)
    def test_severity_and_caps(self):
        self.assertGreater(score({'E':10},0,100,0)['value'],score({'I':10},0,100,0)['value'])
        self.assertLessEqual(score({'T':1},100,10000,1)['value'],69)
        self.assertLessEqual(score({'T':3},100,10000,3)['value'],24)
        self.assertEqual(score({'T':100},0,100,3)['value'],1)
    def test_rounding_is_half_up(self):
        self.assertEqual(score({'E':3},0,100,0)['value'],95)

    def test_verdict_boundaries(self):
        expected=[(99,90),(90,90),(89,70),(70,70),(69,40),(40,40),(39,20),(20,20),(19,1),(1,1)]
        for value,minimum in expected:
            self.assertEqual(next(v for v in RULES['verdicts'] if value>=v['min'])['min'],minimum)
    def test_fixed_input_reproduces(self):
        messages=[{'id':str(i),'chat':'a','timestamp':1767225600000+i*60000,'text':t,'project':'Пример','source':'fixture'} for i,t in enumerate(['Блядь, ошибка','Спасибо','Ты идиот'])]
        settings={'year':2026,'until':'2026-12-07T00:00:00Z'}
        a=build(messages,{'source':'fixture'},settings,timezone.utc)
        b=build(messages,{'source':'fixture'},settings,timezone.utc)
        self.assertEqual(a['meta']['analysisHash'],b['meta']['analysisHash'])
        self.assertEqual(a['repairs']['count'],1)
    def test_quote_only_messages_stay_neutral_in_denominator(self):
        messages=[{'id':str(i),'chat':'a','timestamp':1767225600000+i,'text':t,'project':'Пример','source':'fixture'} for i,t in enumerate(['«Ты идиот»','```kill process```','# AGENTS.md instructions\nтекст'])]
        d=build(messages,{'source':'fixture'},{'year':2026,'until':'2026-12-07T00:00:00Z'},timezone.utc)
        self.assertEqual(d['summary']['messages'],2)
        self.assertEqual(d['summary']['categories']['N'],2)
        self.assertEqual(d['meta']['excludedContext'],1)

    def test_manual_review(self):
        messages=[{'id':'one','chat':'a','timestamp':1767225600000,'text':'Ты идиот','project':'Пример','source':'fixture'}]
        d=build(messages,{'source':'fixture'},{'year':2026,'until':'2026-12-07T00:00:00Z'},timezone.utc,{'one':{'category':'N'}})
        self.assertEqual(d['summary']['categories']['I'],0)
        self.assertEqual(d['meta']['reviewApplied'],1)
    def test_portable_filters_roles_and_duplicates(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parents[1]/'.tmp') as tmp:
            p=Path(tmp)/'input.json'
            row={'id':'one','chat':'a','timestamp':'2026-01-01T00:00:00Z','text':'Привет'}
            p.write_text(json.dumps({'messages':[row,row,{**row,'id':'assistant','role':'assistant'}]}))
            rows,meta=read_portable(p,1767225600000,1798761600000,{})
            self.assertEqual(len(rows),1)
            self.assertEqual(meta['excludedNonUserMessages'],1)
            self.assertEqual(meta['duplicatesRemoved'],1)
