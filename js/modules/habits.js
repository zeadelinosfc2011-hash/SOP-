import { supabase } from "../supabase.js";
import { escapeHTML } from "./workspace-utils.mjs";

export async function mountHabits(root) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user){root.textContent="Sessão expirada.";return;}
  const localDay=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);};
  root.innerHTML='<section class="workspace-habits"><div class="panel-heading"><div><span class="eyebrow">CONSISTÊNCIA</span><h2>Hábitos</h2><p>Marque o que foi realizado hoje.</p></div><button type="button" class="button button-outline" id="habit-new">＋ Novo hábito</button></div><div id="habit-list">Carregando hábitos...</div></section>';
  const list=root.querySelector("#habit-list");
  async function load(){
    const q=await supabase.from("pos_habits").select("id,name,description,frequency,active").eq("active",true).order("created_at",{ascending:false});
    if(q.error){list.textContent="Não foi possível carregar hábitos: "+q.error.message;return;}
    const habits=q.data||[],day=localDay();
    const entries=habits.length?await supabase.from("pos_habit_entries").select("id,habit_id,completed").eq("entry_date",day).eq("user_id",user.id):{data:[],error:null};
    if(entries.error){list.textContent="Não foi possível carregar os registros: "+entries.error.message;return;}
    const done=new Set((entries.data||[]).filter(x=>x.completed).map(x=>x.habit_id));
    if(!habits.length){list.innerHTML='<p class="tasks-empty">Nenhum hábito ativo. Crie um para começar.</p>';return;}
    list.innerHTML=habits.map(h=>'<article class="workspace-card" data-habit="'+h.id+'"><div><h3>'+escapeHTML(h.name)+'</h3><p>'+escapeHTML(h.description||"")+'</p><small>'+({daily:"Diário",weekly:"Semanal",custom:"Personalizado"}[h.frequency]||"Personalizado")+' · '+(done.has(h.id)?"Concluído hoje":"Pendente hoje")+'</small></div><div class="workspace-actions"><button type="button" data-habit-action="toggle">'+(done.has(h.id)?"Desmarcar":"Concluir hoje")+'</button><button type="button" data-habit-action="pause">Desativar</button></div></article>').join("");
  }
  root.querySelector("#habit-new").addEventListener("click",async()=>{
    const name=prompt("Nome do hábito");if(!name?.trim())return;
    const frequency=prompt("Frequência: daily, weekly ou custom","daily");
    if(!["daily","weekly","custom"].includes(frequency||"")){alert("Use daily, weekly ou custom.");return;}
    const {error}=await supabase.from("pos_habits").insert({user_id:user.id,name:name.trim(),frequency,active:true});
    if(error){alert("Não foi possível criar: "+error.message);return;}await load();
  });
  root.addEventListener("click",async e=>{
    const b=e.target.closest("[data-habit-action]");if(!b)return;
    const card=b.closest("[data-habit]"),habitId=card.dataset.habit,day=localDay();b.disabled=true;
    if(b.dataset.habitAction==="pause"){
      if(!confirm("Desativar este hábito? O histórico será preservado.")){b.disabled=false;return;}
      const {error}=await supabase.from("pos_habits").update({active:false,updated_at:new Date().toISOString()}).eq("id",habitId);
      if(error){alert(error.message);b.disabled=false;return;}await load();return;
    }
    const q=await supabase.from("pos_habit_entries").select("id,completed").eq("habit_id",habitId).eq("entry_date",day).maybeSingle();
    if(q.error){alert(q.error.message);b.disabled=false;return;}
    let result;
    if(q.data)result=await supabase.from("pos_habit_entries").update({completed:!q.data.completed}).eq("id",q.data.id);
    else result=await supabase.from("pos_habit_entries").insert({user_id:user.id,habit_id:habitId,entry_date:day,completed:true});
    if(result.error){alert(result.error.message);b.disabled=false;return;}await load();
  });
  await load();
}
