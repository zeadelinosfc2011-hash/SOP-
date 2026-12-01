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
    '<section class="study-stats"><article><span>Tempo acumulado</span><strong id="st-total">0s</strong><small>Tempo registrado</small></article><article><span>Sessões concluídas</span><strong id="st-count">0</strong><small>Blocos de aprendizagem</small></article><article><span>Disciplinas</span><strong id="st-subjects">0</strong><small>Áreas em desenvolvimento</small></article></section>',
    '<nav class="study-main-tabs" role="tablist" aria-label="Seções de estudo"><button type="button" class="active" data-study-tab="sessions" role="tab" aria-selected="true">Meu espaço de estudo</button><button type="button" data-study-tab="materials" role="tab" aria-selected="false">Fotos e arquivos</button></nav>',
    '<div class="study-layout"><div class="study-main-column">',
    '<section class="study-panel study-focus-panel"><div class="study-section-heading"><div><span class="study-kicker">SALA DE FOCO</span><h2>Sessão de estudo</h2><p>Escolha uma disciplina e registre seu progresso.</p></div><span class="study-live-dot" id="st-status">● PRONTO</span></div>',
    '<div class="study-session-fields"><label>Disciplina<select id="st-subject"><option value="">Cadastre uma disciplina primeiro</option></select></label><label>O que você vai estudar?<input id="st-title" maxlength="180" placeholder="Ex.: Funções do 1º grau"></label></div>',
    '<div class="study-timer-card"><div class="study-timer-label">TEMPO DE CONCENTRAÇÃO</div><div class="study-clock" id="st-clock">00:00:00</div><div class="study-timer-track"><span id="st-progress"></span></div><div class="study-timer-controls"><button id="st-start" class="study-btn study-btn-primary" type="button">▶ Iniciar sessão</button><button id="st-pause" class="study-btn" type="button" disabled>Pausar</button><button id="st-finish" class="study-btn study-btn-finish" type="button" disabled>Concluir e salvar</button></div><p id="st-message" class="study-feedback" role="status" aria-live="polite"></p></div>',
    '<label class="study-notes-label" for="st-notes">Anotações desta sessão <span>opcional</span></label><textarea id="st-notes" rows="3" maxlength="1500" placeholder="O que aprendeu? Quais dúvidas ficaram?"></textarea></section>',
    '<section class="study-panel"><div class="study-section-heading"><div><span class="study-kicker">SEU MAPA DE CONHECIMENTO</span><h2>Minhas disciplinas</h2><p>Separe os assuntos por área de estudo.</p></div><span class="study-heading-symbol">▤</span></div>',
    '<form id="st-form" class="study-add-form"><label class="study-add-input">Nova disciplina<input id="st-name" maxlength="120" placeholder="Ex.: Matemática" required></label><label class="study-add-input">Descrição <span>opcional</span><input id="st-description" maxlength="500" placeholder="Ex.: Álgebra, funções e geometria"></label><button class="study-btn study-btn-primary" type="submit">+ Adicionar</button></form><p id="st-subject-message" class="study-feedback" role="status" aria-live="polite"></p><div id="st-list" class="study-subject-grid"></div></section>',
    '<section class="study-panel"><div class="study-section-heading"><div><span class="study-kicker">HISTÓRICO</span><h2>Últimas sessões</h2><p>Veja o que você já construiu.</p></div><div class="study-history-tools"><button type="button" id="st-clear-history" class="study-btn study-btn-danger">Limpar histórico</button><span class="study-heading-symbol">◷</span></div></div><div id="st-history" class="study-history"></div></section>',
    '</div>',
    '<section class="study-panel study-materials-panel" id="study-materials-panel" hidden><div class="study-section-heading"><div><span class="study-kicker">BIBLIOTECA PESSOAL</span><h2>Meus materiais</h2><p>Guarde fotos do caderno, apostilas, PDFs e outros arquivos de estudo.</p></div><span class="study-heading-symbol">▧</span></div><form id="st-material-form" class="study-material-form"><label>Vincular a uma disciplina<select id="st-material-subject"><option value="">Material geral</option></select></label><label>Selecionar fotos ou arquivos<input id="st-material-files" type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,application/pdf,text/plain,.doc,.docx,.ppt,.pptx,.xls,.xlsx"></label><small>Até 15 MB por arquivo. Formatos: imagens, PDF, documentos, apresentações e planilhas.</small><button class="study-btn study-btn-primary" type="submit">＋ Enviar materiais</button><p id="st-material-message" class="study-feedback" role="status" aria-live="polite"></p></form><div class="study-material-toolbar"><b>Arquivos salvos</b><span id="st-material-count">Carregando...</span></div><div id="st-material-list" class="study-material-grid"><div class="study-empty-inline">Carregando materiais...</div></div></section>',
    '<aside class="study-side-column"><section class="study-panel study-method-panel"><span class="study-kicker">APRENDA A APRENDER</span><h2>Métodos de estudo</h2><p class="study-panel-intro">Escolha uma técnica para experimentar na próxima sessão.</p><div class="study-method-tabs" role="tablist" aria-label="Métodos de estudo"><button type="button" class="active" data-method="recall">Recordação ativa</button><button type="button" data-method="feynman">Técnica de Feynman</button><button type="button" data-method="spaced">Revisão espaçada</button><button type="button" data-method="practice">Prática deliberada</button></div><div id="st-method-content" class="study-method-content"></div></section>',
    '<section class="study-panel study-tip-panel"><span class="study-kicker">PRINCÍPIO DE APRENDIZAGEM</span><div class="study-tip-mark">“</div><h3>Não confunda reconhecer uma resposta com saber produzi-la.</h3><p>O aprendizado fica mais sólido quando você recupera a informação, explica com suas palavras e aplica em situações novas.</p></section></aside></div></section>'
  ].join("");

  const $ = selector => root.querySelector(selector);
  const sessionMain = root.querySelector(".study-main-column");
  const sessionSide = root.querySelector(".study-side-column");
  const materialsPanel = $("#study-materials-panel");
  root.querySelectorAll("[data-study-tab]").forEach(tab => tab.addEventListener("click", () => {
    const showMaterials = tab.dataset.studyTab === "materials";
    root.querySelectorAll("[data-study-tab]").forEach(item => {
      const active = item === tab;
      item.classList.toggle("active", active);
      item.setAttribute("aria-selected", String(active));
    });
    sessionMain.hidden = showMaterials;
    sessionSide.hidden = showMaterials;
    materialsPanel.hidden = !showMaterials;
    if (showMaterials) loadMaterials();
  }));

  let subjects = [];
  let sessions = [];
  let elapsedMs = 0;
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

  function elapsedSeconds() { return Math.floor((elapsedMs + (running && startedAt ? Date.now() - startedAt : 0)) / 1000); }
  function formatDuration(totalSeconds) {
    const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;
    if (hours > 0) return hours + "h " + String(minutes).padStart(2,"0") + "min " + String(remainder).padStart(2,"0") + "s";
    if (minutes > 0) return minutes + "min " + String(remainder).padStart(2,"0") + "s";
    return seconds + "s";
  }
  function updateClock() {
    const seconds = elapsedSeconds();
    $("#st-clock").textContent = clock(seconds);
    $("#st-progress").style.width = (seconds % 1500 / 1500 * 100) + "%";
  }

  function timerButtons() {
    $("#st-start").disabled = running;
    $("#st-pause").disabled = !running;
    $("#st-finish").disabled = !running && elapsedSeconds() === 0;
    $("#st-start").textContent = elapsedMs ? "▶ Continuar" : "▶ Iniciar sessão";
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
    elapsedMs += Date.now()-startedAt;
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
      elapsedMs += Date.now()-startedAt;
      running = false;
      startedAt = null;
      clearInterval(ticker);
      ticker = null;
    }
    const durationSeconds = elapsedSeconds();
    const subjectId = $("#st-subject").value;
    const title = $("#st-title").value.trim();
    if (!subjectId || !title) { message("Escolha uma disciplina e informe o assunto.",true); timerButtons(); return; }
    if (durationSeconds < 1) { message("A sessão precisa ter pelo menos 1 segundo para ser salva.",true); timerButtons(); return; }
    $("#st-finish").disabled = true;
    try {
      const {error} = await supabase.from("pos_study_sessions").insert({
        user_id:user.id,
        subject_id:subjectId,
        title:title,
        notes:$("#st-notes").value.trim() || null,
        started_at:new Date(sessionStartedAt || Date.now()).toISOString(),
        duration_seconds:durationSeconds,
        duration_minutes:Math.max(1,Math.ceil(durationSeconds/60))
      });
      if (error) throw error;
      elapsedMs = 0;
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
      $("#st-subject-message").textContent = "Disciplina cadastrada.";
      $("#st-subject-message").classList.remove("error");
      await loadData();
    } catch (error) {
      console.error("SOP study subject insert error:", error);
      const duplicate = error?.code === "23505";
      $("#st-subject-message").textContent = duplicate ? "Esta disciplina já está cadastrada." : (error?.message || "Não foi possível cadastrar a disciplina. Verifique os dados e tente novamente.");
      $("#st-subject-message").classList.add("error");
    } finally {
      button.disabled = false;
    }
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

  $("#st-clear-history").addEventListener("click", async () => {
    if (running) { message("Pause ou conclua a sessão atual antes de limpar o histórico.", true); return; }
    if (!sessions.length) { message("O histórico já está vazio."); return; }
    if (!confirm("Apagar todas as sessões e zerar as estatísticas? Disciplinas e arquivos serão preservados. Esta ação não pode ser desfeita.")) return;
    const button = $("#st-clear-history"); button.disabled = true;
    try {
      const { error } = await supabase.from("pos_study_sessions").delete().eq("user_id", user.id);
      if (error) throw error;
      elapsedMs = 0; sessionStartedAt = null; updateClock(); timerButtons();
      message("Histórico apagado. Disciplinas e arquivos foram preservados."); await loadData();
    } catch (error) { message("Não foi possível limpar o histórico. " + (error?.message || ""), true); }
    finally { button.disabled = false; }
  });

  async function loadData() {
    const [subjectResult,sessionResult] = await Promise.all([
      supabase.from("pos_study_subjects").select("id,name,description,created_at").eq("user_id",user.id).order("created_at",{ascending:true}),
      supabase.from("pos_study_sessions").select("id,subject_id,title,started_at,duration_minutes,duration_seconds").eq("user_id",user.id).order("started_at",{ascending:false})
    ]);
    if (subjectResult.error || sessionResult.error) {
      $("#st-list").innerHTML = '<p class="study-feedback error">Não foi possível carregar os dados. Atualize a página e tente novamente.</p>';
      return;
    }
    subjects = subjectResult.data || [];
    if (typeof refreshMaterialSubjects === "function") refreshMaterialSubjects();
    sessions = sessionResult.data || [];
    const selected = $("#st-subject").value;
    $("#st-subject").innerHTML = subjects.length ? '<option value="">Selecione uma disciplina</option>'+subjects.map(s=>'<option value="'+s.id+'">'+esc(s.name)+'</option>').join("") : '<option value="">Cadastre uma disciplina primeiro</option>';
    if (subjects.some(s=>s.id===selected)) $("#st-subject").value = selected;

    const totalSeconds = sessions.reduce((sum,s)=>sum+Number(s.duration_seconds ?? Number(s.duration_minutes||0)*60),0);
    $("#st-total").textContent = formatDuration(totalSeconds);
    $("#st-count").textContent = String(sessions.length);
    $("#st-subjects").textContent = String(subjects.length);

    $("#st-list").innerHTML = subjects.length ? subjects.map((subject,index)=>{
      const related = sessions.filter(s=>s.subject_id===subject.id);
      const seconds = related.reduce((sum,s)=>sum+Number(s.duration_seconds ?? Number(s.duration_minutes||0)*60),0);
      return '<article class="study-subject-card"><div class="study-subject-icon">'+String(index+1).padStart(2,"0")+'</div><div class="study-subject-info"><h3>'+esc(subject.name)+'</h3><p>'+esc(subject.description||"Construa seu domínio deste assunto.")+'</p><small>'+related.length+' sessões · '+formatDuration(seconds)+' registrados</small></div><div class="study-subject-actions"><button type="button" data-choose="'+subject.id+'">Estudar →</button><button type="button" class="study-delete" data-remove="'+subject.id+'" aria-label="Excluir '+esc(subject.name)+'">×</button></div></article>';
    }).join("") : '<div class="study-empty-inline"><b>Seu mapa começa aqui.</b><span>Adicione sua primeira disciplina acima para organizar os assuntos.</span></div>';

    $("#st-history").innerHTML = sessions.length ? sessions.slice(0,8).map(session=>{
      const subject = subjects.find(s=>s.id===session.subject_id);
      const date = new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"short"}).format(new Date(session.started_at));
      return '<article class="study-history-item"><span class="study-history-icon">✓</span><div><b>'+esc(session.title)+'</b><small>'+esc(subject ? subject.name : "Disciplina removida")+' · '+date+'</small></div><strong>'+formatDuration(session.duration_seconds ?? Number(session.duration_minutes||0)*60)+'</strong></article>';
    }).join("") : '<div class="study-empty-inline">Suas sessões concluídas aparecerão aqui.</div>';
  }


  const MATERIAL_BUCKET = "sop-study-materials";
  const MAX_FILE_SIZE = 15 * 1024 * 1024;
  const mimeByExtension = {pdf:"application/pdf",txt:"text/plain",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",heic:"image/heic",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",ppt:"application/vnd.ms-powerpoint",pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",xls:"application/vnd.ms-excel",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"};
  const getFileMime = file => file.type || mimeByExtension[file.name.split(".").pop().toLowerCase()] || "";
  const allowedMime = new Set([
    "image/jpeg","image/png","image/webp","image/heic","application/pdf","text/plain",
    "application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-powerpoint","application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  ]);
  const fileInput = $("#st-material-files");
  const materialForm = $("#st-material-form");
  const materialMessage = $("#st-material-message");

  function formatBytes(bytes) {
    if (bytes < 1024 * 1024) return Math.max(1,Math.round(bytes/1024)) + " KB";
    return (bytes/(1024*1024)).toFixed(1).replace(".",",") + " MB";
  }
  function materialType(mime) {
    if (mime.startsWith("image/")) return "Imagem";
    if (mime === "application/pdf") return "PDF";
    if (mime.includes("word") || mime === "application/msword") return "Documento";
    if (mime.includes("presentation") || mime.includes("powerpoint")) return "Apresentação";
    if (mime.includes("sheet") || mime.includes("excel")) return "Planilha";
    return "Arquivo";
  }
  async function loadMaterials() {
    $("#st-material-list").innerHTML = '<div class="study-empty-inline">Carregando materiais...</div>';
    const {data,error} = await supabase.from("pos_study_materials")
      .select("id,subject_id,title,storage_path,mime_type,size_bytes,created_at")
      .eq("user_id",user.id).order("created_at",{ascending:false});
    if (error) {
      $("#st-material-list").innerHTML = '<div class="study-empty-inline">Não foi possível carregar os materiais. Atualize a página e tente novamente.</div>';
      $("#st-material-count").textContent = "Falha ao carregar";
      return;
    }
    const materials = data || [];
    $("#st-material-count").textContent = materials.length + (materials.length === 1 ? " arquivo" : " arquivos");
    if (!materials.length) {
      $("#st-material-list").innerHTML = '<div class="study-empty-inline"><b>Sua biblioteca está vazia.</b><span>Adicione fotos das anotações ou arquivos para reuni-los aqui.</span></div>';
      return;
    }
    const signed = await Promise.all(materials.map(async item => {
      const result = await supabase.storage.from(MATERIAL_BUCKET).createSignedUrl(item.storage_path,3600);
      return {...item,url:result.data?.signedUrl || null};
    }));
    $("#st-material-list").innerHTML = signed.map(item => {
      const subject = subjects.find(s=>s.id===item.subject_id);
      const image = item.mime_type.startsWith("image/") && item.url;
      const date = new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(item.created_at));
      return '<article class="study-material-card"><div class="study-material-preview">'+(image ? '<img src="'+esc(item.url)+'" alt="Prévia de '+esc(item.title)+'" loading="lazy">' : '<span>'+ (item.mime_type === "application/pdf" ? "PDF" : "▤") +'</span>')+'</div><div class="study-material-info"><b>'+esc(item.title)+'</b><small>'+esc(subject?.name || "Material geral")+' · '+materialType(item.mime_type)+' · '+formatBytes(Number(item.size_bytes))+'</small><small>'+date+'</small><div class="study-material-actions">'+(item.url ? '<a href="'+esc(item.url)+'" target="_blank" rel="noopener">Abrir arquivo</a>' : '<span>Prévia indisponível</span>')+'<button type="button" data-material-delete="'+item.id+'">Excluir</button></div></div></article>';
    }).join("");
  }

  materialForm.addEventListener("submit",async event => {
    event.preventDefault();
    const files = Array.from(fileInput.files || []);
    if (!files.length) {
      materialMessage.textContent = "Selecione ao menos uma foto ou arquivo.";
      materialMessage.classList.add("error");
      return;
    }
    const invalid = files.find(file => file.size > MAX_FILE_SIZE || !allowedMime.has(getFileMime(file)));
    if (invalid) {
      materialMessage.textContent = invalid.size > MAX_FILE_SIZE
        ? "O arquivo "+invalid.name+" ultrapassa o limite de 15 MB."
        : "O formato de "+invalid.name+" não é permitido.";
      materialMessage.classList.add("error");
      return;
    }
    const submit = materialForm.querySelector('[type="submit"]');
    submit.disabled = true;
    materialMessage.classList.remove("error");
    let uploaded = 0;
    for (const file of files) {
      materialMessage.textContent = "Enviando "+(uploaded+1)+" de "+files.length+": "+file.name;
      const safeName = file.name.normalize("NFKD").replace(/[^\w.-]+/g,"_").slice(-120) || "material";
      const path = user.id+"/"+crypto.randomUUID()+"-"+safeName;
      const mime = getFileMime(file);
      const upload = await supabase.storage.from(MATERIAL_BUCKET).upload(path,file,{contentType:mime,upsert:false});
      if (upload.error) {
        materialMessage.textContent = "Falha ao enviar "+file.name+". "+upload.error.message;
        materialMessage.classList.add("error");
        break;
      }
      const saved = await supabase.from("pos_study_materials").insert({
        user_id:user.id,
        subject_id:$("#st-material-subject").value || null,
        title:file.name.slice(0,180),
        storage_path:path,
        mime_type:mime,
        size_bytes:file.size
      });
      if (saved.error) {
        await supabase.storage.from(MATERIAL_BUCKET).remove([path]);
        materialMessage.textContent = "O arquivo foi enviado, mas não pôde ser registrado. Tente novamente.";
        materialMessage.classList.add("error");
        break;
      }
      uploaded++;
    }
    fileInput.value = "";
    submit.disabled = false;
    if (uploaded) {
      materialMessage.classList.remove("error");
      materialMessage.textContent = uploaded+" arquivo(s) salvo(s) na sua biblioteca.";
      await loadMaterials();
    }
  });

  $("#st-material-list").addEventListener("click",async event => {
    const button = event.target.closest("[data-material-delete]");
    if (!button) return;
    if (!confirm("Excluir este material? Esta ação não pode ser desfeita.")) return;
    button.disabled = true;
    const id = button.dataset.materialDelete;
    const {data,error} = await supabase.from("pos_study_materials")
      .select("id,storage_path").eq("id",id).eq("user_id",user.id).maybeSingle();
    if (error || !data) {
      materialMessage.textContent = "Não foi possível localizar o material.";
      button.disabled = false;
      return;
    }
    const removed = await supabase.storage.from(MATERIAL_BUCKET).remove([data.storage_path]);
    if (removed.error) {
      materialMessage.textContent = "Não foi possível remover o arquivo do armazenamento.";
      button.disabled = false;
      return;
    }
    const deleted = await supabase.from("pos_study_materials").delete().eq("id",id).eq("user_id",user.id);
    if (deleted.error) {
      materialMessage.textContent = "Arquivo removido, mas o registro não pôde ser atualizado.";
      button.disabled = false;
      return;
    }
    materialMessage.textContent = "Material excluído.";
    await loadMaterials();
  });

  function refreshMaterialSubjects() {
    const selected = $("#st-material-subject").value;
    $("#st-material-subject").innerHTML = '<option value="">Material geral</option>'+subjects.map(subject=>'<option value="'+subject.id+'">'+esc(subject.name)+'</option>').join("");
    if (subjects.some(subject=>subject.id===selected)) $("#st-material-subject").value = selected;
  }

  await loadData();
  refreshMaterialSubjects();
  timerButtons();
  updateClock();
}
