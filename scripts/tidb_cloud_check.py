#!/usr/bin/env python3
"""Verificação NÃO destrutiva do CodeCK publicado com o TiDB Cloud existente.

Nunca apaga, trunca ou recria nada. Só lê o banco (SELECT) e usa a API pública como um estudante de teste.

  snapshot <arquivo.json>             conta as linhas de cada tabela (somente leitura)
  compare  <antes.json> <depois.json> falha se alguma tabela perdeu linhas ou sumiu
  persist                             conta de teste estuda pela API: erra, acerta, conclui a aula, ganha XP e ofensiva
  verify                              em outra sessão (ex.: depois de reiniciar ou republicar), confere na API e no banco

Variáveis:
  API                  URL publicada, ex.: https://codeck.onrender.com
  TEST_EMAIL           conta de teste (padrão: codeck-teste-persistencia@example.com); criada se não existir
  TEST_PASSWORD        senha da conta de teste (obrigatória; guarde como segredo)
  STATE_FILE           arquivo de estado entre persist e verify (padrão: codeck-cloud-check.json)
  CODECK_DB_HOST, CODECK_DB_PORT, CODECK_DB_USER, CODECK_DB_PASSWORD, CODECK_DB_NAME, CODECK_DB_SSL_CA (TLS do TiDB Cloud)
Requer: pip install pymysql
"""
import http.cookiejar, json, os, sys, time, urllib.error, urllib.request, uuid

API = os.environ.get("API", "").rstrip("/")
EMAIL = os.environ.get("TEST_EMAIL", "codeck-teste-persistencia@example.com")
PASSWORD = os.environ.get("TEST_PASSWORD", "")
STATE = os.environ.get("STATE_FILE", "codeck-cloud-check.json")
LESSON = "html-estrutura"


def db():
    import pymysql
    cfg = dict(host=os.environ["CODECK_DB_HOST"], port=int(os.environ.get("CODECK_DB_PORT", "4000")), user=os.environ["CODECK_DB_USER"],
               password=os.environ["CODECK_DB_PASSWORD"], database=os.environ.get("CODECK_DB_NAME", "codeck"), charset="utf8mb4", autocommit=True)
    if os.environ.get("CODECK_DB_SSL_CA"):
        cfg["ssl"] = {"ca": os.environ["CODECK_DB_SSL_CA"]}
    c = pymysql.connect(**cfg)
    # Sessão somente leitura: qualquer escrita acidental falha no próprio banco.
    with c.cursor() as cur:
        try:
            cur.execute("SET SESSION TRANSACTION READ ONLY")
        except Exception:
            pass
    return c


def snapshot(path):
    with db() as c, c.cursor() as cur:
        cur.execute("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")
        names = sorted(r[0] for r in cur.fetchall())
        counts = {}
        for t in names:
            cur.execute(f"SELECT COUNT(*) FROM `{t}`")
            counts[t] = cur.fetchone()[0]
    json.dump({"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "tables": counts}, open(path, "w"), indent=1)
    print(f"snapshot: {len(counts)} tabelas, {sum(counts.values())} linhas -> {path}")


def compare(before, after):
    a, b = json.load(open(before))["tables"], json.load(open(after))["tables"]
    lost = {t: (a[t], b.get(t)) for t in a if b.get(t) is None or b[t] < a[t]}
    new = sorted(set(b) - set(a))
    grew = {t: b[t] - a[t] for t in a if t in b and b[t] > a[t]}
    print("compare: tabelas novas:", new or "nenhuma")
    print("compare: tabelas que cresceram:", grew or "nenhuma")
    if lost:
        print("compare: FALHA, tabelas que perderam linhas ou sumiram:", lost)
        sys.exit(1)
    print("compare: nenhum dado foi perdido")


class Api:
    def __init__(self):
        if not API:
            sys.exit("defina API com a URL publicada")
        self.jar = http.cookiejar.CookieJar()
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        self.call("GET", "/api/auth/me")

    def cookie(self, name):
        return next((c.value for c in self.jar if c.name == name), None)

    def call(self, method, path, body=None, retries=8):
        for i in range(retries):
            req = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                         headers={"Content-Type": "application/json", "X-CSRF-Token": self.cookie("codeck_csrf") or "", "User-Agent": "codeck-cloud-check"})
            try:
                with self.op.open(req, timeout=90) as r:
                    return r.status, json.loads(r.read() or b"null")
            except urllib.error.HTTPError as e:
                if e.code in (502, 503, 504) and i < retries - 1:
                    time.sleep(15)  # plano gratuito acordando
                    continue
                raw = e.read()
                try:
                    return e.code, json.loads(raw or b"null")
                except ValueError:
                    return e.code, {"raw": raw[:200].decode(errors="replace")}
            except (urllib.error.URLError, TimeoutError):
                if i < retries - 1:
                    time.sleep(15)
                    continue
                raise


def login():
    if not PASSWORD:
        sys.exit("defina TEST_PASSWORD")
    api = Api()
    s, r = api.call("POST", "/api/auth/login", {"email": EMAIL, "password": PASSWORD})
    if s == 401:
        s2, r2 = api.call("POST", "/api/auth/register", {"email": EMAIL, "password": PASSWORD, "displayName": "Conta de teste CodeCK", "locale": "pt-BR",
                                                         "timezone": "America/Sao_Paulo", "acceptTerms": True, "ageGroup": "adult", "guardianConsent": False})
        assert s2 == 202, (s2, r2)
        if r2.get("status") != "can_login":
            sys.exit("a hospedagem exige confirmação de e-mail: crie a conta de teste, confirme o e-mail e rode de novo")
        s, r = api.call("POST", "/api/auth/login", {"email": EMAIL, "password": PASSWORD})
    assert s == 200, (s, r)
    return api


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


def persist():
    api = login()
    s, before = api.call("GET", "/api/me/dashboard")
    assert s == 200, before
    lesson = next(l for m in course()["modules"] for u in m["units"] for l in u["lessons"] if l["id"] == LESSON)
    _, info = api.call("GET", f"/api/lessons/{LESSON}")
    version = info.get("courseVersion")
    ex0 = lesson["exercises"][0]
    s, r = api.call("POST", f"/api/lessons/{LESSON}/attempts", {"clientEventId": "ev-" + uuid.uuid4().hex, "exerciseId": ex0["id"], "answer": "resposta-errada", "courseVersion": version})
    assert s == 200 and not r["correct"], r
    last, dup = None, "ev-" + uuid.uuid4().hex
    for ex in lesson["exercises"]:
        s, last = api.call("POST", f"/api/lessons/{LESSON}/attempts", {"clientEventId": "ev-" + uuid.uuid4().hex, "exerciseId": ex["id"], "answer": correct(ex), "courseVersion": version})
        assert s == 200 and last["correct"], last
    for _ in range(2):  # o mesmo evento duas vezes não pode duplicar
        s, r = api.call("POST", f"/api/lessons/{LESSON}/attempts", {"clientEventId": dup, "exerciseId": ex0["id"], "answer": correct(ex0), "courseVersion": version})
    s, after = api.call("GET", "/api/me/dashboard")
    assert last["lesson"]["completed"], last
    assert after["streak"]["studiedToday"], after["streak"]
    print(f"persist: aula {LESSON} concluída; XP {before['totalXp']} -> {after['totalXp']}; ofensiva {before['streak']['current']} -> {after['streak']['current']}")
    s, me = api.call("GET", "/api/auth/me")
    json.dump({"email": EMAIL, "userId": me.get("id"), "xp": after["totalXp"], "streak": after["streak"]["current"], "dup": dup}, open(STATE, "w"))


def verify():
    st = json.load(open(STATE))
    api = login()  # sessão nova, como outro aparelho
    s, dash = api.call("GET", "/api/me/dashboard")
    _, lesson = api.call("GET", f"/api/lessons/{LESSON}")
    assert lesson.get("completed") is True, lesson
    assert dash["totalXp"] >= st["xp"] and dash["streak"]["current"] >= st["streak"], (dash, st)
    print(f"verify (API): aula concluída, XP {dash['totalXp']}, ofensiva {dash['streak']['current']} recuperados em outra sessão")
    if os.environ.get("CODECK_DB_HOST"):
        with db() as c, c.cursor() as cur:
            cur.execute("SELECT learner_id FROM users WHERE id=%s", (st["userId"],))
            learner = cur.fetchone()[0]
            cur.execute("SELECT completed FROM lesson_progress WHERE learner_id=%s AND lesson_id=%s", (learner, LESSON))
            assert cur.fetchone()[0] == 1
            cur.execute("SELECT COUNT(*) FROM attempts WHERE learner_id=%s AND client_event_id=%s", (learner, st["dup"]))
            assert cur.fetchone()[0] == 1, "evento duplicado"
            cur.execute("SELECT COUNT(*) FROM activity_days WHERE learner_id=%s", (learner,))
            days = cur.fetchone()[0]
            print(f"verify (banco): progresso gravado, evento repetido sem duplicata, {days} dia(s) de atividade da conta de teste")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "snapshot": snapshot(sys.argv[2])
    elif cmd == "compare": compare(sys.argv[2], sys.argv[3])
    elif cmd == "persist": persist()
    elif cmd == "verify": verify()
    else: sys.exit(__doc__)
