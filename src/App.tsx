import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity, ArrowDownToLine, ArrowUpFromLine, BadgeEuro, Bolt, BriefcaseBusiness,
  Calculator, Check, ChevronDown, CircleHelp, ClipboardList, FileText, Gauge,
  LayoutDashboard, LogOut, Menu, Moon, Pencil, Plus, Search, Settings, Sun, Trash2, Users, X,
} from "lucide-react";
import { calculateElectrical } from "./electrical";

type User = { id: number; name: string; email: string };
type Company = { id: number; name: string };
type Client = { id: number; name: string; tax_number: string; email: string; phone: string; address: string };
type Project = { id: number; name: string; client_id: number | null; client_name?: string; status: string; start_date: string; budget_cents: number; notes: string };
type QuoteLine = { description: string; quantity: number; unitPrice: number };
type Quote = { id: number; title: string; client_id: number | null; client_name?: string; status: string; vat_rate: number; lines: QuoteLine[]; subtotal_cents: number; vat_cents: number; total_cents: number; created_at: string };
type Material = { id: number; name: string; category: string; brand: string; reference: string; unit: string; unit_price_cents: number };
type Dashboard = { clients: number; activeProjects: number; openQuotes: number; acceptedQuoteTotalCents: number };
type SessionInfo = { user: User; company: Company };
type Page = "dashboard" | "clients" | "projects" | "quotes" | "materials" | "calculators" | "settings";

const currency = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });
const euro = (cents: number) => currency.format(cents / 100);

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error ?? `Pedido falhou (${response.status}).`);
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

const pageItems: { key: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { key: "dashboard", label: "Visão geral", icon: LayoutDashboard },
  { key: "clients", label: "Clientes", icon: Users },
  { key: "projects", label: "Obras", icon: BriefcaseBusiness },
  { key: "quotes", label: "Orçamentos", icon: FileText },
  { key: "materials", label: "Materiais", icon: ClipboardList },
  { key: "calculators", label: "Calculadoras", icon: Calculator },
];

export default function App() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [checking, setChecking] = useState(true);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    request<{ id: number; name: string; email: string; company_id: number; company_name: string }>("/auth/me")
      .then((me) => setSession({ user: { id: me.id, name: me.name, email: me.email }, company: { id: me.company_id, name: me.company_name } }))
      .catch(() => setSession(null))
      .finally(() => setChecking(false));
  }, []);

  if (checking) return <div className="app-loading"><Bolt size={24} /> A preparar o espaço de trabalho…</div>;
  if (!session) return <AuthScreen onAuthenticated={setSession} error={authError} setError={setAuthError} />;
  return <Workspace session={session} onLogout={() => { setSession(null); setAuthError(""); }} />;
}

function AuthScreen({ onAuthenticated, error, setError }: {
  onAuthenticated: (session: SessionInfo) => void; error: string; setError: (message: string) => void;
}) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      onAuthenticated(await request<SessionInfo>(register ? "/auth/register" : "/auth/login", {
        method: "POST", body: JSON.stringify(data),
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível iniciar sessão.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-page">
    <div className="auth-art">
      <div className="brand brand-light"><span className="brand-mark"><Bolt size={20} fill="currentColor" /></span><span>GS <b>ELECTRIC</b><small>PRO</small></span></div>
      <div className="auth-pitch"><div className="eyebrow">GESTÃO TÉCNICA, SEM COMPLICAÇÕES</div><h1>O seu trabalho<br /><span>em boa corrente.</span></h1><p>Clientes, obras e orçamentos num só espaço de trabalho — pensado para profissionais elétricos.</p></div>
      <div className="auth-art-footer"><span><span className="online-dot" /> Espaço de trabalho privado</span><span>Portugal · EUR</span></div>
    </div>
    <section className="auth-form-side">
      <form className="auth-form" onSubmit={submit}>
        <div className="eyebrow">{register ? "COMECE A ORGANIZAR" : "BEM-VINDO DE VOLTA"}</div>
        <h2>{register ? "Criar espaço de trabalho" : "Iniciar sessão"}</h2>
        <p className="muted">{register ? "Registe a empresa e crie a conta de administrador." : "Aceda ao espaço da sua empresa."}</p>
        {register && <Field label="Nome da empresa" name="companyName" placeholder="Ex.: Instalações Elétricas, Lda." required />}
        {register && <Field label="O seu nome" name="name" placeholder="Nome completo" required />}
        <Field label="Email" name="email" type="email" placeholder="nome@empresa.pt" required />
        <Field label="Palavra-passe" name="password" type="password" placeholder={register ? "Mínimo de 12 caracteres" : "A sua palavra-passe"} minLength={register ? 12 : undefined} required />
        {error && <div className="alert">{error}</div>}
        <button className="button button-primary button-wide" disabled={busy}>{busy ? "A validar…" : register ? "Criar conta" : "Entrar"} <span>→</span></button>
        <div className="auth-switch">{register ? "Já tem conta?" : "Ainda não tem conta?"} <button type="button" className="link-button" onClick={() => { setRegister(!register); setError(""); }}>{register ? "Iniciar sessão" : "Criar espaço"}</button></div>
        <p className="auth-legal">Os dados são isolados por empresa. Nunca utilize este serviço como substituto de validação técnica profissional.</p>
      </form>
    </section>
  </main>;
}

function Workspace({ session, onLogout }: { session: SessionInfo; onLogout: () => void }) {
  const [page, setPage] = useState<Page>("dashboard");
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [dashboard, setDashboard] = useState<Dashboard>({ clients: 0, activeProjects: 0, openQuotes: 0, acceptedQuoteTotalCents: 0 });
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [dark, setDark] = useState(() => localStorage.getItem("gspro-theme") !== "light");
  const [mobileNav, setMobileNav] = useState(false);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setError("");
    try {
      const [nextClients, nextProjects, nextQuotes, nextMaterials, nextDashboard] = await Promise.all([
        request<Client[]>("/clients"), request<Project[]>("/projects"), request<Quote[]>("/quotes"),
        request<Material[]>("/materials"), request<Dashboard>("/dashboard"),
      ]);
      setClients(nextClients); setProjects(nextProjects); setQuotes(nextQuotes); setMaterials(nextMaterials); setDashboard(nextDashboard);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível atualizar os dados.");
    } finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);

  function toggleTheme() {
    const value = !dark;
    setDark(value);
    localStorage.setItem("gspro-theme", value ? "dark" : "light");
  }
  async function logout() {
    try { await request<void>("/auth/logout", { method: "POST" }); onLogout(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível terminar sessão."); }
  }

  const pageTitle = pageItems.find((item) => item.key === page)?.label ?? "Configurações";
  const search = (value: string) => setQuery(value);
  return <div className={`workspace ${dark ? "theme-dark" : "theme-light"}`}>
    <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
      <div className="brand"><span className="brand-mark"><Bolt size={19} fill="currentColor" /></span><span>GS <b>ELECTRIC</b><small>PRO</small></span><button className="icon-button mobile-close" onClick={() => setMobileNav(false)} aria-label="Fechar menu"><X size={18} /></button></div>
      <div className="workspace-label">ESPAÇO DE TRABALHO</div>
      <div className="company-switch"><span className="company-avatar">{session.company.name.slice(0, 1).toUpperCase()}</span><span className="company-name">{session.company.name}<small>Plano de utilização</small></span><ChevronDown size={16} /></div>
      <div className="nav-heading">MENU PRINCIPAL</div>
      <nav className="nav-list" aria-label="Navegação principal">
        {pageItems.map(({ key, label, icon: Icon }) => <button key={key} className={`nav-item ${page === key ? "active" : ""}`} onClick={() => { setPage(key); setMobileNav(false); }}><Icon size={18} /><span>{label}</span>{key === "quotes" && dashboard.openQuotes > 0 && <span className="nav-count">{dashboard.openQuotes}</span>}</button>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="safety-note"><CircleHelp size={17} /><span>Os resultados técnicos requerem validação por profissional habilitado.</span></div>
        <button className={`nav-item ${page === "settings" ? "active" : ""}`} onClick={() => { setPage("settings"); setMobileNav(false); }}><Settings size={18} /><span>Empresa e definições</span></button>
        <button className="profile-button" onClick={logout}><span className="profile-avatar">{session.user.name.slice(0, 1).toUpperCase()}</span><span className="profile-name">{session.user.name}<small>{session.user.email}</small></span><LogOut size={17} /></button>
      </div>
    </aside>
    {mobileNav && <button className="nav-scrim" onClick={() => setMobileNav(false)} aria-label="Fechar navegação" />}
    <main className="main-area">
      <header className="topbar"><div className="topbar-leading"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="Abrir menu"><Menu size={20} /></button><div className="breadcrumbs">Espaço de trabalho <span>/</span> <b>{pageTitle}</b></div></div><div className="topbar-actions"><label className="global-search"><Search size={16} /><input placeholder="Pesquisar nesta página…" value={query} onChange={(event) => search(event.target.value)} /><kbd>⌘ K</kbd></label><button className="icon-button theme-toggle" onClick={toggleTheme} aria-label={dark ? "Ativar tema claro" : "Ativar tema escuro"}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button><span className="topbar-avatar">{session.user.name.slice(0, 1).toUpperCase()}</span></div></header>
      <section className="page-content">
        {error && <div className="alert page-alert">{error}<button onClick={() => setError("")} aria-label="Fechar"><X size={16} /></button></div>}
        {loading ? <div className="content-loading">A carregar os dados da empresa…</div> : <PageContent
          page={page} session={session} clients={clients} projects={projects} quotes={quotes} materials={materials} dashboard={dashboard} query={query}
          onRefresh={refresh} onError={setError}
        />}
      </section>
    </main>
  </div>;
}

function PageContent(props: {
  page: Page; session: SessionInfo; clients: Client[]; projects: Project[]; quotes: Quote[]; materials: Material[];
  dashboard: Dashboard; query: string; onRefresh: () => Promise<void>; onError: (message: string) => void;
}) {
  switch (props.page) {
    case "dashboard": return <DashboardPage {...props} />;
    case "clients": return <ClientsPage {...props} />;
    case "projects": return <ProjectsPage {...props} />;
    case "quotes": return <QuotesPage {...props} />;
    case "materials": return <MaterialsPage {...props} />;
    case "calculators": return <CalculatorsPage />;
    case "settings": return <SettingsPage session={props.session} />;
  }
}

function DashboardPage({ session, dashboard, projects, quotes, onRefresh }: {
  session: SessionInfo; dashboard: Dashboard; projects: Project[]; quotes: Quote[]; onRefresh: () => Promise<void>;
}) {
  const recentQuotes = quotes.slice(0, 5);
  return <>
    <div className="page-heading"><div><div className="eyebrow">{new Intl.DateTimeFormat("pt-PT", { dateStyle: "full" }).format(new Date())}</div><h1>Bom trabalho, {session.user.name.split(" ")[0]} <span className="wave">✦</span></h1><p>Aqui está o resumo da atividade da sua empresa.</p></div><button className="button button-secondary" onClick={() => window.print()}><ArrowDownToLine size={16} /> Imprimir resumo</button></div>
    <div className="metric-grid">
      <Metric icon={Users} label="Clientes registados" value={dashboard.clients} detail="Na sua carteira" tone="blue" />
      <Metric icon={BriefcaseBusiness} label="Obras em curso" value={dashboard.activeProjects} detail="Projetos ativos" tone="green" />
      <Metric icon={FileText} label="Orçamentos em aberto" value={dashboard.openQuotes} detail="A aguardar decisão" tone="amber" />
      <Metric icon={BadgeEuro} label="Orçamentos aceites" value={euro(dashboard.acceptedQuoteTotalCents)} detail="Valor bruto acumulado" tone="violet" />
    </div>
    <div className="dashboard-grid">
      <section className="panel recent-panel"><div className="panel-heading"><div><h2>Orçamentos recentes</h2><p>Acompanhe as propostas da empresa</p></div><span className="panel-icon"><Activity size={18} /></span></div>
        {recentQuotes.length ? <div className="data-table-wrap"><table><thead><tr><th>ORÇAMENTO</th><th>CLIENTE</th><th>ESTADO</th><th className="numeric">TOTAL</th></tr></thead><tbody>{recentQuotes.map((quote) => <tr key={quote.id}><td className="primary-cell">{quote.title}</td><td>{quote.client_name || "—"}</td><td><StatusPill value={quote.status} /></td><td className="numeric">{euro(quote.total_cents)}</td></tr>)}</tbody></table></div> : <EmptyState title="Ainda sem orçamentos" text="Crie a primeira proposta comercial na área de Orçamentos." />}
      </section>
      <section className="panel projects-panel"><div className="panel-heading"><div><h2>Estado das obras</h2><p>Atividade atual da equipa</p></div><span className="panel-icon"><Gauge size={18} /></span></div>
        {projects.length ? <div className="project-list">{projects.slice(0, 5).map((project) => <div className="project-row" key={project.id}><span className="project-dot" /><div className="project-row-main"><b>{project.name}</b><small>{project.client_name || "Cliente não associado"}</small></div><StatusPill value={project.status} /></div>)}</div> : <EmptyState title="Sem obras registadas" text="Adicione uma obra para acompanhar o trabalho em curso." />}
      </section>
    </div>
    <div className="safety-banner"><CircleHelp size={18} /><span><b>Nota técnica</b> — as ferramentas de cálculo são auxiliares. Confirme dados, normas e dimensionamentos com um técnico habilitado.</span></div>
    <button className="refresh-link" onClick={() => void onRefresh()}>Atualizar dados</button>
  </>;
}

function Metric({ icon: Icon, label, value, detail, tone }: { icon: typeof Users; label: string; value: string | number; detail: string; tone: string }) {
  return <div className="metric-card"><div className="metric-top"><span className={`metric-icon ${tone}`}><Icon size={18} /></span><span className="metric-period">ATUAL</span></div><div className="metric-value">{value}</div><div className="metric-label">{label}</div><div className="metric-detail">{detail}</div></div>;
}

function ClientsPage({ clients, query, onRefresh, onError }: { clients: Client[]; query: string; onRefresh: () => Promise<void>; onError: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const filtered = clients.filter((client) => `${client.name} ${client.tax_number} ${client.email}`.toLowerCase().includes(query.toLowerCase()));
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    try { await request("/clients", { method: "POST", body: JSON.stringify(data) }); setOpen(false); await onRefresh(); }
    catch (error) { onError(error instanceof Error ? error.message : "Não foi possível guardar o cliente."); }
  }
  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    try { await request(`/clients/${editing.id}`, { method: "PATCH", body: JSON.stringify(data) }); setEditing(null); await onRefresh(); }
    catch (error) { onError(error instanceof Error ? error.message : "Não foi possível atualizar o cliente."); }
  }
  async function remove(client: Client) {
    if (!window.confirm(`Eliminar o cliente «${client.name}»? As referências em obras e orçamentos serão removidas.`)) return;
    try { await request(`/clients/${client.id}`, { method: "DELETE" }); await onRefresh(); }
    catch (error) { onError(error instanceof Error ? error.message : "Não foi possível eliminar o cliente."); }
  }
  return <>
    <PageHeader eyebrow="RELAÇÃO COMERCIAL" title="Clientes" description="Centralize os dados e contactos dos clientes da empresa." action={<button className="button button-primary" onClick={() => setOpen(!open)}><Plus size={17} /> Novo cliente</button>} />
    {open && <FormPanel title="Adicionar cliente" onClose={() => setOpen(false)} onSubmit={create}><div className="form-grid"><Field label="Nome / empresa" name="name" required /><Field label="NIF" name="tax_number" /><Field label="Email" name="email" type="email" /><Field label="Telefone" name="phone" /><Field label="Morada" name="address" /></div></FormPanel>}
    {editing && <FormPanel title={`Editar ${editing.name}`} onClose={() => setEditing(null)} onSubmit={update}><div className="form-grid"><Field label="Nome / empresa" name="name" defaultValue={editing.name} required /><Field label="NIF" name="tax_number" defaultValue={editing.tax_number} /><Field label="Email" name="email" type="email" defaultValue={editing.email} /><Field label="Telefone" name="phone" defaultValue={editing.phone} /><Field label="Morada" name="address" defaultValue={editing.address} /></div></FormPanel>}
    <DataPanel title={`${filtered.length} ${filtered.length === 1 ? "cliente" : "clientes"}`}><table><thead><tr><th>NOME</th><th>NIF</th><th>CONTACTO</th><th>TELEFONE</th><th>MORADA</th><th>AÇÕES</th></tr></thead><tbody>{filtered.map((client) => <tr key={client.id}><td className="primary-cell">{client.name}</td><td>{client.tax_number || "—"}</td><td>{client.email || "—"}</td><td>{client.phone || "—"}</td><td>{client.address || "—"}</td><td><div className="row-actions"><button className="icon-button" onClick={() => { setOpen(false); setEditing(client); }} aria-label={`Editar ${client.name}`} title="Editar"><Pencil size={14} /></button><button className="icon-button danger-action" onClick={() => void remove(client)} aria-label={`Eliminar ${client.name}`} title="Eliminar"><Trash2 size={14} /></button></div></td></tr>)}</tbody></table>{!filtered.length && <EmptyState title={query ? "Sem resultados" : "Ainda não há clientes"} text={query ? "Experimente outros termos de pesquisa." : "Adicione os dados dos clientes para associar a obras e orçamentos."} />}</DataPanel>
  </>;
}

function ProjectsPage({ projects, clients, query, onRefresh, onError }: { projects: Project[]; clients: Client[]; query: string; onRefresh: () => Promise<void>; onError: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const filtered = projects.filter((project) => `${project.name} ${project.client_name ?? ""} ${project.status}`.toLowerCase().includes(query.toLowerCase()));
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    const clientId = String(data.client_id ?? "");
    const budget = Number(data.budget ?? 0);
    try {
      await request("/projects", { method: "POST", body: JSON.stringify({ ...data, client_id: clientId ? Number(clientId) : null, budget_cents: Math.round(budget * 100) }) });
      setOpen(false); await onRefresh();
    } catch (error) { onError(error instanceof Error ? error.message : "Não foi possível guardar a obra."); }
  }
  async function changeStatus(id: number, status: string) {
    try { await request(`/projects/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); await onRefresh(); }
    catch (error) { onError(error instanceof Error ? error.message : "Não foi possível alterar o estado."); }
  }
  return <>
    <PageHeader eyebrow="OPERAÇÃO" title="Obras" description="Organize projetos, clientes, prazos e valores previstos." action={<button className="button button-primary" onClick={() => setOpen(!open)}><Plus size={17} /> Nova obra</button>} />
    {open && <FormPanel title="Registar obra" onClose={() => setOpen(false)} onSubmit={create}><div className="form-grid"><Field label="Nome da obra" name="name" required /><label className="field"><span>Cliente</span><select name="client_id"><option value="">Sem cliente associado</option>{clients.map((client) => <option value={client.id} key={client.id}>{client.name}</option>)}</select></label><Field label="Data de início" name="start_date" type="date" /><Field label="Orçamento previsto (€)" name="budget" type="number" min="0" step="0.01" /><label className="field"><span>Estado</span><select name="status"><option>Planeada</option><option>Em curso</option><option>Concluída</option><option>Pausada</option></select></label><Field label="Notas" name="notes" /></div></FormPanel>}
    <DataPanel title={`${filtered.length} ${filtered.length === 1 ? "obra" : "obras"}`}><table><thead><tr><th>OBRA</th><th>CLIENTE</th><th>INÍCIO</th><th>ORÇAMENTO</th><th>ESTADO</th></tr></thead><tbody>{filtered.map((project) => <tr key={project.id}><td className="primary-cell">{project.name}</td><td>{project.client_name || "—"}</td><td>{project.start_date || "—"}</td><td>{euro(project.budget_cents)}</td><td><select className="status-select" value={project.status} onChange={(event) => void changeStatus(project.id, event.target.value)} aria-label={`Estado de ${project.name}`}><option>Planeada</option><option>Em curso</option><option>Concluída</option><option>Pausada</option></select></td></tr>)}</tbody></table>{!filtered.length && <EmptyState title={query ? "Sem resultados" : "Ainda não há obras"} text={query ? "Experimente outros termos de pesquisa." : "Registe uma obra e acompanhe o seu estado."} />}</DataPanel>
  </>;
}

function QuotesPage({ quotes, clients, query, onRefresh, onError }: { quotes: Quote[]; clients: Client[]; query: string; onRefresh: () => Promise<void>; onError: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const filtered = quotes.filter((quote) => `${quote.title} ${quote.client_name ?? ""} ${quote.status}`.toLowerCase().includes(query.toLowerCase()));
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const client = String(form.get("client_id") ?? "");
    const amount = Number(form.get("amount") ?? 0);
    const vat = Number(form.get("vat_rate") ?? 23);
    try {
      await request("/quotes", { method: "POST", body: JSON.stringify({
        title: form.get("title"), client_id: client ? Number(client) : null, vat_rate: vat,
        lines: amount > 0 ? [{ description: String(form.get("description") || "Serviços e materiais"), quantity: 1, unitPrice: amount }] : [],
      }) });
      setOpen(false); await onRefresh();
    } catch (error) { onError(error instanceof Error ? error.message : "Não foi possível criar o orçamento."); }
  }
  async function changeStatus(id: number, status: string) {
    try { await request(`/quotes/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); await onRefresh(); }
    catch (error) { onError(error instanceof Error ? error.message : "Não foi possível alterar o orçamento."); }
  }
  return <>
    <PageHeader eyebrow="VENDAS" title="Orçamentos" description="Prepare propostas comerciais com linhas, IVA e estados de decisão." action={<div className="button-group"><button className="button button-secondary" onClick={() => window.print()}><ArrowDownToLine size={16} /> Imprimir</button><button className="button button-primary" onClick={() => setOpen(!open)}><Plus size={17} /> Novo orçamento</button></div>} />
    {open && <FormPanel title="Criar orçamento" onClose={() => setOpen(false)} onSubmit={create}><div className="form-grid"><Field label="Título" name="title" placeholder="Ex.: Instalação elétrica — cozinha" required /><label className="field"><span>Cliente</span><select name="client_id"><option value="">Sem cliente associado</option>{clients.map((client) => <option value={client.id} key={client.id}>{client.name}</option>)}</select></label><Field label="Descrição da linha" name="description" placeholder="Serviços e materiais" /><Field label="Valor sem IVA (€)" name="amount" type="number" min="0" step="0.01" required /><label className="field"><span>IVA (%)</span><select name="vat_rate"><option value="23">23%</option><option value="13">13%</option><option value="6">6%</option><option value="0">0%</option></select></label></div><p className="form-hint">O IVA selecionado é apenas um valor introduzido pelo utilizador; confirme a taxa aplicável à operação. Este documento não é fatura fiscal.</p></FormPanel>}
    <DataPanel title={`${filtered.length} ${filtered.length === 1 ? "orçamento" : "orçamentos"}`}><table><thead><tr><th>PROPOSTA</th><th>CLIENTE</th><th>DATA</th><th>ESTADO</th><th className="numeric">SUBTOTAL</th><th className="numeric">IVA</th><th className="numeric">TOTAL</th></tr></thead><tbody>{filtered.map((quote) => <tr key={quote.id}><td className="primary-cell">{quote.title}</td><td>{quote.client_name || "—"}</td><td>{new Intl.DateTimeFormat("pt-PT").format(new Date(`${quote.created_at.replace(" ", "T")}Z`))}</td><td><select className="status-select" value={quote.status} onChange={(event) => void changeStatus(quote.id, event.target.value)} aria-label={`Estado de ${quote.title}`}><option>Rascunho</option><option>Enviado</option><option>Aceite</option><option>Recusado</option></select></td><td className="numeric">{euro(quote.subtotal_cents)}</td><td className="numeric">{euro(quote.vat_cents)}</td><td className="numeric primary-cell">{euro(quote.total_cents)}</td></tr>)}</tbody></table>{!filtered.length && <EmptyState title={query ? "Sem resultados" : "Ainda não há orçamentos"} text={query ? "Experimente outros termos de pesquisa." : "Crie uma proposta e acompanhe a decisão do cliente."} />}</DataPanel>
  </>;
}

function MaterialsPage({ materials, query, onRefresh, onError }: { materials: Material[]; query: string; onRefresh: () => Promise<void>; onError: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const filtered = materials.filter((material) => `${material.name} ${material.category} ${material.brand} ${material.reference}`.toLowerCase().includes(query.toLowerCase()));
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    try { await request("/materials", { method: "POST", body: JSON.stringify({ ...data, unit_price_cents: Math.round(Number(data.price) * 100) }) }); setOpen(false); await onRefresh(); }
    catch (error) { onError(error instanceof Error ? error.message : "Não foi possível guardar o material."); }
  }
  async function importCsv(file?: File) {
    if (!file) return;
    if (file.size > 2_000_000) { onError("O ficheiro excede o limite de 2 MB."); return; }
    try {
      const rows = parseCsv(await file.text());
      const [header, ...data] = rows;
      const column = (name: string) => header.findIndex((value) => value.trim().toLowerCase() === name);
      const nameIndex = column("nome");
      if (nameIndex < 0) throw new Error("A primeira linha deve conter a coluna obrigatória «nome».");
      const items = data.filter((row) => row[nameIndex]?.trim()).map((row) => ({
        name: row[nameIndex].trim(), category: row[column("categoria")]?.trim() ?? "",
        brand: row[column("marca")]?.trim() ?? "", reference: row[column("referencia")]?.trim() ?? "",
        unit: row[column("unidade")]?.trim() || "un.",
        unit_price_cents: Math.round(Number((row[column("preco")] ?? "0").replace(",", ".")) * 100),
      }));
      if (items.some((item) => !Number.isFinite(item.unit_price_cents) || item.unit_price_cents < 0)) throw new Error("O CSV contém um preço inválido.");
      await request("/materials/import", { method: "POST", body: JSON.stringify({ items }) });
      await onRefresh();
    } catch (error) { onError(error instanceof Error ? error.message : "Não foi possível importar o ficheiro."); }
  }
  async function remove(material: Material) {
    if (!window.confirm(`Eliminar «${material.name}» do catálogo?`)) return;
    try { await request(`/materials/${material.id}`, { method: "DELETE" }); await onRefresh(); }
    catch (error) { onError(error instanceof Error ? error.message : "Não foi possível eliminar o material."); }
  }
  function exportCsv() {
    const csv = ["nome,categoria,marca,referencia,unidade,preco", ...materials.map((material) =>
      [material.name, material.category, material.brand, material.reference, material.unit, (material.unit_price_cents / 100).toFixed(2)]
        .map(csvCell).join(","),
    )].join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    link.download = "catalogo-materiais.csv"; link.click(); URL.revokeObjectURL(link.href);
  }
  return <>
    <PageHeader eyebrow="INVENTÁRIO" title="Materiais" description="Catálogo da empresa. Os preços e referências são fornecidos por si." action={<div className="button-group"><label className="button button-secondary file-button"><ArrowUpFromLine size={16} /> Importar CSV<input type="file" accept=".csv,text/csv" onChange={(event) => { void importCsv(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label><button className="button button-secondary" onClick={exportCsv}><ArrowDownToLine size={16} /> Exportar</button><button className="button button-primary" onClick={() => setOpen(!open)}><Plus size={17} /> Novo material</button></div>} />
    <div className="import-hint">CSV UTF-8: colunas `nome` obrigatória; `categoria`, `marca`, `referencia`, `unidade` e `preco` opcionais. Não são carregados dados de fabricantes.</div>
    {open && <FormPanel title="Adicionar material" onClose={() => setOpen(false)} onSubmit={create}><div className="form-grid"><Field label="Nome" name="name" required /><Field label="Categoria" name="category" placeholder="Ex.: Cabos" /><Field label="Marca" name="brand" /><Field label="Referência" name="reference" /><Field label="Unidade" name="unit" placeholder="un., m, rolo…" /><Field label="Preço unitário (€)" name="price" type="number" min="0" step="0.01" /></div></FormPanel>}
    <DataPanel title={`${filtered.length} ${filtered.length === 1 ? "artigo" : "artigos"}`}><table><thead><tr><th>ARTIGO</th><th>CATEGORIA</th><th>MARCA</th><th>REFERÊNCIA</th><th>UNIDADE</th><th className="numeric">PREÇO</th><th>AÇÕES</th></tr></thead><tbody>{filtered.map((material) => <tr key={material.id}><td className="primary-cell">{material.name}</td><td>{material.category || "—"}</td><td>{material.brand || "—"}</td><td>{material.reference || "—"}</td><td>{material.unit}</td><td className="numeric">{euro(material.unit_price_cents)}</td><td><button className="icon-button danger-action" onClick={() => void remove(material)} aria-label={`Eliminar ${material.name}`} title="Eliminar"><Trash2 size={14} /></button></td></tr>)}</tbody></table>{!filtered.length && <EmptyState title={query ? "Sem resultados" : "O catálogo ainda está vazio"} text={query ? "Experimente outros termos." : "Adicione artigos ou importe um CSV da empresa."} />}</DataPanel>
  </>;
}

function CalculatorsPage() {
  const [mode, setMode] = useState("ohm");
  const [values, setValues] = useState<Record<string, number>>({ voltage: 230, current: 10, resistance: 23, powerFactor: 0.9, power: 1000, hours: 8, loopResistance: 0.5, value: 1000 });
  const results = useMemo(() => calculateElectrical(mode, values), [mode, values]);
  const modes = [
    { key: "ohm", title: "Lei de Ohm", desc: "Relação entre tensão, corrente e resistência.", fields: [["voltage", "Tensão (V)"], ["current", "Corrente (A)"], ["resistance", "Resistência (Ω)"]] },
    { key: "single", title: "Monofásica", desc: "Estimativa de potência ativa, aparente e reativa.", fields: [["voltage", "Tensão (V)"], ["current", "Corrente (A)"], ["powerFactor", "Fator de potência (0–1)"]] },
    { key: "three", title: "Trifásica", desc: "Estimativa com tensão entre fases e carga equilibrada.", fields: [["voltage", "Tensão entre fases (V)"], ["current", "Corrente de linha (A)"], ["powerFactor", "Fator de potência (0–1)"]] },
    { key: "energy", title: "Energia", desc: "Energia consumida a partir da potência e duração.", fields: [["power", "Potência (W)"], ["hours", "Tempo (h)"]] },
    { key: "drop", title: "Queda de tensão", desc: "Estimativa com resistência total de ida e retorno fornecida pelo utilizador.", fields: [["current", "Corrente (A)"], ["loopResistance", "Resistência total do circuito (Ω)"], ["voltage", "Tensão de referência (V)"]] },
    { key: "conversion", title: "Conversão de potência", desc: "Conversão entre watts, quilowatts e cavalos-vapor aproximados.", fields: [["value", "Potência (W)"]] },
  ];
  const selected = modes.find((item) => item.key === mode)!;
  return <>
    <PageHeader eyebrow="FERRAMENTAS TÉCNICAS" title="Calculadoras" description="Cálculos elétricos gerais com dados introduzidos pelo utilizador." />
    <div className="calculator-layout"><section className="panel calculator-panel"><div className="calculator-tabs">{modes.map((item) => <button key={item.key} className={item.key === mode ? "calculator-tab active" : "calculator-tab"} onClick={() => setMode(item.key)}>{item.title}</button>)}</div><div className="calculator-body"><div className="panel-icon calculator-large-icon"><Calculator size={20} /></div><h2>{selected.title}</h2><p className="muted">{selected.desc}</p><div className="calculator-fields">{selected.fields.map(([key, label]) => <label className="field" key={key}><span>{label}</span><input type="number" step="any" value={values[key] ?? ""} onChange={(event) => setValues((current) => ({ ...current, [key]: Number(event.target.value) }))} /></label>)}</div><div className="result-box"><div className="result-heading">RESULTADO ESTIMADO</div>{results.length ? results.map((item) => <div className="result-row" key={item.label}><span>{item.label}</span><b>{new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 3 }).format(item.value)} <small>{item.unit}</small></b></div>) : <div className="muted">Introduza valores positivos válidos para calcular.</div>}</div><div className="safety-banner compact"><CircleHelp size={18} /><span>Ferramenta auxiliar. A queda é calculada com a resistência total indicada — não seleciona secções de cabo nem verifica normas ou proteções.</span></div></div></section><aside className="panel reference-panel"><div className="panel-icon"><Bolt size={18} /></div><h3>Utilização responsável</h3><p>Os resultados são estimativas matemáticas e dependem da qualidade dos dados introduzidos.</p><div className="reference-rule"><span>01</span><p>Confirme unidades e condições reais de funcionamento.</p></div><div className="reference-rule"><span>02</span><p>Valide cálculos e dimensionamentos com profissional habilitado.</p></div><div className="reference-rule"><span>03</span><p>Não utilize esta ferramenta como certificação de conformidade.</p></div><div className="normative-note"><b>Sem tabelas normativas incorporadas</b><p>Não estão implementadas capacidades de cabos, fatores de correção ou seleção automática de proteções.</p></div></aside></div>
  </>;
}

function SettingsPage({ session }: { session: SessionInfo }) {
  return <>
    <PageHeader eyebrow="CONTA" title="Empresa e definições" description="Informação do espaço de trabalho e opções da aplicação." />
    <div className="settings-grid"><section className="panel settings-card"><div className="panel-heading"><div><h2>Espaço de trabalho</h2><p>Dados associados à sessão atual</p></div><span className="panel-icon"><BriefcaseBusiness size={18} /></span></div><div className="settings-line"><span>Empresa</span><b>{session.company.name}</b></div><div className="settings-line"><span>Utilizador</span><b>{session.user.name}</b></div><div className="settings-line"><span>Email de acesso</span><b>{session.user.email}</b></div><div className="form-hint">A edição dos dados fiscais e de contacto da empresa ainda não está disponível nesta versão.</div></section><section className="panel settings-card"><div className="panel-heading"><div><h2>Privacidade e conformidade</h2><p>Informação importante sobre o serviço</p></div><span className="panel-icon"><CircleHelp size={18} /></span></div><div className="normative-note"><b>Versão de desenvolvimento</b><p>Antes de uso comercial, publique termos de utilização e política de privacidade revistos para Portugal, configure retenção/eliminação de dados e avalie as obrigações RGPD aplicáveis.</p></div><div className="normative-note"><b>Sem faturação certificada</b><p>Os orçamentos e valores não constituem faturas fiscais. Não existe integração de faturação ou pagamentos configurada.</p></div></section></div>
  </>;
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}
function DataPanel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel data-panel"><div className="data-panel-heading"><h2>{title}</h2><span className="table-menu"><span /> <span /> <span /></span></div><div className="data-table-wrap">{children}</div></section>;
}
function FormPanel({ title, onClose, onSubmit, children }: { title: string; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: ReactNode }) {
  return <form className="panel form-panel" onSubmit={onSubmit}><div className="form-panel-title"><h2>{title}</h2><button type="button" className="icon-button" onClick={onClose} aria-label="Fechar formulário"><X size={18} /></button></div>{children}<div className="form-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancelar</button><button className="button button-primary"><Check size={16} /> Guardar</button></div></form>;
}
function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <label className="field"><span>{label}</span><input {...props} /></label>;
}
function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="empty-state"><span className="empty-icon"><FileText size={20} /></span><b>{title}</b><p>{text}</p></div>;
}
function StatusPill({ value }: { value: string }) {
  const tone = ["Aceite", "Concluída"].includes(value) ? "success" : ["Recusado", "Pausada"].includes(value) ? "muted-status" : ["Enviado", "Em curso"].includes(value) ? "info" : "warning";
  return <span className={`status-pill ${tone}`}><span />{value}</span>;
}
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"' && quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("O CSV contém uma célula entre aspas sem fecho.");
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.map((cells, index) => cells.map((value) => index === 0 ? value.replace(/^\uFEFF/, "") : value));
}
function csvCell(value: string) { return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value; }
