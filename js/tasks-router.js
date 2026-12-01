import { mountTasks } from "./modules/tasks.js";
import { mountWeeklyReflection } from "./weekly-reflection.js";
import { mountProfile } from "./modules/profile.js";
import { mountStudies } from "./modules/studies.js?v=20261201-duration-format-3";
import { mountDashboardMetrics } from "./dashboard-metrics.js";
import { supabase } from "./supabase.js";
import { mountWorkspace } from "./modules/workspace.js";
import { mountCalendar } from "./modules/calendar.js";
import { mountProjects } from "./modules/projects.js";
const content = document.querySelector(".dashboard-content");
const heading = document.querySelector("#page-heading");
const overviewMarkup = content.innerHTML;
const labels = { overview:"Visão geral", tasks:"Tarefas", agenda:"Calendário", studies:"Estudos", projects:"Projetos", goals:"Objetivos e hábitos", finance:"Finanças", notes:"Anotações", account:"Minha conta" };
let navigationSequence = 0;

async function navigateToSection(event) {
  const button = event.target.closest("[data-section]");
  if (!button || !labels[button.dataset.section] || !content || !heading) return;
  event.preventDefault();

  const section = button.dataset.section;
  const sequence = ++navigationSequence;

  document.querySelectorAll(".nav-item").forEach(item => {
    item.classList.toggle("active", item.dataset.section === section);
    item.setAttribute("aria-current", item.dataset.section === section ? "page" : "false");
  });

  heading.textContent = labels[section];
  content.setAttribute("aria-busy", "true");

  try {
    if (section === "overview") {
      content.innerHTML = overviewMarkup;
      await Promise.all([mountWeeklyReflection(), mountDashboardMetrics()]);
      return;
    }

    if (section === "account") {
      content.innerHTML = '<div id="account-module-root"></div>';
      await mountProfile(content.querySelector("#account-module-root"));
      return;
    }
    if (section === "studies") {
      content.innerHTML = '<div id="studies-module-root"></div>';
      await mountStudies(content.querySelector("#studies-module-root"));
      return;
    }
    if (section === "projects") {
      content.innerHTML = '<div id="projects-module-root"></div>';
      await mountProjects(content.querySelector("#projects-module-root"));
      return;
    }
    if (section === "agenda") {
      content.innerHTML = '<div id="calendar-module-root"></div>';
      await mountCalendar(content.querySelector("#calendar-module-root"));
      return;
    }
    if (["goals", "finance", "notes"].includes(section)) {
      content.innerHTML = '<div id="workspace-module-root"></div>';
      await mountWorkspace(content.querySelector("#workspace-module-root"), section);
      return;
    }
    if (section === "tasks") {
      content.innerHTML = '<div id="tasks-module-root"></div>';
      await mountTasks(content.querySelector("#tasks-module-root"));
      return;
    }
  } catch (error) {
    console.error("SOP navigation error:", section, error);
    if (sequence === navigationSequence) {
      content.innerHTML = '<section class="tasks-module"><div class="tasks-error">Não foi possível abrir este módulo. Verifique sua conexão e tente novamente. <small></small></div></section>';
      content.querySelector(".tasks-error small").textContent = error?.message || "Erro inesperado";
    }
  } finally {
    if (sequence === navigationSequence) content.removeAttribute("aria-busy");
  }
}

document.addEventListener("click", navigateToSection, false);

supabase.auth.onAuthStateChange((event, session) => {
  if (session) Promise.resolve().then(() => Promise.all([mountWeeklyReflection(), mountDashboardMetrics()]));
});
