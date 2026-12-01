#!/usr/bin/env python3
"""CodeCK: backup do TiDB, cópia para o PostgreSQL (Neon) e conferência linha a linha.

O TiDB só é lido (SELECT, SHOW e um snapshot consistente). Nada é gravado, apagado ou alterado na origem.
No destino, toda a carga roda numa única transação: se qualquer conferência falhar, nada fica gravado.

Comandos (veja a ordem completa no README.md desta pasta):

  backup <arquivo.jsonl.gz>
      Backup lógico do TiDB num snapshot consistente, no mesmo formato de scripts/backup_db.py.
      Restaurável no TiDB/MySQL (scripts/backup_db.py restore) e carregável no Neon (copiar --origem-backup).

  conferir-antes [--origem-backup ARQ]
      Só leitura nos dois lados. Confere TLS, privilégios da conta do TiDB, tabelas e colunas, e converte
      todas as linhas sem gravar, para achar antes qualquer valor que o PostgreSQL recusaria.

  copiar [--origem-backup ARQ] [--substituir] [--aulas A,B,C,D] [--email E] [--relatorio ARQ]
      Copia todas as tabelas para o Neon, compara linha a linha, confere vínculos e o progresso por conta
      e só então confirma a transação. --substituir esvazia as tabelas do CodeCK no destino na mesma transação
      (use na troca final, depois do ensaio).

  verificar [--origem-backup ARQ] [--aulas A,B,C,D] [--email E] [--relatorio ARQ]
      Repete a comparação completa sem gravar nada. Com as gravações do app paradas, não pode haver diferença.

Variáveis de ambiente (nunca coloque valores em arquivos do repositório):
  TIDB_HOST, TIDB_PORT (4000), TIDB_USER, TIDB_PASSWORD, TIDB_DATABASE   conta de leitura do TiDB Cloud
  TIDB_SSL_CA        CA da cadeia TLS do TiDB (padrão: infrastructure/certificates/isrgrootx1.pem)
  NEON_DATABASE_URL  postgresql://usuario:senha@ep-....neon.tech/banco?sslmode=verify-full&sslrootcert=system
  Somente para ensaio local: TIDB_SSL=desligado e NEON_SEM_TLS_LOCAL=1 (aceitos apenas com host local).

Saída: 0 tudo confere, 1 divergência encontrada (nada foi confirmado no destino), 2 erro de uso ou de conexão.
Requer: pip install -r requirements.txt
"""
import argparse
import base64
import datetime as dt
import decimal
import gzip
import hashlib
import json
import os
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
CA_PADRAO = AQUI.parent.parent / "infrastructure" / "certificates" / "isrgrootx1.pem"
UTC = dt.timezone.utc

# Todas as tabelas do CodeCK (V1, V2 e V3). A ordem só organiza a leitura: não há chaves estrangeiras.
TABELAS = [
    "users", "user_identities", "sessions", "auth_tokens", "learners", "learner_profiles", "preferences",
    "content_items", "content_versions", "enrollments", "lesson_progress", "attempts", "mastery", "review_items",
    "practice_sessions", "sync_events", "xp_events", "activity_days", "achievements", "share_links", "certificates",
    "diagnostic_states", "notifications", "push_subscriptions", "audit_log",
    "demo_products", "demo_coupons", "demo_orders", "demo_order_items", "demo_payments", "demo_refunds",
    "demo_webhook_events", "demo_enrollments",
]
# Existem na origem e ficam de fora de propósito (vão para o backup, não para o Neon).
IGNORADAS = {"flyway_schema_history"}

# Vínculos lógicos (filho -> pai). Linhas com qualquer coluna nula no filho não são cobradas.
VINCULOS = [
    ("users.learner_id -> learners.id", "users", ["learner_id"], "learners", ["id"]),
    ("learners.user_id -> users.id", "learners", ["user_id"], "users", ["id"]),
    ("user_identities.user_id -> users.id", "user_identities", ["user_id"], "users", ["id"]),
    ("sessions.user_id -> users.id", "sessions", ["user_id"], "users", ["id"]),
    ("auth_tokens.user_id -> users.id", "auth_tokens", ["user_id"], "users", ["id"]),
    ("learner_profiles.user_id -> users.id", "learner_profiles", ["user_id"], "users", ["id"]),
    ("preferences.user_id -> users.id", "preferences", ["user_id"], "users", ["id"]),
    ("diagnostic_states.user_id -> users.id", "diagnostic_states", ["user_id"], "users", ["id"]),
    ("certificates.user_id -> users.id", "certificates", ["user_id"], "users", ["id"]),
    ("share_links.user_id -> users.id", "share_links", ["user_id"], "users", ["id"]),
    ("notifications.user_id -> users.id", "notifications", ["user_id"], "users", ["id"]),
    ("push_subscriptions.user_id -> users.id", "push_subscriptions", ["user_id"], "users", ["id"]),
    ("lesson_progress.learner_id -> learners.id", "lesson_progress", ["learner_id"], "learners", ["id"]),
    ("attempts.learner_id -> learners.id", "attempts", ["learner_id"], "learners", ["id"]),
    ("enrollments.learner_id -> learners.id", "enrollments", ["learner_id"], "learners", ["id"]),
    ("mastery.learner_id -> learners.id", "mastery", ["learner_id"], "learners", ["id"]),
    ("review_items.learner_id -> learners.id", "review_items", ["learner_id"], "learners", ["id"]),
    ("practice_sessions.learner_id -> learners.id", "practice_sessions", ["learner_id"], "learners", ["id"]),
    ("sync_events.learner_id -> learners.id", "sync_events", ["learner_id"], "learners", ["id"]),
    ("xp_events.learner_id -> learners.id", "xp_events", ["learner_id"], "learners", ["id"]),
    ("activity_days.learner_id -> learners.id", "activity_days", ["learner_id"], "learners", ["id"]),
    ("achievements.learner_id -> learners.id", "achievements", ["learner_id"], "learners", ["id"]),
    ("content_items.(id, published_version) -> content_versions", "content_items", ["id", "published_version"],
     "content_versions", ["content_id", "version"]),
    ("attempts.(course_id, course_version) -> content_versions", "attempts", ["course_id", "course_version"],
     "content_versions", ["content_id", "version"]),
    ("demo_orders.user_id -> users.id", "demo_orders", ["user_id"], "users", ["id"]),
    ("demo_order_items.order_id -> demo_orders.id", "demo_order_items", ["order_id"], "demo_orders", ["id"]),
    ("demo_order_items.product_id -> demo_products.id", "demo_order_items", ["product_id"], "demo_products", ["id"]),
    ("demo_payments.order_id -> demo_orders.id", "demo_payments", ["order_id"], "demo_orders", ["id"]),
    ("demo_refunds.payment_id -> demo_payments.id", "demo_refunds", ["payment_id"], "demo_payments", ["id"]),
    ("demo_enrollments.order_id -> demo_orders.id", "demo_enrollments", ["order_id"], "demo_orders", ["id"]),
]


class Falha(Exception):
    """Erro de uso, de conexão ou de dado que impede continuar com segurança."""


def log(msg=""):
    print(msg, flush=True)


def exigir(nome):
    v = os.environ.get(nome)
    if v is None or v == "":
        raise Falha(f"defina a variável de ambiente {nome}")
    return v


def host_local(h):
    return (h or "").strip("[]") in ("127.0.0.1", "localhost", "::1")


def mascarar(email):
    if not email or "@" not in email:
        return "?"
    nome, dominio = email.split("@", 1)
    return nome[:2] + "***@" + dominio


# ---------------------------------------------------------------- conexões

def conectar_tidb():
    import pymysql
    host = exigir("TIDB_HOST")
    banco = exigir("TIDB_DATABASE")
    senha = os.environ.get("TIDB_PASSWORD")
    if senha is None:
        raise Falha("defina a variável de ambiente TIDB_PASSWORD")
    cfg = dict(host=host, port=int(os.environ.get("TIDB_PORT", "4000")), user=exigir("TIDB_USER"), password=senha,
               database=banco, charset="utf8mb4", autocommit=False, connect_timeout=20, read_timeout=900)
    if os.environ.get("TIDB_SSL", "verificar") == "desligado":
        if not host_local(host):
            raise Falha("TIDB_SSL=desligado só é aceito para um TiDB local de ensaio")
    else:
        ca = os.environ.get("TIDB_SSL_CA") or str(CA_PADRAO)
        if not Path(ca).is_file():
            raise Falha(f"CA do TiDB não encontrada em {ca}; defina TIDB_SSL_CA")
        cfg.update(ssl_ca=ca, ssl_verify_cert=True, ssl_verify_identity=True)
    c = pymysql.connect(**cfg)
    with c.cursor() as cur:
        cur.execute("SET time_zone = '+00:00'")
        cifra = ""
        try:
            cur.execute("SHOW STATUS LIKE 'Ssl_cipher'")
            r = cur.fetchone()
            cifra = (r[1] if r else "") or ""
        except Exception:
            pass
    if not host_local(host) and not cifra:
        raise Falha("a conexão com o TiDB não está usando TLS")
    log(f"TiDB: {host} banco {banco}, TLS {cifra or 'desligado (ensaio local)'}")
    return c, banco


def conectar_neon(somente_leitura):
    import psycopg
    from psycopg.conninfo import conninfo_to_dict
    p = conninfo_to_dict(exigir("NEON_DATABASE_URL"))
    host = p.get("host", "")
    if not p.get("sslmode"):
        if psycopg.pq.version() >= 160000:
            p["sslmode"], p["sslrootcert"] = "verify-full", p.get("sslrootcert", "system")
        else:
            p["sslmode"] = "require"
    if p["sslmode"] in ("disable", "allow", "prefer"):
        if not (host_local(host) and os.environ.get("NEON_SEM_TLS_LOCAL") == "1"):
            raise Falha(f"sslmode={p['sslmode']} não protege a conexão; use verify-full (ou require) no NEON_DATABASE_URL")
    if "-pooler" in host:
        log("aviso: NEON_DATABASE_URL usa o endpoint com pooler; para a carga prefira o endereço direto (sem -pooler)")
    p.setdefault("application_name", "codeck-migracao")
    p.setdefault("connect_timeout", "20")
    c = psycopg.connect(**p, autocommit=False)
    c.execute("SET TIME ZONE 'UTC'")
    if somente_leitura:
        c.execute("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY")
    c.commit()
    tls = c.pgconn.ssl_in_use
    if not tls and not host_local(host):
        raise Falha("a conexão com o Neon não está usando TLS")
    versao = c.execute("SHOW server_version").fetchone()[0]
    log(f"Neon: {host} banco {p.get('dbname', '?')}, PostgreSQL {versao}, TLS {'sim' if tls else 'não (ensaio local)'}")
    return c


# ---------------------------------------------------------------- origem: TiDB ao vivo ou arquivo de backup

def enc(v):
    """Mesma codificação de scripts/backup_db.py."""
    if isinstance(v, (dt.datetime, dt.date)):
        return {"$t": v.isoformat()}
    if isinstance(v, decimal.Decimal):
        return {"$d": str(v)}
    if isinstance(v, (bytes, bytearray)):
        return {"$b": base64.b64encode(v).decode()}
    return v


def digest_backup(rows):
    """Mesmo checksum de scripts/backup_db.py, para que o verify de lá aceite este arquivo."""
    h = hashlib.sha256()
    for r in sorted(json.dumps([enc(x) for x in r], sort_keys=True, default=str) for r in rows):
        h.update(r.encode())
    return h.hexdigest()


class OrigemTidb:
    def __init__(self):
        self.conn, self.banco = conectar_tidb()
        self.cur = self.conn.cursor()
        # Snapshot consistente: todas as leituras abaixo enxergam o mesmo instante do banco.
        self.cur.execute("START TRANSACTION WITH CONSISTENT SNAPSHOT")
        self.instante = None
        try:
            self.cur.execute("SELECT @@tidb_current_ts, NOW(3)")
            ts, agora = self.cur.fetchone()
            self.instante = f"{agora.isoformat()} UTC (TSO {ts})"
        except Exception:
            self.cur.execute("SELECT NOW(3)")
            self.instante = f"{self.cur.fetchone()[0].isoformat()} UTC"
        log(f"snapshot da origem: {self.instante}")
        self._colunas = None

    def descricao(self):
        return f"TiDB ao vivo ({self.banco}, snapshot {self.instante})"

    def colunas(self):
        if self._colunas is None:
            self.cur.execute("SELECT table_name FROM information_schema.tables WHERE table_schema = %s AND table_type = 'BASE TABLE'",
                             (self.banco,))
            tabelas = [r[0] for r in self.cur.fetchall()]
            self.cur.execute("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = %s "
                             "ORDER BY table_name, ordinal_position", (self.banco,))
            cols = {t: [] for t in tabelas}
            for t, c in self.cur.fetchall():
                if t in cols:
                    cols[t].append(c)
            self._colunas = cols
        return self._colunas

    def linhas(self, tabela):
        cols = ", ".join(f"`{c}`" for c in self.colunas()[tabela])
        self.cur.execute(f"SELECT {cols} FROM `{tabela}`")
        while True:
            lote = self.cur.fetchmany(2000)
            if not lote:
                break
            yield from lote

    def privilegios(self):
        try:
            self.cur.execute("SHOW GRANTS")
            return [r[0] for r in self.cur.fetchall()]
        except Exception as e:
            return [f"(não foi possível ler: {e})"]

    def backup(self, caminho):
        with gzip.open(caminho, "xt", encoding="utf-8") as out:
            out.write(json.dumps({"kind": "meta", "database": self.banco, "snapshot": self.instante,
                                  "createdAt": dt.datetime.now(UTC).isoformat(), "tool": "migration/neon-postgres"}) + "\n")
            total = 0
            for t, cols in sorted(self.colunas().items()):
                self.cur.execute(f"SHOW CREATE TABLE `{t}`")
                out.write(json.dumps({"kind": "table", "name": t, "ddl": self.cur.fetchone()[1], "columns": cols}) + "\n")
                rows = list(self.linhas(t))
                for r in rows:
                    out.write(json.dumps({"kind": "row", "table": t, "values": [enc(x) for x in r]}) + "\n")
                out.write(json.dumps({"kind": "summary", "table": t, "columns": cols, "count": len(rows),
                                      "sha256": digest_backup(rows)}) + "\n")
                total += len(rows)
                log(f"  {t}: {len(rows)} linhas")
        return total

    def fechar(self):
        try:
            self.conn.rollback()
        finally:
            self.conn.close()


def dec_backup(v):
    if isinstance(v, dict):
        if "$t" in v:
            s = v["$t"]
            return dt.date.fromisoformat(s) if len(s) == 10 else dt.datetime.fromisoformat(s)
        if "$d" in v:
            return decimal.Decimal(v["$d"])
        if "$b" in v:
            return base64.b64decode(v["$b"])
    return v


class OrigemBackup:
    def __init__(self, caminho):
        self.caminho = caminho
        self._colunas, self._linhas, resumos, self.meta = {}, {}, {}, {}
        with gzip.open(caminho, "rt", encoding="utf-8") as f:
            for linha in f:
                rec = json.loads(linha)
                k = rec["kind"]
                if k == "meta":
                    self.meta = rec
                elif k == "table":
                    self._colunas[rec["name"]] = rec.get("columns")
                    self._linhas[rec["name"]] = []
                elif k == "row":
                    self._linhas[rec["table"]].append(tuple(dec_backup(v) for v in rec["values"]))
                elif k == "summary":
                    resumos[rec["table"]] = rec
        for t, rows in self._linhas.items():
            s = resumos.get(t)
            if s is None:
                raise Falha(f"backup incompleto: falta o resumo da tabela {t}")
            if self._colunas.get(t) is None:
                self._colunas[t] = s["columns"]
            if len(rows) != s["count"]:
                raise Falha(f"backup corrompido: {t} tem {len(rows)} linhas e o resumo diz {s['count']}")
            # O checksum de backup_db.py usa os valores codificados; recalculamos sobre os valores lidos do arquivo.
            if digest_backup(rows) != s["sha256"]:
                raise Falha(f"backup corrompido: checksum de {t} não confere")
        self.instante = self.meta.get("snapshot") or self.meta.get("createdAt") or "?"
        log(f"backup {caminho}: {len(self._linhas)} tabelas íntegras, snapshot {self.instante}")

    def descricao(self):
        return f"backup {self.caminho} (snapshot {self.instante})"

    def colunas(self):
        return self._colunas

    def linhas(self, tabela):
        return iter(self._linhas[tabela])

    def privilegios(self):
        return ["(origem é um arquivo de backup)"]

    def fechar(self):
        pass


def abrir_origem(args):
    return OrigemBackup(args.origem_backup) if getattr(args, "origem_backup", None) else OrigemTidb()


# ---------------------------------------------------------------- destino e plano

def meta_destino(pg):
    cols = {}
    for t, c, tipo, maxlen, nulo, padrao in pg.execute(
            "SELECT table_name, column_name, data_type, character_maximum_length, is_nullable, column_default "
            "FROM information_schema.columns WHERE table_schema = current_schema() ORDER BY table_name, ordinal_position"):
        cols.setdefault(t, {})[c] = dict(tipo=tipo, maxlen=maxlen, nulo=(nulo == "YES"), padrao=padrao)
    pks = {}
    for t, c in pg.execute(
            "SELECT tc.table_name, kcu.column_name FROM information_schema.table_constraints tc "
            "JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name "
            "AND kcu.table_schema = tc.table_schema AND kcu.table_name = tc.table_name "
            "WHERE tc.table_schema = current_schema() AND tc.constraint_type = 'PRIMARY KEY' "
            "ORDER BY tc.table_name, kcu.ordinal_position"):
        pks.setdefault(t, []).append(c)
    pg.rollback()
    return cols, pks


def planejar(origem, cols_destino, pks):
    """Colunas copiadas por tabela. Para em qualquer coisa que seria perdida em silêncio."""
    origem_cols = origem.colunas()
    erros, avisos, plano = [], [], {}
    for t in sorted(set(origem_cols) - set(TABELAS) - IGNORADAS):
        erros.append(f"a tabela {t} existe na origem e não tem destino (acrescente-a ao 01_estrutura_postgres.sql e a TABELAS)")
    for t in TABELAS:
        if t not in origem_cols:
            erros.append(f"a tabela {t} não existe na origem")
            continue
        if t not in cols_destino:
            erros.append(f"a tabela {t} não existe no destino (rode 01_estrutura_postgres.sql antes)")
            continue
        if not pks.get(t):
            erros.append(f"a tabela {t} não tem chave primária no destino")
        so_origem = [c for c in origem_cols[t] if c not in cols_destino[t]]
        if so_origem:
            erros.append(f"{t}: colunas da origem sem destino: {', '.join(so_origem)}")
        for c, info in cols_destino[t].items():
            if c not in origem_cols[t]:
                if info["nulo"] or info["padrao"] is not None:
                    avisos.append(f"{t}.{c} não existe na origem; recebe o valor padrão")
                else:
                    erros.append(f"{t}.{c} é obrigatória no destino e não existe na origem")
        plano[t] = [c for c in cols_destino[t] if c in origem_cols[t]]
    for a in avisos:
        log("aviso: " + a)
    if erros:
        raise Falha("estrutura incompatível:\n  " + "\n  ".join(erros))
    return plano


def converter(v, info, onde):
    """Valor da origem -> valor para o PostgreSQL, recusando o que mudaria de sentido."""
    if v is None:
        if not info["nulo"]:
            raise Falha(f"{onde}: nulo numa coluna obrigatória")
        return None
    tipo = info["tipo"]
    if tipo == "boolean":
        if isinstance(v, bool):
            return v
        if v in (0, 1):
            return bool(v)
        raise Falha(f"{onde}: valor {v!r} não é booleano (esperado 0 ou 1)")
    if tipo == "timestamp with time zone":
        if not isinstance(v, dt.datetime):
            raise Falha(f"{onde}: data inválida {v!r} (datas zeradas não existem no PostgreSQL)")
        return v.replace(tzinfo=UTC) if v.tzinfo is None else v.astimezone(UTC)
    if tipo == "date":
        if isinstance(v, dt.datetime) or not isinstance(v, dt.date):
            raise Falha(f"{onde}: data inválida {v!r}")
        return v
    if tipo in ("integer", "bigint", "smallint"):
        if isinstance(v, bool) or int(v) != v:
            raise Falha(f"{onde}: {v!r} não é inteiro")
        return int(v)
    if tipo in ("double precision", "real", "numeric"):
        return float(v)
    if tipo in ("character varying", "text", "character"):
        if isinstance(v, (bytes, bytearray)):
            try:
                v = bytes(v).decode("utf-8")
            except UnicodeDecodeError:
                raise Falha(f"{onde}: texto que não é UTF-8")
        v = str(v) if not isinstance(v, str) else v
        if "\x00" in v:
            raise Falha(f"{onde}: texto com caractere nulo (\\0), que o PostgreSQL não aceita")
        if info["maxlen"] and len(v) > info["maxlen"]:
            raise Falha(f"{onde}: texto com {len(v)} caracteres excede o limite de {info['maxlen']}")
        return v
    raise Falha(f"{onde}: tipo de destino não previsto: {tipo}")


def normal(v, tipo):
    """Forma canônica usada para comparar origem e destino."""
    if v is None:
        return None
    if tipo == "boolean":
        return bool(v)
    if tipo == "timestamp with time zone":
        if isinstance(v, dt.datetime):
            return (v.replace(tzinfo=UTC) if v.tzinfo is None else v.astimezone(UTC)).isoformat(timespec="microseconds")
        return f"invalido:{v!r}"
    if tipo == "date":
        return v.isoformat() if isinstance(v, dt.date) else f"invalido:{v!r}"
    if tipo in ("integer", "bigint", "smallint"):
        return int(v)
    if tipo in ("double precision", "real", "numeric"):
        return repr(float(v))
    if isinstance(v, (bytes, bytearray)):
        return bytes(v).decode("utf-8", "replace")
    return str(v)


def carregar(linhas, cols, cols_destino, pks_t):
    """Lista de linhas -> {chave primária: dict normalizado}."""
    tipos = [cols_destino[c]["tipo"] for c in cols]
    out = {}
    for r in linhas:
        d = {c: normal(v, tp) for c, v, tp in zip(cols, r, tipos)}
        k = tuple(d[c] for c in pks_t)
        if k in out:
            raise Falha(f"chave primária repetida {k}")
        out[k] = d
    return out


def ler_destino(pg, t, cols):
    from psycopg import sql
    q = sql.SQL("SELECT {} FROM {}").format(sql.SQL(", ").join(map(sql.Identifier, cols)), sql.Identifier(t))
    return pg.execute(q).fetchall()


def assinatura(linhas_por_pk):
    h = hashlib.sha256()
    for k in sorted(linhas_por_pk, key=lambda x: json.dumps(x, default=str)):
        h.update(json.dumps(linhas_por_pk[k], sort_keys=True, default=str).encode())
    return h.hexdigest()


# ---------------------------------------------------------------- conferências

def comparar_tabelas(origem, pg, plano, cols_destino, pks):
    """Compara todas as linhas. Devolve (dados_origem, dados_destino, divergencias, linhas_relatorio)."""
    dados_o, dados_d, div, rel = {}, {}, 0, []
    log("")
    log(f"{'tabela':<22} {'origem':>8} {'destino':>8}  {'faltam':>6} {'sobram':>6} {'difer.':>6}  assinatura")
    for t in TABELAS:
        cols, info = plano[t], cols_destino[t]
        ocols = origem.colunas()[t]
        idx = [ocols.index(c) for c in cols]
        o = carregar(([r[i] for i in idx] for r in origem.linhas(t)), cols, info, pks[t])
        d = carregar(ler_destino(pg, t, cols), cols, info, pks[t])
        faltam = [k for k in o if k not in d]
        sobram = [k for k in d if k not in o]
        difer = [k for k in o if k in d and o[k] != d[k]]
        ao, ad = assinatura(o), assinatura(d)
        ok = not (faltam or sobram or difer) and ao == ad
        div += 0 if ok else 1
        log(f"{t:<22} {len(o):>8} {len(d):>8}  {len(faltam):>6} {len(sobram):>6} {len(difer):>6}  "
            f"{ad[:12]}{'' if ok else '  DIVERGE'}")
        for nome, ks in (("falta no destino", faltam), ("sobra no destino", sobram)):
            for k in ks[:3]:
                log(f"    {nome}: {k}")
        for k in difer[:3]:
            cs = [c for c in cols if o[k][c] != d[k][c]]
            log(f"    diferente {k}: colunas {', '.join(cs)}")
        rel.append(dict(tabela=t, origem=len(o), destino=len(d), faltam=len(faltam), sobram=len(sobram),
                        diferentes=len(difer), sha256_origem=ao, sha256_destino=ad, confere=ok))
        dados_o[t], dados_d[t] = list(o.values()), list(d.values())
    return dados_o, dados_d, div, rel


def orfaos(dados, filho, cf, pai, cp):
    chaves = {tuple(r[c] for c in cp) for r in dados[pai]}
    n = 0
    for r in dados[filho]:
        k = tuple(r[c] for c in cf)
        if None not in k and k not in chaves:
            n += 1
    return n


def conferir_vinculos(dados_o, dados_d):
    log("")
    log("Vínculos entre registros (órfãos na origem x no destino; precisam ser iguais):")
    div, rel = 0, []
    for nome, filho, cf, pai, cp in VINCULOS:
        no, nd = orfaos(dados_o, filho, cf, pai, cp), orfaos(dados_d, filho, cf, pai, cp)
        ok = no == nd
        div += 0 if ok else 1
        nota = "" if no == 0 else "  (já existia na origem)"
        log(f"  {'OK ' if ok else 'DIF'} {nome}: {no} x {nd}{nota}")
        rel.append(dict(vinculo=nome, orfaos_origem=no, orfaos_destino=nd, confere=ok))
    return div, rel


def ofensiva(dias):
    """Dias de atividade -> (total de dias, último dia, sequência consecutiva que termina no último dia)."""
    ds = sorted({dt.date.fromisoformat(x) for x in dias})
    if not ds:
        return 0, None, 0
    seq = 1
    for a, b in zip(reversed(ds[:-1]), reversed(ds[1:])):
        if (b - a).days != 1:
            break
        seq += 1
    return len(ds), ds[-1].isoformat(), seq


def resumo_contas(dados):
    idx = {}
    for t in ("lesson_progress", "attempts", "xp_events", "activity_days", "achievements", "enrollments"):
        m = {}
        for r in dados[t]:
            m.setdefault(r["learner_id"], []).append(r)
        idx[t] = m
    porusr = {}
    for t in ("preferences", "learner_profiles", "diagnostic_states"):
        porusr[t] = {r["user_id"]: r for r in dados[t]}
    out = {}
    for u in dados["users"]:
        lid = u["learner_id"]
        lp = idx["lesson_progress"].get(lid, [])
        at = idx["attempts"].get(lid, [])
        dias = [r["activity_day"] for r in idx["activity_days"].get(lid, [])]
        total_dias, ultimo, seq = ofensiva(dias)
        diag = porusr["diagnostic_states"].get(u["id"])
        try:
            respondidas = len(json.loads(diag["answers_json"])) if diag else 0
        except Exception:
            respondidas = -1
        pref = porusr["preferences"].get(u["id"])
        out[u["id"]] = dict(
            email=mascarar(u["email"]),
            senha_hash=hashlib.sha256((u["password_hash"] or "").encode()).hexdigest()[:12],
            aulas_concluidas=sum(1 for r in lp if r["completed"]),
            aulas_em_andamento=sum(1 for r in lp if not r["completed"]),
            tentativas=len(at), tentativas_corretas=sum(1 for r in at if r["correct"]),
            xp=sum(r["amount"] for r in idx["xp_events"].get(lid, [])),
            dias_ativos=total_dias, ultimo_dia=ultimo, ofensiva_final=seq,
            conquistas=len(idx["achievements"].get(lid, [])),
            cursos=len(idx["enrollments"].get(lid, [])),
            diagnostico=(f"{diag['status']}/{respondidas}" if diag else "-"),
            preferencias=(f"{pref['ui_locale']} {pref['timezone']} {pref['reminder_time']}" if pref else "-"),
            perfil=("sim" if u["id"] in porusr["learner_profiles"] else "não"),
        )
    return out


def conferir_contas(dados_o, dados_d):
    ro, rd = resumo_contas(dados_o), resumo_contas(dados_d)
    log("")
    log(f"Progresso por conta ({len(rd)} contas; e-mails mascarados; 'senha' é um resumo do hash, não a senha):")
    log(f"  {'conta':<38} {'e-mail':<24} {'concl.':>6} {'and.':>4} {'tent.':>5} {'XP':>6} {'dias':>4} {'ofens.':>6} "
        f"{'conq.':>5} {'diag.':<14} senha")
    div = 0
    for uid in sorted(set(ro) | set(rd)):
        a, b = ro.get(uid), rd.get(uid)
        ok = a == b
        div += 0 if ok else 1
        r = b or a
        log(f"  {uid:<38} {r['email']:<24} {r['aulas_concluidas']:>6} {r['aulas_em_andamento']:>4} {r['tentativas']:>5} "
            f"{r['xp']:>6} {r['dias_ativos']:>4} {r['ofensiva_final']:>6} {r['conquistas']:>5} {r['diagnostico']:<14} "
            f"{r['senha_hash']}{'' if ok else '  DIVERGE'}")
        if not ok and a and b:
            log("    diferenças: " + ", ".join(f"{k} {a[k]} x {b[k]}" for k in a if a[k] != b.get(k)))
    return div, [dict(conta=k, **v) for k, v in sorted(rd.items())]


def conferir_aulas_recuperadas(dados_o, dados_d, aulas, email):
    log("")
    learners = None
    if email:
        alvo = email.strip().lower()
        learners = {u["learner_id"] for u in dados_o["users"] if (u["email"] or "").lower() == alvo}
        if not learners:
            raise Falha(f"nenhuma conta com o e-mail {mascarar(alvo)} na origem")
    tent = {}
    for r in dados_o["attempts"]:
        tent[(r["learner_id"], r["lesson_id"])] = tent.get((r["learner_id"], r["lesson_id"]), 0) + 1
    if not aulas:
        cand = [r for r in dados_o["lesson_progress"] if r["completed"] and not tent.get((r["learner_id"], r["lesson_id"]))
                and (learners is None or r["learner_id"] in learners)]
        log("Aulas recuperadas: informe --aulas id1,id2,id3,id4 (e --email da conta) para conferir uma a uma.")
        log(f"Candidatas na origem (concluídas sem nenhuma tentativa registrada, como fica um progresso restaurado): {len(cand)}")
        for r in sorted(cand, key=lambda r: (r["learner_id"], r["lesson_id"]))[:40]:
            log(f"  {r['learner_id']}  {r['lesson_id']:<32} via {r['completed_via']}  concluída em {r['completed_at']}")
        return 0, []
    log(f"Aulas recuperadas ({len(aulas)} informadas):")
    pk = lambda r: (r["learner_id"], r["lesson_id"])  # noqa: E731
    d_idx = {pk(r): r for r in dados_d["lesson_progress"]}
    div, rel = 0, []
    for a in aulas:
        linhas = [r for r in dados_o["lesson_progress"] if r["lesson_id"] == a and (learners is None or r["learner_id"] in learners)]
        if not linhas:
            log(f"  DIF {a}: não existe na origem{' para essa conta' if email else ''}")
            div += 1
            rel.append(dict(aula=a, confere=False, motivo="ausente na origem"))
            continue
        for r in linhas:
            d = d_idx.get(pk(r))
            ok = d is not None and d == r and d["completed"] is True
            div += 0 if ok else 1
            estado = "concluída" if r["completed"] else "NÃO concluída na origem"
            log(f"  {'OK ' if ok else 'DIF'} {a:<32} {r['learner_id']}  {estado}, via {r['completed_via']}, "
                f"concluída em {r['completed_at']}, nota {r['score']}"
                f"{'' if d else '  (ausente no destino)'}")
            rel.append(dict(aula=a, learner_id=r["learner_id"], confere=ok, concluida_origem=r["completed"],
                            concluida_destino=(d or {}).get("completed")))
    return div, rel


def conferir_cursos(dados_o, dados_d):
    log("")
    log("Cursos publicados (versão publicada e checksum do documento):")
    vers = lambda dados: {(r["content_id"], r["version"]): r for r in dados["content_versions"]}  # noqa: E731
    vo, vd = vers(dados_o), vers(dados_d)
    div = 0
    for it in sorted(dados_d["content_items"], key=lambda r: r["id"]):
        k = (it["id"], it["published_version"])
        a, b = vo.get(k), vd.get(k)
        ok = b is not None and a == b
        div += 0 if ok else 1
        log(f"  {'OK ' if ok else 'DIF'} {it['id']:<24} v{it['published_version']}  {(b or {}).get('checksum', '-')[:16]}")
    return div


def conferir_tudo(origem, pg, plano, cols_destino, pks, args):
    dados_o, dados_d, d1, rel_t = comparar_tabelas(origem, pg, plano, cols_destino, pks)
    d2, rel_v = conferir_vinculos(dados_o, dados_d)
    d3 = conferir_cursos(dados_o, dados_d)
    d4, rel_c = conferir_contas(dados_o, dados_d)
    aulas = [a.strip() for a in (args.aulas or "").split(",") if a.strip()]
    d5, rel_a = conferir_aulas_recuperadas(dados_o, dados_d, aulas, args.email)
    total = d1 + d2 + d3 + d4 + d5
    relatorio = dict(origem=origem.descricao(), quando=dt.datetime.now(UTC).isoformat(), tabelas=rel_t, vinculos=rel_v,
                     contas=rel_c, aulas_recuperadas=rel_a, divergencias=total)
    return total, relatorio


def gravar_relatorio(args, relatorio):
    if getattr(args, "relatorio", None):
        with open(args.relatorio, "x", encoding="utf-8") as f:
            json.dump(relatorio, f, ensure_ascii=False, indent=2)
        log(f"relatório gravado em {args.relatorio} (contém IDs e e-mails mascarados; não suba para o GitHub)")


# ---------------------------------------------------------------- comandos

def cmd_backup(args):
    if Path(args.arquivo).exists():
        raise Falha(f"{args.arquivo} já existe; o backup nunca sobrescreve um arquivo")
    Path(args.arquivo).parent.mkdir(parents=True, exist_ok=True)
    o = OrigemTidb()
    try:
        total = o.backup(args.arquivo)
    finally:
        o.fechar()
    OrigemBackup(args.arquivo)  # relê e confere contagens e checksums
    h = hashlib.sha256(Path(args.arquivo).read_bytes()).hexdigest()
    log(f"backup gravado: {args.arquivo}, {total} linhas, sha256 do arquivo {h}")
    log("cifre antes de guardar fora desta máquina: gpg --symmetric --cipher-algo AES256 " + args.arquivo)
    return 0


def cmd_conferir_antes(args):
    origem = abrir_origem(args)
    pg = conectar_neon(somente_leitura=True)
    try:
        log("")
        log("Privilégios da conta do TiDB:")
        privs = origem.privilegios()
        for g in privs:
            log("  " + g)
        escrita = [p for p in ("ALL PRIVILEGES", "INSERT", "UPDATE", "DELETE", "DROP", "ALTER", "CREATE")
                   if any(p in g.upper() for g in privs)]
        if escrita:
            log(f"aviso: a conta do TiDB pode gravar ({', '.join(escrita)}); para a migração use uma conta só com SELECT")
        cols_destino, pks = meta_destino(pg)
        plano = planejar(origem, cols_destino, pks)
        log("")
        log("Conversão de todas as linhas, sem gravar:")
        for t in TABELAS:
            ocols = origem.colunas()[t]
            idx = [ocols.index(c) for c in plano[t]]
            n = 0
            for r in origem.linhas(t):
                for c, i in zip(plano[t], idx):
                    converter(r[i], cols_destino[t][c], f"{t}.{c}")
                n += 1
            existentes = pg.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
            log(f"  {t:<22} {n:>8} linhas convertíveis; destino tem {existentes}")
        pg.rollback()
        log("")
        log("conferência prévia sem problemas")
        return 0
    finally:
        origem.fechar()
        pg.close()


def cmd_copiar(args):
    from psycopg import sql
    origem = abrir_origem(args)
    pg = conectar_neon(somente_leitura=False)
    try:
        cols_destino, pks = meta_destino(pg)
        plano = planejar(origem, cols_destino, pks)
        log(f"origem: {origem.descricao()}")
        with pg.transaction():
            pg.execute("SET LOCAL lock_timeout = '10s'")
            if args.substituir:
                pg.execute(sql.SQL("TRUNCATE {}").format(sql.SQL(", ").join(map(sql.Identifier, TABELAS))))
                log("destino esvaziado nesta transação (--substituir)")
            else:
                cheias = [t for t in TABELAS if pg.execute(sql.SQL("SELECT EXISTS (SELECT 1 FROM {})").format(sql.Identifier(t))).fetchone()[0]]
                if cheias:
                    raise Falha("o destino já tem dados em: " + ", ".join(cheias) + ". Use --substituir para recarregar tudo.")
            log("")
            log("Cópia:")
            for t in TABELAS:
                cols = plano[t]
                ocols = origem.colunas()[t]
                idx = [ocols.index(c) for c in cols]
                infos = [cols_destino[t][c] for c in cols]
                q = sql.SQL("COPY {} ({}) FROM STDIN").format(sql.Identifier(t), sql.SQL(", ").join(map(sql.Identifier, cols)))
                n = 0
                with pg.cursor() as cur, cur.copy(q) as cp:
                    for r in origem.linhas(t):
                        cp.write_row([converter(r[i], inf, f"{t}.{c}") for i, inf, c in zip(idx, infos, cols)])
                        n += 1
                log(f"  {t:<22} {n:>8} linhas")
            total, relatorio = conferir_tudo(origem, pg, plano, cols_destino, pks, args)
            if total:
                raise Falha(f"{total} divergência(s) na conferência; a transação foi desfeita e o destino não mudou")
        pg.execute("ANALYZE")
        pg.commit()
        log("")
        log(f"cópia confirmada no Neon a partir de {origem.descricao()}")
        gravar_relatorio(args, relatorio)
        return 0
    finally:
        origem.fechar()
        pg.close()


def cmd_verificar(args):
    origem = abrir_origem(args)
    pg = conectar_neon(somente_leitura=True)
    try:
        cols_destino, pks = meta_destino(pg)
        plano = planejar(origem, cols_destino, pks)
        log(f"origem: {origem.descricao()}")
        total, relatorio = conferir_tudo(origem, pg, plano, cols_destino, pks, args)
        pg.rollback()
        gravar_relatorio(args, relatorio)
        log("")
        if total:
            log(f"{total} divergência(s). Se o app continuou gravando no TiDB depois da cópia, isso é esperado no ensaio; "
                "na troca final, com as gravações paradas, tem de dar zero.")
            return 1
        log("origem e destino idênticos")
        return 0
    finally:
        origem.fechar()
        pg.close()


def main():
    p = argparse.ArgumentParser(description="Backup do TiDB, cópia para o Neon e conferência (CodeCK)")
    sub = p.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("backup", help="backup lógico do TiDB num snapshot consistente")
    b.add_argument("arquivo")
    for nome in ("conferir-antes", "copiar", "verificar"):
        s = sub.add_parser(nome)
        s.add_argument("--origem-backup", help="usa um arquivo de backup como origem em vez do TiDB ao vivo")
        if nome != "conferir-antes":
            s.add_argument("--aulas", help="IDs das aulas recuperadas do backup, separados por vírgula")
            s.add_argument("--email", help="conta dona das aulas recuperadas")
            s.add_argument("--relatorio", help="grava um relatório JSON (arquivo novo)")
        if nome == "copiar":
            s.add_argument("--substituir", action="store_true", help="esvazia as tabelas do CodeCK no destino na mesma transação")
    args = p.parse_args()
    try:
        cod = {"backup": cmd_backup, "conferir-antes": cmd_conferir_antes, "copiar": cmd_copiar,
               "verificar": cmd_verificar}[args.cmd](args)
    except Falha as e:
        log(f"ERRO: {e}")
        cod = 1 if "divergência" in str(e) else 2
    sys.exit(cod)


if __name__ == "__main__":
    main()
