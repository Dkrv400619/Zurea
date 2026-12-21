<div align="center">

# Zurea

**Workspace de conhecimento Local-First, modular e criptografado — pronto para rodar 100% offline ou sincronizado com seu próprio servidor self-hosted.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-22+-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?logo=docker&logoColor=white)](Dockerfile)
[![PWA](https://img.shields.io/badge/PWA-Offline--First-5A0FC8?logo=pwa&logoColor=white)](public/manifest.webmanifest)

[Recursos Principais](#-recursos-principais) ·
[Capturas de Tela](#-capturas-de-tela) ·
[Apps Nativos](#-baixar-apps-nativos-windows-linux-e-android) ·
[Local vs. Self-Hosted](#-modo-100-local-vs-servidor-self-hosted) ·
[Servidor Próprio](#-passo-a-passo-como-usar-o-zurea-com-seu-próprio-servidor) ·
[Segurança](#-segurança--privacidade)

<br />

<img src="docs/screenshots/01-hero-editor.png" alt="Zurea — Editor editorial, barra lateral modular e blocos interativos" width="960" />

</div>

---

## ✨ Recursos Principais

- **Editor Rico Editorial (TipTap):**
  - Blocos **Callout** com 6 variantes semânticas (`info`, `tip`, `warning`, `danger`, `note`, `law`), **Seções Recolhíveis (Toggle)** aninháveis, **Marca-Texto multicolor** calibrado para 4 temas (`Puro`, `Papel Quente`, `Grafite`, `AMOLED`), **Bubble Menu** translúcido, **Slash Menu (`/`)**, checklists, tabelas, código e diagramas Mermaid.
- **Conhecimento Conectado & Grafo Acionável (Estilo Obsidian):**
  - Links internos `[[...]]` vinculados por **ID** (`WikiLinkNode`) com autocomplete em tempo real — renomear uma nota atualiza todos os links automaticamente sem quebrar conexões.
  - **Cartões de Página (`PageCardNode`)**, painel de **Backlinks** memoizado, busca full-text (`MiniSearch`) e **Grafo de Conhecimento Acionável** com painel de **Insights** (*Notas Órfãs*, *Notas Esquecidas há 15/30/60 dias* e *Sugestões de Conexão em 1 clique*).
- **Revisão Espaçada Integrada (Flashcards SM-2):**
  - Transforme suas notas em flashcards automaticamente com **3 sintaxes naturais**: em linha (`Pergunta :: Resposta`), lacunas (`{{termo}}`) e blocos `Toggle`, além de criação rápida direto no painel de Revisão.
  - Algoritmo **SM-2** calibrado (atalhos `Espaço` e `1–4`), meta diária, **sequência (streak)**, filtro por espaço, isolamento total do Cofre e sincronização **LWW por cartão** entre PC e celular.
- **Suíte Completa de IA Nativa (Google Gemini, OpenAI, Groq & Ollama Local):**
  - **Camada `aiService` com Roteamento Flash/Pro, Streaming e Structured Outputs:** usa automaticamente modelos rápidos (`gemini-2.5-flash`) para ações de editor, tags, títulos e quizzes, e modelos avançados (`gemini-2.5-pro`) para síntese de múltiplas notas e Chat RAG; chaves BYOK ficam **somente no dispositivo**.
  - **Ações Diretas no Editor (`/ia` e Menu de Seleção):** organizar rascunho, resumo em níveis (TL;DR, tópicos, executivo no topo), reescrita por tom (formal, direto, técnico, didático, gramática, expandir), conversão em tabela Markdown / checklist / passo a passo e *continuar escrevendo* — sempre em **streaming com Preview/Diff não-destrutivo** (*Substituir*, *Inserir no topo*, *Inserir abaixo*, *Comparar*, *Tentar novamente* e *Descartar*).
  - **Organização & PKM (Structured Outputs):** auto-tagging priorizando tags existentes no workspace, descoberta de **links semânticos `[[...]]`**, extração de **ações, prazos e responsáveis** (envio direto ao checklist ou à Nota Diária da data) e gerador de **título + resumo curto para cards**.
  - **Estudar com IA:** gerador de **Flashcards estruturados** (salva no SM-2 nativo + download **CSV/Anki**), **Quiz comentado interativo** (múltipla escolha e V/F com gabarito explicado), **Técnica Feynman** (explicação simples + analogias + lacunas na nota) e **Nota-Mestre** (síntese de 2+ notas com modelo `Pro`).
  - **Busca Semântica (`text-embedding-004`), Chat RAG & Revisão Periódica:** indexação incremental de embeddings em `IndexedDB` (`zurea-embeddings-db`), busca por significado direto no `Ctrl+K`, Chat RAG híbrido com streaming e citações clicáveis e **Revisão Semanal (7d) / Mensal (30d)**.
  - **Trava de Privacidade (`aiDisabled` + Cofre):** notas marcadas com *Desativar IA* ou dentro do Cofre nunca são enviadas para APIs nem indexadas em embeddings, com botões automaticamente desabilitados na UI.
- **Captura Inteligente (Voz, Foto/OCR, Compartilhar Android e Bot do Telegram):**
  - **Ditado por Voz em pt-BR** ao vivo, **Foto / OCR** e **Estruturar IA** direto na Captura Rápida (`Alt+Shift+N`).
  - **Share Target no Android & PWA** (*Compartilhar com Zurea*) e **Bot do Telegram → Inbox** em **Modo Direto (Long Polling)** configurável em **Configurações → IA & Integrações** (funciona até em rede privada Tailscale/LAN sem domínio público).
- **Produtividade & Ergonomia Mobile/Desktop:**
  - **Tela Início Modular**, layout de **2 ou 3 colunas**, **Sumário (Outline)**, **Navegação estilo navegador** (`←` / `→`, breadcrumbs, abas), **Modo Foco (`Ctrl+\`)**, **Notas Diárias (`Alt+D`)**, **Captura Rápida (`Alt+Shift+N`)**, **Personalização por Página** (`T`: fonte, largura, cor de papel, trava leitura e `aiDisabled`) e ergonomia mobile dedicada (tocar em título expande/recolhe sem abrir teclado, segurar abre edição, ícones ampliados, proteção contra barra de status e **PDF A4 nativo no Android APK**).
- **Bases de Dados Relacionais (Estilo Notion / Fibery):**
  - Visualizações de **Tabela, Kanban, Lista, Calendário e Linha do Tempo (Timeline)** com drag-and-drop.
  - Propriedades tipadas, **Relações**, motor determinístico de **Rollups** (`count`, `sum`, `avg`, `min`, `max`, `percent_checked`, etc.), **Fórmulas seguras** (sem `eval`), **Templates por Base** e **Blocos de Gráfico SVG** (`bar`, `line`, `donut`, `progress`) embutíveis em notas e na tela Início.
- **Privacidade Real — Cofre Criptografado:**
  - Proteção de espaços e notas individuais com **PBKDF2-SHA256 (310.000 iterações) + AES-256-GCM**, chave mantida **apenas em RAM**, desbloqueio opcional por **Biometria (WebAuthn PRF / Digital / Windows Hello)** e isolamento *zero-leak* em busca, abas, grafo, backlinks, histórico e exportação.
- **Histórico Diário & Log por Edição:**
  - Retenção automática de **15 dias** de versões diárias (preservando o estado inicial pré-edição de cada dia) + **Log de Edições de Hoje** com diff visual e restauração de blocos, com limpeza automática à meia-noite.
- **Portabilidade & Saída Profissional:**
  - **PDF Diagramado** multipágina com expansão automática de Toggles, **Exportação/Importação Markdown (`.md` / `.zip` compatível com Obsidian)**, **Backup Completo (`.zip` / `.zurea.enc`)** e painel dedicado de **Armazenamento Local** com offload seguro de anexos já sincronizados.

---

## 🧠 Guia Rápido: Suíte de Inteligência Artificial (Gemini)

O Zurea traz uma suíte completa de IA integrada em 4 pilares, com **streaming em tempo real**, **Structured Outputs (JSON Schema)**, **roteamento automático `Flash` vs `Pro`** e **trava de privacidade**.

### 1. Como configurar em 1 minuto
1. Abra **Configurações → IA & Integrações → Inteligência Artificial (BYOK & Ollama)**.
2. Escolha **Google Gemini** (gratuito no [Google AI Studio](https://aistudio.google.com/apikey)), **OpenAI**, **Groq** ou **Ollama local**.
3. Configure o **Modelo rápido** (padrão: `gemini-2.5-flash`) e o **Modelo avançado / Pro** (padrão: `gemini-2.5-pro`), cole sua chave e clique em **Testar conexão** e **Salvar**.

### 2. Como usar cada módulo de IA

| Módulo | Onde acessar | O que faz |
| :--- | :--- | :--- |
| **Editor com IA (`/ia` & Seleção)** | Selecione qualquer texto → **✨ IA** no menu flutuante, ou digite `/ia` em uma linha vazia | Organiza rascunhos, gera resumo (TL;DR, tópicos ou executivo no topo), reescreve por tom/gramática, converte em tabela Markdown/checklist/passos e continua escrevendo. Exibe **Preview / Comparar (Diff)** em streaming sem sobrescrever nada sem sua confirmação. |
| **PKM & Organização** | `Alt+I` (ou botão **✨ IA**) → aba **PKM** | **Título & Resumo** (salva descrição curta nos cards do Espaço), **Auto-tagging** (prioriza tags já existentes no app), **Links Semânticos `[[...]]`** e **Extração de Ações/Prazos** (envia para checklist da nota ou direto para a Nota Diária da data). |
| **Estudar com IA** | `Alt+I` → aba **Estudar** | **Flashcards** (salva no SM-2 + exporta **CSV/Anki**), **Quiz Comentado** interativo (múltipla escolha e V/F com gabarito explicado), **Técnica Feynman** (explicação simples + analogias + lacunas) e **Nota-Mestre** (consolida 2+ notas usando modelo `Pro`). |
| **Busca Semântica & Chat RAG** | `Ctrl+K` → botão **✨ Semântica** · e `Alt+I` → aba **Chat** | Indexa notas localmente em `IndexedDB` (`text-embedding-004`), busca por significado com `%` de similaridade, responde perguntas no **Chat RAG (`Pro`)** com citações clicáveis e gera **Revisão Semanal (7d) / Mensal (30d)**. |
| **Multimodalidade (Áudio, Foto & PDF)** | **Captura Rápida (`Alt+Shift+N`)** e botão **✨ Fichar PDF** em anexos | **Áudio → IA** (gravação ou arquivo convertido em nota estruturada com tarefas), **Foto / OCR inteligente** (reconstrói tabelas em Markdown real) e **Fichamento de PDF** direto no card de anexo. |
| **Privacidade (`aiDisabled` + Cofre)** | Botão **`T` (Personalizar página)** → *Desativar IA nesta nota* | Bloqueia completamente o envio da nota para APIs de IA e remove/impede qualquer vetor de embedding. Notas no **Cofre** já vêm bloqueadas automaticamente. |

---

## 📸 Capturas de Tela

| Editor Editorial & Blocos | Bases de Dados (Tabela, Kanban, Timeline & Gráficos) |
| :---: | :---: |
| ![Editor Editorial](docs/screenshots/01-hero-editor.png) | ![Bases de Dados](docs/screenshots/02-bases-dados.png) |

| Visão de Calendário & Linha do Tempo | Cofre Privado (AES-256-GCM & Biometria) |
| :---: | :---: |
| ![Calendário e Timeline](docs/screenshots/03-calendario-timeline.png) | ![Cofre Privado](docs/screenshots/04-cofre-privacidade.png) |

| Histórico Diário & Diff Visual | Armazenamento Local & Conexão Self-Hosted |
| :---: | :---: |
| ![Histórico e Diff](docs/screenshots/05-historico-diff.png) | ![Armazenamento Local](docs/screenshots/06-armazenamento-sync.png) |

| Grafo de Conhecimento & Layout 3 Colunas |
| :---: |
| ![Grafo e 3 Colunas](docs/screenshots/07-grafo-3colunas.png) |

---

## 📦 Baixar Apps Nativos (Windows, Linux e Android)

Além de rodar no navegador / PWA, o Zurea oferece **instaladores nativos empacotados** via **Tauri v2** (Desktop) e **Capacitor** (Android) na aba **[GitHub Releases](../../releases)**:

| Plataforma | Pacotes Disponíveis | Observações |
| :--- | :--- | :--- |
| **Windows** | `.exe` (NSIS) · `.msi` | App desktop leve (WebView2), links externos abrem no navegador do sistema e botão *Abrir* direto na pasta de dados. |
| **Linux** | `.AppImage` · `.deb` | Compatível com Debian, Ubuntu e distros modernas (`WebKitGTK 4.1`). |
| **Android** | `.apk` | Suporte a gesto/botão Voltar nativo, sincronização da StatusBar com os 4 temas e conexão a servidores HTTPS ou HTTP na LAN (`http://192.168.x.x:8080`). |

### Como gerar uma nova Release (Mantenedores)

O workflow [`.github/workflows/release.yml`](.github/workflows/release.yml) compila automaticamente Windows, Linux e Android sempre que uma tag `v*` é enviada:

```bash
git tag v1.0.0
git push origin v1.0.0
```

- **Assinatura de produção do `.apk` (opcional):** se quiser gerar `Zurea-<versao>-android.apk` assinado com sua própria chave de release (em vez de `android-debug.apk`), configure os 4 *Repository Secrets* no GitHub:
  - `ANDROID_KEYSTORE_BASE64` (conteúdo do `.keystore`/`.jks` codificado em Base64)
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`

---

## 🔄 Modo 100% Local vs. Servidor Self-Hosted

O mesmo aplicativo Zurea (PWA, Desktop ou Mobile) funciona em dois modos intercambiáveis:

| Recurso | 🖥️ Modo 100% Local (Sem Conta) | 🌐 Servidor Próprio (Zurea Sync API) |
| :--- | :---: | :---: |
| Funciona sem internet e sem servidor | ✅ Sim | ✅ Sim (Local-First + Sync em segundo plano) |
| Armazenamento em `IndexedDB` local | ✅ Sim | ✅ Sim (cache local com dirty tracking) |
| Editor, Bases, Rollups, Gráficos, Flashcards SM-2, IA, PDF e Markdown | ✅ Completo | ✅ Completo |
| Cofre AES-256-GCM + Biometria WebAuthn | ✅ Completo | ✅ Completo (servidor só recebe `encryptedPayload`) |
| Bot do Telegram → Inbox automática | ❌ Requer servidor | ✅ Configurável direto em **Configurações → IA & Integrações** |
| Sincronização multi-dispositivo (PC ↔ Celular) | ❌ Apenas neste aparelho | ✅ Merge LWW + Anexos SHA-256 + Versões 15 dias |
| Descarregar anexos do cache local (Offload) | ❌ Bloqueado (evita perda) | ✅ Permitido após confirmação no servidor |
| Backups versionados no servidor | ❌ Backup manual `.zip`/`.md` | ✅ Automático + Snapshots no servidor |

> **Upgrade sem perda:** Você pode começar em **Modo 100% Local** e, quando quiser, conectar-se ao seu servidor em **Configurações → Armazenamento → Ativar Zurea Sync**. Ao fazer login, suas notas locais são mescladas de forma segura com o servidor sem sobrescrever nada.

---

## 🌐 Passo a Passo: Como Usar o Zurea com Seu Próprio Servidor

Você pode usar o Zurea **100% local (sem conta)** ou conectar o app (Windows, Linux, Android ou Web) a um servidor próprio para sincronizar notas, bases de dados, anexos e histórico diário entre todos os seus aparelhos.

### Passo 1 — Subir o servidor da API

Escolha **uma** das duas opções abaixo na máquina que vai hospedar seus dados (PC antigo, Raspberry Pi, VPS ou Home Lab).

#### Opção A: Com Docker (mais rápido)

1. Clone o repositório e entre na pasta:
   ```bash
   git clone https://github.com/Dkrv400619/Zurea.git
   cd Zurea
   ```

2. Crie o arquivo `.env` a partir do modelo:
   ```bash
   cp .env.example .env
   ```

3. Gere uma chave secreta forte para o `JWT_SECRET`:
   ```bash
   # Linux / macOS
   openssl rand -hex 32

   # Windows (PowerShell)
   -join ((1..32) | ForEach-Object { "{0:x2}" -f (Get-Random -Maximum 256) })
   ```

4. Edite o `.env` preenchendo ao menos estas variáveis:
   ```env
   ZUREA_PORT=8080
   JWT_SECRET=cole-aqui-a-chave-gerada-acima
   # Para aceitar apps Desktop (Tauri), Android (Capacitor) e navegador:
   CORS_ORIGIN=*
   ```
   > **Dica de segurança:** em produção pública na internet, troque `CORS_ORIGIN=*` pela lista exata das origens que você usa separadas por vírgula (ex.: `https://zurea.seudominio.com,tauri://localhost,http://tauri.localhost,https://localhost,capacitor://localhost`).

5. Suba o container:
   ```bash
   docker compose up -d --build
   ```

Os dados persistentes (banco SQLite e anexos) ficam preservados no volume Docker `zurea_data` (`/app/server/data`).

#### Opção B: Sem Docker (Node.js 22+ no Linux ou Windows)

1. Clone o repositório e instale as dependências:
   ```bash
   git clone https://github.com/Dkrv400619/Zurea.git
   cd Zurea
   npm ci
   cd server && npm ci && cd ..
   ```

2. Configure o ambiente do servidor:
   ```bash
   cp server/.env.example server/.env
   ```
   Edite `server/.env` definindo `NODE_ENV=production`, `PORT=8080`, `JWT_SECRET` (chave aleatória longa) e `CORS_ORIGIN`.

3. Compile o frontend e o backend e inicie a API:
   ```bash
   npm run build:all
   npm run start:server
   ```
   *(No Windows PowerShell, se preferir iniciar manualmente: `$env:NODE_ENV="production"; node --experimental-sqlite server\dist\index.js`.)*

<details>
<summary>Exemplo de serviço <code>systemd</code> para rodar 24/7 no Linux (Debian / Ubuntu)</summary>

Crie `/etc/systemd/system/zurea.service`:

```ini
[Unit]
Description=Zurea Self-Hosted API & Web App
After=network.target

[Service]
Type=simple
User=zurea
WorkingDirectory=/home/zurea/apps/Zurea/server
Environment=NODE_ENV=production
EnvironmentFile=/home/zurea/apps/Zurea/server/.env
ExecStart=/usr/bin/node --experimental-sqlite /home/zurea/apps/Zurea/server/dist/index.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

Ative e inicie:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now zurea
sudo systemctl status zurea
```

</details>

#### Verifique se o servidor está no ar

Rode no terminal (ou abra no navegador):
```bash
curl http://127.0.0.1:8080/api/health
```
A resposta esperada é um JSON com `"ok": true`.

---

### Passo 2 — Liberar acesso para outros dispositivos

* **Uso apenas na mesma rede Wi-Fi (LAN):**
  Descubra o IP local do servidor (ex.: `192.168.1.50`) e libere a porta `8080` no firewall. A URL da sua API será:
  ```text
  http://192.168.1.50:8080
  ```
  *(Funciona nos apps nativos de Windows, Linux e Android. No navegador de celular, recursos como PWA e biometria exigem HTTPS.)*

* **Acesso privado de qualquer lugar com HTTPS automático — Tailscale (recomendado para Home Lab):**
  Não exige abrir portas no roteador nem comprar domínio:
  1. Instale o [Tailscale](https://tailscale.com/) no servidor e nos seus dispositivos (PC e celular).
  2. No servidor, exponha a porta `8080` com HTTPS válido:
     ```bash
     sudo tailscale serve --bg 8080
     ```
  3. O comando exibirá sua URL privada HTTPS (ex.: `https://meu-servidor.tailnet.ts.net`).

* **Acesso público com domínio próprio (VPS / Cloudflare / Caddy / Nginx):**
  Aponte um proxy reverso com certificado TLS para `http://127.0.0.1:8080` (ex.: Cloudflare Tunnel, Nginx Proxy Manager ou Caddy). A URL da sua API será `https://zurea.seudominio.com`.

---

### Passo 3 — Conectar o aplicativo ao seu servidor

O processo é idêntico no **Windows (`.exe`)**, **Linux (`.AppImage`/`.deb`)**, **Android (`.apk`)** ou **Navegador/PWA**:

1. Abra o **Zurea**.
   * Se for a primeira vez, clique em **Conectar ao seu servidor Zurea** na tela inicial.
   * Se você já estava usando o app em **Modo 100% Local**, vá em **Configurações → Armazenamento** e clique em **Ativar Zurea Sync** (ou no botão da conta no rodapé da barra lateral).
2. Digite a **URL completa** do seu servidor (incluindo `https://` ou `http://`, sem `/api` no final):
   * Ex.: `https://meu-servidor.tailnet.ts.net` ou `http://192.168.1.50:8080`
3. Clique em **Testar conexão**. Aguarde o indicador verde com o tempo de resposta em `ms` e clique em **Salvar e continuar**.
4. Na tela de conta:
   * **Primeiro dispositivo:** abra a aba **Criar conta**, informe seu e-mail e senha e clique em **Criar Conta Segura**.
   * **Demais dispositivos (celular, outro PC):** repita os passos 1 a 3 com a mesma URL do servidor e faça **Entrar** com o mesmo e-mail e senha.
5. **Se você já tinha notas locais antes de conectar:** nada é apagado — o Zurea faz a mesclagem automática (LWW por data de modificação) entre suas notas locais e o servidor.

> **Como confirmar que está sincronizando:** no rodapé da barra lateral esquerda, o status muda de `Offline` / `Local` para conectado com o nome da sua conta. Crie ou edite uma nota no PC e aguarde 1–2 segundos para vê-la aparecer no celular.

---

### Passo 4 — Backup seguro e atualização do servidor

* **Backup a quente do banco SQLite (modo WAL):**
  Você pode gerar e baixar backups a quente direto pelo **Painel Admin → Dados & Manutenção**, ou via terminal:
  ```bash
  sqlite3 server/data/zurea.db ".backup 'zurea-backup-$(date +%F).db'"
  ```
* **Atualizar o servidor para uma nova versão:**
  ```bash
  # Com Docker
  git pull && docker compose up -d --build

  # Sem Docker
  git pull && npm ci && (cd server && npm ci) && npm run build:all
  # Depois reinicie o serviço (ex.: sudo systemctl restart zurea)
  ```

---

### 👑 Acesso Master e Painel Admin do Servidor

Quem hospeda o servidor Zurea tem acesso exclusivo à aba **Configurações → Painel Admin** (visível apenas para contas com papel `admin` conectadas ao servidor — usuários comuns e Modo Local nunca veem a aba):

- **Como receber Acesso Master:**
  - **Servidor novo:** o **1º usuário cadastrado** recebe automaticamente `role = 'admin'` (Master).
  - **Servidor já existente ou recuperação:** defina `ADMIN_EMAIL=seu@email.com` no `.env` / `server/.env` e reinicie o servidor — a conta será promovida automaticamente no boot.
- **Tornar o servidor privado:** acesse **Painel Admin → Políticas & Auditoria** e desative **"Permitir novos cadastros públicos"**. Novos cadastros externos retornarão `403`, enquanto você continua podendo criar contas pelo próprio painel.
- **Backups & Manutenção:** gere backups SQLite a quente (`VACUUM INTO`), baixe o arquivo `.db`, execute `Checkpoint WAL` e limpe anexos órfãos com verificação prévia (*dry-run*).
- **Privacidade Zero-Knowledge:** o Painel Admin exibe apenas metadados e contagens — o conteúdo das notas e os payloads criptografados do Cofre (`AES-256-GCM`) nunca são expostos.

---

## 📱 Instalar como PWA (Navegador no Windows, Linux, Android e iOS)

O Zurea também pode ser instalado diretamente pelo navegador como **PWA (Progressive Web App)** com Service Worker offline (`vite-plugin-pwa`):

- **Windows & Linux (Chrome / Edge / Brave):** Abra a URL do Zurea e clique no ícone **Instalar aplicativo** na barra de endereços (ou em **Configurações → Geral → Instalar Zurea neste dispositivo**).
- **Android (Chrome):** Toque no menu `⋮` → **Adicionar à tela inicial / Instalar aplicativo**.
- **iOS / iPadOS (Safari):** Toque no botão **Compartilhar** → **Adicionar à Tela de Início**.

> **⚠️ Aviso sobre HTTPS no navegador:** recursos como instalação **PWA**, **Web Crypto API (AES-256-GCM)** e **Biometria (WebAuthn PRF)** exigem **Contexto Seguro (`https://` ou `localhost`)**. Use **Tailscale Serve**, **Cloudflare Tunnel** ou **Caddy** conforme o Passo 2 acima.

---

## ⚙️ Variáveis de Ambiente

### Frontend (Build / Vite — `.env`)

| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `VITE_API_URL` | `/api` | URL base da API. Use `/api` quando servido junto com o backend ou informe `https://api.seudominio.com`. |
| `VITE_GOOGLE_CLIENT_ID` | *(vazio)* | Opcional. Client ID OAuth para backup criptografado no Google Drive. |
| `VITE_GITHUB_REPO_URL` | `https://github.com/Dkrv400619/Zurea` | Opcional. URL exibida no rodapé Open Source das Configurações. |

### Backend (`server/.env` ou Docker Compose)

| Variável | Obrigatória (Prod) | Padrão | Descrição |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | Sim | `development` | Use `production` em servidores reais. |
| `PORT` | Não | `3001` (`8080` no Docker) | Porta HTTP do servidor Express. |
| `HOST` | Não | `0.0.0.0` | Interface de escuta. |
| `JWT_SECRET` | Sim* | — | Chave mestra (≥ 32 chars) usada para derivar segredos JWT de access e refresh. |
| `JWT_ACCESS_SECRET` | Opcional* | — | Opcional se `JWT_SECRET` estiver definido (≥ 32 chars). |
| `JWT_REFRESH_SECRET` | Opcional* | — | Opcional se `JWT_SECRET` estiver definido (≥ 32 chars). |
| `CORS_ORIGIN` | Recomendada | `http://localhost:5173,...` | Origens permitidas separadas por vírgula (ou `*`). Origens Tauri/Capacitor são liberadas automaticamente. |
| `DATA_DIR` | Não | `./data` | Diretório base para SQLite e anexos. |
| `DB_PATH` | Não | `<DATA_DIR>/zurea.db` | Caminho do banco SQLite (modo WAL). |
| `ATTACHMENTS_DIR` | Não | `<DATA_DIR>/attachments` | Pasta de anexos binários deduplicados por SHA-256. |
| `MAX_ATTACHMENT_BYTES` | Não | `26214400` (25 MB) | Tamanho máximo por upload de anexo. |
| `ENFORCE_HTTPS` | Não | `false` | Redireciona `http` → `https` quando atrás de proxy reverso. |
| `MAX_FAILED_LOGINS` | Não | `5` | Tentativas antes de bloqueio temporário por conta/IP. |
| `BCRYPT_ROUNDS` | Não | `12` | Custo do hash bcrypt de senhas. |

---

## 🔒 Segurança & Privacidade

- **Autenticação:** `bcrypt` (cost 12) + JWT Access Token de curta duração (`15m`) + Refresh Token rotativo em cookie `HttpOnly`.
- **Cofre Zero-Knowledge (AES-256-GCM):** Notas e espaços protegidos são cifrados no cliente antes de gravar no `IndexedDB` ou enviar à API. O servidor armazena apenas o `encryptedPayload` e metadados estruturais de merge LWW.
- **Sanitização e Cabeçalhos:** DOMPurify no cliente, Helmet CSP no servidor, proteção contra path traversal nos anexos e isolamento por `user_id`.
- **Backup Seguro do SQLite (modo WAL):** Nunca copie apenas o arquivo `.db` enquanto o servidor estiver rodando com escrita ativa. Use o comando oficial de backup online do SQLite:

```bash
sqlite3 /app/server/data/zurea.db ".backup '/backups/zurea-$(date +%F).db'"
```

---

## 🧪 Desenvolvimento & Testes

```bash
# Executar suíte de testes automatizados (Vitest)
npm run test:run

# Modo watch durante desenvolvimento
npm run test

# Verificação de tipos TypeScript (frontend e backend)
npx tsc --noEmit
cd server && npx tsc --noEmit

# Build completo de produção
npm run build:all
```

---

## 📁 Estrutura do Projeto

```text
Zurea/
├── .github/workflows/ci.yml   # CI (testes, typecheck, builds e validação Docker)
├── Dockerfile                 # Build multi-stage Node 22 (non-root + healthcheck)
├── docker-compose.yml         # Orquestração pronta para self-hosting
├── docs/screenshots/          # Guia e capturas de tela para documentação
├── public/                    # Ícones PWA e manifest.webmanifest
├── server/
│   ├── .env.example           # Exemplo de variáveis do backend
│   └── src/
│       ├── config.ts          # Validação de ambiente e segredos
│       ├── db.ts              # Schema SQLite WAL (users, workspaces, attachments, versions)
│       ├── index.ts           # Express, Helmet CSP, CORS, rate-limit e /api/health
│       ├── mergeWorkspace.ts  # Motor determinístico de merge LWW
│       └── routes/            # auth, workspace, attachments e documentVersions
└── src/
    ├── components/            # UI, Editor TipTap, Bases, Cofre, StorageSettingsPanel, AuthConnectionModal
    ├── core/
    │   ├── config/            # apiConfig.ts (Local vs Self-Hosted)
    │   ├── database/          # rollupEngine, formulaEngine, chartAggregator
    │   ├── history/           # textDiff, historyTracker
    │   ├── platform/          # runtime.ts (Web/PWA, Tauri, Capacitor)
    │   ├── security/          # crypto, vaultCrypto, sanitize, validation
    │   └── storage/           # storageStats.ts
    ├── store/                 # IndexedDB (workspace, attachments, history) + stores Zustand
    └── utils/                 # backlinks, searchIndex, fullBackup, markdown, appearance
```

---

## 🌐 Passo a Passo: Como Usar o Zurea com Seu Próprio Servidor

Você pode usar o Zurea **100% local (sem conta)** ou conectar o app (Windows, Linux, Android ou Web) a um servidor próprio para sincronizar notas, bases de dados, anexos e histórico diário entre todos os seus aparelhos.

---

### Passo 1 — Subir o servidor da API

Escolha **uma** das duas opções abaixo na máquina que vai hospedar seus dados (PC antigo, Raspberry Pi, VPS ou Home Lab).

#### Opção A: Com Docker (mais rápido)

1. Clone o repositório e entre na pasta:
   ```bash
   git clone [https://github.com/Dkrv400619/Zurea.git](https://github.com/Dkrv400619/Zurea.git)
   cd Zurea
   ```

2. Crie o arquivo `.env` a partir do modelo:
   ```bash
   cp .env.example .env
   ```

3. Gere uma chave secreta forte para o `JWT_SECRET`:
   ```bash
   # Linux / macOS
   openssl rand -hex 32

   # Windows (PowerShell)
   -join ((1..32) | ForEach-Object { "{0:x2}" -f (Get-Random -Maximum 256) })
   ```

4. Edite o `.env` preenchendo ao menos estas variáveis:
   ```env
   ZUREA_PORT=8080
   JWT_SECRET=cole-aqui-a-chave-gerada-acima
   # Para aceitar apps Desktop (Tauri), Android (Capacitor) e navegador:
   CORS_ORIGIN=*
   ```
   > **Dica de segurança:** em produção pública na internet, troque `CORS_ORIGIN=*` pela lista exata das origens que você usa separadas por vírgula (ex.: `https://zurea.seudominio.com,tauri://localhost,http://tauri.localhost,https://localhost,capacitor://localhost`).

5. Suba o container:
   ```bash
   docker compose up -d --build
   ```

#### Opção B: Sem Docker (Node.js 22+ no Linux ou Windows)

1. Clone o repositório e instale as dependências:
   ```bash
   git clone [https://github.com/Dkrv400619/Zurea.git](https://github.com/Dkrv400619/Zurea.git)
   cd Zurea
   npm ci
   cd server && npm ci && cd ..
   ```

2. Configure o ambiente do servidor:
   ```bash
   cp server/.env.example server/.env
   ```
   Edite `server/.env` definindo `NODE_ENV=production`, `PORT=8080`, `JWT_SECRET` (chave aleatória longa) e `CORS_ORIGIN`.

3. Compile o frontend e o backend e inicie a API:
   ```bash
   npm run build:all
   npm run start:server
   ```
   *(No Windows PowerShell, se preferir iniciar manualmente: `$env:NODE_ENV="production"; node server\dist\index.js`.)*

#### Verifique se o servidor está no ar

Rode no terminal (ou abra no navegador):
```bash
curl [http://127.0.0.1:8080/api/health](http://127.0.0.1:8080/api/health)
```
A resposta esperada é um JSON com `"ok": true`.

---

### Passo 2 — Liberar acesso para outros dispositivos

* **Uso apenas na mesma rede Wi-Fi (LAN):**
  Descubra o IP local do servidor (ex.: `192.168.1.50`) e libere a porta `8080` no firewall. A URL da sua API será:
  ```text
  [http://192.168.1.50:8080](http://192.168.1.50:8080)
  ```
  *(Funciona nos apps nativos de Windows, Linux e Android. No navegador de celular, recursos como PWA e biometria exigem HTTPS.)*

* **Acesso privado de qualquer lugar com HTTPS automático — Tailscale (recomendado para Home Lab):**
  Não exige abrir portas no roteador nem comprar domínio:
  1. Instale o [Tailscale](https://tailscale.com/) no servidor e nos seus dispositivos (PC e celular).
  2. No servidor, exponha a porta `8080` com HTTPS válido:
     ```bash
     sudo tailscale serve --bg 8080
     ```
  3. O comando exibirá sua URL privada HTTPS (ex.: `https://meu-servidor.tailnet.ts.net`).

* **Acesso público com domínio próprio (VPS / Cloudflare / Caddy / Nginx):**
  Aponte um proxy reverso com certificado TLS para `http://127.0.0.1:8080` (ex.: Cloudflare Tunnel, Nginx Proxy Manager ou Caddy). A URL da sua API será `https://zurea.seudominio.com`.

---

### Passo 3 — Conectar o aplicativo ao seu servidor

O processo é idêntico no **Windows (`.exe`)**, **Linux (`.AppImage`/`.deb`)**, **Android (`.apk`)** ou **Navegador/PWA**:

1. Abra o **Zurea**.
   * Se for a primeira vez, clique em **Conectar ao seu servidor Zurea** na tela inicial.
   * Se você já estava usando o app em **Modo 100% Local**, vá em **Configurações → Armazenamento** e clique em **Ativar Zurea Sync** (ou no botão da conta no rodapé da barra lateral).
2. Digite a **URL completa** do seu servidor (incluindo `https://` ou `http://`, sem `/api` no final):
   * Ex.: `https://meu-servidor.tailnet.ts.net` ou `http://192.168.1.50:8080`
3. Clique em **Testar conexão**. Aguarde o indicador verde com o tempo de resposta em `ms` e clique em **Salvar e continuar**.
4. Na tela de conta:
   * **Primeiro dispositivo:** abra a aba **Criar conta**, informe seu e-mail e senha e clique em **Criar e Sincronizar**.
   * **Demais dispositivos (celular, outro PC):** repita os passos 1 a 3 com a mesma URL do servidor e faça **Entrar** com o mesmo e-mail e senha.
5. **Se você já tinha notas locais antes de conectar:** nada é apagado — o Zurea faz a mesclagem automática (LWW por data de modificação) entre suas notas locais e o servidor.

> **Como confirmar que está sincronizando:** no rodapé da barra lateral esquerda, o status muda de `Offline` / `Local` para conectado com o nome da sua conta. Crie ou edite uma nota no PC e aguarde 1–2 segundos para vê-la aparecer no celular.

---

### Passo 4 — Backup seguro e atualização do servidor

* **Backup a quente do banco SQLite (modo WAL):**
  Você pode gerar e baixar backups a quente direto pelo **Painel Admin → Dados & Manutenção**, ou via terminal:
  ```bash
  sqlite3 server/data/zurea.db ".backup 'zurea-backup-$(date +%F).db'"
  ```
* **Atualizar o servidor para uma nova versão:**
  ```bash
  # Com Docker
  git pull && docker compose up -d --build

  # Sem Docker
  git pull && npm ci && (cd server && npm ci) && npm run build:all
  # Depois reinicie o serviço (ex.: sudo systemctl restart zurea)
  ```

---

### 👑 Acesso Master e Painel Admin do Servidor

Quem hospeda o servidor Zurea tem acesso exclusivo à aba **Configurações → Painel Admin** (visível apenas para contas com papel `admin` conectadas ao servidor — usuários comuns e Modo Local nunca veem a aba):

- **Como receber Acesso Master:**
  - **Servidor novo:** o **1º usuário cadastrado** recebe automaticamente `role = 'admin'` (Master).
  - **Servidor já existente ou recuperação:** defina `ADMIN_EMAIL=seu@email.com` no `.env` / `server/.env` e reinicie o servidor — a conta será promovida automaticamente no boot.
- **Tornar o servidor privado:** acesse **Painel Admin → Políticas & Auditoria** e desative **"Permitir novos cadastros públicos"**. Novos cadastros externos retornarão `403`, enquanto você continua podendo criar contas pelo próprio painel.
- **Backups & Manutenção:** gere backups SQLite a quente (`VACUUM INTO`), baixe o arquivo `.db`, execute `Checkpoint WAL` e limpe anexos órfãos com verificação prévia (*dry-run*).
- **Privacidade Zero-Knowledge:** o Painel Admin exibe apenas metadados e contagens — o conteúdo das notas e os payloads criptografados do Cofre (`AES-256-GCM`) nunca são expostos.

## 📄 Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](LICENSE) para mais detalhes.
