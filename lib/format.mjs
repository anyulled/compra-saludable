const EUR_FORMAT = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const DATE_FORMAT = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatEur(value) {
  const numeric = Number(value);
  return `${EUR_FORMAT.format(Number.isFinite(numeric) ? numeric : 0)} €`;
}

export function formatNum(value, digits = 1) {
  const numeric = Number(value);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return new Intl.NumberFormat("es-ES", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(safe);
}

export function formatDateEs(input) {
  if (!input) return "";
  const parsed = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(parsed.getTime())) return String(input);
  return DATE_FORMAT.format(parsed);
}

const MERCADONA_ISO_SOURCE = /^Mercadona\s*·\s*producto\s+\S+\s*·\s*consulta\s+(.+)$/i;

export function formatProductSource(source) {
  const text = String(source || "").trim();
  if (!text) return "";
  const match = text.match(MERCADONA_ISO_SOURCE);
  if (!match) return text;
  const dateLabel = formatDateEs(match[1]);
  return dateLabel ? `Mercadona · CP 08191 · ${dateLabel}` : "Mercadona · CP 08191";
}
