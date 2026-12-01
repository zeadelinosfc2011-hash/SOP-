import { supabase } from "./supabase.js";
import { buildSearchExcerpt, formatSearchDuration, matchesSearchText, normalizeSearchText } from "./global-search-utils.mjs";

const PAGE_SIZE = 500;
const MAX_VISIBLE_RESULTS = 120;
const AREA_LABELS = { all:"Tudo", tasks:"Tarefas", studies:"Estudos", projects:"Projetos", agenda:"Calendário", goals:"Objetivos", habits:"Hábitos", finance:"Finanças", notes:"Anotações", account:"Perfil" };
const AREA_ICONS = { tasks:"✓", studies:"∑", projects:"◇", agenda:"▦", goals:"◎", habits:"↻", finance:"↗", notes:"▤", account:"J" };
const STATUS_LABELS = { pending:"Pendente", in_progress:"Em andamento", completed:"Concluído", cancelled:"Cancelado", planned:"Planejado", active:"Ativo", paused:"Pausado", archived:"Arquivado" };
const PRIORITY_LABELS = { low:"Baixa prioridade", medium:"Média prioridade", high:"Alta prioridade", urgent:"Urgente" };
const KIND_LABELS = { income:"Receita", expense:"Despesa", daily:"Diário", weekly:"Semanal", custom:"Personalizado", personal:"Pessoal", business:"Empresarial", solo:"Individual", group:"Em grupo" };
const localized = (value, labels = STATUS_LABELS) => labels[value] || value || "";
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const dateTime = value => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat("pt-BR", { dateStyle:"short", timeStyle:"short" }).format(date);
};
const dateOnly = value => {
  if (!value) return "";
  const date = new Date(String(value).length === 10 ? value + "T12:00:00" : value);
  return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat("pt-BR", { dateStyle:"short" }).format(date);
};
const brl = value => Number.isFinite(Number(value)) ? new Intl.NumberFormat("pt-BR", { style:"currency", currency:"BRL" }).format(Number(value)) : "";

function highlight(value, query) {
  const text = String(value ?? "");
  const normalized = [], map = [];
  let offset = 0;
  for (const char of text) {
    const part = normalizeSearchText(char);
    for (let i = 0; i < part.length; i++) { normalized.push(part[i]); map.push({ start:offset, end:offset + char.length }); }
    offset += char.length;
  }
  const source = normalized.join(""), ranges = [];
  for (const term of normalizeSearchText(query).split(" ").filter(Boolean)) {
    let from = 0;
    while (from < source.length) {
      const at = source.indexOf(term, from);
      if (at < 0) break;
      const first = map[at], last = map[at + term.length - 1];
      if (first && last) ranges.push([first.start, last.end]);
      from = at + term.length;
    }
  }
  ranges.sort((a,b) => a[0] - b[0]);
  const merged = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);
  }
  let html = "", cursor = 0;
  for (const [start,end] of merged) { html += esc(text.slice(cursor,start)) + "<mark>" + esc(text.slice(start,end)) + "</mark>"; cursor = end; }
  return html + esc(text.slice(cursor));
}

function durationText(seconds) {
  const value = Math.max(0, Number(seconds) || 0);
  const hours = Math.floor(value / 3600), minutes = Math.floor(value % 3600 / 60), remainder = Math.floor(value % 60);
  const clock = [hours,minutes,remainder].map(n => String(n).padStart(2,"0")).join(":");
  return ["Tempo", "Duração", formatSearchDuration(value), (value / 60) + " minutos", (value / 3600) + " horas", clock].join(" ");
}

function makeDocument(area, section, row, title, detail, meta, extra = "") {
  const text = [title, detail, meta, extra, ...Object.values(row).map(value => {
    if (value === null || value === undefined || typeof value === "object") return "";
    return String(value);
  })].filter(Boolean).join(" · ");
  return { id:String(row.id ?? title), area, section, title:String(title || "Registro sem título"), detail:String(detail || ""), meta:String(meta || ""), text, date:row.updated_at || row.created_at || row.started_at || row.starts_at || row.occurred_on || row.target_date || "", score:0 };
}

async function readAll(table, columns, userId) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase.from(table).select(columns).eq("user_id", userId)
      .order("id", { ascending:true }).range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    const page = data || [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}
async function readSource(source, userId) {
  try { return { key:source.key, rows:await readAll(source.table,source.columns,userId), error:null }; }
  catch (error) { console.warn("SOP global search source unavailable:",source.table,error); return { key:source.key, rows:[], error }; }
}

async function loadIndex(user) {
  const sources = [
    {key:"tasks",table:"pos_tasks",columns:"id,title,description,status,priority,due_at,completed_at,created_at,project_id"},
    {key:"projects",table:"pos_projects",columns:"id,name,description,objective,status,start_date,target_date,project_type,work_mode,involves_finances,budget_amount,created_at,updated_at"},
    {key:"milestones",table:"pos_project_milestones",columns:"id,project_id,title,description,status,target_date,sort_order,completed_at,created_at,updated_at"},
    {key:"agenda",table:"pos_calendar_events",columns:"id,title,description,starts_at,ends_at,location,category,all_day"},
    {key:"goals",table:"pos_goals",columns:"id,title,description,status,target_value,current_value,unit,target_date"},
    {key:"habits",table:"pos_habits",columns:"id,name,description,frequency,active,created_at"},
    {key:"habitEntries",table:"pos_habit_entries",columns:"id,habit_id,entry_date,completed"},
    {key:"finance",table:"pos_finance_transactions",columns:"id,kind,amount,description,occurred_on,category_id,payment_method,project_id"},
    {key:"financeCategories",table:"pos_finance_categories",columns:"id,name,kind"},
    {key:"notes",table:"pos_notes",columns:"id,title,content,pinned,created_at,updated_at"},
    {key:"subjects",table:"pos_study_subjects",columns:"id,name,description,created_at"},
    {key:"sessions",table:"pos_study_sessions",columns:"id,subject_id,title,notes,started_at,duration_minutes,duration_seconds"},
    {key:"materials",table:"pos_study_materials",columns:"id,subject_id,title,storage_path,mime_type,size_bytes,created_at"}
  ];
  const results = await Promise.all(sources.map(source => readSource(source,user.id)));
  const byKey = Object.fromEntries(results.map(result => [result.key,result.rows]));
  const errors = results.filter(result => result.error);
  const docs = [];
  const projects = new Map((byKey.projects || []).map(row => [row.id,row]));
  const subjects = new Map((byKey.subjects || []).map(row => [row.id,row]));
  const habits = new Map((byKey.habits || []).map(row => [row.id,row]));
  const categories = new Map((byKey.financeCategories || []).map(row => [row.id,row]));

  for (const row of byKey.tasks || []) {
    const project = projects.get(row.project_id);
    docs.push(makeDocument("tasks","tasks",row,row.title,row.description,[row.status,row.priority,dateTime(row.due_at),project?.name].filter(Boolean).join(" · ")));
  }
  for (const row of byKey.projects || []) docs.push(makeDocument("projects","projects",row,row.name,[row.description,row.objective].filter(Boolean).join(" · "),[localized(row.status),row.status,localized(row.project_type,KIND_LABELS),localized(row.work_mode,KIND_LABELS),dateOnly(row.start_date),dateOnly(row.target_date),brl(row.budget_amount)].filter(Boolean).join(" · ")));
  for (const row of byKey.milestones || []) {
    const project = projects.get(row.project_id);
    docs.push(makeDocument("projects","projects",row,row.title,row.description,["Etapa",project?.name,localized(row.status),row.status,dateOnly(row.target_date)].filter(Boolean).join(" · ")));
  }
  for (const row of byKey.agenda || []) docs.push(makeDocument("agenda","agenda",row,row.title,row.description,[dateTime(row.starts_at),dateTime(row.ends_at),row.location,row.category,row.all_day?"Dia inteiro":""].filter(Boolean).join(" · ")));
  for (const row of byKey.goals || []) docs.push(makeDocument("goals","goals",row,row.title,row.description,[localized(row.status),row.status,row.current_value,row.unit,row.target_value,dateOnly(row.target_date)].filter(v => v !== null && v !== undefined && v !== "").join(" · ")));
  for (const row of byKey.habits || []) docs.push(makeDocument("habits","goals",row,row.name,row.description,[localized(row.frequency,KIND_LABELS),row.frequency,row.active?"Ativo":"Inativo"].join(" · ")));
  for (const row of byKey.habitEntries || []) {
    const habit = habits.get(row.habit_id);
    docs.push(makeDocument("habits","goals",row,habit?.name || "Registro de hábito",row.completed?"Concluído":"Não concluído",[dateOnly(row.entry_date),row.completed?"Concluído":"Pendente"].join(" · ")));
  }
  for (const row of byKey.finance || []) {
    const category = categories.get(row.category_id), project = projects.get(row.project_id);
    docs.push(makeDocument("finance","finance",row,row.description,[localized(row.kind,KIND_LABELS),row.kind,brl(row.amount),category?.name,project?.name].filter(Boolean).join(" · "),[dateOnly(row.occurred_on),row.payment_method].filter(Boolean).join(" · ")));
  }
  for (const row of byKey.financeCategories || []) docs.push(makeDocument("finance","finance",row,row.name,row.kind==="income"?"Categoria de receita":"Categoria de despesa",localized(row.kind,KIND_LABELS)));
  for (const row of byKey.notes || []) docs.push(makeDocument("notes","notes",row,row.title,row.content,[row.pinned?"Fixada":"",dateTime(row.updated_at || row.created_at)].filter(Boolean).join(" · ")));
  for (const row of byKey.subjects || []) docs.push(makeDocument("studies","studies",row,row.name,row.description,"Disciplina"));
  for (const row of byKey.sessions || []) {
    const subject = subjects.get(row.subject_id), seconds = Number(row.duration_seconds ?? Number(row.duration_minutes || 0) * 60);
    docs.push(makeDocument("studies","studies",row,row.title,row.notes,[subject?.name,dateTime(row.started_at),durationText(seconds)].filter(Boolean).join(" · ")));
  }
  const methods = [
    ["Recordação ativa","Feche o material e recupere o conteúdo sem consultar. Leia, escreva o que lembra e confira lacunas."],
    ["Técnica de Feynman","Explique um conceito com palavras simples, identifique pontos confusos e volte ao material."],
    ["Revisão espaçada","Retome conteúdos em intervalos crescentes para fortalecer a memória."],
    ["Prática deliberada","Treine uma habilidade específica, analise erros e ajuste a estratégia."]
  ];
  methods.forEach(([title,detail],index) => docs.push(makeDocument("studies","studies",{id:"study-method-"+index},title,detail,"Método de estudo")));

  for (const row of byKey.materials || []) {
    const subject = subjects.get(row.subject_id);
    let textContent = "";
    if (row.mime_type === "text/plain" && row.storage_path && Number(row.size_bytes) <= 1024 * 1024) {
      try {
        const {data,error} = await supabase.storage.from("sop-study-materials").download(row.storage_path);
        if (!error && data) textContent = await data.text();
      } catch (error) { console.warn("SOP search could not read a text study file:",error); }
    }
    docs.push(makeDocument("studies","studies",row,row.title,textContent,[subject?.name,row.mime_type,row.size_bytes?Math.round(Number(row.size_bytes)/1024)+" KB":"",dateTime(row.created_at)].filter(Boolean).join(" · ")));
  }

  const profileResult = await supabase.from("pos_profiles").select("id,display_name,birth_date").eq("id",user.id).maybeSingle();
  if (profileResult.error) errors.push({key:"account",error:profileResult.error});
  if (profileResult.data) {
    const profile = profileResult.data;
    docs.push(makeDocument("account","account",profile,profile.display_name || "Perfil",dateOnly(profile.birth_date),"Minha conta"));
  }
  return {docs,errors,loadedAt:Date.now()};
}

export function mountGlobalSearch() {
  const overlay = document.querySelector("#global-search-overlay"), openButton = document.querySelector("#global-search-open");
  if (!overlay || !openButton || overlay.dataset.mounted === "true") return;
  overlay.dataset.mounted = "true";
  const input = overlay.querySelector("#global-search-input"), resultsRoot = overlay.querySelector("#global-search-results");
  const status = overlay.querySelector("#global-search-status"), filterRoot = overlay.querySelector("#global-search-filters");
  const refreshButton = overlay.querySelector("#global-search-refresh"), closeButton = overlay.querySelector("#global-search-close");
  let index = null, activeArea = "all", activeUserId = null, loading = false, previousFocus = null, sessionVersion = 0;

  function close() {
    overlay.classList.add("hidden");
    document.body.classList.remove("global-search-open");
    openButton.setAttribute("aria-expanded","false");
    previousFocus?.focus?.();
  }
  function render() {
    const query = input.value.trim();
    if (!query) {
      resultsRoot.innerHTML = '<div class="global-search-welcome"><span class="global-search-orbit">⌕</span><h3>O que você procura?</h3><p>Pesquise palavras, números, datas, horários, valores e duração.</p><div class="global-search-examples"><span>Matemática</span><span>90 minutos</span><span>Projeto</span><span>R$ 250</span></div></div>';
      status.textContent = index ? "Índice atualizado nesta sessão" : "A pesquisa consulta suas áreas de trabalho";
      return;
    }
    if (!index) {
      resultsRoot.innerHTML = '<div class="global-search-loading"><span class="search-spinner"></span><b>Preparando sua busca</b><small>Sincronizando suas áreas de trabalho...</small></div>';
      return;
    }
    const filtered = index.docs.filter(doc => (activeArea === "all" || doc.area === activeArea) && matchesSearchText(doc.text,query));
    const terms = normalizeSearchText(query).split(" ").filter(Boolean);
    filtered.forEach(doc => { doc.score = terms.reduce((score,term) => score + (normalizeSearchText(doc.title).includes(term) ? 4 : 0),0); });
    filtered.sort((a,b) => b.score - a.score || String(b.date).localeCompare(String(a.date)));
    const groups = Object.keys(AREA_LABELS).filter(key => key !== "all").map(area => ({area,docs:filtered.filter(doc => doc.area === area)})).filter(group => group.docs.length);
    const visible = filtered.slice(0,MAX_VISIBLE_RESULTS);
    if (!filtered.length) resultsRoot.innerHTML = '<div class="global-search-empty"><span>⌕</span><h3>Nenhum resultado encontrado</h3><p>Tente outros termos ou altere o filtro de área.</p></div>';
    else resultsRoot.innerHTML = groups.map(group => {
      const docs = group.docs.filter(doc => visible.includes(doc));
      if (!docs.length) return "";
      return '<section class="global-search-group"><header><span>' + AREA_ICONS[group.area] + '</span><b>' + AREA_LABELS[group.area] + '</b><small>' + group.docs.length + '</small></header>' +
        docs.map(doc => '<button type="button" class="global-search-result" data-search-section="' + esc(doc.section) + '" data-search-area="' + esc(doc.area) + '">' +
          '<span class="global-search-result-icon">' + AREA_ICONS[doc.area] + '</span><span class="global-search-result-copy"><b>' + highlight(doc.title,query) + '</b>' +
          (doc.detail ? '<span>' + highlight(buildSearchExcerpt(doc.detail,query,150),query) + '</span>' : '') +
          (doc.meta ? '<small>' + highlight(doc.meta,query) + '</small>' : '') + '</span><span class="global-search-result-arrow">↗</span></button>').join("") + '</section>';
    }).join("");
    const areaCount = new Set(filtered.map(doc => doc.area)).size;
    status.textContent = filtered.length + " resultado(s) em " + areaCount + " área(s)" + (filtered.length > MAX_VISIBLE_RESULTS ? " · exibindo os primeiros " + MAX_VISIBLE_RESULTS : "");
    if (index.errors.length) status.textContent += " · " + index.errors.length + " fonte(s) indisponível(is)";
  }
  async function refreshIndex(force = false) {
    if (loading) return;
    const {data:{user},error} = await supabase.auth.getUser();
    if (error || !user) {
      index = null; activeUserId = null;
      status.textContent = "Entre na sua conta para pesquisar seus registros.";
      resultsRoot.innerHTML = '<div class="global-search-empty"><h3>Sessão não encontrada</h3><p>Entre novamente para acessar sua pesquisa.</p></div>';
      return;
    }
    if (!force && index && activeUserId === user.id) return;
    const version = sessionVersion;
    loading = true; refreshButton.disabled = true;
    status.textContent = "Sincronizando suas áreas de trabalho...";
    resultsRoot.innerHTML = '<div class="global-search-loading"><span class="search-spinner"></span><b>Atualizando índice</b><small>Consultando seus registros com segurança...</small></div>';
    try {
      const nextIndex = await loadIndex(user);
      if (version !== sessionVersion) return;
      index = nextIndex; activeUserId = user.id; render();
    }
    catch (error) {
      console.error("SOP global search error:",error);
      status.textContent = "Não foi possível concluir a pesquisa.";
      resultsRoot.innerHTML = '<div class="global-search-empty"><h3>Falha ao sincronizar</h3><p>Verifique sua conexão e tente novamente.</p></div>';
    } finally { if (version === sessionVersion) { loading = false; refreshButton.disabled = false; } }
  }
  function open() {
    previousFocus = document.activeElement;
    overlay.classList.remove("hidden"); document.body.classList.add("global-search-open");\n    document.querySelector("#module-launcher-panel")?.classList.add("hidden");\n    document.querySelector("#module-launcher-button")?.setAttribute("aria-expanded","false");
    openButton.setAttribute("aria-expanded","true"); input.focus();
    if (!index || activeUserId === null || Date.now() - index.loadedAt > 120000) refreshIndex(); else render();
  }
  openButton.addEventListener("click",open);
  closeButton?.addEventListener("click",close);
  refreshButton?.addEventListener("click",() => refreshIndex(true));
  input.addEventListener("input",render);
  filterRoot.addEventListener("click",event => {
    const button = event.target.closest("[data-area-filter]");
    if (!button) return;
    activeArea = button.dataset.areaFilter;
    filterRoot.querySelectorAll("[data-area-filter]").forEach(item => {
      const active = item === button; item.classList.toggle("active",active); item.setAttribute("aria-pressed",String(active));
    });
    render();
  });
  resultsRoot.addEventListener("click",event => {
    const result = event.target.closest("[data-search-section]");
    if (!result) return;
    const section = result.dataset.searchSection;
    close();
    document.querySelector('[data-section="' + section + '"]')?.click();
  });
  overlay.addEventListener("click",event => { if (event.target === overlay) close(); });
  document.addEventListener("keydown",event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (overlay.classList.contains("hidden")) open(); else input.focus();
    }
    if (event.key === "Escape" && !overlay.classList.contains("hidden")) close();
    if (event.key === "Tab" && !overlay.classList.contains("hidden")) {
      const focusable = [...overlay.querySelectorAll('button:not(:disabled),input:not(:disabled)')].filter(el => !el.classList.contains("hidden"));
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  supabase.auth.onAuthStateChange(event => {
    if (event === "SIGNED_OUT" || event === "SIGNED_IN") sessionVersion++;
    if (event === "SIGNED_OUT") {
      loading = false; refreshButton.disabled = false;
      index = null; activeUserId = null; input.value = ""; activeArea = "all";
      const all = filterRoot.querySelector('[data-area-filter="all"]');
      filterRoot.querySelectorAll("[data-area-filter]").forEach(item => { const active = item === all; item.classList.toggle("active",active); item.setAttribute("aria-pressed",String(active)); });
      if (!overlay.classList.contains("hidden")) close();
    }
  });
}
