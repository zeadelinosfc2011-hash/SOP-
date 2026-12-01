import { mountTasks } from "./modules/tasks.js";
import { mountWeeklyReflection } from "./weekly-reflection.js";
import { mountProfile } from "./modules/profile.js";
import { mountStudies } from "./modules/studies.js";
import { mountDashboardMetrics } from "./dashboard-metrics.js";
import { supabase } from "./supabase.js";
import { mountWorkspace } from "./modules/workspace.js";
import { mountCalendar } from "./modules/calendar.js";
import { mountProjects } from "./modules/projects.js";
const content = document.querySelector(".dashboard-content");
const heading = document.querySelector("#page-heading");
const overviewMarkup = content.innerHTML;
const labels = { overview:"Visão geral", tasks:"Tarefas", agenda:"Calendário", studies:"Estudos", projects:"Projetos", goals:"Objetivos e hábitos", finance:"Finanças", notes:"Anotações", account:"Minha conta" };
document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-section]");
  if (!button || !labels[button.dataset.section]) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const section = button.dataset.section;
  document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item.dataset.section === section));
  heading.textContent = labels[section];
  if (section === "overview") { content.innerHTML = overviewMarkup; await Promise.all([mountWeeklyReflection(), mountDashboardMetrics()]); return; }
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
  content.innerHTML = '<section class="tasks-module"><div class="module-header"><div><span class="eyebrow">MÓDULO DO SOP</span><h1>' + labels[section] + '</h1><p>Este módulo será ativado depois que concluirmos e testarmos Tarefas.</p></div></div><div class="tasks-empty"><span>◇</span><h3>Em desenvolvimento</h3><p>Os dados e a estrutura deste módulo já estão previstos no banco. Vamos implementá-lo em uma etapa própria.</p></div></section>';
}, true);

supabase.auth.onAuthStateChange((event, session) => {
  if (session) Promise.resolve().then(() => Promise.all([mountWeeklyReflection(), mountDashboardMetrics()]));
});
