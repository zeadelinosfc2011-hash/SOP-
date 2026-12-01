import { supabase } from "../supabase.js";

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const brl = value => new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(value)||0);
const dateLabel = value => value ? new Intl.DateTimeFormat("pt-BR",{dateStyle:"medium"}).format(new Date(value+"T12:00:00")) : "Sem prazo";
const statuses = {planned:"Planejado",active:"Em andamento",paused:"Pausado",completed:"Concluído",archived:"Arquivado"};
const milestoneStatuses = {planned:"Pendente",in_progress:"Em andamento",completed:"Concluído",cancelled:"Cancelado"};

export async function mountProjects(root) {
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError||!user){root.textContent="Sessão expirada. Entre novamente.";return;}
  let projects=[],tasks=[],milestones=[],transactions=[],selectedId=null,editingProject=null,editingMilestone=null,filter="all";
  root.innerHTML=`
    <section class="tasks-module project-center">
      <header class="module-header project-center-heading">
        <div><span class="eyebrow">SOP · PLANEJAMENTO E EXECUÇÃO</span><h1>Central de Projetos</h1><p>Transforme objetivos em entregas mensuráveis.</p></div>
        <button class="button button-gold" type="button" data-action="new-project">＋ Novo projeto</button>
      </header>
      <div class="project-kpis" id="project-kpis"></div>
      <div class="project-toolbar">
        <div class="project-filters" role="group" aria-label="Filtrar projetos">
          <button type="button" class="active" data-filter="all">Todos</button>
          <button type="button" data-filter="active">Em andamento</button>
          <button type="button" data-filter="planned">Planejados</button>
          <button type="button" data-filter="completed">Concluídos</button>
        </div>
        <span id="project-total"></span>
      </div>
      <div id="project-list" class="project-grid" aria-live="polite"><p class="tasks-empty">Carregando projetos...</p></div>
      <section id="project-detail" class="project-detail hidden"></section>
      <dialog id="project-dialog" class="task-dialog"><form id="project-form" class="task-form">
        <div class="panel-heading"><div><span class="eyebrow">CONFIGURAÇÃO</span><h2 id="project-dialog-title">Novo projeto</h2></div><button type="button" class="dialog-close" data-action="close-project" aria-label="Fechar">×</button></div>
        <label>Nome do projeto</label><input class="field" name="name" maxlength="160" required placeholder="Ex.: Lançamento de produto">
        <label>Descrição</label><textarea class="field task-textarea" name="description" maxlength="3000" placeholder="Contexto e escopo do projeto"></textarea>
        <label>Objetivo principal</label><textarea class="field task-textarea" name="objective" maxlength="2000" placeholder="Qual resultado concreto este projeto deve entregar?"></textarea>
        <div class="project-form-grid">
          <div><label>Natureza</label><select class="field" name="project_type"><option value="personal">Pessoal</option><option value="business">Empresarial</option></select></div>
          <div><label>Execução</label><select class="field" name="work_mode"><option value="solo">Individual</option><option value="group">Em grupo</option></select></div>
          <div><label>Status</label><select class="field" name="status"><option value="planned">Planejado</option><option value="active">Em andamento</option><option value="paused">Pausado</option><option value="completed">Concluído</option><option value="archived">Arquivado</option></select></div>
          <div><label>Início</label><input class="field" type="date" name="start_date"></div>
          <div><label>Prazo final</label><input class="field" type="date" name="target_date"></div>
          <div class="project-finance-switch"><label><input type="checkbox" name="involves_finances"> Este projeto envolve finanças</label></div>
          <div class="project-budget-field"><label>Orçamento previsto (R$)</label><input class="field" name="budget_amount" type="number" min="0" step="0.01" placeholder="0,00"></div>
        </div>
        <p class="message" id="project-form-message" role="status"></p>
        <div class="task-form-actions"><button type="button" class="button button-outline" data-action="close-project">Cancelar</button><button class="button button-gold" type="submit">Salvar projeto</button></div>
      </form></dialog>
      <dialog id="milestone-dialog" class="task-dialog"><form id="milestone-form" class="task-form">
        <div class="panel-heading"><div><span class="eyebrow">ETAPA DO PROJETO</span><h2 id="milestone-dialog-title">Novo marco</h2></div><button type="button" class="dialog-close" data-action="close-milestone" aria-label="Fechar">×</button></div>
        <label>Nome da meta ou etapa</label><input class="field" name="title" maxlength="180" required placeholder="Ex.: Protótipo aprovado">
        <label>Descrição</label><textarea class="field task-textarea" name="description" maxlength="2000"></textarea>
        <div class="project-form-grid"><div><label>Prazo</label><input class="field" name="target_date" type="date"></div><div><label>Status</label><select class="field" name="status"><option value="planned">Pendente</option><option value="in_progress">Em andamento</option><option value="completed">Concluído</option><option value="cancelled">Cancelado</option></select></div></div>
        <p class="message" id="milestone-form-message" role="status"></p>
        <div class="task-form-actions"><button type="button" class="button button-outline" data-action="close-milestone">Cancelar</button><button class="button button-gold" type="submit">Salvar etapa</button></div>
      </form></dialog>
    </section>`;
  const $=s=>root.querySelector(s), projectDialog=$("#project-dialog"), milestoneDialog=$("#milestone-dialog"), projectForm=$("#project-form"), milestoneForm=$("#milestone-form");
  const val=(form,name)=>form.elements.namedItem(name)?.value?.trim()||"";
  const checked=(form,name)=>!!form.elements.namedItem(name)?.checked;
  const projectOf=id=>projects.find(p=>p.id===id);
  function metrics(project){
    const pt=tasks.filter(t=>t.project_id===project.id&&t.status!=="cancelled");
    const pm=milestones.filter(m=>m.project_id===project.id&&m.status!=="cancelled");
    const taskRatio=pt.length?pt.filter(t=>t.status==="completed").length/pt.length:null;
    const mileRatio=pm.length?pm.filter(m=>m.status==="completed").length/pm.length:null;
    const progress=taskRatio===null?(mileRatio===null?0:Math.round(mileRatio*100)):mileRatio===null?Math.round(taskRatio*100):Math.round(((taskRatio+mileRatio)/2)*100);
    const spent=transactions.filter(t=>t.project_id===project.id&&t.kind==="expense").reduce((s,t)=>s+Number(t.amount),0);
    const income=transactions.filter(t=>t.project_id===project.id&&t.kind==="income").reduce((s,t)=>s+Number(t.amount),0);
    return {pt,pm,progress,spent,income,doneTasks:pt.filter(t=>t.status==="completed").length,doneMilestones:pm.filter(m=>m.status==="completed").length};
  }
  async function load(){
    $("#project-list").innerHTML='<p class="tasks-empty">Sincronizando projetos...</p>';
    const results=await Promise.all([
      supabase.from("pos_projects").select("id,name,description,objective,status,start_date,target_date,project_type,work_mode,involves_finances,budget_amount,budget_currency,created_at,updated_at").order("updated_at",{ascending:false}),
      supabase.from("pos_tasks").select("id,project_id,status,title").not("project_id","is",null),
      supabase.from("pos_project_milestones").select("id,project_id,user_id,title,description,status,target_date,sort_order,completed_at,created_at,updated_at").order("sort_order"),
      supabase.from("pos_finance_transactions").select("id,project_id,kind,amount,description,occurred_on").not("project_id","is",null)
    ]);
    const error=results.find(r=>r.error)?.error;
    if(error)throw error;
    [projects,tasks,milestones,transactions]=results.map(r=>r.data||[]);
    if(selectedId&&!projectOf(selectedId))selectedId=null;
    render();
  }
  function render(){
    const active=projects.filter(p=>p.status==="active").length;
    const complete=projects.filter(p=>p.status==="completed").length;
    const finance=projects.filter(p=>p.involves_finances).length;
    $("#project-kpis").innerHTML=`
      <article><small>Projetos cadastrados</small><b>${projects.length}</b><span>Visão geral do portfólio</span></article>
      <article><small>Em andamento</small><b>${active}</b><span>Frentes em execução</span></article>
      <article><small>Concluídos</small><b>${complete}</b><span>Entregas finalizadas</span></article>
      <article><small>Com orçamento</small><b>${finance}</b><span>Projetos com dimensão financeira</span></article>`;
    const shown=projects.filter(p=>filter==="all"||p.status===filter);
    $("#project-total").textContent=shown.length+" projeto(s)";
    root.querySelectorAll("[data-filter]").forEach(b=>b.classList.toggle("active",b.dataset.filter===filter));
    $("#project-list").innerHTML=shown.length?shown.map(p=>{
      const m=metrics(p),type=p.project_type==="business"?"Empresarial":"Pessoal",mode=p.work_mode==="group"?"Em grupo":"Individual";
      return `<article class="project-card ${selectedId===p.id?"is-focused":""}" data-project-id="${p.id}">
        <div class="project-card-top"><span class="project-status status-${p.status}">${statuses[p.status]||p.status}</span><span class="project-type">${type} · ${mode}</span></div>
        <div class="project-card-main"><div class="project-progress-ring" style="--project-progress:${m.progress}%"><div><b>${m.progress}%</b><small>feito</small></div></div><div class="project-card-copy"><h3>${esc(p.name)}</h3><p>${esc(p.objective||p.description||"Defina o objetivo principal deste projeto.")}</p><small>${m.doneTasks}/${m.pt.length} tarefas · ${m.doneMilestones}/${m.pm.length} etapas</small></div></div>
        <div class="project-progress-track"><span style="width:${m.progress}%"></span></div>
        <div class="project-card-bottom"><span>◷ ${dateLabel(p.target_date)}</span><span>${p.involves_finances?"◆ Financeiro":"◇ Sem orçamento"}</span><button type="button" data-action="open-project">Ver projeto →</button></div>
      </article>`;
    }).join(""):'<div class="tasks-empty project-empty"><h3>Nenhum projeto nesta categoria</h3><p>Crie um projeto para começar a transformar planos em entregas.</p></div>';
    renderDetail();
  }
  function renderDetail(){
    const p=projectOf(selectedId),panel=$("#project-detail");
    if(!p){panel.classList.add("hidden");panel.innerHTML="";return;}
    panel.classList.remove("hidden");
    const m=metrics(p),money=p.involves_finances?`<div class="project-detail-stat"><small>Orçamento previsto</small><b>${p.budget_amount===null? "Não definido":brl(p.budget_amount)}</b></div><div class="project-detail-stat"><small>Despesas vinculadas</small><b>${brl(m.spent)}</b></div><div class="project-detail-stat"><small>Receitas vinculadas</small><b>${brl(m.income)}</b></div><div class="project-detail-stat"><small>Saldo do projeto</small><b>${brl(m.income-m.spent)}</b></div>`:"";
    const ms=m.pm.slice().sort((a,b)=>(a.target_date||"9999").localeCompare(b.target_date||"9999")||a.sort_order-b.sort_order);
    const linked=m.pt.slice().sort((a,b)=>(a.status==="completed")-(b.status==="completed"));
    panel.innerHTML=`
      <header class="project-detail-heading"><div><span class="eyebrow">DOS PLANOS À ENTREGA</span><h2>${esc(p.name)}</h2><p>${esc(p.objective||p.description||"Objetivo ainda não definido.")}</p></div><div class="project-detail-actions"><button class="button button-outline" data-action="edit-project">Editar</button><button class="button button-outline" data-action="close-detail">Fechar</button></div></header>
      <div class="project-detail-stats"><div class="project-detail-stat"><small>Progresso calculado</small><b>${m.progress}%</b></div><div class="project-detail-stat"><small>Tarefas concluídas</small><b>${m.doneTasks}/${m.pt.length}</b></div><div class="project-detail-stat"><small>Etapas concluídas</small><b>${m.doneMilestones}/${m.pm.length}</b></div><div class="project-detail-stat"><small>Prazo final</small><b>${dateLabel(p.target_date)}</b></div>${money}</div>
      <div class="project-detail-progress"><div><b>Progresso geral</b><strong>${m.progress}%</strong></div><div class="project-progress-track"><span style="width:${m.progress}%"></span></div><small>O cálculo combina tarefas vinculadas e marcos cadastrados, com peso igual entre os dois grupos existentes.</small></div>
      <section class="project-subsection"><div class="project-subsection-heading"><div><span class="eyebrow">PLANO DE EXECUÇÃO</span><h3>Metas e marcos</h3></div><button class="button button-gold" data-action="new-milestone">＋ Nova etapa</button></div>
      <div class="project-milestones">${ms.length?ms.map(x=>`<article class="project-milestone" data-milestone-id="${x.id}"><span class="milestone-check ${x.status==="completed"?"is-done":""}">${x.status==="completed"?"✓":"◇"}</span><div><b>${esc(x.title)}</b><p>${esc(x.description||"")}</p><small>${milestoneStatuses[x.status]||x.status} · ${dateLabel(x.target_date)}</small></div><div class="project-milestone-actions"><button data-action="toggle-milestone" type="button">${x.status==="completed"?"Reabrir":"Concluir"}</button><button data-action="edit-milestone" type="button">Editar</button><button data-action="delete-milestone" type="button">Excluir</button></div></article>`).join(""):'<div class="tasks-empty"><h3>Defina as primeiras etapas</h3><p>Quebre o objetivo em entregas menores e acompanhe cada conclusão.</p></div>'}</div></section>
      <section class="project-subsection"><div class="project-subsection-heading"><div><span class="eyebrow">EXECUÇÃO DIÁRIA</span><h3>Tarefas vinculadas</h3></div><span class="project-linked-count">${m.pt.length} tarefa(s)</span></div>
      <div class="project-linked-tasks">${linked.length?linked.map(t=>`<div><span class="${t.status==="completed"?"task-is-done":""}">${esc(t.title)}</span><small>${t.status==="completed"?"Concluída":t.status==="in_progress"?"Em andamento":"Pendente"}</small></div>`).join(""):'<p>Nenhuma tarefa vinculada. Ao criar ou editar uma tarefa, selecione este projeto no campo Projeto.</p>'}</div></section>
      <footer class="project-detail-footer"><span>${p.project_type==="business"?"Empresarial":"Pessoal"} · ${p.work_mode==="group"?"Em grupo":"Individual"}</span><button class="button button-outline project-delete-button" data-action="delete-project">Excluir projeto</button></footer>`;
  }
  function openProject(p=null){
    editingProject=p?.id||null;projectForm.reset();
    for(const key of ["name","description","objective","project_type","work_mode","status","start_date","target_date","budget_amount"])if(projectForm.elements.namedItem(key))projectForm.elements.namedItem(key).value=p?.[key]??({project_type:"personal",work_mode:"solo",status:"planned"}[key]||"");
    projectForm.elements.namedItem("involves_finances").checked=!!p?.involves_finances;
    $("#project-dialog-title").textContent=p?"Editar projeto":"Novo projeto";$("#project-form-message").textContent="";
    projectDialog.showModal();
  }
  function openMilestone(m=null){
    editingMilestone=m?.id||null;milestoneForm.reset();
    for(const key of ["title","description","target_date","status"])milestoneForm.elements.namedItem(key).value=m?.[key]??(key==="status"?"planned":"");
    $("#milestone-dialog-title").textContent=m?"Editar etapa":"Nova etapa";$("#milestone-form-message").textContent="";
    milestoneDialog.showModal();
  }
  root.addEventListener("click",async e=>{
    const b=e.target.closest("[data-action],[data-filter]");if(!b)return;
    if(b.dataset.filter){filter=b.dataset.filter;render();return;}
    const action=b.dataset.action;
    if(action==="new-project")return openProject();
    if(action==="close-project")return projectDialog.close();
    if(action==="close-milestone")return milestoneDialog.close();
    if(action==="close-detail"){selectedId=null;render();return;}
    if(action==="open-project"){selectedId=b.closest("[data-project-id]")?.dataset.projectId||null;render();$("#project-detail").scrollIntoView({behavior:"smooth",block:"start"});return;}
    if(action==="edit-project")return openProject(projectOf(selectedId));
    if(action==="new-milestone")return openMilestone();
    if(action==="edit-milestone"){const id=b.closest("[data-milestone-id]")?.dataset.milestoneId;return openMilestone(milestones.find(x=>x.id===id));}
    if(action==="toggle-milestone"||action==="delete-milestone"){
      const id=b.closest("[data-milestone-id]")?.dataset.milestoneId,m=milestones.find(x=>x.id===id);if(!m)return;
      if(action==="delete-milestone"&&!confirm("Excluir esta etapa?"))return;
      const update=action==="toggle-milestone"?{status:m.status==="completed"?"planned":"completed",completed_at:m.status==="completed"?null:new Date().toISOString(),updated_at:new Date().toISOString()}:null;
      const q=action==="toggle-milestone"?await supabase.from("pos_project_milestones").update(update).eq("id",id):await supabase.from("pos_project_milestones").delete().eq("id",id);
      if(q.error){alert(q.error.message);return;}await load();return;
    }
    if(action==="delete-project"){
      const p=projectOf(selectedId);if(!p||!confirm("Excluir este projeto? As tarefas e transações serão preservadas, mas deixarão de estar vinculadas. Os marcos deste projeto serão excluídos."))return;
      const q=await supabase.from("pos_projects").delete().eq("id",p.id);if(q.error){alert(q.error.message);return;}selectedId=null;await load();return;
    }
  });
  projectForm.addEventListener("submit",async e=>{
    e.preventDefault();const msg=$("#project-form-message");msg.textContent="";
    const payload={name:val(projectForm,"name"),description:val(projectForm,"description")||null,objective:val(projectForm,"objective")||null,project_type:val(projectForm,"project_type"),work_mode:val(projectForm,"work_mode"),status:val(projectForm,"status"),start_date:val(projectForm,"start_date")||null,target_date:val(projectForm,"target_date")||null,involves_finances:checked(projectForm,"involves_finances"),budget_amount:val(projectForm,"budget_amount")?Number(val(projectForm,"budget_amount")):null,budget_currency:"BRL"};
    if(payload.start_date&&payload.target_date&&payload.target_date<payload.start_date){msg.textContent="O prazo final não pode anteceder a data de início.";return;}
    if(payload.budget_amount!==null&&(!Number.isFinite(payload.budget_amount)||payload.budget_amount<0)){msg.textContent="Informe um orçamento válido.";return;}
    if(!payload.involves_finances)payload.budget_amount=null;
    const q=editingProject?await supabase.from("pos_projects").update({...payload,updated_at:new Date().toISOString()}).eq("id",editingProject).select("id").single():await supabase.from("pos_projects").insert({...payload,user_id:user.id}).select("id").single();
    if(q.error){msg.textContent=q.error.message;return;}
    projectDialog.close();selectedId=q.data?.id||selectedId;await load();
  });
  milestoneForm.addEventListener("submit",async e=>{
    e.preventDefault();const msg=$("#milestone-form-message");msg.textContent="";
    const p=projectOf(selectedId);if(!p){msg.textContent="Selecione um projeto primeiro.";return;}
    const payload={project_id:p.id,user_id:user.id,title:val(milestoneForm,"title"),description:val(milestoneForm,"description")||null,target_date:val(milestoneForm,"target_date")||null,status:val(milestoneForm,"status"),completed_at:val(milestoneForm,"status")==="completed"?(milestones.find(m=>m.id===editingMilestone)?.completed_at||new Date().toISOString()):null,updated_at:new Date().toISOString()};
    const q=editingMilestone?await supabase.from("pos_project_milestones").update(payload).eq("id",editingMilestone):await supabase.from("pos_project_milestones").insert({...payload,sort_order:milestones.filter(m=>m.project_id===p.id).length});
    if(q.error){msg.textContent=q.error.message;return;}
    milestoneDialog.close();await load();
  });
  try{await load();}catch(error){$("#project-list").innerHTML='<div class="tasks-error">Falha ao carregar projetos: '+esc(error.message)+'</div>';}
}
