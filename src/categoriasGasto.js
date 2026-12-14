
export const CATEGORIAS_GASTO = [
  'Alimentación',
  'Comisiones bancarias',
  'Educación',
  'Entretenimiento',
  'Intereses financieros',
  'Otros',
  'Pago de tarjeta',
  'Pago deuda',
  'Salud',
  'Servicios',
  'Suscripciones',
  'Transporte'
]

export const claveCategoria = x =>
  String(x ?? '').trim().toLocaleLowerCase('es-PE')

export const opcionesGasto = actual =>
  actual && !CATEGORIAS_GASTO.some(
    c => claveCategoria(c) === claveCategoria(actual)
  )
    ? [...CATEGORIAS_GASTO, actual]
    : CATEGORIAS_GASTO

export const normalizarCategoria = x =>
  CATEGORIAS_GASTO.find(
    c => claveCategoria(c) === claveCategoria(x)
  ) || String(x ?? '').trim()
