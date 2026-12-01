import { supabase } from "../supabase.js";

const escapeHTML = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

const dateForInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

const dateLabel = (value) => value
  ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value))
  : "Sem prazo";

const priorityLabel = { low: "Baixa", medium: "Média", high: "Alta", urgent: "Urgente" };
const statusLabel = { pending: "Pendente", in_progress: "Em andamento", completed: "Concluída", cancelled: "Cancelada" };

export async function mountTasks(root) {
  let currentFilter = "active";
  let tasks = [];
  let projects = [];
  let editingId = null;

  root.innerHTML = `
    <section class="tasks-module">
      <header class="module-header">
        <div><span class="eyebrow">ORGANIZAÇÃO E EXECUÇÃO</span><h1>Minhas tarefas</h1><p>Transforme prioridades em ações concluídas.</p></div>
        <button class="button button-gold tasks-new" type="button" data-action="new">＋ Nova tarefa</button>
      </header>
      <div class="tasks-toolbar">
        <div class="task-filters" role="group" aria-label="Filtrar tarefas">
          <button type="button" class="task-filter active" data-filter="active">Em aberto</button>
          <button type="button" class="task-filter" data-filter="all">Todas</button>
          <button type="button" class="task-filter" data-filter="completed">Concluídas</button>
        </div>
        <span class="tasks-count" id="tasks-count">Carregando...</span>
      </div>
      <div id="tasks-list" class="tasks-list" aria-live="polite"><p class="tasks-empty">Carregando tarefas...</p></div>
      <dialog id="task-dialog" class="task-dialog">
        <form id="task-form" class="task-form">
          <div class="panel-heading"><div><span class="eyebrow">DETALHES DA TAREFA</span><h2 id="task-dialog-title">Nova tarefa</h2></div><button type="button" class="dialog-close" data-action="close" aria-label="Fechar">×</button></div>
          <label for="task-title">Título</label><input id="task-title" class="field" maxlength="180" required placeholder="Ex.: Estudar matemática">
          <label for="task-description">Descrição</label><textarea id="task-description" class="field task-textarea" maxlength="2000" placeholder="Detalhes, contexto ou próximos passos"></textarea>
          <div class="task-form-grid">
            <div><label for="task-priority">Prioridade</label><select id="task-priority" class="field"><option value="low">Baixa</option><option value="medium" selected>Média</option><option value="high">Alta</option><option value="urgent">Urgente</option></select></div>
            <div><label for="task-due">Prazo</label><input id="task-due" class="field" type="datetime-local"></div>
            <div class="task-project-field"><label for="task-project">Projeto vinculado</label><select id="task-project" class="field"><option value="">Sem projeto</option></select></div>
          </div>
          <p id="task-form-message" class="message" role="status"></p>
          <div class="task-form-actions"><button type="button" class="button button-outline" data-action="close">Cancelar</button><button type="submit" class="button button-gold"><span id="task-save-label">Salvar tarefa</span></button></div>
        </form>
      </dialog>
    </section>`;

  const list = root.querySelector("#tasks-list");
  const dialog = root.querySelector("#task-dialog");
  const form = root.querySelector("#task-form");
  const formMessage = root.querySelector("#task-form-message");

  const visibleTasks = () => currentFilter === "all"
    ? tasks
    : currentFilter === "completed"
      ? tasks.filter((task) => task.status === "completed")
      : tasks.filter((task) => ["pending", "in_progress"].includes(task.status));

  function render() {
    const shown = visibleTasks();
    root.querySelector("#tasks-count").textContent = `${shown.length} ${shown.length === 1 ? "tarefa" : "tarefas"}`;
    if (!shown.length) {
      list.innerHTML = `<div class="tasks-empty"><span>✓</span><h3>${currentFilter === "completed" ? "Nenhuma tarefa concluída" : "Tudo em ordem por aqui"}</h3><p>${currentFilter === "completed" ? "As tarefas que você concluir aparecerão aqui." : "Adicione uma tarefa para começar a organizar suas prioridades."}</p></div>`;
      return;
    }
    list.innerHTML = shown.map((task) => `
      <article class="task-card ${task.status === "completed" ? "is-completed" : ""}" data-id="${task.id}">
        <button type="button" class="task-check ${task.status === "completed" ? "checked" : ""}" data-action="toggle" aria-label="${task.status === "completed" ? "Reabrir tarefa" : "Concluir tarefa"}">${task.status === "completed" ? "✓" : ""}</button>
        <div class="task-main"><h3>${escapeHTML(task.title)}</h3>${task.description ? `<p>${escapeHTML(task.description)}</p>` : ""}<div class="task-meta"><span class="priority priority-${task.priority}">${priorityLabel[task.priority] || "Média"}</span><span class="task-status">${statusLabel[task.status] || "Pendente"}</span><span>◷ ${dateLabel(task.due_at)}</span></div></div>
        <div class="task-actions"><button type="button" data-action="edit" aria-label="Editar tarefa">Editar</button><button type="button" data-action="delete" aria-label="Excluir tarefa">Excluir</button></div>
      </article>`).join("");
  }

  async function load() {
    list.innerHTML = '<p class="tasks-empty">Atualizando tarefas...</p>';
    const [taskResult,projectResult] = await Promise.all([
      supabase.from("pos_tasks").select("id,title,description,status,priority,due_at,completed_at,created_at,project_id").order("created_at", { ascending: false }),
      supabase.from("pos_projects").select("id,name").order("name")
    ]);
    const { data, error } = taskResult;
    if (projectResult.error) { list.innerHTML = `<div class="tasks-error">Não foi possível carregar os projetos: ${escapeHTML(projectResult.error.message)}</div>`; return; }
    projects = projectResult.data || [];
    if (error) {
      list.innerHTML = `<div class="tasks-error">Não foi possível carregar as tarefas: ${escapeHTML(error.message)}</div>`;
      root.querySelector("#tasks-count").textContent = "Falha ao carregar";
      return;
    }
    tasks = data || [];
    render();
  }

  function openForm(task = null) {
    editingId = task?.id || null;
    form.reset();
    formMessage.textContent = "";
    root.querySelector("#task-dialog-title").textContent = task ? "Editar tarefa" : "Nova tarefa";
    root.querySelector("#task-save-label").textContent = task ? "Salvar alterações" : "Salvar tarefa";
    root.querySelector("#task-title").value = task?.title || "";
    root.querySelector("#task-description").value = task?.description || "";
    root.querySelector("#task-priority").value = task?.priority || "medium";
    root.querySelector("#task-due").value = dateForInput(task?.due_at);
    root.querySelector("#task-project").innerHTML = `<option value="">Sem projeto</option>` + projects.map(project => `<option value="${project.id}">${escapeHTML(project.name)}</option>`).join("");
    root.querySelector("#task-project").value = task?.project_id || "";
    dialog.showModal();
  }

  root.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-action], [data-filter]");
    if (!button) return;
    if (button.dataset.filter) {
      currentFilter = button.dataset.filter;
      root.querySelectorAll(".task-filter").forEach((item) => item.classList.toggle("active", item === button));
      render();
      return;
    }
    const action = button.dataset.action;
    if (action === "new") return openForm();
    if (action === "close") return dialog.close();
    const card = button.closest(".task-card");
    if (!card) return;
    const task = tasks.find((item) => item.id === card.dataset.id);
    if (!task) return;
    button.disabled = true;
    if (action === "edit") {
      button.disabled = false;
      return openForm(task);
    }
    if (action === "toggle") {
      const completed = task.status !== "completed";
      const { error } = await supabase.from("pos_tasks").update({
        status: completed ? "completed" : "pending",
        completed_at: completed ? new Date().toISOString() : null
      }).eq("id", task.id);
      if (error) alert("Não foi possível atualizar: " + error.message);
      else await load();
    }
    if (action === "delete") {
      if (!confirm(`Excluir a tarefa "${task.title}"?`)) {
        button.disabled = false;
        return;
      }
      const { error } = await supabase.from("pos_tasks").delete().eq("id", task.id);
      if (error) alert("Não foi possível excluir: " + error.message);
      else await load();
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = root.querySelector("#task-title").value.trim();
    if (!title) {
      formMessage.textContent = "Informe um título.";
      return;
    }
    const payload = {
      title,
      description: root.querySelector("#task-description").value.trim() || null,
      priority: root.querySelector("#task-priority").value,
      project_id: root.querySelector("#task-project").value || null,
      due_at: root.querySelector("#task-due").value
        ? new Date(root.querySelector("#task-due").value).toISOString()
        : null
    };
    const save = root.querySelector("#task-save-label");
    save.textContent = "Salvando...";
    try {
      let query;
      if (editingId) {
        query = supabase.from("pos_tasks").update(payload).eq("id", editingId);
      } else {
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!user) throw new Error("Sua sessão expirou. Entre novamente.");
        query = supabase.from("pos_tasks").insert({ ...payload, user_id: user.id });
      }
      const { error } = await query;
      if (error) throw error;
      dialog.close();
      await load();
    } catch (error) {
      formMessage.textContent = error.message || "Não foi possível salvar a tarefa.";
    } finally {
      save.textContent = editingId ? "Salvar alterações" : "Salvar tarefa";
    }
  });

  await load();
}
