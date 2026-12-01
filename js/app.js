import { supabase } from "./supabase.js";

const $ = (selector) => document.querySelector(selector);

const authView = $("#auth-view");
const dashboardView = $("#dashboard-view");
const authForm = $("#auth-form");
const authMessage = $("#auth-message");
const loginTab = $("#login-tab");
const signupTab = $("#signup-tab");
const nameFieldWrap = $("#name-field-wrap");
const displayNameInput = $("#display-name");
const emailInput = $("#email");
const passwordInput = $("#password");
const submitButton = $("#submit-button");
const forgotButton = $("#forgot-button");
const signoutButton = $("#signout-button");

let authMode = "login";
let recoveryDialog = null;

function setMessage(message, type = "info") {
  authMessage.textContent = message;
  authMessage.dataset.type = type;
  authMessage.style.color = type === "error" ? "#ff9b9b" : type === "success" ? "#9bd5b0" : "";
}

function setBusy(isBusy) {
  submitButton.disabled = isBusy;
  submitButton.style.opacity = isBusy ? ".65" : "";
  submitButton.querySelector("span").textContent = isBusy
    ? "Aguarde..."
    : authMode === "login" ? "Entrar na minha conta" : "Criar minha conta";
}

function setAuthMode(mode) {
  authMode = mode;
  const isSignup = mode === "signup";
  loginTab.classList.toggle("active", !isSignup);
  signupTab.classList.toggle("active", isSignup);
  loginTab.setAttribute("aria-selected", String(!isSignup));
  signupTab.setAttribute("aria-selected", String(isSignup));
  nameFieldWrap.classList.toggle("hidden", !isSignup);
  displayNameInput.required = isSignup;
  passwordInput.autocomplete = isSignup ? "new-password" : "current-password";
  $("#auth-kicker").textContent = isSignup ? "COMECE POR VOCÊ" : "ÁREA EXCLUSIVA";
  $("#auth-title").textContent = isSignup ? "Crie seu espaço." : "Bem-vindo de volta.";
  $("#auth-description").textContent = isSignup
    ? "Cadastre-se para começar a organizar sua vida em um só lugar."
    : "Acesse seu espaço pessoal e continue de onde parou.";
  forgotButton.classList.toggle("hidden", isSignup);
  setBusy(false);
  setMessage("");
}

function showDashboard(user) {
  authView.classList.add("hidden");
  dashboardView.classList.remove("hidden");
  signoutButton.classList.remove("hidden");

  const metadataName = user?.user_metadata?.display_name;
  const emailName = user?.email?.split("@")[0];
  const fallbackName = metadataName || emailName || "Minha conta";
  const renderName = (name) => {
    const firstName = name.trim().split(/\s+/)[0] || "Minha conta";
    $("#welcome-title").textContent = "Olá, " + firstName + ". Vamos avançar?";
    $("#sidebar-user-name").textContent = name;
    $("#user-avatar").textContent = firstName.charAt(0).toUpperCase();
    $("#profile-button").textContent = firstName.charAt(0).toUpperCase();
  };

  renderName(fallbackName);
  $("#today-label").textContent = new Intl.DateTimeFormat("pt-BR", {
    weekday: "short", day: "2-digit", month: "short"
  }).format(new Date());

  // O nome oficial do perfil vem da tabela protegida, não dos metadados de autenticação.
  supabase.from("pos_profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle()
    .then(({ data }) => {
      if (data?.display_name) renderName(data.display_name);
    })
    .catch(() => {});
}

function showAuth() {
  dashboardView.classList.add("hidden");
  authView.classList.remove("hidden");
  signoutButton.classList.add("hidden");
}

function redirectTarget() {
  // Usa a mesma origem em que o SOP foi aberto. Essa URL precisa estar
  // cadastrada na lista de Redirect URLs do Supabase Auth.
  return window.location.origin + window.location.pathname;
}

function handleAuthRedirectError() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const errorCode = params.get("error_code");
  const description = params.get("error_description");

  if (!errorCode && !description) return;

  const messages = {
    access_denied: "A confirmação não foi concluída. Tente novamente.",
    otp_expired: "Este link expirou ou já foi utilizado. Solicite um novo e-mail.",
    flow_state_expired: "A sessão de confirmação expirou. Inicie o processo novamente."
  };

  const readable = messages[errorCode] ||
    (description ? description.replace(/\+/g, " ") :
      "Não foi possível concluir a autenticação.");

  window.history.replaceState(null, document.title,
    window.location.pathname + window.location.search);
  setMessage(readable, "error");
}

loginTab.addEventListener("click", () => setAuthMode("login"));
signupTab.addEventListener("click", () => setAuthMode("signup"));

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage("");
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    setMessage("Preencha seu e-mail e sua senha.", "error");
    return;
  }

  setBusy(true);
  try {
    if (authMode === "signup") {
      const displayName = displayNameInput.value.trim();
      if (!displayName) {
        setMessage("Informe seu nome para continuar.", "error");
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
          emailRedirectTo: redirectTarget()
        }
      });
      if (error) throw error;

      if (data.session) {
        setMessage("Conta criada. Preparando seu espaço...", "success");
        showDashboard(data.user);
      } else {
        setAuthMode("login");
        setMessage("Cadastro iniciado! Confira seu e-mail para confirmar a conta antes de entrar.", "success");
      }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      showDashboard(data.user);
    }
  } catch (error) {
    setMessage(readableAuthError(error), "error");
  } finally {
    setBusy(false);
  }
});

forgotButton.addEventListener("click", async () => {
  const email = emailInput.value.trim();
  if (!email) {
    setMessage("Digite seu e-mail no campo acima para receber o link de recuperação.", "error");
    emailInput.focus();
    return;
  }

  forgotButton.disabled = true;
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: redirectTarget()
    });
    if (error) throw error;
    setMessage("Se o endereço estiver cadastrado, você receberá um link de recuperação por e-mail.", "success");
  } catch (error) {
    setMessage(readableAuthError(error), "error");
  } finally {
    forgotButton.disabled = false;
  }
});

signoutButton.addEventListener("click", async () => {
  signoutButton.disabled = true;
  const { error } = await supabase.auth.signOut();
  signoutButton.disabled = false;
  if (error) {
    setMessage(readableAuthError(error), "error");
    return;
  }
  setAuthMode("login");
  showAuth();
});

function readableAuthError(error) {
  const message = String(error?.message || "");
  if (/invalid login credentials/i.test(message)) return "E-mail ou senha incorretos.";
  if (/email not confirmed/i.test(message)) return "Confirme seu e-mail antes de entrar.";
  if (/password should be at least/i.test(message)) return "A senha precisa ter pelo menos 8 caracteres.";
  if (/user already registered/i.test(message)) return "Este e-mail já possui cadastro. Tente entrar.";
  if (/rate limit/i.test(message)) return "Muitas tentativas em pouco tempo. Aguarde um pouco e tente novamente.";
  return message || "Não foi possível concluir. Tente novamente.";
}

function openRecoveryDialog() {
  if (recoveryDialog) recoveryDialog.remove();

  const dialog = document.createElement("dialog");
  dialog.style.cssText = [
    "width:min(420px,calc(100% - 32px))",
    "padding:28px",
    "border:1px solid rgba(214,179,106,.35)",
    "border-radius:16px",
    "background:#0b2140",
    "color:#f7f8fb",
    "box-shadow:0 24px 70px rgba(0,0,0,.45)"
  ].join(";");
  dialog.innerHTML = `
    <form method="dialog" id="recovery-form">
      <p style="color:#d6b36a;font-size:10px;letter-spacing:.16em;font-weight:700">RECUPERAÇÃO DE ACESSO</p>
      <h2 style="font:700 22px Manrope,system-ui;margin:8px 0">Defina uma nova senha</h2>
      <p style="color:#9aa9bd;font-size:12px;line-height:1.6">Escolha uma senha com pelo menos 8 caracteres.</p>
      <label for="new-password" style="display:block;margin:18px 0 8px;font-size:12px">Nova senha</label>
      <input id="new-password" type="password" minlength="8" required autocomplete="new-password"
        style="width:100%;height:46px;padding:0 12px;border:1px solid rgba(165,184,208,.25);border-radius:8px;background:#061326;color:white">
      <p id="recovery-message" style="min-height:16px;color:#ffb0a7;font-size:11px"></p>
      <div style="display:flex;gap:10px;justify-content:flex-end">
        <button type="button" id="recovery-cancel" style="padding:10px 14px;border:1px solid rgba(255,255,255,.15);border-radius:8px;background:transparent;color:#dce3ed">Cancelar</button>
        <button type="submit" style="padding:10px 16px;border:0;border-radius:8px;background:#d6b36a;color:#14233a;font-weight:700">Salvar senha</button>
      </div>
    </form>`;
  document.body.append(dialog);
  recoveryDialog = dialog;
  dialog.showModal();

  $("#recovery-cancel").addEventListener("click", () => dialog.close());
  $("#recovery-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const newPassword = $("#new-password").value;
    const message = $("#recovery-message");
    if (newPassword.length < 8) {
      message.textContent = "Use pelo menos 8 caracteres.";
      return;
    }
    const saveButton = dialog.querySelector('button[type="submit"]');
    saveButton.disabled = true;
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      dialog.close();
      setMessage("Senha atualizada. Você já pode continuar.", "success");
      const { data } = await supabase.auth.getUser();
      if (data.user) showDashboard(data.user);
    } catch (error) {
      message.textContent = readableAuthError(error);
    } finally {
      saveButton.disabled = false;
    }
  });
  dialog.addEventListener("close", () => {
    dialog.remove();
    recoveryDialog = null;
  }, { once: true });
}

document.querySelectorAll("[data-section]").forEach((button) => {
  button.addEventListener("click", () => {
    const section = button.dataset.section;
    const labels = {
      overview: "Visão geral",
      tasks: "Tarefas",
      agenda: "Agenda",
      studies: "Estudos",
      projects: "Projetos",
      goals: "Objetivos e hábitos",
      finance: "Finanças",
      notes: "Anotações"
    };
    document.querySelectorAll(".nav-item").forEach((item) => {
      item.classList.toggle("active", item.dataset.section === section);
    });
    $("#page-heading").textContent = labels[section] || "Visão geral";
    const oldNotice = $(".module-coming-soon");
    if (oldNotice) oldNotice.remove();
    if (section !== "overview") {
      const notice = document.createElement("div");
      notice.className = "module-coming-soon";
      notice.textContent = (labels[section] || "Este módulo") + " será implementado na próxima etapa.";
      notice.style.cssText = "margin:16px 0;padding:15px 18px;border:1px solid rgba(214,179,106,.2);border-radius:10px;background:rgba(214,179,106,.06);color:#e4c982;font-size:12px";
      $(".dashboard-content").prepend(notice);
    }
  });
});

supabase.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY") {
    showAuth();
    openRecoveryDialog();
    return;
  }
  if (session?.user) showDashboard(session.user);
  else showAuth();
});

const { data: { session } } = await supabase.auth.getSession();
if (session?.user) showDashboard(session.user);
else showAuth();

setAuthMode("login");
handleAuthRedirectError();
