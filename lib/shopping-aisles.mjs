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
    /\b(agua|te|te\s+verde|infusion|infusiones|cafe|matcha|kombucha|zumos?|leches?\s+de\s+(avena|almendras?|soja|coco|arroz|avellanas?)|leche\s+vegetal|bebidas?\s+de\s+(avena|almendras?|soja|coco|arroz|avellanas?)|bebida\s+vegetal|bebidas?)\b/i,
  ],
  [
    "Legumbres, pasta y arroces",
    /\b(pasta\s+al\s+huevo|arroz\s+con\s+leche)\b/i,
  ],
  [
    "Panadería y cereales",
    /\b(tortilla\s+de\s+patatas?)\b/i,
  ],
  [
    "Aceites, especias y despensa",
    /(^|\s)(aceites?\s+de|aove|caldos?|vinagres?|ajo\s+(granulado|en\s+polvo|molido)|cebolla\s+en\s+polvo|crema\s+de\s+(cacahuetes?|almendras?|anacardos?|avellanas?)|mantequilla\s+de\s+(cacahuetes?|almendras?|anacardos?|avellanas?)|hummus|salsa\s+de\s+soja|tamari|mermeladas?|tomate\s+(frito|triturado|concentrado|natural\s+en\s+conserva)|en\s+conserva|conservas?)\b|^salsa\s+de\b/i,
  ],
  [
    "Lácteos y huevos",
    /\b(leche|yogur|yogures|kefir|quesos?|requeson|cuajada|mantequilla(?!\s+de\s+(cacahuetes?|almendras?|anacardos?|avellanas?))|nata|huevos?|claras?)\b/i,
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
    "Frutas y verduras",
    /\b(aguacates?|ajos?|apios?|acelgas?|alcachofas?|batatas?|berenjenas?|brocolis?|calabacin|calabacines|calabazas?|canonigos|cebollas?|champinon|champinones|cilantro|coles?|coliflor|espinacas?|esparragos?|fresas?|frambuesas?|frutas?|guisantes?|jengibre|kale|kiwis?|lechugas?|limon|limones|limas?|maiz|mandarinas?|mangos?|manzanas?|melocotones?|melones?|naranjas?|arandanos?|pepinos?|peras?|perejil|pimientos?|platanos?|puerros?|remolachas?|rucula|sandias?|setas?|tomates?|uvas?|zanahorias?|patatas?|boniatos?|cebollino|albahaca|hierbabuena|menta|verduras?|ensaladas?)\b/i,
  ],
  [
    "Aceites, especias y despensa",
    /\b(aceites?|en\s+polvo|pimienta|comino|curcuma|pimenton|canela|oregano|tomillo|romero|laurel|curry|especias?|conservas?|crema\s+de|aceitunas?|miel|sirope|soja|chia|lino|linaza|sesamo|pipas|almendras?|nuez|nueces|anacardos?|avellanas?|cacahuetes?|coco\s+rallado|levadura|bicarbonato|azucar|chocolate|cacao|nibs?|semillas?|salsas?|sal)\b/i,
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
