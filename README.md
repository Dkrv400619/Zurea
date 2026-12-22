<div align="center">

# Zurea

**Workspace de conhecimento Local-First, modular, com IA nativa e cofre criptografado — pronto para usar 100% offline sem conta ou sincronizado no seu próprio servidor.**

[![Version](https://img.shields.io/badge/Version-v2.5.0-0891B2?style=flat-square)](../../releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-22+-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=flat-square&logo=docker&logoColor=white)](Dockerfile)
[![PWA](https://img.shields.io/badge/PWA-Offline--First-5A0FC8?style=flat-square&logo=pwa&logoColor=white)](public/manifest.webmanifest)

[Por que Zurea?](#-por-que-usar-o-zurea) ·
[Capturas de Tela](#-capturas-de-tela) ·
[Recursos](#-recursos-principais) ·
[Suíte de IA](#-guia-rápido-suíte-de-inteligência-artificial) ·
[Apps Nativos](#-baixar-apps-nativos-windows-linux-e-android) ·
[Servidor Próprio](#-como-usar-com-seu-próprio-servidor-self-hosted) ·
[Segurança](#-segurança--privacidade)

<br />

<img src="docs/screenshots/01-hero-editor.png" alt="Zurea — Editor editorial em tema Noite Nórdica com blocos interativos e barra lateral modular" width="960" />

</div>

---

## 🎯 Por que usar o Zurea?

O **Zurea** reúne em um único aplicativo rápido e aberto o melhor de três mundos — sem assinatura obrigatória e com total posse dos seus dados:

- **📝 Notas ricas (estilo Notion):** editor editorial com menu `/` em cascata, blocos *Callout*, *Toggles*, tabelas, diagramas Mermaid, personalização de títulos `H1–H4` (cores e bordas por bloco) e **Localizar e Substituir com Regex**.
- **🗄️ Bases de Dados relacionais (estilo Fibery/Notion):** Tabela, Kanban, Lista, Calendário, Linha do Tempo, Relações, Rollups, Fórmulas, Gráficos SVG e conversão de qualquer nota avulsa em registro de banco herdando todas as propriedades.
- **🕸️ Conhecimento conectado & Estudo (estilo Obsidian/Anki):** links `[[...]]` por ID (nunca quebram ao renomear), Grafo de Conhecimento Acionável, Backlinks, **Flashcards SM-2** e **Suíte de IA nativa** (Gemini, OpenAI, Groq ou Ollama local).
- **🔒 Privacidade real & Local-First:** funciona **100% offline sem conta** no navegador, Desktop ou Android. Quando quiser sincronizar entre PC e celular, conecte ao seu próprio servidor Docker/Node. Notas sensíveis ficam cifradas no **Cofre (AES-256-GCM + Biometria)**.

---

## 🚀 Comece em 1 Minuto

Escolha o modo que melhor combina com você:

| Quero... | Como começar |
| :--- | :--- |
| **Testar agora sem servidor e sem conta** | Baixe o app em **[GitHub Releases](../../releases)** (Windows `.exe`/`.msi`, Linux `.AppImage`/`.deb` ou Android `.apk`) e clique em **Iniciar Zurea sem uma conta**. Você pode escolher começar com **Dados de Demonstração** (com 14 tutoriais interativos) ou **Workspace zerado**. |
| **Sincronizar PC e Celular no meu servidor** | Suba o container com `docker compose up -d --build` (ou Node.js 22+) e informe a URL do servidor dentro do app. Veja o [passo a passo completo](#-como-usar-com-seu-próprio-servidor-self-hosted). |
| **Instalar direto pelo navegador (PWA)** | Abra a URL do seu servidor Zurea no Chrome, Edge ou Safari e clique em **Instalar aplicativo / Adicionar à Tela de Início**. |

> **Upgrade sem perda:** você pode começar em **Modo 100% Local** e conectar-se a um servidor depois em **Configurações → Armazenamento**. Suas notas locais são mescladas com segurança sem sobrescrever nada.

---

## 📸 Capturas de Tela

Todas as capturas abaixo utilizam os **Dados de Demonstração** integrados ao Zurea (tema *Noite Nórdica* + acento *Ciano*):

| Editor Editorial, Blocos & Formatação | Bases de Dados (Kanban, Tabela, Rollups & Fórmulas) |
| :---: | :---: |
| ![Editor Editorial](docs/screenshots/01-hero-editor.png) | ![Bases de Dados](docs/screenshots/02-bases-dados.png) |

| Calendário de Entregas & Linha do Tempo (Timeline) | Assistente de IA Nativo (Chat RAG, PKM & Estudar) |
| :---: | :---: |
| ![Calendário e Timeline](docs/screenshots/03-calendario-timeline.png) | ![Assistente IA](docs/screenshots/04-ia-assistente.png) |

| Grafo de Conhecimento Acionável & Insights | 11 Paletas de Temas & 12 Cores de Acento |
| :---: | :---: |
| ![Grafo de Conhecimento](docs/screenshots/05-grafo-conhecimento.png) | ![Paletas de Temas](docs/screenshots/06-temas-aparencia.png) |

| Cofre Privado (AES-256-GCM, PIN & Biometria) |
| :---: |
| <img src="docs/screenshots/07-cofre-seguranca.png" alt="Cofre Privado e Segurança" width="640" /> |

---

## ✨ Recursos Principais

### 📝 Editor Rico Editorial & Produtividade
- **Menu `/` organizado em cascata:** categorias limpas (*Ask IA*, *Títulos H1–H4*, *Texto & Listas*, *Destaques & Callouts*, *Layout & Colunas*, *Páginas & Bases*, *Mídia & Arquivos*, *Embeds & Apps* e *Cores*) com submenu ao passar o mouse no desktop e acordeões no celular.
- **Blocos Editoriais:** **Callout** com 6 variantes (`info`, `tip`, `warning`, `danger`, `note`, `law`), **Toggles recolhíveis**, **Marca-Texto multicolor**, **Colunas (2 a 4)**, **Alinhamento por bloco** (esquerda, centro, direita), tabelas, código e **Diagramas Mermaid**.
- **Personalização dos Títulos (`H1–H4`):** defina cor do texto, cor de fundo do bloco e 5 estilos de borda separada (*Sem borda*, *Borda esquerda*, *Linha inferior*, *Caixa completa* e *Topo e base*) por nível de título, com modelos rápidos e prévia ao vivo.
- **Localizar e Substituir poderoso (`Ctrl+F` / `Ctrl+H`):** busca em tempo real com contador, diferenciação de maiúsculas (`Aa`), palavra inteira (`\b`), **Regex (`.*`)** com grupos de captura e *Substituir tudo* em 1 passo desfazível.
- **Informações da Nota & Histórico:** estatísticas no menu `⋯` (data de criação, última edição, palavras, caracteres e tempo de leitura), **versões diárias por 15 dias** e **log de edições do dia** com diff visual e restauração.

### 🗄️ Bases de Dados Relacionais
- **5 Visualizações:** **Tabela**, **Kanban**, **Lista**, **Calendário** e **Linha do Tempo (Timeline)** com drag-and-drop.
- **Motor Analítico:** Relações entre bases, **Rollups** (`count`, `sum`, `avg`, `min`, `max`, `percent_checked`, etc.), **Fórmulas seguras** (sem `eval`), **Templates por Base** e **Blocos de Gráfico SVG** (`bar`, `line`, `donut`, `progress`).
- **Converter Nota em Registro de Banco:** em qualquer nota criada do zero, abra **Propriedades → Escolher Banco de Dados** para herdar todas as propriedades da base e mover a nota automaticamente para o espaço dela.

### 🕸️ Conhecimento Conectado & Revisão Espaçada
- **WikiLinks por ID (`[[...]]`):** autocomplete em tempo real — renomear uma nota atualiza todos os links automaticamente.
- **Grafo Acionável:** visualize conexões em layout orgânico/hierárquico com painel de **Insights** (*Notas Órfãs*, *Notas Esquecidas há 15/30/60 dias* e *Sugestões de Conexão em 1 clique*).
- **Flashcards SM-2 integrados:** transforme notas em cartões automaticamente com `Pergunta :: Resposta`, `{{lacuna}}` ou blocos `Toggle`, com meta diária, sequência (*streak*) e exportação **CSV/Anki**.

### 🎨 Visual, Temas & Ergonomia Mobile
- **11 Temas de Superfície + 12 Cores de Acento:** 5 temas claros (*Puro*, *Papel Quente*, *Névoa Sálvia*, *Ártico*, *Areia Rosé*) e 6 escuros (*Grafite*, *AMOLED*, *Noite Nórdica*, *Floresta Noturna*, *Ameixa Noturna*, *Café Espresso*), com opção de seguir o tema do sistema.
- **Feito para PC e Celular:** **Tela Início modular**, **Notas Diárias (`Alt+D`)**, **Captura Rápida (`Alt+Shift+N`)**, **Modo Foco (`Ctrl+\`)**, **Barra Inferior Mobile personalizável**, gestos de arrastar nas bordas e no topo (Sidebar, IA, Busca Rápida, Captura Rápida) e **PDF A4 multipágina nativo**.

### 🔒 Privacidade, Cofre & Portabilidade
- **Cofre Privado Zero-Knowledge:** criptografia real **PBKDF2-SHA256 (310.000 iterações) + AES-256-GCM** no cliente, chave apenas em RAM, desbloqueio opcional por **Biometria (WebAuthn PRF / Digital / Windows Hello)** e isolamento *zero-leak* em busca, grafo, backlinks, IA e exportação.
- **Portabilidade Aberta:** exportação e importação **Markdown (`.md` / `.zip` compatível com Obsidian)**, **PDF Diagramado** e **Backup Completo (`.zip` / `.zurea.enc`)** com anexos binários.

---

## 🧠 Guia Rápido: Suíte de Inteligência Artificial

O Zurea oferece IA integrada com **Google Gemini**, **OpenAI**, **Groq** ou **Ollama local (100% offline)** — sua chave de API (BYOK) fica salva **apenas no dispositivo**.

### Como configurar em 1 minuto
1. Abra **Configurações → IA & Integrações**.
2. Escolha o provedor (ex.: **Google Gemini** gratuito no [Google AI Studio](https://aistudio.google.com/apikey) ou **Ollama** rodando localmente).
3. Cole sua chave, clique em **Testar conexão** e **Salvar**.

### O que você pode fazer com IA

| Módulo | Onde acessar | O que faz |
| :--- | :--- | :--- |
| **Editor com IA (`Ask IA`)** | Digite `/` → **Ask IA**, ou selecione texto → **✨ IA** | Organiza rascunhos, gera resumo (TL;DR, tópicos ou executivo), reescreve por tom/gramática, converte em tabela/checklist e continua escrevendo — sempre com **Preview/Diff não-destrutivo** em streaming. |
| **PKM & Organização** | `Alt+I` (ou botão **✨ IA**) → aba **PKM** | Gera título + resumo curto para cards, aplica auto-tagging, sugere links `[[...]]` e extrai tarefas/prazos para o checklist ou Nota Diária. |
| **Estudar com IA** | `Alt+I` → aba **Estudar** | Cria **Flashcards** (salva no SM-2 + CSV/Anki), **Quiz comentado interativo**, explicação pela **Técnica Feynman** e **Nota-Mestre** (síntese de múltiplas notas). |
| **Busca Semântica & Chat RAG** | `Ctrl+K` → **✨ Semântica** · `Alt+I` → **Chat** | Indexa notas localmente em `IndexedDB`, busca por significado e responde perguntas com citações clicáveis + **Revisão Semanal/Mensal**. |
| **Multimodal & Captura** | **Captura Rápida (`Alt+Shift+N`)** · Anexos PDF · **Bot do Telegram** | Ditado por voz em pt-BR, transcrição de áudio, OCR de fotos/tabelas, fichamento de PDFs e envio de notas direto para a **Inbox pelo Telegram**. |
| **Privacidade (`aiDisabled`)** | Botão **`T` (Personalizar página)** → *Desativar IA* | Bloqueia totalmente o envio da nota para APIs de IA e embeddings. Notas no **Cofre** já são bloqueadas automaticamente. |

---

## 📦 Baixar Apps Nativos (Windows, Linux e Android)

Os instaladores prontos para uso estão disponíveis na aba **[GitHub Releases](../../releases)** (gerados automaticamente via **Tauri v2** e **Capacitor**):

| Plataforma | Pacotes Disponíveis | Destaques |
| :--- | :--- | :--- |
| **Windows** | `.exe` (NSIS) · `.msi` | App desktop leve (WebView2), espelho local atômico em disco e abertura direta da pasta de dados. |
| **Linux** | `.AppImage` · `.deb` | Compatível com Debian, Ubuntu e distros modernas (`WebKitGTK 4.1`). |
| **Android** | `.apk` | Gestos nativos, StatusBar sincronizada aos temas, compartilhamento direto (*Share Target*), PDF A4 nativo e conexão via HTTPS ou LAN. |

<details>
<summary>Para mantenedores: como gerar uma nova Release automática</summary>

O workflow [`.github/workflows/release.yml`](.github/workflows/release.yml) compila Windows, Linux e Android automaticamente ao enviar uma tag `v*`:

```bash
git tag v2.5.0
git push origin v2.5.0
```

Para assinar o `.apk` de produção com sua própria chave, configure os 4 *Repository Secrets* no GitHub: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD`.

</details>

---

## 🔄 Modo 100% Local vs. Servidor Self-Hosted

| Recurso | 🖥️ Modo 100% Local (Sem Conta) | 🌐 Servidor Próprio (Zurea Sync API) |
| :--- | :---: | :---: |
| Funciona sem internet e sem servidor | ✅ Sim | ✅ Sim (Local-First + Sync em segundo plano) |
| Editor, Bases, Rollups, Gráficos, Flashcards SM-2, IA, PDF e Markdown | ✅ Completo | ✅ Completo |
| Cofre AES-256-GCM + Biometria WebAuthn | ✅ Completo | ✅ Completo (servidor só recebe `encryptedPayload`) |
| Sincronização multi-dispositivo (PC ↔ Celular) | ❌ Apenas neste aparelho | ✅ Merge LWW + Anexos SHA-256 + Versões 15 dias |
| Bot do Telegram → Inbox automática | ❌ Requer servidor | ✅ Configurável direto nas Configurações |
| Descarregar anexos do cache local (Offload) | ❌ Bloqueado (evita perda) | ✅ Permitido após confirmação no servidor |
| Painel Admin & Backups SQLite a quente | ❌ Backup manual `.zip`/`.md` | ✅ Automático + Snapshots no servidor |

---

## 🌐 Como Usar com Seu Próprio Servidor (Self-Hosted)

Você pode hospedar a API de sincronização em qualquer PC, Raspberry Pi, VPS ou Home Lab.

### Passo 1 — Subir o servidor da API

#### Opção A: Com Docker (recomendado — mais rápido)

```bash
git clone https://github.com/Dkrv400619/Zurea.git
cd Zurea
cp .env.example .env
```

Gere uma chave secreta forte para o `JWT_SECRET`:

```bash
# Linux / macOS
openssl rand -hex 32

# Windows (PowerShell)
-join ((1..32) | ForEach-Object { "{0:x2}" -f (Get-Random -Maximum 256) })
```

Edite o `.env` com pelo menos:

```env
ZUREA_PORT=8080
JWT_SECRET=cole-aqui-a-chave-gerada-acima
# Para aceitar Desktop (Tauri), Android (Capacitor) e navegador:
CORS_ORIGIN=*
```

> **Dica de segurança:** se expor o servidor publicamente na internet, substitua `CORS_ORIGIN=*` pelas origens exatas separadas por vírgula (ex.: `https://zurea.seudominio.com,tauri://localhost,http://tauri.localhost,https://localhost,capacitor://localhost`).

Suba o container:

```bash
docker compose up -d --build
```

Os dados persistentes (SQLite + anexos) ficam no volume Docker `zurea_data` (`/app/server/data`).

#### Opção B: Sem Docker (Node.js 22+ no Linux ou Windows)

```bash
git clone https://github.com/Dkrv400619/Zurea.git
cd Zurea
npm ci
cd server && npm ci && cd ..
cp server/.env.example server/.env
```

Edite `server/.env` definindo `NODE_ENV=production`, `PORT=8080`, `JWT_SECRET` e `CORS_ORIGIN`. Depois compile e inicie:

```bash
npm run build:all
npm run start:server
```

*(No Windows PowerShell: `$env:NODE_ENV="production"; node --experimental-sqlite server\dist\index.js`.)*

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

Ative com `sudo systemctl daemon-reload && sudo systemctl enable --now zurea`.

</details>

Verifique se o servidor está no ar:

```bash
curl http://127.0.0.1:8080/api/health
```

A resposta esperada é um JSON com `"ok": true`.

---

### Passo 2 — Liberar acesso para PC e Celular

- **Apenas na mesma rede Wi-Fi (LAN):** use `http://IP-DO-SERVIDOR:8080` (ex.: `http://192.168.1.50:8080`). Funciona nos apps nativos de Windows, Linux e Android.
- **De qualquer lugar com HTTPS automático — Tailscale (recomendado para Home Lab):**
  ```bash
  sudo tailscale serve --bg 8080
  ```
  Usa sua URL privada HTTPS (ex.: `https://meu-servidor.tailnet.ts.net`) sem abrir portas no roteador.
- **Domínio próprio (VPS / Cloudflare Tunnel / Caddy / Nginx):** aponte o proxy reverso com HTTPS para `http://127.0.0.1:8080`.

> **Nota sobre HTTPS no navegador:** recursos Web como instalação **PWA**, **Web Crypto (Cofre)** e **Biometria** exigem `https://` ou `localhost`.

---

### Passo 3 — Conectar o aplicativo

O processo é idêntico no **Windows**, **Linux**, **Android** ou **Navegador/PWA**:

1. Abra o **Zurea** e clique em **Conectar ao seu servidor Zurea** (ou vá em **Configurações → Armazenamento → Ativar Zurea Sync**).
2. Informe a URL completa do servidor (sem `/api` no final), clique em **Testar conexão** e depois em **Salvar e continuar**.
3. Crie sua conta no primeiro dispositivo (**o 1º usuário cadastrado recebe automaticamente acesso Master/Admin**) e faça login com o mesmo e-mail e senha nos demais aparelhos.

---

### Passo 4 — Painel Admin, Backup e Atualização

- **Painel Admin (Acesso Master):** disponível em **Configurações → Painel Admin** apenas para administradores (`1º usuário` ou e-mail configurado em `ADMIN_EMAIL`). Permite fechar novos cadastros públicos, gerenciar usuários, gerar backups SQLite a quente (`VACUUM INTO`), rodar `Checkpoint WAL` e limpar anexos órfãos — mantendo privacidade Zero-Knowledge sobre o conteúdo das notas.
- **Backup SQLite via terminal (modo WAL):**
  ```bash
  sqlite3 server/data/zurea.db ".backup 'zurea-backup-$(date +%F).db'"
  ```
- **Atualizar o servidor:**
  ```bash
  # Com Docker
  git pull && docker compose up -d --build

  # Sem Docker
  git pull && npm ci && (cd server && npm ci) && npm run build:all
  ```

---

## ⚙️ Variáveis de Ambiente

<details>
<summary>Ver tabela completa de variáveis do Frontend e Backend</summary>

### Frontend (Build / Vite — `.env`)

| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `VITE_API_URL` | `/api` | URL base da API (opcional — pode ser configurada direto dentro do app). |
| `VITE_GOOGLE_CLIENT_ID` | *(vazio)* | Opcional. Client ID OAuth para backup criptografado no Google Drive. |
| `VITE_GITHUB_REPO_URL` | `https://github.com/Dkrv400619/Zurea` | Opcional. URL exibida em *Sobre o App* e rodapé das Configurações. |

### Backend (`server/.env` ou Docker Compose)

| Variável | Obrigatória (Prod) | Padrão | Descrição |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | Sim | `development` | Use `production` em servidores reais. |
| `PORT` | Não | `3001` (`8080` no Docker) | Porta HTTP do servidor Express. |
| `HOST` | Não | `0.0.0.0` | Interface de escuta. |
| `JWT_SECRET` | Sim* | — | Chave mestra (≥ 32 caracteres) usada para derivar segredos JWT de access e refresh. |
| `CORS_ORIGIN` | Recomendada | `http://localhost:5173,...` | Origens permitidas separadas por vírgula (ou `*`). Origens Tauri/Capacitor são liberadas automaticamente. |
| `ADMIN_EMAIL` | Não | *(vazio)* | E-mail(s) separados por vírgula promovidos automaticamente a Administrador no boot. |
| `DATA_DIR` | Não | `./data` | Diretório base para SQLite e anexos. |
| `DB_PATH` | Não | `<DATA_DIR>/zurea.db` | Caminho do banco SQLite (modo WAL). |
| `ATTACHMENTS_DIR` | Não | `<DATA_DIR>/attachments` | Pasta de anexos binários deduplicados por SHA-256. |
| `MAX_ATTACHMENT_BYTES` | Não | `26214400` (25 MB) | Tamanho máximo por upload de anexo. |
| `ENFORCE_HTTPS` | Não | `false` | Redireciona `http` → `https` quando atrás de proxy reverso. |
| `MAX_FAILED_LOGINS` | Não | `5` | Tentativas antes de bloqueio temporário por conta/IP. |
| `BCRYPT_ROUNDS` | Não | `12` | Custo do hash bcrypt de senhas. |

</details>

---

## 🔒 Segurança & Privacidade

- **Autenticação:** `bcrypt` (cost 12) + JWT Access Token de curta duração (`15m`) + Refresh Token rotativo em cookie `HttpOnly`.
- **Cofre Zero-Knowledge (AES-256-GCM):** notas e espaços protegidos são cifrados no cliente antes de gravar no `IndexedDB` ou enviar ao servidor.
- **Chaves de IA locais:** chaves BYOK (Gemini, OpenAI, Groq) ficam armazenadas apenas no dispositivo do usuário.
- **Proteção contra ataques comuns:** sanitização HTML com DOMPurify no cliente, Helmet CSP no servidor, proteção contra *path traversal* nos anexos e isolamento rigoroso por `user_id`.

---

## 🧪 Desenvolvimento & Testes

```bash
# Instalar dependências (raiz + servidor)
npm run setup:local

# Rodar frontend e backend em desenvolvimento
npm run dev
npm run dev:server

# Executar suíte de testes automatizados (Vitest — 20 arquivos / 77 testes)
npm run test:run

# Verificação de tipos TypeScript
npx tsc -p tsconfig.app.json --noEmit
cd server && npx tsc --noEmit

# Build completo de produção
npm run build:all
```

<details>
<summary>Ver estrutura de pastas do projeto</summary>

```text
Zurea/
├── .github/workflows/         # CI (testes/build/Docker) e Release (Windows/Linux/Android)
├── Dockerfile                 # Build multi-stage Node 22 (non-root + healthcheck)
├── docker-compose.yml         # Orquestração pronta para self-hosting
├── docs/screenshots/          # Capturas de tela com dados de demonstração
├── public/                    # Ícones PWA e manifest.webmanifest
├── src-tauri/                 # Empacotamento Desktop nativo (Tauri v2)
├── android/                   # Empacotamento Mobile nativo (Capacitor)
├── server/
│   └── src/
│       ├── config.ts          # Validação de ambiente e segredos
│       ├── db.ts              # Schema SQLite WAL (users, workspaces, attachments, versions, audit)
│       ├── index.ts           # Express, Helmet CSP, CORS, rate-limit e /api/health
│       ├── mergeWorkspace.ts  # Motor determinístico de merge LWW
│       └── routes/            # auth, workspace, attachments, documentVersions, admin, telegram
└── src/
    ├── components/            # UI, Editor TipTap, Bases, Cofre, IA, Grafo, Configurações
    ├── core/                  # ai, config, database, export, history, navigation, platform, security, study
    ├── store/                 # IndexedDB (workspace, attachments, history, embeddings) + Zustand
    └── utils/                 # appearance, backlinks, searchIndex, fullBackup, obsidianVault
```

</details>

---

## 📄 Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](LICENSE) para mais detalhes.
