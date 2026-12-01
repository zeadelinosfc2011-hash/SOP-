import { supabase } from "../supabase.js";

const METHODS = {
  recall: {
    label: "Recordação ativa",
    intro: "Feche o material e tente recuperar o conteúdo sem consultar. Depois, confira o que esqueceu.",
    steps: ["Leia um trecho curto.", "Escreva o que lembra sem olhar.", "Confira e corrija as lacunas."]
  },
  feynman: {
    label: "Técnica Feynman",
    intro: "Ensine o conceito como se explicasse para alguém que está vendo o assunto pela primeira vez.",
    steps: ["Escolha um conceito.", "Explique com palavras simples.", "Volte aos pontos que ficaram confusos."]
  },
  spaced: {
    label: "Revisão espaçada",
    intro: "Retome o conteúdo em intervalos crescentes para fortalecer a lembrança ao longo do tempo.",
    steps: ["Faça uma revisão inicial.", "Retome no dia seguinte.", "Revise novamente após alguns dias."]
  },
  practice: {
    label: "Prática deliberada",
    intro: "Treine uma habilidade específica, observe os erros e ajuste a estratégia antes de tentar novamente.",
    steps: ["Escolha um exercício objetivo.", "Resolva sem consultar a resposta.", "Analise o erro e tente novamente."]
  }
};

const esc = value => String(value || "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clock = seconds => [Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(n=>String(n).padStart(2,"0")).join(":");

export async function mountStudies(root) {
  const auth = await supabase.auth.getUser();
  const user = auth.data && auth.data.user;
  if (!user) {
    root.innerHTML = '<section class="study-panel">Entre novamente para acessar seus estudos.</section>';
    return;
  }

  root.innerHTML = [
    '<section class="study-module">',
    '<header class="study-hero"><div class="study-hero-copy"><span class="study-kicker">APRENDIZADO INTENCIONAL</span><h1>Estude para compreender.<br><em>Evolua para aplicar.</em></h1><p>Organize disciplinas, pratique com método e acompanhe seu desenvolvimento.</p></div><div class="study-hero-art" aria-hidden="true"><span>∑</span><i>APRENDER</i><b>01</b></div></header>',
    '<section class="study-stats"><article><span>Tempo acumulado</span><strong id="st-total">0h 00min</strong><small>Tempo registrado</small></article><article><span>Sessões concluídas</span><strong id="st-count">0</strong><small>Blocos de aprendizagem</small></article><article><span>Disciplinas</span><strong id="st-subjects">0</strong><small>Áreas em desenvolvimento</small></article></section>',
    '<div class="study-layout"><div class="study-main-column">',
    '<section class="study-panel study-focus-panel"><div class="study-section-heading"><div><span class="study-kicker">SALA DE FOCO</span><h2>Sessão de estudo</h2><p>Escolha uma disciplina e registre seu progresso.</p></div><span class="study-live-dot" id="st-status">● PRONTO</span></div>',
    '<div class="study-session-fields"><label>Disciplina<select id="st-subject"><option value="">Cadastre uma disciplina primeiro</option></select></label><label>O que você vai estudar?<input id="st-title" maxlength="180" placeholder="Ex.: Funções do 1º grau"></label></div>',
    '<div class="study-timer-card"><div class="study-timer-label">TEMPO DE CONCENTRAÇÃO</div><div class="study-clock" id="st-clock">00:00:00</div><div class="study-timer-track"><span id="st-progress"></span></div><div class="study-timer-controls"><button id="st-start" class="study-btn study-btn-primary" type="button">▶ Iniciar sessão</button><button id="st-pause" class="study-btn" type="button" disabled>Pausar</button><button id="st-finish" class="study-btn study-btn-finish" type="button" disabled>Concluir e salvar</button></div><p id="st-message" class="study-feedback" role="status" aria-live="polite"></p></div>',
    '<label class="study-notes-label" for="st-notes">Anotações desta sessão <span>opcional</span></label><textarea id="st-notes" rows="3" maxlength="1500" placeholder="O que aprendeu? Quais dúvidas ficaram?"></textarea></section>',
    '<section class="study-panel"><div class="study-section-heading"><div><span class="study-kicker">SEU MAPA DE CONHECIMENTO</span><h2>Minhas disciplinas</h2><p>Separe os assuntos por área de estudo.</p></div><span class="study-heading-symbol">▤</span></div>',
    '<form id="st-form" class="study-add-form"><label class="study-add-input">Nova disciplina<input id="st-name" maxlength="120" placeholder="Ex.: Matemática" required></label><label class="study-add-input">Descrição <span>opcional</span><input id="st-description" maxlength="500" placeholder="Ex.: Álgebra, funções e geometria"></label><button class="study-btn study-btn-primary" type="submit">+ Adicionar</button></form><div id="st-list" class="study-subject-grid"></div></section>',
    '<section class="study-panel"><div class="study-section-heading"><div><span class="study-kicker">HISTÓRICO</span><h2>Últimas sessões</h2><p>Veja o que você já construiu.</p></div><span class="study-heading-symbol">◷</span></div><div id="st-history" class="study-history"></div></section>',
    '</div><aside class="study-side-column"><section class="study-panel study-method-panel"><span class="study-kicker">APRENDA A APRENDER</span><h2>Métodos de estudo</h2><p class="study-panel-intro">Escolha uma técnica para experimentar na próxima sessão.</p><div class="study-method-tabs" role="tablist" aria-label="Métodos de estudo"><button type="button" class="active" data-method="recall">Recordação ativa</button><button type="button" data-method="feynman">Técnica de Feynman</button><button type="button" data-method="spaced">Revisão espaçada</button><button type="button" data-method="practice">Prática deliberada</button></div><div id="st-method-content" class="study-method-content"></div></section>',
    '<section class="study-panel study-tip-panel"><span class="study-kicker">PRINCÍPIO DE APRENDIZAGEM</span><div class="study-tip-mark">“</div><h3>Não confunda reconhecer uma resposta com saber produzi-la.</h3><p>O aprendizado fica mais sólido quando você recupera a informação, explica com suas palavras e aplica em situações novas.</p></section></aside></div></section>'
  ].join("");

  const $ = selector => root.querySelector(selector);
  let subjects = [];
  let sessions = [];
  let elapsed = 0;
  let startedAt = null;
  let sessionStartedAt = null;
  let ticker = null;
  let running = false;

  function message(text, error) {
    $("#st-message").textContent = text;
    $("#st-message").classList.toggle("error", !!error);
  }

  function renderMethod(key) {
    const method = METHODS[key];
    $("#st-method-content").innerHTML = '<h3>'+esc(method.label)+'</h3><p>'+esc(method.intro)+'</p><ol>'+method.steps.map(step=>'<li>'+esc(step)+'</li>').join("")+'</ol>';
    root.querySelectorAll("[data-method]").forEach(button => {
      const active = button.dataset.method === key;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
  }

  root.querySelectorAll("[data-method]").forEach(button => button.addEventListener("click",()=>renderMethod(button.dataset.method)));
  renderMethod("recall");

  function updateClock() {
    const seconds = elapsed + (running && startedAt ? Math.floor((Date.now()-startedAt)/1000) : 0);
    $("#st-clock").textContent = clock(seconds);
    $("#st-progress").style.width = (seconds % 1500 / 1500 * 100) + "%";
  }

  function timerButtons() {
    $("#st-start").disabled = running;
    $("#st-pause").disabled = !running;
    $("#st-finish").disabled = !running && elapsed === 0;
    $("#st-start").textContent = elapsed ? "▶ Continuar" : "▶ Iniciar sessão";
    $("#st-status").textContent = running ? "● EM FOCO" : "● PRONTO";
    $("#st-status").classList.toggle("is-running", running);
  }

  $("#st-start").addEventListener("click",()=>{
    if (!$("#st-subject").value) return message("Escolha ou cadastre uma disciplina antes de iniciar.",true);
    if (!$("#st-title").value.trim()) { message("Dê um nome ao assunto desta sessão.",true); $("#st-title").focus(); return; }
    if (!sessionStartedAt) sessionStartedAt = Date.now();
    running = true;
    startedAt = Date.now();
    ticker = window.setInterval(updateClock,1000);
    message("Sessão em andamento. Concentre-se em uma tarefa por vez.");
    timerButtons();
    updateClock();
  });

  $("#st-pause").addEventListener("click",()=>{
    if (!running) return;
    elapsed += Math.floor((Date.now()-startedAt)/1000);
    running = false;
    startedAt = null;
    clearInterval(ticker);
    ticker = null;
    updateClock();
    timerButtons();
    message("Sessão pausada. Você pode continuar quando quiser.");
  });

  $("#st-finish").addEventListener("click",async()=>{
    if (running) {
      elapsed += Math.floor((Date.now()-startedAt)/1000);
      running = false;
      startedAt = null;
      clearInterval(ticker);
      ticker = null;
    }
    const subjectId = $("#st-subject").value;
    const title = $("#st-title").value.trim();
    if (!subjectId || !title) { message("Escolha uma disciplina e informe o assunto.",true); timerButtons(); return; }
    $("#st-finish").disabled = true;
    try {
      const {error} = await supabase.from("pos_study_sessions").insert({
        user_id:user.id,
        subject_id:subjectId,
        title:title,
        notes:$("#st-notes").value.trim() || null,
        started_at:new Date(sessionStartedAt || Date.now()).toISOString(),
        duration_minutes:Math.max(1,Math.round(elapsed/60))
      });
      if (error) throw error;
      elapsed = 0;
      sessionStartedAt = null;
      $("#st-title").value = "";
      $("#st-notes").value = "";
      updateClock();
      message("Sessão salva no seu histórico.");
      await loadData();
    } catch (error) {
      message("Não foi possível salvar a sessão. Verifique sua conexão e tente novamente.",true);
    }
    timerButtons();
  });

  $("#st-form").addEventListener("submit",async event=>{
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try {
      const {error} = await supabase.from("pos_study_subjects").insert({
        user_id:user.id,
        name:$("#st-name").value.trim(),
        description:$("#st-description").value.trim() || null
      });
      if (error) throw error;
      $("#st-name").value = "";
      $("#st-description").value = "";
      await loadData();
    } catch (error) {
      $("#st-list").innerHTML = '<p class="study-feedback error">Não foi possível adicionar a disciplina. Tente novamente.</p>';
    }
    button.disabled = false;
  });

  $("#st-list").addEventListener("click",async event=>{
    const choose = event.target.closest("[data-choose]");
    const remove = event.target.closest("[data-remove]");
    if (choose) {
      $("#st-subject").value = choose.dataset.choose;
      $("#st-title").focus();
      $(".study-focus-panel").scrollIntoView({behavior:"smooth",block:"start"});
    }
    if (remove) {
      const subject = subjects.find(item=>item.id===remove.dataset.remove);
      if (!subject || !confirm('Excluir a disciplina "'+subject.name+'"? As sessões registradas serão preservadas.')) return;
      remove.disabled = true;
      const {error} = await supabase.from("pos_study_subjects").delete().eq("id",subject.id).eq("user_id",user.id);
      if (error) message("Não foi possível excluir a disciplina vinculada a sessões.",true);
      else await loadData();
    }
  });

  async function loadData() {
    const [subjectResult,sessionResult] = await Promise.all([
      supabase.from("pos_study_subjects").select("id,name,description,created_at").eq("user_id",user.id).order("created_at",{ascending:true}),
      supabase.from("pos_study_sessions").select("id,subject_id,title,started_at,duration_minutes").eq("user_id",user.id).order("started_at",{ascending:false}).limit(30)
    ]);
    if (subjectResult.error || sessionResult.error) {
      $("#st-list").innerHTML = '<p class="study-feedback error">Não foi possível carregar os dados. Atualize a página e tente novamente.</p>';
      return;
    }
    subjects = subjectResult.data || [];
    sessions = sessionResult.data || [];
    const selected = $("#st-subject").value;
    $("#st-subject").innerHTML = subjects.length ? '<option value="">Selecione uma disciplina</option>'+subjects.map(s=>'<option value="'+s.id+'">'+esc(s.name)+'</option>').join("") : '<option value="">Cadastre uma disciplina primeiro</option>';
    if (subjects.some(s=>s.id===selected)) $("#st-subject").value = selected;

    const total = sessions.reduce((sum,s)=>sum+Number(s.duration_minutes||0),0);
    $("#st-total").textContent = Math.floor(total/60)+"h "+String(total%60).padStart(2,"0")+"min";
    $("#st-count").textContent = String(sessions.length);
    $("#st-subjects").textContent = String(subjects.length);

    $("#st-list").innerHTML = subjects.length ? subjects.map((subject,index)=>{
      const related = sessions.filter(s=>s.subject_id===subject.id);
      const minutes = related.reduce((sum,s)=>sum+Number(s.duration_minutes||0),0);
      return '<article class="study-subject-card"><div class="study-subject-icon">'+String(index+1).padStart(2,"0")+'</div><div class="study-subject-info"><h3>'+esc(subject.name)+'</h3><p>'+esc(subject.description||"Construa seu domínio deste assunto.")+'</p><small>'+related.length+' sessões · '+minutes+' min registrados</small></div><div class="study-subject-actions"><button type="button" data-choose="'+subject.id+'">Estudar →</button><button type="button" class="study-delete" data-remove="'+subject.id+'" aria-label="Excluir '+esc(subject.name)+'">×</button></div></article>';
    }).join("") : '<div class="study-empty-inline"><b>Seu mapa começa aqui.</b><span>Adicione sua primeira disciplina acima para organizar os assuntos.</span></div>';

    $("#st-history").innerHTML = sessions.length ? sessions.slice(0,8).map(session=>{
      const subject = subjects.find(s=>s.id===session.subject_id);
      const date = new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"short"}).format(new Date(session.started_at));
      return '<article class="study-history-item"><span class="study-history-icon">✓</span><div><b>'+esc(session.title)+'</b><small>'+esc(subject ? subject.name : "Disciplina removida")+' · '+date+'</small></div><strong>'+session.duration_minutes+' min</strong></article>';
    }).join("") : '<div class="study-empty-inline">Suas sessões concluídas aparecerão aqui.</div>';
  }

  await loadData();
  timerButtons();
  updateClock();
}
