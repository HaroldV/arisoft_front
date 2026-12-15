/**
 * Formatea un monto de referencia en dólares estadounidenses usando la etiqueta comercial `REF`.
 * Ej: formatRefAmount(25) -> "REF 25.00"
 * Valores nulos, indefinidos o inválidos retornan "REF 0.00".
 */
export function formatRefAmount(value: number | string | null | undefined, decimals = 2): string {
  const numericValue = typeof value === 'string' ? Number(value) : value;
  if (numericValue === null || numericValue === undefined || !Number.isFinite(numericValue)) {
    return `REF ${(0).toFixed(decimals)}`;
  }
  if (numericValue < 0) {
    return `-REF ${Math.abs(numericValue).toFixed(decimals)}`;
  }
  return `REF ${numericValue.toFixed(decimals)}`;
}

/**
 * Formatea un monto en Bolívares (VES) con separador venezolano (`es-VE`).
 * Ej: formatBsAmount(1250.5) -> "Bs. 1.250,50"
 */
export function formatBsAmount(value: number | string | null | undefined, decimals = 2): string {
  const numericValue = typeof value === 'string' ? Number(value) : value;
  const safeValue =
    numericValue === null || numericValue === undefined || !Number.isFinite(numericValue)
      ? 0
      : numericValue;
  return `Bs. ${safeValue.toLocaleString('es-VE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}
