# Certificados públicos

`isrgrootx1.pem`: certificado raiz público **ISRG Root X1** (Let's Encrypt), usado pela cadeia TLS do TiDB Cloud Serverless/Starter. Não é segredo.

- Java: já está no truststore padrão do JDK 21, então o perfil `tidb` funciona com `sslMode=VERIFY_IDENTITY` sem configuração extra.
- Clientes que exigem o arquivo (ex.: `mysql --ssl-ca`, `scripts/tidb_persistence_check.py` com `CODECK_DB_SSL_CA`, `scripts/backup_db.py`): aponte para este arquivo.
- Validade e impressão digital: `openssl x509 -in isrgrootx1.pem -noout -enddate -fingerprint -sha256`.

Se o provedor trocar a CA, substitua o arquivo pela raiz indicada na documentação do TiDB Cloud ("Connect with TLS").
