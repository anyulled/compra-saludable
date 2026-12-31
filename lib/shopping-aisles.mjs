export const AISLE_ORDER = [
  "Frutas y verduras",
  "Carnes y pescados",
  "Lácteos y huevos",
  "Panadería y cereales",
  "Legumbres, pasta y arroces",
  "Aceites, especias y despensa",
  "Bebidas e infusiones",
  "Otros",
];

const AISLE_RULES = [
  [
    "Bebidas e infusiones",
    /\b(agua|te|te\s+verde|infusion|infusiones|cafe|matcha|kombucha|zumos?|bebida\s+de\s+avena|bebida\s+de\s+almendra|bebida\s+de\s+soja|bebida\s+vegetal|bebidas?)\b/i,
  ],
  [
    "Aceites, especias y despensa",
    /\b(aceites?\s+de|ajo\s+(granulado|en\s+polvo|molido)|en\s+polvo|caldos?|aove|vinagres?|pimienta|comino|curcuma|pimenton|canela|oregano|tomillo|romero|laurel|curry|especias?|conservas?|crema\s+de|hummus|aceitunas?|miel|sirope|tamari|soja|chia|lino|linaza|sesamo|pipas|almendras?|nuez|nueces|anacardos?|avellanas?|cacahuetes?|coco\s+rallado|levadura|bicarbonato|azucar|chocolate|nibs?|semillas?|sal)\b/i,
  ],
  [
    "Lácteos y huevos",
    /\b(leche|yogur|yogures|kefir|quesos?|requeson|cuajada|mantequilla|nata|huevos?|claras?)\b/i,
  ],
  [
    "Carnes y pescados",
    /\b(pollo|pavo|ternera|cerdo|lomo|pechugas?|carne|jamon|salmon|atun|merluza|bacalao|lubina|dorada|trucha|gambas?|langostinos?|pescados?|sardinas?|caballa|marisco|mejillon|mejillones|calamares?|pulpo|tofu|tempeh|seitan)\b/i,
  ],
  [
    "Panadería y cereales",
    /\b(tortillas?|pan|tostadas?|avena|copos|granola|muesli|harinas?|wraps?|cereales?|bizcochos?|panecillos?|muffins?|galletas?)\b/i,
  ],
  [
    "Legumbres, pasta y arroces",
    /\b(arroz|arroces|lentejas?|garbanzos?|alubias?|frijoles?|pasta|espaguetis?|macarron|macarrones|fideos?|quinoa|quinua|cuscus|bulgur|mijo|amaranto|sorgo|alforfon|trigo\s+sarraceno|teff|soja\s+texturizada|edamame|guisante\s+seco)\b/i,
  ],
  [
    "Aceites, especias y despensa",
    /\b(aceites?|cacao|salsas?)\b/i,
  ],
  [
    "Frutas y verduras",
    /\b(aguacates?|ajos?|apios?|acelgas?|alcachofas?|batatas?|berenjenas?|brocolis?|calabacin|calabacines|calabazas?|canonigos|cebollas?|champinon|champinones|cilantro|coles?|coliflor|espinacas?|esparragos?|fresas?|frambuesas?|frutas?|guisantes?|jengibre|kale|kiwis?|lechugas?|limon|limones|limas?|maiz|mandarinas?|mangos?|manzanas?|melocotones?|melones?|naranjas?|arandanos?|pepinos?|peras?|perejil|pimientos?|platanos?|puerros?|remolachas?|rucula|sandias?|setas?|tomates?|uvas?|zanahorias?|patatas?|boniatos?|cebollino|albahaca|hierbabuena|menta|verduras?|ensaladas?)\b/i,
  ],
];

function stripAccents(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function classifyShoppingAisle(name) {
  const normalized = stripAccents(name);
  for (const [aisle, pattern] of AISLE_RULES) {
    if (pattern.test(normalized)) return aisle;
  }
  return "Otros";
}

export function groupShoppingByAisle(items) {
  const buckets = new Map();
  for (const aisle of AISLE_ORDER) buckets.set(aisle, []);
  for (const item of items || []) {
    const aisle = classifyShoppingAisle(item?.name);
    buckets.get(aisle).push(item);
  }
  const groups = [];
  for (const aisle of AISLE_ORDER) {
    const aisleItems = buckets.get(aisle);
    if (aisleItems.length > 0) groups.push({ aisle, items: aisleItems });
  }
  return groups;
}
