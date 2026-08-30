import { CONFIG } from "./config.js";

const SESSION_KEY = "nexusb2b_session";
const API_TIMEOUT_MS = 10000;
const CLIENTES_COLSPAN = 8;
const USUARIOS_COLSPAN = 5;

const TRASH_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;

const loginSection = document.getElementById("login-section");
const dashboardSection = document.getElementById("dashboard-section");
const adminSection = document.getElementById("admin-section");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const loginSubmit = document.getElementById("login-submit");
const logoutBtn = document.getElementById("logout-btn");
const adminLogoutBtn = document.getElementById("admin-logout-btn");
const sidebarUserName = document.getElementById("sidebar-user-name");
const adminSidebarUserName = document.getElementById("admin-sidebar-user-name");
const adminNavBtn = document.getElementById("admin-nav-btn");
const adminNavClientesBtn = document.getElementById("admin-nav-clientes-btn");

const cadastroForm = document.getElementById("cadastro-form");
const inputCnpj = document.getElementById("input-cnpj");
const inputCep = document.getElementById("input-cep");
const cepPreview = document.getElementById("cep-preview");
const cadastroMessage = document.getElementById("cadastro-message");
const cadastroSubmit = document.getElementById("cadastro-submit");
const refreshBtn = document.getElementById("refresh-btn");
const clientesTbody = document.getElementById("clientes-tbody");

const adminUserForm = document.getElementById("admin-user-form");
const adminMessage = document.getElementById("admin-message");
const adminSubmitBtn = document.getElementById("admin-submit-btn");
const adminRefreshBtn = document.getElementById("admin-refresh-btn");
const adminUsersTbody = document.getElementById("admin-users-tbody");

// ===== Airtable =====

function getAirtableUrl(table, recordId = "") {
  const base = `https://api.airtable.com/v0/${CONFIG.AIRTABLE_BASE_ID}/${table}`;
  return recordId ? `${base}/${recordId}` : base;
}

function getAirtableHeaders() {
  return {
    Authorization: `Bearer ${CONFIG.AIRTABLE_PAT}`,
    "Content-Type": "application/json",
  };
}

function escapeFormulaValue(value) {
  return value.replace(/'/g, "\\'");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getAirtableErrorMessage(status, body = {}) {
  const apiMessage = body?.error?.message || body?.errors?.[0]?.message;

  if (status === 401) {
    return "Token inválido. Gere um novo PAT no Airtable e atualize o config.js.";
  }
  if (status === 403) {
    return "Sem permissão. Verifique se o PAT tem acesso à base NexusB2B.";
  }
  if (status === 404) {
    return "Base ou tabela não encontrada. Confira o AIRTABLE_BASE_ID e os nomes das tabelas.";
  }
  if (status === 429) {
    return "Limite de requisições do Airtable atingido. Aguarde o reset mensal ou faça upgrade do plano.";
  }

  return apiMessage || `Erro na API Airtable (${status}).`;
}

async function parseAirtableError(response) {
  let body = {};
  try {
    body = await response.json();
  } catch {
    /* resposta sem JSON */
  }
  throw new Error(getAirtableErrorMessage(response.status, body));
}

async function airtableGet(table, filterFormula = "", sortField = "") {
  const params = new URLSearchParams();
  if (filterFormula) params.set("filterByFormula", filterFormula);
  if (sortField) {
    params.set("sort[0][field]", sortField);
    params.set("sort[0][direction]", "desc");
  }

  const url = `${getAirtableUrl(table)}?${params.toString()}`;
  const response = await fetch(url, { headers: getAirtableHeaders() });

  if (!response.ok) await parseAirtableError(response);
  return response.json();
}

async function airtablePost(table, fields) {
  const response = await fetch(getAirtableUrl(table), {
    method: "POST",
    headers: getAirtableHeaders(),
    body: JSON.stringify({ fields }),
  });

  if (!response.ok) await parseAirtableError(response);
  return response.json();
}

async function airtableDelete(table, recordId) {
  const response = await fetch(getAirtableUrl(table, recordId), {
    method: "DELETE",
    headers: getAirtableHeaders(),
  });

  if (!response.ok) await parseAirtableError(response);
  return response.json();
}

// ===== Segurança =====

async function hashPassword(password) {
  const data = new TextEncoder().encode(password);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ===== Sessão =====

function getSession() {
  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }
}

function setSession(user) {
  sessionStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      email: user.email,
      nome: user.nome,
      role: user.role,
      recordId: user.recordId,
    })
  );
}

function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

function isAdmin() {
  return getSession()?.role === "admin";
}

// ===== UI helpers =====

function applyRoleUI() {
  adminNavBtn.classList.toggle("hidden", !isAdmin());
}

function updateSidebarNames(user) {
  const displayName = user.nome || user.email;
  sidebarUserName.textContent = displayName;
  adminSidebarUserName.textContent = displayName;
}

function showLogin() {
  loginSection.classList.remove("hidden");
  dashboardSection.classList.add("hidden");
  adminSection.classList.add("hidden");
  loginForm.reset();
  hideLoginError();
  setDashboardEnabled(false);
  applyRoleUI();
}

function showDashboard(user) {
  loginSection.classList.add("hidden");
  dashboardSection.classList.remove("hidden");
  adminSection.classList.add("hidden");
  updateSidebarNames(user);
  setDashboardEnabled(true);
  applyRoleUI();
  loadClientes();
}

function showAdminPanel() {
  if (!isAdmin()) return;

  loginSection.classList.add("hidden");
  dashboardSection.classList.add("hidden");
  adminSection.classList.remove("hidden");
  updateSidebarNames(getSession());
  hideAdminMessage();
  loadUsuarios();
}

function showDashboardFromAdmin() {
  const session = getSession();
  if (!session) {
    showLogin();
    return;
  }
  showDashboard(session);
}

function setDashboardEnabled(enabled) {
  inputCnpj.disabled = !enabled;
  inputCep.disabled = !enabled;
  refreshBtn.disabled = !enabled;

  if (enabled) {
    updateSubmitState();
  } else {
    cadastroSubmit.disabled = true;
  }
}

function showLoginError(message) {
  loginError.textContent = message;
  loginError.classList.remove("hidden");
}

function hideLoginError() {
  loginError.textContent = "";
  loginError.classList.add("hidden");
}

function showCadastroMessage(message, type = "error") {
  cadastroMessage.textContent = message;
  cadastroMessage.classList.remove("hidden", "form-message--error", "form-message--success");
  cadastroMessage.classList.add(type === "success" ? "form-message--success" : "form-message--error");
}

function hideCadastroMessage() {
  cadastroMessage.textContent = "";
  cadastroMessage.classList.add("hidden");
}

function showAdminMessage(message, type = "error") {
  adminMessage.textContent = message;
  adminMessage.classList.remove("hidden", "form-message--error", "form-message--success");
  adminMessage.classList.add(type === "success" ? "form-message--success" : "form-message--error");
}

function hideAdminMessage() {
  adminMessage.textContent = "";
  adminMessage.classList.add("hidden");
}

function setButtonLoading(button, isLoading) {
  const shouldDisable =
    isLoading || (button === cadastroSubmit && !isFormValid());
  button.disabled = shouldDisable;
  button.classList.toggle("btn--loading", isLoading);
  button.style.position = isLoading ? "relative" : "";
}

function validateConfig() {
  if (!CONFIG.AIRTABLE_PAT || !CONFIG.AIRTABLE_BASE_ID) {
    showLoginError("Configure AIRTABLE_PAT e AIRTABLE_BASE_ID no arquivo config.js.");
    return false;
  }
  return true;
}

function renderDeleteButton(recordId, label) {
  return `
    <button
      type="button"
      class="btn btn--danger btn--icon btn-delete"
      data-id="${escapeHtml(recordId)}"
      aria-label="${escapeHtml(label)}"
    >${TRASH_ICON}</button>`;
}

// ===== Formatação CNPJ / CEP =====

function sanitizeCNPJ(value) {
  return value.replace(/\D/g, "");
}

function sanitizeCEP(value) {
  return value.replace(/\D/g, "");
}

function formatCNPJ(value) {
  const digits = sanitizeCNPJ(value).slice(0, 14);
  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

function formatCEP(value) {
  const digits = sanitizeCEP(value).slice(0, 8);
  return digits.replace(/^(\d{5})(\d)/, "$1-$2");
}

function isValidCNPJ(value) {
  return sanitizeCNPJ(value).length === 14;
}

function isValidCEP(value) {
  return sanitizeCEP(value).length === 8;
}

function isFormValid() {
  return isValidCNPJ(inputCnpj.value) && isValidCEP(inputCep.value);
}

function updateSubmitState() {
  cadastroSubmit.disabled =
    !isFormValid() || cadastroSubmit.classList.contains("btn--loading");
}

// ===== APIs externas =====

async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Erro na requisição (${response.status})`);
    }
    return response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchViaCEP(cep) {
  const data = await fetchWithTimeout(`https://viacep.com.br/ws/${cep}/json/`);
  if (data.erro) throw new Error("CEP não encontrado.");
  return {
    logradouro: data.logradouro || "",
    bairro: data.bairro || "",
    cidade: data.localidade || "",
    uf: data.uf || "",
  };
}

async function fetchCNPJBrasilAPI(cnpj) {
  const data = await fetchWithTimeout(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
  return {
    razao_social: data.razao_social || "",
    nome_fantasia: data.nome_fantasia || data.razao_social || "",
  };
}

async function fetchCNPJCnpjWs(cnpj) {
  const data = await fetchWithTimeout(`https://publica.cnpj.ws/cnpj/${cnpj}`);
  return {
    razao_social: data.razao_social || "",
    nome_fantasia: data.estabelecimento?.nome_fantasia || data.razao_social || "",
  };
}

async function fetchCNPJReceitaWS(cnpj) {
  const target = encodeURIComponent(`https://www.receitaws.com.br/v1/cnpj/${cnpj}`);
  const data = await fetchWithTimeout(`https://api.allorigins.win/raw?url=${target}`);
  if (data.status === "ERROR") {
    throw new Error(data.message || "CNPJ não encontrado.");
  }
  return {
    razao_social: data.nome || "",
    nome_fantasia: data.fantasia || data.nome || "",
  };
}

async function fetchCNPJ(cnpj) {
  const providers = [fetchCNPJBrasilAPI, fetchCNPJCnpjWs, fetchCNPJReceitaWS];

  for (const provider of providers) {
    try {
      return await provider(cnpj);
    } catch {
      /* tenta próxima API */
    }
  }

  throw new Error("Não foi possível consultar o CNPJ. Tente novamente em alguns instantes.");
}

function renderCepPreview(endereco) {
  cepPreview.textContent = `${endereco.logradouro}, ${endereco.bairro} — ${endereco.cidade}/${endereco.uf}`;
  cepPreview.classList.remove("hidden");
}

function hideCepPreview() {
  cepPreview.textContent = "";
  cepPreview.classList.add("hidden");
}

// ===== Clientes =====

function renderClientesTable(records) {
  if (records.length === 0) {
    clientesTbody.innerHTML = `<tr><td colspan="${CLIENTES_COLSPAN}" class="table-empty">Nenhum cliente cadastrado ainda.</td></tr>`;
    return;
  }

  const admin = isAdmin();

  clientesTbody.innerHTML = records
    .map(({ id, fields }) => {
      const status = fields.status || "—";
      const actionsCell = admin
        ? `<td class="table-actions">${renderDeleteButton(id, "Excluir cliente")}</td>`
        : "<td>—</td>";

      return `
        <tr>
          <td>${escapeHtml(fields.cnpj) || "—"}</td>
          <td>${escapeHtml(fields.razao_social) || "—"}</td>
          <td>${escapeHtml(fields.nome_fantasia) || "—"}</td>
          <td>${escapeHtml(fields.cep) || "—"}</td>
          <td>${escapeHtml(fields.cidade) || "—"}</td>
          <td>${escapeHtml(fields.uf) || "—"}</td>
          <td><span class="status-badge status-badge--${escapeHtml(status)}">${escapeHtml(status)}</span></td>
          ${actionsCell}
        </tr>`;
    })
    .join("");
}

async function loadClientes() {
  try {
    const data = await airtableGet("clientes", "", "cnpj");
    renderClientesTable(data.records);
  } catch {
    clientesTbody.innerHTML = `<tr><td colspan="${CLIENTES_COLSPAN}" class="table-empty">Erro ao carregar clientes.</td></tr>`;
  }
}

async function handleDeleteCliente(recordId) {
  if (!isAdmin()) return;
  if (!confirm("Tem certeza que deseja excluir este cliente?")) return;

  try {
    await airtableDelete("clientes", recordId);
    await loadClientes();
  } catch (error) {
    showCadastroMessage(error.message || "Erro ao excluir cliente.");
  }
}

function handleClientesTableClick(event) {
  const button = event.target.closest(".btn-delete");
  if (!button || !clientesTbody.contains(button)) return;
  handleDeleteCliente(button.dataset.id);
}

// ===== Usuários (Admin) =====

function renderUsuariosTable(records) {
  if (records.length === 0) {
    adminUsersTbody.innerHTML = `<tr><td colspan="${USUARIOS_COLSPAN}" class="table-empty">Nenhum usuário cadastrado.</td></tr>`;
    return;
  }

  const session = getSession();

  adminUsersTbody.innerHTML = records
    .map(({ id, fields }) => {
      const status = fields.status || "—";
      const role = fields.role || "—";
      const isSelf = id === session?.recordId;
      const actionsCell = isSelf
        ? '<td class="table-actions"><span class="text-muted">Você</span></td>'
        : `<td class="table-actions">${renderDeleteButton(id, "Excluir usuário")}</td>`;

      return `
        <tr>
          <td>${escapeHtml(fields.email) || "—"}</td>
          <td>${escapeHtml(fields.nome) || "—"}</td>
          <td><span class="status-badge status-badge--${escapeHtml(status)}">${escapeHtml(status)}</span></td>
          <td><span class="role-badge role-badge--${escapeHtml(role)}">${escapeHtml(role)}</span></td>
          ${actionsCell}
        </tr>`;
    })
    .join("");
}

async function loadUsuarios() {
  if (!isAdmin()) return;

  try {
    const data = await airtableGet("usuarios");
    renderUsuariosTable(data.records);
  } catch {
    adminUsersTbody.innerHTML = `<tr><td colspan="${USUARIOS_COLSPAN}" class="table-empty">Erro ao carregar usuários.</td></tr>`;
  }
}

async function handleCreateUsuario(event) {
  event.preventDefault();
  hideAdminMessage();

  if (!isAdmin()) return;

  const email = adminUserForm.email.value.trim();
  const senha = adminUserForm.senha.value;
  const nome = adminUserForm.nome.value.trim();
  const status = adminUserForm.status.value;
  const role = adminUserForm.role.value;

  if (!email || !senha || !nome) {
    showAdminMessage("Preencha todos os campos obrigatórios.");
    return;
  }

  setButtonLoading(adminSubmitBtn, true);

  try {
    const senhaHash = await hashPassword(senha);
    await airtablePost("usuarios", { email, senha: senhaHash, nome, status, role });
    showAdminMessage("Usuário cadastrado com sucesso!", "success");
    adminUserForm.reset();
    await loadUsuarios();
  } catch (error) {
    showAdminMessage(error.message || "Erro ao cadastrar usuário.");
  } finally {
    setButtonLoading(adminSubmitBtn, false);
  }
}

async function handleDeleteUsuario(recordId) {
  if (!isAdmin()) return;

  const session = getSession();
  if (recordId === session?.recordId) {
    alert("Você não pode excluir seu próprio usuário.");
    return;
  }

  if (!confirm("Tem certeza que deseja excluir este usuário?")) return;

  try {
    await airtableDelete("usuarios", recordId);
    await loadUsuarios();
  } catch (error) {
    showAdminMessage(error.message || "Erro ao excluir usuário.");
  }
}

function handleUsuariosTableClick(event) {
  const button = event.target.closest(".btn-delete");
  if (!button || !adminUsersTbody.contains(button)) return;
  handleDeleteUsuario(button.dataset.id);
}

// ===== Handlers =====

async function handleLogin(event) {
  event.preventDefault();
  hideLoginError();

  if (!validateConfig()) return;

  const email = loginForm.email.value.trim();
  const senha = loginForm.senha.value;

  if (!email || !senha) {
    showLoginError("Preencha e-mail e senha.");
    return;
  }

  setButtonLoading(loginSubmit, true);

  try {
    const senhaHash = await hashPassword(senha);
    const formula = `AND({email}='${escapeFormulaValue(email)}', {senha}='${escapeFormulaValue(senhaHash)}', {status}='ativo')`;
    const data = await airtableGet("usuarios", formula);

    if (data.records.length === 0) {
      showLoginError("Credenciais inválidas ou usuário inativo.");
      return;
    }

    const record = data.records[0];
    const { email: userEmail, nome, role } = record.fields;
    const user = {
      email: userEmail,
      nome,
      role: role || "user",
      recordId: record.id,
    };

    setSession(user);
    showDashboard(user);
  } catch (error) {
    showLoginError(error.message || "Não foi possível conectar ao Airtable.");
  } finally {
    setButtonLoading(loginSubmit, false);
  }
}

function handleLogout() {
  clearSession();
  cadastroForm.reset();
  adminUserForm.reset();
  hideCadastroMessage();
  hideAdminMessage();
  hideCepPreview();
  showLogin();
}

function handleCnpjInput() {
  inputCnpj.value = formatCNPJ(inputCnpj.value);
  updateSubmitState();
}

function handleCepInput() {
  inputCep.value = formatCEP(inputCep.value);
  hideCepPreview();
  updateSubmitState();
}

async function handleCepBlur() {
  if (!isValidCEP(inputCep.value)) return;

  try {
    const endereco = await fetchViaCEP(sanitizeCEP(inputCep.value));
    renderCepPreview(endereco);
  } catch {
    hideCepPreview();
  }
}

async function handleCadastro(event) {
  event.preventDefault();
  hideCadastroMessage();

  const cnpj = sanitizeCNPJ(inputCnpj.value);
  const cep = sanitizeCEP(inputCep.value);

  if (!isValidCNPJ(cnpj) || !isValidCEP(cep)) {
    showCadastroMessage("Informe um CNPJ e um CEP válidos.");
    return;
  }

  setButtonLoading(cadastroSubmit, true);

  try {
    const [endereco, empresa] = await Promise.all([
      fetchViaCEP(cep),
      fetchCNPJ(cnpj),
    ]);

    await airtablePost("clientes", {
      cnpj: formatCNPJ(cnpj),
      razao_social: empresa.razao_social,
      nome_fantasia: empresa.nome_fantasia,
      cep: formatCEP(cep),
      logradouro: endereco.logradouro,
      bairro: endereco.bairro,
      cidade: endereco.cidade,
      uf: endereco.uf,
      status: "enriquecido",
    });

    showCadastroMessage("Cliente cadastrado com sucesso!", "success");
    cadastroForm.reset();
    hideCepPreview();
    updateSubmitState();
    await loadClientes();
  } catch (error) {
    const msg =
      error.name === "AbortError"
        ? "A consulta demorou demais. Tente novamente."
        : error.message || "Erro ao buscar dados ou salvar o cliente.";
    showCadastroMessage(msg);
  } finally {
    setButtonLoading(cadastroSubmit, false);
    updateSubmitState();
  }
}

// ===== Init =====

function init() {
  const session = getSession();
  if (session) {
    showDashboard(session);
  } else {
    showLogin();
  }

  loginForm.addEventListener("submit", handleLogin);
  logoutBtn.addEventListener("click", handleLogout);
  adminLogoutBtn.addEventListener("click", handleLogout);
  cadastroForm.addEventListener("submit", handleCadastro);
  adminUserForm.addEventListener("submit", handleCreateUsuario);
  refreshBtn.addEventListener("click", loadClientes);
  adminRefreshBtn.addEventListener("click", loadUsuarios);
  adminNavBtn.addEventListener("click", showAdminPanel);
  adminNavClientesBtn.addEventListener("click", showDashboardFromAdmin);
  clientesTbody.addEventListener("click", handleClientesTableClick);
  adminUsersTbody.addEventListener("click", handleUsuariosTableClick);

  inputCnpj.addEventListener("input", handleCnpjInput);
  inputCep.addEventListener("input", handleCepInput);
  inputCep.addEventListener("blur", handleCepBlur);
}

init();
