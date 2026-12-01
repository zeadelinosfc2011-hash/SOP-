import { supabase } from "../supabase.js";

const escapeHTML = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

function calculateAge(value) {
  if (!value) return null;
  const birth = new Date(value + "T12:00:00");
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const beforeBirthday = today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate());
  if (beforeBirthday) age--;
  return age >= 0 && age <= 120 ? age : null;
}

export async function mountProfile(root) {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    root.innerHTML = '<p class="tasks-error">Sua sessão expirou. Entre novamente.</p>';
    return;
  }

  const metadataName = user.user_metadata?.display_name || "";
  root.innerHTML = `
    <section class="account-module">
      <header class="account-hero">
        <div class="account-avatar" id="account-avatar">${escapeHTML((metadataName || user.email || "J").trim().charAt(0).toUpperCase())}</div>
        <div><span class="eyebrow">ESPAÇO PESSOAL</span><h1>Minha conta</h1><p>Gerencie suas informações e preferências de acesso.</p></div>
      </header>
      <div class="account-grid">
        <section class="account-card">
          <h2>Dados do perfil</h2>
          <p>As informações abaixo pertencem à sua conta e podem ser atualizadas quando quiser.</p>
          <form id="account-profile-form">
            <div class="account-fields">
              <div class="account-field full"><label for="account-name">Nome de exibição</label><input id="account-name" maxlength="100" autocomplete="name" required placeholder="Seu nome" value="${escapeHTML(metadataName)}"></div>
              <div class="account-field full"><label for="account-email">E-mail da conta</label><input id="account-email" type="email" readonly value="${escapeHTML(user.email || "")}"></div>
              <div class="account-field"><label for="account-birth">Data de nascimento (opcional)</label><input id="account-birth" type="date" max="${new Date().toISOString().slice(0,10)}"></div>
              <div class="account-field"><label>Idade calculada</label><div class="account-age" id="account-age">Não informada</div></div>
            </div>
            <p class="account-message" id="account-message" role="status" aria-live="polite"></p>
            <div class="account-actions"><button class="account-button primary" id="account-save" type="submit">Salvar alterações</button></div>
          </form>
        </section>
        <aside class="account-card">
          <h2>Acesso e segurança</h2>
          <p>Controles básicos para proteger e gerenciar seu acesso.</p>
          <div class="account-security">
            <div class="account-info-row"><span>✉</span><div><b>E-mail vinculado</b><small>${escapeHTML(user.email || "Não disponível")}</small></div></div>
            <div class="account-info-row"><span>⌁</span><div><b>Redefinir senha</b><small>Enviaremos um link de recuperação para o e-mail da conta.</small></div></div>
            <button class="account-button" id="account-reset-password" type="button">Enviar link de redefinição</button>
            <div class="account-info-row"><span>⇄</span><div><b>Entrar com outra conta</b><small>Encerra esta sessão e retorna à tela de acesso para entrar ou criar outra conta.</small></div></div>
            <button class="account-button danger" id="account-switch" type="button">Trocar de conta</button>
          </div>
          <div class="account-privacy">Privacidade: a data de nascimento é opcional. A idade é calculada a partir dela e não é armazenada separadamente. O perfil é protegido pelas regras de acesso da sua conta.</div>
          <p class="account-message" id="account-security-message" role="status" aria-live="polite"></p>
        </aside>
      </div>
    </section>`;

  const birthInput = root.querySelector("#account-birth");
  const ageLabel = root.querySelector("#account-age");
  const profileMessage = root.querySelector("#account-message");
  const securityMessage = root.querySelector("#account-security-message");
  const saveButton = root.querySelector("#account-save");

  const { data: profile, error: profileError } = await supabase
    .from("pos_profiles")
    .select("display_name,birth_date")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    profileMessage.textContent = "Não foi possível carregar todos os dados do perfil: " + profileError.message;
  } else {
    root.querySelector("#account-name").value = profile?.display_name || metadataName;
    birthInput.value = profile?.birth_date || "";
  }

  function refreshAge() {
    const age = calculateAge(birthInput.value);
    ageLabel.textContent = age === null ? "Não informada" : `${age} anos`;
  }
  birthInput.addEventListener("change", refreshAge);
  refreshAge();

  root.querySelector("#account-profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const displayName = root.querySelector("#account-name").value.trim();
    const birthDate = birthInput.value || null;
    if (!displayName) {
      profileMessage.textContent = "Informe um nome para continuar.";
      return;
    }
    if (birthDate && calculateAge(birthDate) === null) {
      profileMessage.textContent = "Confira a data de nascimento informada.";
      return;
    }

    saveButton.disabled = true;
    saveButton.textContent = "Salvando...";
    profileMessage.textContent = "";
    try {
      const { data: savedProfile, error: profileSaveError } = await supabase
        .from("pos_profiles")
        .update({
          display_name: displayName,
          birth_date: birthDate,
          updated_at: new Date().toISOString()
        })
        .eq("id", user.id)
        .select("id,display_name,birth_date")
        .maybeSingle();

      if (profileSaveError) throw profileSaveError;
      if (!savedProfile) throw new Error("Perfil não encontrado para esta conta.");

      const first = displayName.trim().split(/\s+/)[0];
      const initial = first.charAt(0).toUpperCase();
      const accountAvatar = root.querySelector("#account-avatar");
      const sidebarName = document.querySelector("#sidebar-user-name");
      const sidebarAvatar = document.querySelector("#user-avatar");
      const profileButton = document.querySelector("#profile-button");
      const welcomeTitle = document.querySelector("#welcome-title");

      if (accountAvatar) accountAvatar.textContent = initial;
      if (sidebarName) sidebarName.textContent = displayName;
      if (sidebarAvatar) sidebarAvatar.textContent = initial;
      if (profileButton) profileButton.textContent = initial;
      // O título de boas-vindas não existe enquanto outra seção substitui o painel inicial.
      if (welcomeTitle) welcomeTitle.textContent = "Olá, " + first + ". Vamos avançar?";
      profileMessage.textContent = "Salvo";
    } catch (error) {
      profileMessage.textContent = "Não foi possível salvar. Tente novamente.";
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = "Salvar alterações";
    }
  });

  root.querySelector("#account-reset-password").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    securityMessage.textContent = "";
    try {
      const redirectTo = window.location.origin + window.location.pathname;
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, { redirectTo });
      if (error) throw error;
      securityMessage.textContent = "Se o e-mail estiver ativo, o link de redefinição será enviado para sua caixa de entrada.";
    } catch (error) {
      securityMessage.textContent = error.message || "Não foi possível solicitar a redefinição.";
    } finally {
      button.disabled = false;
    }
  });

  root.querySelector("#account-switch").addEventListener("click", async (event) => {
    if (!confirm("Trocar de conta? Sua sessão atual será encerrada e você voltará à tela de login.")) return;
    const button = event.currentTarget;
    button.disabled = true;
    const { error } = await supabase.auth.signOut();
    if (error) {
      securityMessage.textContent = error.message || "Não foi possível encerrar a sessão.";
      button.disabled = false;
      return;
    }
    window.location.reload();
  });
}
