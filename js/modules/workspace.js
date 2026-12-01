import { supabase } from "../supabase.js";
import { escapeHTML, formatBRL, parseAmount } from "./workspace-utils.mjs";
import { mountHabits } from "./habits.js";

const cfg = {
  agenda: { title:"Agenda", table:"pos_calendar_events", columns:"id,title,description,starts_at,ends_at,location,category" },
  projects: { title:"Projetos", table:"pos_projects", columns:"id,name,description,status,start_date,target_date" },
  goals: { title:"Objetivos e hábitos", table:"pos_goals", columns:"id,title,description,status,target_value,current_value,unit,target_date" },
  finance: { title:"Finanças", table:"pos_finance_transactions", columns:"id,kind,amount,description,occurred_on,category_id,payment_method,project_id" },
  notes: { title:"Anotações", table:"pos_notes", columns:"id,title,content,pinned,created_at,updated_at" }
};
const esc = escapeHTML;
const dateLabel = v => v ? new Intl.DateTimeFormat("pt-BR",{dateStyle:"medium",timeStyle:"short"}).format(new Date(v)) : "Sem data";

export async function mountWorkspace(root, section) {
  const c=cfg[section]; if(!c) throw new Error("Módulo inválido.");
  const {data:{user}}=await supabase.auth.getUser();
  if(!user){root.textContent="Sessão expirada. Entre novamente.";return;}
  let rows=[],cats=[],projects=[],editing=null;
  root.innerHTML='<section class="tasks-module workspace-module"><header class="module-header"><div><span class="eyebrow">SOP · ORGANIZAÇÃO</span><h1>'+c.title+'</h1><p>Crie, consulte, edite e organize seus registros.</p></div><button class="button button-gold" data-action="new">＋ Adicionar</button></header><div id="ws-summary" class="workspace-summary"></div><div class="workspace-toolbar"><input id="ws-search" class="field" type="search" placeholder="Pesquisar registros"><span id="ws-count"></span></div><div id="ws-list" class="workspace-content">Carregando...</div><dialog id="ws-dialog" class="task-dialog"><form id="ws-form" class="task-form"><div class="panel-heading"><h2 id="ws-title">Novo registro</h2><button type="button" class="dialog-close" data-action="close">×</button></div><div id="ws-fields" class="workspace-fields"></div><p id="ws-error" class="message" role="status"></p><div class="task-form-actions"><button type="button" class="button button-outline" data-action="close">Cancelar</button><button class="button button-gold" type="submit">Salvar</button></div></form></dialog></section>';
  const host=root.querySelector(".workspace-module"),list=host.querySelector("#ws-list"),dialog=host.querySelector("#ws-dialog"),form=host.querySelector("#ws-form");
  if(section==="goals") list.insertAdjacentHTML("afterend",'<div id="habits-root"></div>');
  const val=n=>form.elements.namedItem(n)?.value?.trim()||"";
  const input=(n,l,t,v="",x="")=>'<label class="workspace-field">'+l+'<input class="field" name="'+n+'" type="'+t+'" value="'+esc(v)+'" '+x+'></label>';
  const area=(n,l,v="")=>'<label class="workspace-field workspace-full">'+l+'<textarea class="field task-textarea" name="'+n+'">'+esc(v)+'</textarea></label>';
  const select=(n,l,opts,v)=>'<label class="workspace-field">'+l+'<select class="field" name="'+n+'">'+opts.map(o=>'<option value="'+o[0]+'" '+(o[0]===v?"selected":"")+'>'+o[1]+'</option>').join("")+'</select></label>';
  function fields(r={}) {
    if(section==="agenda")return input("title","Título","text",r.title||"","required maxlength=180")+area("description","Descrição",r.description||"")+input("starts_at","Início","datetime-local",localDT(r.starts_at),"required")+input("ends_at","Término","datetime-local",localDT(r.ends_at))+input("location","Local","text",r.location||"")+select("category","Categoria",[["personal","Pessoal"],["study","Estudos"],["work","Trabalho"],["health","Saúde"],["other","Outro"]],r.category||"personal");
    if(section==="projects")return input("name","Nome","text",r.name||"","required maxlength=160")+area("description","Descrição",r.description||"")+select("status","Status",[["planned","Planejado"],["active","Ativo"],["paused","Pausado"],["completed","Concluído"],["archived","Arquivado"]],r.status||"active")+input("start_date","Início","date",r.start_date||"")+input("target_date","Prazo","date",r.target_date||"");
    if(section==="goals")return input("title","Objetivo","text",r.title||"","required")+area("description","Descrição",r.description||"")+select("status","Status",[["active","Ativo"],["paused","Pausado"],["completed","Concluído"],["cancelled","Cancelado"]],r.status||"active")+input("target_value","Meta","number",r.target_value??"","min=0 step=any")+input("current_value","Atual","number",r.current_value??0,"min=0 step=any")+input("unit","Unidade","text",r.unit||"")+input("target_date","Prazo","date",r.target_date||"");
    if(section==="finance")return select("kind","Tipo",[["expense","Despesa"],["income","Receita"]],r.kind||"expense")+input("description","Descrição","text",r.description||"","required")+input("amount","Valor (R$)","text",r.amount??"","required placeholder=0,00")+select("category_id","Categoria",[["","Sem categoria"]].concat(cats.filter(x=>x.kind===(r.kind||"expense")).map(x=>[x.id,x.name])),r.category_id||"")+input("occurred_on","Data","date",r.occurred_on||new Date().toISOString().slice(0,10),"required")+input("payment_method","Forma de pagamento","text",r.payment_method||"")+select("project_id","Projeto vinculado",[["","Sem projeto"]].concat(projects.map(x=>[x.id,x.name])),r.project_id||"");
    return input("title","Título","text",r.title||"","required")+area("content","Anotação",r.content||"")+'<label class="workspace-check"><input type="checkbox" name="pinned" '+(r.pinned?"checked":"")+'> Fixar no topo</label>';
  }
  function localDT(v){if(!v)return "";const d=new Date(v);return Number.isNaN(d.getTime())?"":new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
  async function load(){
    if(section==="finance"){const [cq,pq]=await Promise.all([supabase.from("pos_finance_categories").select("id,name,kind").order("name"),supabase.from("pos_projects").select("id,name").order("name")]);if(cq.error)throw cq.error;if(pq.error)throw pq.error;cats=cq.data||[];projects=pq.data||[];}
    const order=section==="agenda"?"starts_at":section==="finance"?"occurred_on":section==="notes"?"updated_at":"created_at";
    let query=supabase.from(c.table).select(c.columns).order(order,{ascending:section==="agenda"||section==="finance"});
    if(section==="notes") query=query.not("title","like","SOP_WEEKLY_REFLECTION:%");
    const q=await query;
    if(q.error)throw q.error;rows=q.data||[];render();
  }
  function render(){
    const term=host.querySelector("#ws-search").value.toLocaleLowerCase("pt-BR"),shown=rows.filter(r=>JSON.stringify(r).toLocaleLowerCase("pt-BR").includes(term));
    host.querySelector("#ws-count").textContent=shown.length+" registro(s)";
    if(section==="finance"){const inc=rows.filter(r=>r.kind==="income").reduce((a,r)=>a+Number(r.amount),0),out=rows.filter(r=>r.kind==="expense").reduce((a,r)=>a+Number(r.amount),0);host.querySelector("#ws-summary").innerHTML='<article><small>Receitas</small><b>'+formatBRL(inc)+'</b></article><article><small>Despesas</small><b>'+formatBRL(out)+'</b></article><article><small>Saldo</small><b>'+formatBRL(inc-out)+'</b></article><button type="button" class="button button-outline" data-action="new-category">＋ Categoria</button>';}
    else host.querySelector("#ws-summary").innerHTML='<article><small>Total de registros</small><b>'+rows.length+'</b></article>';
    if(!shown.length){list.innerHTML='<div class="tasks-empty"><h3>Nenhum registro encontrado</h3><p>Use Adicionar para começar.</p></div>';return;}
    list.innerHTML=shown.map(r=>{
      let title="",desc="",meta="";
      if(section==="agenda"){title=r.title;desc=r.description||"";meta=dateLabel(r.starts_at)+(r.location?" · "+r.location:"");}
      if(section==="projects"){title=r.name;desc=r.description||"";meta=(r.status||"")+" · Prazo: "+(r.target_date||"não definido");}
      if(section==="goals"){title=r.title;desc=r.description||"";meta=(r.status||"")+" · "+(r.current_value??0)+(r.unit?" "+r.unit:"")+(r.target_value?" / "+r.target_value:"");}
      if(section==="finance"){title=r.description;desc=(r.kind==="income"?"Receita":"Despesa")+" · "+formatBRL(r.amount);meta=(r.occurred_on||"")+(r.payment_method?" · "+r.payment_method:"");}
      if(section==="notes"){title=r.title;desc=r.content||"";meta=(r.pinned?"★ Fixada · ":"")+(r.updated_at||r.created_at||"");}
      return '<article class="workspace-card" data-id="'+r.id+'"><div><h3>'+esc(title)+'</h3><p>'+esc(desc)+'</p><small>'+esc(meta)+'</small></div><div class="workspace-actions"><button data-action="edit">Editar</button><button data-action="delete">Excluir</button></div></article>';
    }).join("");
  }
  function open(r=null){editing=r?.id||null;form.reset();host.querySelector("#ws-title").textContent=r?"Editar registro":"Novo registro";host.querySelector("#ws-fields").innerHTML=fields(r||{});host.querySelector("#ws-error").textContent="";dialog.showModal();}
  host.addEventListener("click",async e=>{
    const b=e.target.closest("[data-action]");if(!b)return;
    if(b.dataset.action==="new")return open();
    if(b.dataset.action==="close")return dialog.close();
    if(b.dataset.action==="new-category"){const name=prompt("Nome da categoria");if(!name?.trim())return;const kind=prompt("Tipo: income para receita ou expense para despesa","expense");if(!["income","expense"].includes(kind||"")){alert("Tipo inválido.");return;}const q=await supabase.from("pos_finance_categories").insert({user_id:user.id,name:name.trim(),kind});if(q.error){alert(q.error.message);return;}await load();return;}
    const card=b.closest("[data-id]"),r=rows.find(x=>x.id===card?.dataset.id);if(!r)return;
    if(b.dataset.action==="edit")return open(r);
    if(b.dataset.action==="delete"){if(!confirm("Excluir este registro?"))return;b.disabled=true;const q=await supabase.from(c.table).delete().eq("id",r.id);if(q.error){alert(q.error.message);b.disabled=false;return;}await load();}
  });
  form.addEventListener("submit",async e=>{
    e.preventDefault();const msg=host.querySelector("#ws-error");msg.textContent="";
    try{
      let p={};
      if(section==="agenda"){p={title:val("title"),description:val("description")||null,starts_at:new Date(val("starts_at")).toISOString(),ends_at:val("ends_at")?new Date(val("ends_at")).toISOString():null,location:val("location")||null,category:val("category")};if(p.ends_at&&p.ends_at<p.starts_at)throw Error("O término deve ser posterior ao início.");}
      if(section==="projects"){p={name:val("name"),description:val("description")||null,status:val("status"),start_date:val("start_date")||null,target_date:val("target_date")||null};if(p.start_date&&p.target_date&&p.target_date<p.start_date)throw Error("O prazo não pode anteceder o início.");}
      if(section==="goals"){p={title:val("title"),description:val("description")||null,status:val("status"),target_value:val("target_value")?Number(val("target_value")):null,current_value:Number(val("current_value")||0),unit:val("unit")||null,target_date:val("target_date")||null};if(p.current_value<0||(p.target_value!==null&&p.target_value<=0))throw Error("Informe valores positivos.");}
      if(section==="finance"){p={kind:val("kind"),description:val("description"),amount:parseAmount(val("amount")),category_id:val("category_id")||null,occurred_on:val("occurred_on"),payment_method:val("payment_method")||null,project_id:val("project_id")||null};if(p.amount===null)throw Error("Informe um valor válido, por exemplo 25,90.");}
      if(section==="notes")p={title:val("title"),content:val("content"),pinned:!!form.elements.namedItem("pinned")?.checked};
      const q=editing?await supabase.from(c.table).update({...p,updated_at:new Date().toISOString()}).eq("id",editing):await supabase.from(c.table).insert({...p,user_id:user.id});
      if(q.error)throw q.error;dialog.close();await load();
    }catch(err){msg.textContent=err.message||"Não foi possível salvar.";}
  });
  host.querySelector("#ws-search").addEventListener("input",render);
  try{await load();if(section==="goals")await mountHabits(host.querySelector("#habits-root"));}catch(err){list.innerHTML='<p class="tasks-error">Falha ao carregar: '+esc(err.message)+'</p>';}
}
