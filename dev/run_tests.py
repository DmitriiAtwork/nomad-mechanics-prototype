#!/usr/bin/env python3
"""Полная регрессия единого прототипа: все наборы Playwright по очереди.
Запуск из любой папки: python3 dev/run_tests.py [папка_результатов]
Печатает итог по каждому набору и пишет summary.json. Код выхода 1 — есть провалы."""
import json, os, re, subprocess, sys
DEV = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(DEV, 'test-out')
SUITES = ['test_frame.py', 'test_stage2.py', 'test_stage3.py', 'test_stage31.py', 'test_stage4.py', 'test_stage5.py', 'test_stage6.py', 'test_stage7.py', 'test_stage8.py', 'test_stage9.py', 'test_stage9_vr.py', 'test_stage12.py', 'test_stageAP.py', 'test_stage13.py', 'test_issue15.py', 'test_dashboard.py']
summary, bad = {}, 0
for s in SUITES:
    o = os.path.join(OUT, s[:-3]); os.makedirs(o, exist_ok=True)
    r = subprocess.run([sys.executable, s, o], cwd=DEV, capture_output=True, text=True, timeout=1800)
    log = r.stdout + r.stderr
    open(os.path.join(o, 'log.txt'), 'w').write(log)
    fails = re.findall(r'(?m)^FAIL (\S+)', log)
    passes = len(re.findall(r'(?m)^PASS ', log))
    ok = r.returncode == 0 and not fails and passes > 0
    summary[s] = {'passed': passes, 'total': passes + len(fails), 'failed': fails, 'exit': r.returncode}
    bad += 0 if ok else 1
    print(f"{s}: {passes} / {passes + len(fails)}" + ('' if ok else f"  ПРОВАЛ {fails[:5]} exit={r.returncode}"))
tp = sum(v['passed'] for v in summary.values()); tt = sum(v['total'] for v in summary.values())
print(f"ИТОГО: {tp} / {tt}")
json.dump({'suites': summary, 'passed': tp, 'total': tt}, open(os.path.join(OUT, 'summary.json'), 'w'), ensure_ascii=False, indent=1)
sys.exit(1 if bad else 0)
