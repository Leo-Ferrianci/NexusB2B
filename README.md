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
| **BrasilAPI** | Consulta de dados de CNPJ | Gratuita, retorna razão social e nome fantasia sem autenticação |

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

- Navegador moderno (Chrome, Firefox, Edge)
- [VS Code](https://code.visualstudio.com/) com extensão **Live Server**
- Conta no [Airtable](https://airtable.com) com base configurada
- Personal Access Token com os escopos listados acima

### Passos

1. Clone ou baixe o repositório
2. Copie `config.example.js` para `config.js`
3. Preencha `AIRTABLE_PAT` e `AIRTABLE_BASE_ID` no `config.js`
4. Abra `index.html` com **Live Server** (não abra direto pelo arquivo)
5. Faça login com um usuário `ativo` no Airtable

### Usuário admin de teste

Certifique-se de que seu usuário no Airtable tenha `role` = `admin` para ver o item **Gerenciar Usuários** no menu lateral.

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

1. **Limite de API do Airtable (429):** plano gratuito possui cota mensal de requisições — mensagens de erro específicas foram adicionadas
2. **CORS:** ViaCEP, BrasilAPI e Airtable permitem requisições diretas do browser
3. **BrasilAPI instável:** implementado timeout de 10 segundos com mensagem amigável
4. **RBAC no front-end:** controle de acesso visual sem backend — documentado como limitação
5. **Confusão Base ID:** caractere final (`l` vs `I`) — sempre copiar da URL do Airtable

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
