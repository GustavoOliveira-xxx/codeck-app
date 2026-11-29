#!/usr/bin/env python3
"""Backup lógico e restauração verificável do banco do CodeCK (TiDB/MySQL), sem ferramentas extras além de pymysql.

  backup  <arquivo.jsonl.gz>                 exporta schema (SHOW CREATE TABLE) e dados de todas as tabelas
  restore <arquivo.jsonl.gz> <banco-destino> recria as tabelas e os dados em um banco novo (nunca sobrescreve um banco existente)
  verify  <arquivo.jsonl.gz> <banco>         compara contagem e checksum de cada tabela com o backup

Conexão: CODECK_DB_HOST, CODECK_DB_PORT, CODECK_DB_USER, CODECK_DB_PASSWORD, CODECK_DB_NAME (origem do backup),
CODECK_DB_SSL_CA (ex.: infrastructure/certificates/isrgrootx1.pem para TiDB Cloud). Requer: pip install pymysql
O TiDB Cloud também mantém backups automáticos do lado do provedor; este script dá uma cópia portátil e um teste de restauração.
"""
import base64, datetime, decimal, gzip, hashlib, json, os, sys

import pymysql

CFG = dict(host=os.environ.get("CODECK_DB_HOST", "127.0.0.1"), port=int(os.environ.get("CODECK_DB_PORT", "4000")),
           user=os.environ.get("CODECK_DB_USER", "root"), password=os.environ.get("CODECK_DB_PASSWORD", ""), charset="utf8mb4")
if os.environ.get("CODECK_DB_SSL_CA"):
    CFG["ssl"] = {"ca": os.environ["CODECK_DB_SSL_CA"]}
SOURCE = os.environ.get("CODECK_DB_NAME", "codeck")


def enc(v):
    if isinstance(v, (datetime.datetime, datetime.date)): return {"$t": v.isoformat()}
    if isinstance(v, decimal.Decimal): return {"$d": str(v)}
    if isinstance(v, (bytes, bytearray)): return {"$b": base64.b64encode(v).decode()}
    return v


def dec(v):
    if isinstance(v, dict):
        if "$t" in v: return v["$t"].replace("T", " ")
        if "$d" in v: return v["$d"]
        if "$b" in v: return base64.b64decode(v["$b"])
    return v


def digest(rows):
    h = hashlib.sha256()
    for r in sorted(json.dumps([enc(x) for x in r], sort_keys=True, default=str) for r in rows):
        h.update(r.encode())
    return h.hexdigest()


def tables(cur):
    cur.execute("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")
    return [r[0] for r in cur.fetchall()]


def backup(path):
    with pymysql.connect(database=SOURCE, **CFG) as c, c.cursor() as cur, gzip.open(path, "wt", encoding="utf-8") as out:
        out.write(json.dumps({"kind": "meta", "database": SOURCE, "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat()}) + "\n")
        for t in tables(cur):
            cur.execute(f"SHOW CREATE TABLE `{t}`")
            out.write(json.dumps({"kind": "table", "name": t, "ddl": cur.fetchone()[1]}) + "\n")
            cur.execute(f"SELECT * FROM `{t}`")
            cols = [d[0] for d in cur.description]
            rows = cur.fetchall()
            for r in rows:
                out.write(json.dumps({"kind": "row", "table": t, "values": [enc(x) for x in r]}) + "\n")
            out.write(json.dumps({"kind": "summary", "table": t, "columns": cols, "count": len(rows), "sha256": digest(rows)}) + "\n")
            print(f"{t}: {len(rows)} linhas")
    print("backup gravado em", path)


def read(path):
    with gzip.open(path, "rt", encoding="utf-8") as f:
        for line in f:
            yield json.loads(line)


def restore(path, target):
    with pymysql.connect(**CFG) as c, c.cursor() as cur:
        cur.execute("SHOW DATABASES LIKE %s", (target,))
        if cur.fetchone():
            sys.exit(f"o banco {target} já existe; restaure sempre em um banco novo e troque a configuração depois de verificar")
        cur.execute(f"CREATE DATABASE `{target}`")
        cur.execute(f"USE `{target}`")
        batch, table = [], None

        def flush():
            if batch:
                ph = ",".join(["%s"] * len(batch[0]))
                cur.executemany(f"INSERT INTO `{table}` VALUES ({ph})", batch)
                batch.clear()
        for rec in read(path):
            if rec["kind"] == "table":
                flush(); table = rec["name"]; cur.execute(rec["ddl"])
            elif rec["kind"] == "row":
                batch.append([dec(v) for v in rec["values"]])
                if len(batch) >= 500: flush()
        flush()
        c.commit()
    print("restaurado em", target)


def verify(path, database):
    expected = {r["table"]: r for r in read(path) if r["kind"] == "summary"}
    ok = True
    with pymysql.connect(database=database, **CFG) as c, c.cursor() as cur:
        for t, s in expected.items():
            cur.execute(f"SELECT * FROM `{t}`")
            rows = cur.fetchall()
            good = len(rows) == s["count"] and digest(rows) == s["sha256"]
            ok &= good
            print(f"{'OK ' if good else 'DIF'} {t}: {len(rows)}/{s['count']} linhas")
    print("restauração verificada" if ok else "DIVERGÊNCIAS encontradas")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    cmd = sys.argv[1]
    {"backup": lambda: backup(sys.argv[2]), "restore": lambda: restore(sys.argv[2], sys.argv[3]), "verify": lambda: verify(sys.argv[2], sys.argv[3])}[cmd]()
