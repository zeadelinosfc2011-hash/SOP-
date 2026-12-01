import { supabase } from "./supabase.js";

const escapeHTML = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

function weekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function weekLabel(key) {
  const [year, week] = key.split("-W");
  return `Semana ${week} · ${year}`;
}

export async function mountWeeklyReflection() {
  const host = document.querySelector("#weekly-reflection-root");
  if (!host) return;

  const key = weekKey();
  host.innerHTML = `
    <article class="content-panel weekly-reflection">
      <div class="panel-heading">
        <div><span class="eyebrow">UM MOMENTO PARA PENSAR</span><h3>Reflexão da Semana</h3></div>
        <span class="weekly-period">${weekLabel(key)}</span>
      </div>
      <div id="weekly-reflection-content" class="weekly-content"><p>Carregando sua reflexão...</p></div>
      <button type="button" class="button button-outline weekly-edit" id="weekly-edit">＋ Escrever reflexão</button>
    </article>
    <dialog id="weekly-dialog" class="task-dialog weekly-dialog">
      <form id="weekly-form" class="task-form">
        <div class="panel-heading"><div><span class="eyebrow">SUA ESCOLHA, SUA REFLEXÃO</span><h2>Reflexão da Semana</h2></div><button type="button" class="dialog-close" id="weekly-close" aria-label="Fechar">×</button></div>
        <label for="weekly-quote">Frase escolhida</label>
        <textarea id="weekly-quote" class="field task-textarea" maxlength="1200" required placeholder="Escreva a frase que deseja levar para esta semana..."></textarea>
        <label for="weekly-author">Autor (opcional)</label>
        <input id="weekly-author" class="field" maxlength="160" placeholder="Quem escreveu ou disse?">
        <label for="weekly-thought">O que você concluiu ao refletir?</label>
        <textarea id="weekly-thought" class="field task-textarea" maxlength="4000" placeholder="Registre suas ideias, questionamentos e conclusões..."></textarea>
        <p id="weekly-message" class="message" role="status"></p>
        <div class="task-form-actions"><button type="button" class="button button-outline" id="weekly-cancel">Cancelar</button><button type="submit" class="button button-gold">Salvar reflexão</button></div>
      </form>
    </dialog>`;

  const content = host.querySelector("#weekly-reflection-content");
  const dialog = host.querySelector("#weekly-dialog");
  const form = host.querySelector("#weekly-form");
  const message = host.querySelector("#weekly-message");
  let record = null;

  async function load() {
    const { data, error } = await supabase.from("pos_notes")
      .select("id,title,content,pinned,created_at,updated_at")
      .eq("title", `SOP_WEEKLY_REFLECTION:${key}`)
      .maybeSingle();

    if (error) {
      content.innerHTML = '<p class="weekly-muted">Não foi possível carregar sua reflexão. Verifique sua conexão e tente novamente.</p>';
      return;
    }
    record = data || null;
    let saved = {};
    if (record?.content) {
      try { saved = JSON.parse(record.content); }
      catch { saved = { quote: record.content, author: "", thought: "" }; }
    }
    if (!record) {
      content.innerHTML = '<p class="weekly-muted">Ainda não há uma frase escolhida para esta semana. Selecione uma que mereça sua atenção e registre suas próprias conclusões.</p>';
      host.querySelector("#weekly-edit").textContent = "＋ Escolher frase da semana";
      return;
    }
    content.innerHTML = `
      <div class="weekly-quote-mark">“</div>
      <blockquote>${escapeHTML(saved.quote || "")}</blockquote>
      ${saved.author ? `<p class="weekly-author">— ${escapeHTML(saved.author)}</p>` : ""}
      ${saved.thought ? `<div class="weekly-thought"><span class="eyebrow">MINHA REFLEXÃO</span><p>${escapeHTML(saved.thought)}</p></div>` : '<p class="weekly-muted">Sua reflexão pessoal ainda está em branco.</p>'}`;
    host.querySelector("#weekly-edit").textContent = "Editar reflexão";
  }

  function open() {
    let saved = {};
    try { saved = record?.content ? JSON.parse(record.content) : {}; } catch {}
    host.querySelector("#weekly-quote").value = saved.quote || "";
    host.querySelector("#weekly-author").value = saved.author || "";
    host.querySelector("#weekly-thought").value = saved.thought || "";
    message.textContent = "";
    dialog.showModal();
  }

  host.querySelector("#weekly-edit").addEventListener("click", open);
  host.querySelector("#weekly-close").addEventListener("click", () => dialog.close());
  host.querySelector("#weekly-cancel").addEventListener("click", () => dialog.close());

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      quote: host.querySelector("#weekly-quote").value.trim(),
      author: host.querySelector("#weekly-author").value.trim(),
      thought: host.querySelector("#weekly-thought").value.trim()
    };
    if (!payload.quote) {
      message.textContent = "Escreva a frase da semana antes de salvar.";
      return;
    }
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      message.textContent = "Sua sessão expirou. Entre novamente.";
      return;
    }
    const note = {
      user_id: user.id,
      title: `SOP_WEEKLY_REFLECTION:${key}`,
      content: JSON.stringify(payload),
      pinned: true
    };
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    button.textContent = "Salvando...";
    try {
      const result = record
        ? await supabase.from("pos_notes").update(note).eq("id", record.id)
        : await supabase.from("pos_notes").insert(note);
      if (result.error) throw result.error;
      dialog.close();
      await load();
    } catch (error) {
      message.textContent = error.message || "Não foi possível salvar.";
    } finally {
      button.disabled = false;
      button.textContent = "Salvar reflexão";
    }
  });

  await load();
}
