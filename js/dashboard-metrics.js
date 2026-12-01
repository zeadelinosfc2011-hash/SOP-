import { supabase } from "./supabase.js";

const metricDefinitions = [
  { selector: "#metric-open-tasks", table: "pos_tasks", operator: "in", column: "status", value: ["pending", "in_progress"] },
  { selector: "#metric-active-projects", table: "pos_projects", operator: "eq", column: "status", value: "active" },
  { selector: "#metric-active-goals", table: "pos_goals", operator: "eq", column: "status", value: "active" }
];

async function countMetric(definition) {
  let query = supabase.from(definition.table).select("id", { count: "exact", head: true });
  query = definition.operator === "in"
    ? query.in(definition.column, definition.value)
    : query.eq(definition.column, definition.value);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

export async function mountDashboardMetrics() {
  const cards = metricDefinitions.map((definition) => ({
    ...definition,
    element: document.querySelector(definition.selector)
  })).filter((definition) => definition.element);

  await Promise.all(cards.map(async (definition) => {
    definition.element.textContent = "…";
    try {
      const count = await countMetric(definition);
      definition.element.textContent = new Intl.NumberFormat("pt-BR").format(count);
      definition.element.dataset.state = "loaded";
      definition.element.removeAttribute("title");
    } catch (error) {
      console.error("Falha ao carregar indicador " + definition.table + ":", error);
      definition.element.textContent = "—";
      definition.element.dataset.state = "error";
      definition.element.title = "Não foi possível carregar este indicador. Atualize a página para tentar novamente.";
    }
  }));
}
