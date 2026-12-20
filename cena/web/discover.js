// Descobrir editorial (0.28.45): agrupa as recomendações pelo motivo
// real que o motor já calculou, sem inventar prateleira nem dado.
// Motivos repetidos viram uma prateleira só; motivos únicos se juntam
// em "Mais perto do seu gosto" para não virar lista de um card só.
export function groupRecommendations(rows) {
  const groups = new Map();
  for (const item of rows || []) {
    const reason = String(item?.recommendationReason || '').trim()
      || 'Uma descoberta do catálogo para ampliar suas opções.';
    if (!groups.has(reason)) groups.set(reason, []);
    groups.get(reason).push(item);
  }
  const shelves = [];
  const singles = [];
  for (const [title, items] of groups) {
    if (items.length >= 2) shelves.push({title, items});
    else singles.push(...items);
  }
  if (singles.length === 1) {
    const [item] = singles;
    shelves.push({title: String(item.recommendationReason || '').trim()
      || 'Uma descoberta do catálogo para ampliar suas opções.', items: singles});
  } else if (singles.length > 1) {
    shelves.push({title: 'Mais perto do seu gosto', items: singles});
  }
  return shelves;
}
