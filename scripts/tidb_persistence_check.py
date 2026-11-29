#!/usr/bin/env python3
"""Validação de persistência no TiDB (ou MySQL compatível).

Fases (rode uma por vez):
  prepare   cria o banco e a tabela lesson_progress no formato do protótipo, com um registro já concluído
  attempts  com a API no ar, responde errado, certo e repete a aula html-estrutura como visitante (cookie codeck_learner)
  verify    confere no banco e pela API (após reiniciar a API) que o estado esperado foi gravado e recuperado

Variáveis: CODECK_DB_HOST, CODECK_DB_PORT, CODECK_DB_USER, CODECK_DB_PASSWORD, CODECK_DB_NAME, API (ex.: http://127.0.0.1:18086)
Para TLS (TiDB Cloud) defina CODECK_DB_SSL_CA com o caminho do certificado. Requer: pip install pymysql
"""
import json, os, sys, urllib.request, http.cookiejar, uuid

import pymysql

DB = dict(host=os.environ.get("CODECK_DB_HOST", "127.0.0.1"), port=int(os.environ.get("CODECK_DB_PORT", "4000")),
          user=os.environ.get("CODECK_DB_USER", "root"), password=os.environ.get("CODECK_DB_PASSWORD", ""))
if os.environ.get("CODECK_DB_SSL_CA"):
    DB["ssl"] = {"ca": os.environ["CODECK_DB_SSL_CA"]}
NAME = os.environ.get("CODECK_DB_NAME", "codeck")
API = os.environ.get("API", "http://127.0.0.1:18086")
STATE = os.environ.get("STATE_FILE", "/tmp/codeck-tidb-check.json")
LEGACY = "prototipo-learner-001"


def conn(db=True):
    return pymysql.connect(database=NAME if db else None, autocommit=True, **DB)


def prepare():
    with conn(False) as c, c.cursor() as cur:
        cur.execute(f"DROP DATABASE IF EXISTS {NAME}")
        cur.execute(f"CREATE DATABASE {NAME}")
    with conn() as c, c.cursor() as cur:
        cur.execute("CREATE TABLE lesson_progress (learner_id VARCHAR(64) NOT NULL, lesson_id VARCHAR(128) NOT NULL, completed BOOLEAN NOT NULL DEFAULT FALSE, attempts INT NOT NULL DEFAULT 0, updated_at TIMESTAMP NULL, PRIMARY KEY (learner_id, lesson_id))")
        cur.execute("INSERT INTO lesson_progress (learner_id, lesson_id, completed, attempts, updated_at) VALUES (%s, 'html-estrutura', TRUE, 2, NOW())", (LEGACY,))
    print("prepare: banco recriado com progresso do protótipo (learner", LEGACY, ")")


class Api:
    def __init__(self, cookies=None):
        self.jar = http.cookiejar.CookieJar()
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        self.op.open(API + "/api/auth/me").read()
        for name, value in (cookies or {}).items():
            self.jar.set_cookie(http.cookiejar.Cookie(0, name, value, None, False, "127.0.0.1", False, False, "/", True, False, None, False, None, None, {}))

    def cookie(self, name):
        return next((c.value for c in self.jar if c.name == name), None)

    def call(self, method, path, body=None):
        req = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json", "X-CSRF-Token": self.cookie("codeck_csrf") or ""})
        try:
            with self.op.open(req) as r:
                return r.status, json.loads(r.read() or b"null")
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"null")


def course():
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, "..", "content", "courses", "html.json"), encoding="utf-8") as f:
        return json.load(f)


def correct(ex):
    t = ex["type"]
    if t == "fill_blank": return [b["accept"][0] for b in ex["blanks"]]
    if t == "output": return ex["accept"][0]
    if t == "debug": return {"line": ex["bugLine"], "option": ex["answer"]}
    return ex["answer"]


def attempts():
    lesson = course()["modules"][0]["units"][0]["lessons"][0]
    assert lesson["id"] == "html-estrutura"
    api = Api()
    ex0 = lesson["exercises"][0]
    s, r = api.call("POST", "/api/lessons/html-estrutura/attempts", {"clientEventId": "ev-" + uuid.uuid4().hex, "exerciseId": ex0["id"], "answer": "resposta-errada"})
    assert s == 200 and not r["correct"] and not r["lesson"]["completed"], r
    print("attempts: erro registrado sem conclusão")
    last = None
    for ex in lesson["exercises"]:
        s, last = api.call("POST", "/api/lessons/html-estrutura/attempts", {"clientEventId": "ev-" + uuid.uuid4().hex, "exerciseId": ex["id"], "answer": correct(ex)})
        assert s == 200 and last["correct"], last
    assert last["lesson"]["completed"] and last["lesson"]["newlyCompleted"], last
    print("attempts: acertos concluíram a aula")
    dup_id = "ev-" + uuid.uuid4().hex
    for _ in range(2):
        s, r = api.call("POST", "/api/lessons/html-estrutura/attempts", {"clientEventId": dup_id, "exerciseId": ex0["id"], "answer": correct(ex0)})
    assert r.get("replayed"), r
    s, r = api.call("POST", "/api/lessons/html-estrutura/attempts", {"clientEventId": "ev-" + uuid.uuid4().hex, "exerciseId": ex0["id"], "answer": correct(ex0)})
    assert r["lesson"]["completed"] and not r["lesson"]["newlyCompleted"], r
    print("attempts: repetição sem duplicata e sem nova conclusão")
    json.dump({"learner": api.cookie("codeck_learner"), "dup": dup_id, "exercises": len(lesson["exercises"])}, open(STATE, "w"))


def verify():
    st = json.load(open(STATE))
    with conn() as c, c.cursor() as cur:
        cur.execute("SELECT status, completed, completed_via FROM lesson_progress WHERE learner_id=%s AND lesson_id='html-estrutura'", (LEGACY,))
        legacy = cur.fetchone()
        assert legacy == ("COMPLETED", 1, "legacy"), legacy
        print("verify: progresso do protótipo preservado e migrado:", legacy)
        cur.execute("SELECT status, completed, attempt_count FROM lesson_progress WHERE learner_id=%s AND lesson_id='html-estrutura'", (st["learner"],))
        row = cur.fetchone()
        assert row[0] == "COMPLETED" and row[1] == 1, row
        cur.execute("SELECT COUNT(*) FROM attempts WHERE learner_id=%s AND client_event_id=%s", (st["learner"], st["dup"]))
        assert cur.fetchone()[0] == 1
        cur.execute("SELECT COUNT(*) FROM attempts WHERE learner_id=%s", (st["learner"],))
        n = cur.fetchone()[0]
        assert n == 1 + st["exercises"] + 2, n
        cur.execute("SELECT version FROM flyway_schema_history WHERE success = 1 ORDER BY installed_rank")
        print("verify: migrações aplicadas:", [r[0] for r in cur.fetchall()])
        print("verify: no banco, aula concluída e", n, "tentativas únicas (reenvio não duplicou)")
    api = Api({"codeck_learner": st["learner"]})
    s, lesson = api.call("GET", "/api/lessons/html-estrutura")
    assert s == 200 and lesson["completed"] is True, (s, lesson)
    api2 = Api({"codeck_learner": LEGACY})
    s, lesson2 = api2.call("GET", "/api/lessons/html-estrutura")
    assert lesson2["completed"] is True, lesson2
    print("verify: após reiniciar a API, a aula aparece concluída para o visitante e para o learner do protótipo")


if __name__ == "__main__":
    {"prepare": prepare, "attempts": attempts, "verify": verify}[sys.argv[1]]()
