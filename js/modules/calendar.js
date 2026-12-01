import { supabase } from "../supabase.js";

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad = n => String(n).padStart(2,"0");
const keyOf = d => d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const dateFromKey = key => { const [y,m,d]=key.split("-").map(Number); return new Date(y,m-1,d,12); };
const fmt = d => new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"long",year:"numeric"}).format(d);
const time = v => v ? new Intl.DateTimeFormat("pt-BR",{hour:"2-digit",minute:"2-digit"}).format(new Date(v)) : "";
const monthTitle = d => new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric"}).format(d);
const sameDay = (v,k) => v && keyOf(new Date(v))===k;

export async function mountCalendar(root) {
  const now = new Date();
  let cursor = new Date(now.getFullYear(),now.getMonth(),1,12);
  let selected = keyOf(now);
  let records = [];
  let holidays = {};
  let loading = false;

  root.innerHTML = `
    <section class="tasks-module smart-calendar">
      <header class="module-header calendar-heading">
        <div><span class="eyebrow">SOP · CENTRO DE ORGANIZAÇÃO</span><h1>Calendário</h1><p>Visualize prazos, compromissos e atividades em um só lugar.</p></div>
        <button class="button button-gold" data-cal-action="today" type="button">Hoje</button>
      </header>
      <section class="calendar-shell">
        <div class="calendar-toolbar">
          <button class="calendar-arrow" data-cal-action="prev" aria-label="Mês anterior" type="button">‹</button>
          <div class="calendar-period"><strong id="cal-month"></strong><select id="cal-month-select" aria-label="Selecionar mês"></select><select id="cal-year-select" aria-label="Selecionar ano"></select></div>
          <button class="calendar-arrow" data-cal-action="next" aria-label="Próximo mês" type="button">›</button>
        </div>
        <div class="calendar-legend"><span><i class="dot dot-event"></i>Agenda</span><span><i class="dot dot-task"></i>Tarefas</span><span><i class="dot dot-project"></i>Projetos/metas</span><span><i class="dot dot-study"></i>Estudos</span><span><i class="dot dot-finance"></i>Finanças</span></div>
        <div class="calendar-weekdays"><span>Dom</span><span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span></div>
        <div id="cal-grid" class="calendar-grid" aria-label="Dias do mês"></div>
        <p class="calendar-footnote" id="cal-status" role="status">Carregando atividades...</p>
      </section>
      <section class="calendar-day-panel">
        <header class="calendar-day-header"><div><span class="eyebrow">DETALHAMENTO DO DIA</span><h2 id="cal-day-title"></h2><p id="cal-day-subtitle"></p></div><span id="cal-day-count" class="calendar-count">0 atividades</span></header>
        <div id="cal-holiday"></div>
        <div id="cal-day-items" class="calendar-day-items"></div>
      </section>
    </section>`;

  const $ = s => root.querySelector(s);
  const categories = {event:"Agenda",task:"Tarefa",project:"Projeto",goal:"Meta",study:"Estudo",finance:"Financeiro",habit:"Hábito"};
  const classNames = {event:"event",task:"task",project:"project",goal:"project",study:"study",finance:"finance",habit:"habit"};

  function dateRange() {
    const start = new Date(cursor.getFullYear(),cursor.getMonth(),1,0,0,0);
    const end = new Date(cursor.getFullYear(),cursor.getMonth()+1,1,0,0,0);
    return {start,end,startISO:start.toISOString(),endISO:end.toISOString(),startDate:keyOf(start),endDate:keyOf(new Date(end.getTime()-86400000))};
  }
  async function loadMonth() {
    if (loading) return;
    loading = true;
    $("#cal-status").textContent = "Sincronizando módulos...";
    const {startISO,endISO,startDate,endDate}=dateRange();
    const queries = await Promise.all([
      supabase.from("pos_calendar_events").select("id,title,description,starts_at,ends_at,location,category,all_day").gte("starts_at",startISO).lt("starts_at",endISO).order("starts_at"),
      supabase.from("pos_tasks").select("id,title,description,status,priority,due_at,project_id").not("due_at","is",null).gte("due_at",startISO).lt("due_at",endISO),
      supabase.from("pos_projects").select("id,name,description,status,target_date").not("target_date","is",null).gte("target_date",startDate).lte("target_date",endDate),
      supabase.from("pos_goals").select("id,title,description,status,target_date").not("target_date","is",null).gte("target_date",startDate).lte("target_date",endDate),
      supabase.from("pos_study_sessions").select("id,title,notes,started_at,duration_minutes").gte("started_at",startISO).lt("started_at",endISO).order("started_at"),
      supabase.from("pos_finance_transactions").select("id,description,kind,amount,occurred_on").gte("occurred_on",startDate).lte("occurred_on",endDate)
    ]);
    const errors = queries.filter(q=>q.error);
    if (errors.length) {
      $("#cal-status").textContent = "Alguns módulos não puderam ser sincronizados. Verifique a conexão e tente novamente.";
      console.error("Calendário: falha ao consultar módulos",errors.map(q=>q.error));
    }
    const [events,tasks,projects,goals,studies,finance]=queries.map(q=>q.data||[]);
    records = [
      ...events.map(x=>({id:x.id,type:"event",title:x.title,description:x.description,date:keyOf(new Date(x.starts_at)),start:x.starts_at,end:x.ends_at,location:x.location,category:x.category,allDay:x.all_day})),
      ...tasks.filter(x=>x.status!=="completed"&&x.status!=="cancelled").map(x=>({id:x.id,type:"task",title:x.title,description:x.description,date:keyOf(new Date(x.due_at)),start:x.due_at,status:x.status,priority:x.priority})),
      ...projects.filter(x=>!["completed","archived"].includes(x.status)).map(x=>({id:x.id,type:"project",title:x.name,description:x.description,date:x.target_date,status:x.status})),
      ...goals.filter(x=>!["completed","cancelled"].includes(x.status)).map(x=>({id:x.id,type:"goal",title:x.title,description:x.description,date:x.target_date,status:x.status})),
      ...studies.map(x=>({id:x.id,type:"study",title:x.title,description:x.notes,date:keyOf(new Date(x.started_at)),start:x.started_at,duration:x.duration_minutes})),
      ...finance.map(x=>({id:x.id,type:"finance",title:x.description,description:(x.kind==="income"?"Receita":"Despesa")+" · "+Number(x.amount).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}),date:x.occurred_on}))
    ];
    await loadHolidays(cursor.getFullYear());
    render();
    loading=false;
    $("#cal-status").textContent = "Dados sincronizados com Agenda, Tarefas, Projetos, Metas, Estudos e Finanças.";
  }
  async function loadHolidays(year) {
    if (holidays[year]) return;
    try {
      const response=await fetch("https://brasilapi.com.br/api/feriados/v1/"+year);
      if (!response.ok) throw new Error("Feriados indisponíveis");
      const data=await response.json();
      holidays[year]=Object.fromEntries(data.map(h=>[h.date,h.name]));
    } catch(error) {
      holidays[year]={};
      console.warn("Não foi possível consultar feriados nacionais/estaduais",error);
    }
  }
  function fillSelectors() {
    $("#cal-month-select").innerHTML=Array.from({length:12},(_,i)=>'<option value="'+i+'" '+(i===cursor.getMonth()?"selected":"")+'>'+new Intl.DateTimeFormat("pt-BR",{month:"long"}).format(new Date(2020,i,1))+'</option>').join("");
    const years=Array.from({length: nineYears()},(_,i)=>cursor.getFullYear()-4+i);
    $("#cal-year-select").innerHTML=years.map(y=>'<option value="'+y+'" '+(y===cursor.getFullYear()?"selected":"")+'>'+y+'</option>').join("");
  }
  function nineYears(){return 9;}
  function dayRecords(k){return records.filter(r=>r.date===k).sort((a,b)=>(a.start||"").localeCompare(b.start||""));}
  function render() {
    $("#cal-month").textContent=monthTitle(cursor);
    fillSelectors();
    const first=new Date(cursor.getFullYear(),cursor.getMonth(),1);
    const offset=first.getDay();
    const days=new Date(cursor.getFullYear(),cursor.getMonth()+1,0).getDate();
    const prevDays=new Date(cursor.getFullYear(),cursor.getMonth(),0).getDate();
    const cells=[];
    for(let i=0;i<42;i++){
      let date, outside=false;
      if(i<offset){date=new Date(cursor.getFullYear(),cursor.getMonth()-1,prevDays-offset+i+1);outside=true;}
      else if(i>=offset+days){date=new Date(cursor.getFullYear(),cursor.getMonth()+1,i-offset-days+1);outside=true;}
      else date=new Date(cursor.getFullYear(),cursor.getMonth(),i-offset+1);
      const k=keyOf(date), items=dayRecords(k), holiday=holidays[date.getFullYear()]?.[k];
      const types=[...new Set(items.map(x=>classNames[x.type]))];
      cells.push('<button type="button" class="calendar-day '+(outside?"is-outside ":"")+(k===selected?"is-selected ":"")+(k===keyOf(now)?"is-today ":"")+'" data-cal-date="'+k+'" aria-label="'+esc(fmt(date))+(holiday?", feriado "+esc(holiday):"")+', '+items.length+' atividades"><span class="calendar-day-number">'+date.getDate()+'</span>'+(holiday?'<span class="calendar-holiday-mark" title="'+esc(holiday)+'">F</span>':"")+'<span class="calendar-dots">'+types.slice(0,4).map(t=>'<i class="dot dot-'+t+'"></i>').join("")+'</span><span class="calendar-day-count">'+(items.length?items.length:"")+'</span></button>');
    }
    const grid=$("#cal-grid");
    grid.classList.remove("calendar-enter");
    void grid.offsetWidth;
    grid.innerHTML=cells.join("");
    grid.classList.add("calendar-enter");
    renderSelected();
  }
  function renderSelected(){
    const d=dateFromKey(selected), items=dayRecords(selected), holiday=holidays[d.getFullYear()]?.[selected];
    $("#cal-day-title").textContent=fmt(d);
    $("#cal-day-subtitle").textContent=new Intl.DateTimeFormat("pt-BR",{weekday:"long"}).format(d);
    $("#cal-day-count").textContent=items.length+" "+(items.length===1?"atividade":"atividades");
    $("#cal-holiday").innerHTML=holiday?'<div class="calendar-holiday-card"><b>Feriado</b><span>'+esc(holiday)+'</span><small>Feriado identificado pela base consultada. Feriados municipais podem não estar incluídos.</small></div>':'<div class="calendar-no-holiday">Nenhum feriado nacional identificado para esta data. Feriados estaduais e municipais podem não estar incluídos.</div>';
    if(!items.length){$("#cal-day-items").innerHTML='<div class="tasks-empty"><h3>Nenhuma atividade registrada</h3><p>Não há eventos ou prazos cadastrados para este dia.</p></div>';return;}
    $("#cal-day-items").innerHTML=items.map(item=>'<article class="calendar-activity activity-'+classNames[item.type]+'"><span class="calendar-activity-time">'+(item.allDay?"Dia inteiro":time(item.start)||"Prazo")+'</span><div class="calendar-activity-main"><div class="calendar-activity-title"><b>'+esc(item.title)+'</b><span>'+categories[item.type]+'</span></div>'+(item.description?'<p>'+esc(item.description)+'</p>':"")+(item.location?'<small>⌖ '+esc(item.location)+'</small>':"")+(item.end?'<small>Até '+time(item.end)+'</small>':"")+(item.status?'<small>Status: '+esc(item.status)+'</small>':"")+(item.duration?'<small>'+item.duration+' min de estudo</small>':"")+'</div></article>').join("");
  }
  root.addEventListener("click",e=>{
    const b=e.target.closest("[data-cal-action],[data-cal-date]");
    if(!b)return;
    if(b.dataset.calDate){selected=b.dataset.calDate;if(dateFromKey(selected).getMonth()!==cursor.getMonth()){const d=dateFromKey(selected);cursor=new Date(d.getFullYear(),d.getMonth(),1,12);loadMonth();}else renderSelected();render();return;}
    const action=b.dataset.calAction;
    if(action==="today"){cursor=new Date(now.getFullYear(),now.getMonth(),1,12);selected=keyOf(now);loadMonth();}
    if(action==="prev"||action==="next"){const direction=action==="prev"?-1:1;cursor=new Date(cursor.getFullYear(),cursor.getMonth()+direction,1,12);selected=keyOf(new Date(cursor.getFullYear(),cursor.getMonth(),Math.min(dateFromKey(selected).getDate(),new Date(cursor.getFullYear(),cursor.getMonth()+1,0).getDate()),12));loadMonth();}
  });
  $("#cal-month-select").addEventListener("change",e=>{cursor=new Date(cursor.getFullYear(),Number(e.target.value),1,12);selected=keyOf(cursor);loadMonth();});
  $("#cal-year-select").addEventListener("change",e=>{cursor=new Date(Number(e.target.value),cursor.getMonth(),1,12);selected=keyOf(cursor);loadMonth();});
  await loadMonth();
}
