# NexusB2B — Central Inteligente de Cadastro Corporativo

Aplicação web para automatizar o cadastro de clientes corporativos (B2B), integrando APIs externas de CNPJ e CEP com persistência em banco no-code (Airtable) e controle de acesso por perfis (RBAC).

---

## Descrição da Solução

Empresas que vendem para outras empresas (B2B) frequentemente precisam cadastrar clientes manualmente, consultando CNPJ em um sistema, CEP em outro e digitando tudo em planilhas ou CRMs. Esse processo é lento, sujeito a erros e não escala.

O **NexusB2B** resolve esse problema oferecendo uma central única onde o usuário autenticado informa apenas **CNPJ** e **CEP**. O sistema busca os dados automaticamente nas APIs públicas, enriquece o registro e salva tudo no Airtable. Administradores podem gerenciar usuários e excluir clientes; usuários comuns apenas cadastram e consultam.

---

## APIs Utilizadas

| API | Finalidade | Justificativa |
|-----|-----------|---------------|
| **Airtable** | Autenticação, persistência de clientes e usuários | Banco no-code com API REST simples, ideal para projetos acadêmicos sem infraestrutura de servidor |
| **ViaCEP** | Consulta de endereço por CEP | Gratuita, amplamente usada, sem necessidade de token |
| **BrasilAPI** | Consulta de dados de CNPJ (primária) | Gratuita, retorna razão social e nome fantasia sem autenticação |
| **CNPJ.ws / ReceitaWS** | Fallback de CNPJ | Usadas automaticamente se a BrasilAPI falhar (ex.: CORS ou indisponibilidade) |

---

## Fluxo de Integração

```mermaid
sequenceDiagram
    participant U as Usuario
    participant F as Frontend
    participant AT as Airtable
    participant VC as ViaCEP
    participant BR as BrasilAPI

    U->>F: Login email/senha
    F->>AT: GET usuarios filterByFormula
    AT-->>F: usuario ativo + role
    F->>F: sessionStorage

    U->>F: CNPJ + CEP
    F->>VC: GET /ws/cep/json
    F->>BR: GET /api/cnpj/v1/cnpj
    VC-->>F: endereco
    BR-->>F: dados empresa
    F->>AT: POST clientes status enriquecido
    AT-->>F: registro criado
    F->>AT: GET clientes
    AT-->>F: lista atualizada
```

### Passo a passo

1. **Login** — validação de credenciais na tabela `usuarios` (status `ativo`)
2. **Input** — usuário informa CNPJ e CEP
3. **Enriquecimento** — busca paralela no ViaCEP e BrasilAPI
4. **Persistência** — POST na tabela `clientes` com status `enriquecido`
5. **Listagem** — GET na tabela `clientes` exibe os registros
6. **RBAC** — admins acessam *Gerenciar Usuários* pelo menu lateral e podem excluir clientes

---

## Estratégia de Autenticação e Segurança

### Autenticação

- Login real via `GET` na tabela `usuarios` do Airtable com `filterByFormula` (email + hash da senha + status `ativo`)
- Senhas armazenadas como hash **SHA-256** (Web Crypto API), nunca em texto plano
- Sessão mantida em `sessionStorage` com: `email`, `nome`, `role`, `recordId`
- PAT (Personal Access Token) armazenado em `config.js`, ignorado pelo Git

### RBAC (Controle de Acesso)

| Perfil | Permissões |
|--------|-----------|
| `user` | Cadastrar e listar clientes |
| `admin` | Tudo do `user` + excluir clientes + CRUD de usuários |

> **Limitação acadêmica:** o RBAC é implementado no front-end. Em produção, a validação deveria ocorrer em um backend com middleware de autorização.

### Escopos do PAT

- `data.records:read`
- `data.records:write`
- `data.records:delete`

---

## Armazenamento e Manipulação dos Dados

### Tabela `usuarios`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| `email` | Texto | E-mail de login |
| `senha` | Texto | Hash SHA-256 em hexadecimal (64 caracteres) |
| `nome` | Texto | Nome exibido no sistema |
| `status` | Single select | `ativo` ou `inativo` |
| `role` | Single select | `admin` ou `user` |

### Tabela `clientes`

| Coluna | Origem |
|--------|--------|
| `cnpj` | Input do usuário (formatado) |
| `razao_social` | BrasilAPI |
| `nome_fantasia` | BrasilAPI |
| `cep` | Input do usuário (formatado) |
| `logradouro` | ViaCEP |
| `bairro` | ViaCEP |
| `cidade` | ViaCEP (`localidade`) |
| `uf` | ViaCEP |
| `status` | Fixo: `enriquecido` |
| `criado_em` | Campo auxiliar no Airtable (data de criação; preenchido manualmente ou via automação) |

---

## Automações

### Front-end

- **Auto-busca de CEP:** ao sair do campo CEP, consulta o ViaCEP e exibe preview do endereço
- **Auto-refresh:** após cadastro de cliente, a tabela é recarregada automaticamente
- **Validação em tempo real:** botão "Buscar e Cadastrar" só habilita com CNPJ e CEP válidos

### Airtable + Make.com

A automação de notificação foi implementada no **[Make.com](https://www.make.com/)** (cenário *Integration Airtable, Gmail*):

1. **Trigger:** Airtable — *Watch Records* na tabela `clientes` (verificação a cada 15 minutos)
2. **Action:** Gmail — *Send an email* ao detectar novo registro
3. **Resultado:** e-mail automático enviado quando um cliente é cadastrado com status `enriquecido`

![Automação Make.com](docs/screenshots/automacao-make.png)

### Configuração do PAT (Airtable)

O Personal Access Token precisa dos escopos `data.records:read`, `data.records:write`, `data.records:delete` e acesso à base **NexusB2B**:

![Configuração do token Airtable](docs/screenshots/airtable-token.png)

---

## LGPD, Ética e Governança

- **Dados consultados:** CNPJ e CEP são informações públicas/disponíveis em bases governamentais
- **Minimização:** apenas campos necessários são armazenados
- **Hashing de senhas:** SHA-256 via Web Crypto API — hashing unidirecional, sem salt (limitação do escopo acadêmico; em produção, usar bcrypt/argon2 com salt e backend)
- **PAT no front-end:** expõe o token a quem inspeciona o código — aceitável para demonstração, não para produção
- **RBAC client-side:** pode ser contornado via DevTools — documentado como limitação conhecida
- **Exclusão:** admins podem remover registros; recomenda-se política de retenção documentada

---

## Como Executar

### Pré-requisitos

- Navegador moderno (Chrome, Firefox ou Edge)
- [VS Code](https://code.visualstudio.com/) com a extensão [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer)

### 1. Baixar o projeto

**Opção A — Git (recomendado):**

```bash
git clone https://github.com/Leo-Ferrianci/NexusB2B.git
cd NexusB2B
```

**Opção B — Download manual:**

1. Acesse [github.com/Leo-Ferrianci/NexusB2B](https://github.com/Leo-Ferrianci/NexusB2B)
2. Clique em **Code** → **Download ZIP**
3. Extraia a pasta e abra no VS Code

### 2. Configuração (`config.js`)

> O arquivo `config.js` **já estará incluído na entrega do projeto** com as credenciais do Airtable preenchidas, pronto para uso.

Se estiver clonando pelo GitHub, copie o template e preencha suas chaves:

```bash
# Windows (PowerShell ou CMD)
copy config.example.js config.js

# Linux / macOS
cp config.example.js config.js
```

Edite o `config.js`:

```js
export const CONFIG = {
  AIRTABLE_PAT: "seu_token_aqui",
  AIRTABLE_BASE_ID: "seu_base_id_aqui",
};
```

### 3. Rodar a aplicação

1. Abra a pasta do projeto no VS Code
2. Clique com o botão direito em `index.html`
3. Selecione **Open with Live Server**
4. O navegador abrirá em `http://127.0.0.1:5500` (ou porta similar)

> **Importante:** não abra o `index.html` direto pelo explorador de arquivos (`file://`). O projeto usa módulos JavaScript e precisa de um servidor local.

### 4. Fazer login

Use as credenciais de um usuário com `status` = `ativo` na tabela `usuarios` do Airtable.

| Campo | Exemplo |
|-------|---------|
| E-mail | `usuario@email.com` |
| Senha | *(vai estar na entrega do projeto)* |

---

## Prints da Aplicação

### Login

![Tela de login](docs/screenshots/login.png)

### Dashboard — Cadastro de Clientes

![Dashboard com tabela de clientes e menu lateral RBAC](docs/screenshots/dashboard.png)

### Painel Administrativo — Gerenciar Usuários

![Painel admin com CRUD de usuários](docs/screenshots/admin-panel.png)

### Base de Dados no Airtable

![Tabela clientes no Airtable](docs/screenshots/airtable-base.png)

---

## Principais Desafios Encontrados

1. **Orquestração Assíncrona (Paralelismo):** sincronizar os tempos de resposta de duas APIs externas diferentes (ViaCEP e BrasilAPI) para garantir que o sistema monte um pacote de dados unificado antes de enviá-lo ao banco de dados.

2. **Segurança e Criptografia no Front-end:** implementar o controle de acesso (RBAC) e o hashing de senhas (SHA-256) rodando 100% no navegador do usuário, contornando a ausência de um back-end dedicado sem comprometer a regra de negócio.

3. **Resiliência e Tratamento de Exceções:** lidar com possíveis instabilidades (como limites de requisições — erro 429 — ou indisponibilidade temporária das APIs públicas), criando alertas visuais amigáveis (timeouts) para que a interface não congele caso uma das fontes falhe.

4. **Isolamento de Credenciais:** proteger a chave de acesso (Personal Access Token) do Airtable utilizando o padrão de arquitetura de variáveis de ambiente separadas (via arquivo `config.js` ignorado no repositório).

---

## Estrutura do Projeto

```
NexusB2B/
├── .gitignore
├── config.js              (local, ignorado pelo Git)
├── config.example.js
├── index.html
├── style.css
├── app.js
├── README.md
└── docs/
    └── screenshots/
```

---

## Stack Tecnológica

- HTML5, CSS3, JavaScript (ES Modules, sem frameworks)
- Airtable API v0
- ViaCEP API
- BrasilAPI (CNPJ v1)
