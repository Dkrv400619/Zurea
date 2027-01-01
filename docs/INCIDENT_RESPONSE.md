# Plano de Resposta a Incidentes de Segurança e Privacidade (LGPD Art. 48)

Este documento define o procedimento operacional padrão para identificação, contenção, erradicação, recuperação e comunicação de incidentes de segurança envolvendo uma instância **Zurea Server**.

---

## 1. Escopo e Classificação de Severidade

| Nível | Exemplos | SLA de Contenção |
| :--- | :--- | :--- |
| **SEV-1 (Crítico)** | Vazamento confirmado de banco SQLite (`zurea.sqlite`), comprometimento de `JWT_SECRET`, acesso administrativo não autorizado, execução remota de código. | Imediato (< 1 hora) |
| **SEV-2 (Alto)** | Ataque de força bruta sustentado, comprometimento de conta individual, exposição acidental de anexos ou backups. | < 4 horas |
| **SEV-3 (Médio)** | Indisponibilidade parcial (DoS), erro de configuração de CORS/TLS sem evidência de exfiltração. | < 24 horas |

---

## 2. Fases de Resposta

### 2.1 Identificação e Triagem
1. Coletar evidências iniciais sem alterar o estado do banco:
   - Consultar `security_access_logs` (eventos `auth.login_failed`, `auth.login_locked`, `auth.password_reset_*`, `auth.account_deleted`).
   - Consultar `admin_audit_logs` para ações administrativas recentes.
   - Preservar logs do proxy reverso (Nginx/Caddy/Traefik) e do container Docker.
2. Nunca registrar senhas, tokens JWT ou chaves de API em tickets ou chats de incidente.

### 2.2 Contenção Imediata
1. **Comprometimento de `JWT_SECRET` ou sessões:**
   - Rotacionar `JWT_SECRET` nas variáveis de ambiente e reiniciar o container (`docker compose up -d --force-recreate`).
   - Revogar todos os refresh tokens ativos:
     ```sql
     UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE revoked_at IS NULL;
     ```
2. **Conta comprometida ou abusiva:**
   - Desativar a conta via Painel Admin (*Configurações → Admin*) ou SQL (`UPDATE users SET status = 'disabled' WHERE id = ?;`), revogando suas sessões.
3. **Exposição de webhook Telegram:**
   - Alterar o segredo do webhook e reconfigurar o `setWebhook` com novo `secret_token`.

### 2.3 Erradicação e Recuperação
1. Corrigir a causa raiz (atualizar imagem Docker, corrigir variável `CORS_ORIGIN`, aplicar patch de dependência).
2. Caso haja corrupção ou adulteração de dados, restaurar a partir do snapshot automático diário mais recente íntegro em `data/backups/auto/zurea-auto-YYYY-MM-DD.sqlite`.
3. Validar a integridade do SQLite antes de recolocar em produção:
   ```sql
   PRAGMA integrity_check;
   ```

### 2.4 Comunicação Legal (LGPD — Art. 48 e Resolução CD/ANPD nº 15/2024)
Quando houver risco ou dano relevante aos titulares (especialmente em instâncias públicas/multi-usuário):
1. **Prazo legal:** comunicar à **ANPD** e aos **titulares afetados** no prazo de **3 (três) dias úteis** contados da ciência do incidente (conforme Resolução CD/ANPD nº 15/2024).
2. **Conteúdo mínimo da comunicação:**
   - Descrição da natureza dos dados pessoais afetados (ex.: nome, e-mail, notas sincronizadas, anexos);
   - Informações sobre os titulares envolvidos;
   - Indicação das medidas técnicas e de segurança utilizadas para proteção (ex.: senhas com `bcrypt`, Cofre Privado com `AES-256-GCM` Zero-Knowledge);
   - Riscos relacionados ao incidente;
   - Medidas adotadas ou em curso para reverter/mitigar os efeitos e recomendações aos usuários (ex.: troca de senha).

---

## 3. Prevenção e Manutenção Contínua
- **Backups automáticos:** habilitados por padrão (`AUTO_BACKUP_ENABLED=true`, rotação padrão `AUTO_BACKUP_KEEP_DAYS=7`) em `backups/auto/`. Recomenda-se copiar periodicamente esses snapshots para armazenamento externo criptografado (off-site).
- **Retenção de logs (Marco Civil da Internet Art. 15):** a tabela `security_access_logs` mantém registros por 180 dias (`ACCESS_LOG_RETENTION_DAYS=180`), com expurgo automático periódico.
- **Auditoria de dependências:** executar `npm audit --omit=dev` e `npm --prefix server audit --omit=dev` antes de cada release.
