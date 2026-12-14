
import { supabase } from './supabase'

const API_URL = 'https://open.er-api.com/v6/latest/USD'

function validarTipoCambio(valor) {
  const numero = Number(valor)

  if (!Number.isFinite(numero) || numero <= 0 || numero >= 100) {
    throw new Error('Tipo de cambio inválido')
  }

  return numero
}

// Obtener el usuario autenticado
async function obtenerUsuario() {
  const { data, error } = await supabase.auth.getUser()

  if (error || !data?.user) {
    throw new Error('Debes iniciar sesión')
  }

  return data.user
}

// Obtener configuración guardada en Supabase
export async function obtenerConfiguracionCambio() {
  const user = await obtenerUsuario()

  const { data, error } = await supabase
    .from('perfiles')
    .select(`
      modo_tipo_cambio,
      tipo_cambio_manual,
      tipo_cambio_automatico,
      fecha_tipo_cambio,
      fuente_tipo_cambio
    `)
    .eq('id', user.id)
    .single()

  if (error) throw error

  return data
}

// Consultar el tipo de cambio automático
export async function consultarTipoCambioAutomatico() {
  const respuesta = await fetch(API_URL, {
    signal: AbortSignal.timeout(10000)
  })

  if (!respuesta.ok) {
    throw new Error('No se pudo consultar el tipo de cambio')
  }

  const datos = await respuesta.json()

  if (datos.result !== 'success') {
    throw new Error('Cotización no disponible')
  }

  const tipoCambio = validarTipoCambio(datos.rates?.PEN)

  return {
    valor: tipoCambio,
    fecha: new Date(
      datos.time_last_update_unix * 1000
    ).toISOString(),
    fuente: 'ExchangeRate-API'
  }
}

// Actualizar la cotización en Supabase
export async function actualizarTipoCambioAutomatico() {
  const user = await obtenerUsuario()
  const cotizacion = await consultarTipoCambioAutomatico()

  const { error } = await supabase
    .from('perfiles')
    .update({
      tipo_cambio_automatico: cotizacion.valor,
      fecha_tipo_cambio: cotizacion.fecha,
      fuente_tipo_cambio: cotizacion.fuente
    })
    .eq('id', user.id)
    .select('id')
    .single()

  if (error) throw error

  return cotizacion
}

// Guardar configuración manual o automática
export async function guardarModoTipoCambio(modo, valorManual) {
  const user = await obtenerUsuario()

  if (!['AUTOMATICO', 'MANUAL'].includes(modo)) {
    throw new Error('Modo de tipo de cambio inválido')
  }

  const payload = {
    modo_tipo_cambio: modo
  }

  if (modo === 'MANUAL') {
    payload.tipo_cambio_manual =
      validarTipoCambio(valorManual)
  }

  const { error } = await supabase
    .from('perfiles')
    .update(payload)
    .eq('id', user.id)
    .select('id')
    .single()

  if (error) throw error

  return true
}

// Obtener el tipo de cambio que utilizará la aplicación
export async function obtenerTipoCambioActivo() {
  const config = await obtenerConfiguracionCambio()

  // Si el usuario eligió el modo manual
  if (config.modo_tipo_cambio === 'MANUAL') {
    return {
      valor: validarTipoCambio(config.tipo_cambio_manual),
      modo: 'MANUAL',
      fuente: 'Configuración personal',
      fecha: null,
      desactualizado: false
    }
  }

  // Verificar antigüedad de la última cotización
  const fecha = config.fecha_tipo_cambio
    ? new Date(config.fecha_tipo_cambio).getTime()
    : 0

  const horas = (Date.now() - fecha) / 3600000

  const cotizacionGuardada =
    Number(config.tipo_cambio_automatico)

  const disponible =
    Number.isFinite(cotizacionGuardada) &&
    cotizacionGuardada > 0 &&
    cotizacionGuardada < 100

  // Actualizar cuando no exista cotización
  // o tenga más de 24 horas
  if (!disponible || horas >= 24) {
    try {
      const nueva = await actualizarTipoCambioAutomatico()

      return {
        ...nueva,
        modo: 'AUTOMATICO',
        desactualizado: false
      }

    } catch (error) {
      console.warn(
        'No se pudo actualizar el tipo de cambio:',
        error.message
      )

      // Usar última cotización disponible
      if (disponible) {
        return {
          valor: cotizacionGuardada,
          modo: 'AUTOMATICO',
          fuente: config.fuente_tipo_cambio,
          fecha: config.fecha_tipo_cambio,
          desactualizado: true
        }
      }

      throw new Error(
        'No hay cotización disponible. Configura un tipo de cambio manual.'
      )
    }
  }

  return {
    valor: cotizacionGuardada,
    modo: 'AUTOMATICO',
    fuente: config.fuente_tipo_cambio,
    fecha: config.fecha_tipo_cambio,
    desactualizado: false
  }
}

// Convertir un importe a soles
export function convertirASoles(monto, moneda, tipoCambio) {
  const cantidad = Number(monto ?? 0)

  if (!Number.isFinite(cantidad)) {
    throw new Error('Monto inválido')
  }

  if (moneda === 'USD') {
    return cantidad * validarTipoCambio(tipoCambio)
  }

  if (moneda === 'PEN') {
    return cantidad
  }

  throw new Error('Moneda no admitida')
}

// Formatear importes según su moneda
export function formatearMoneda(monto, moneda = 'PEN') {
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: moneda,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number(monto ?? 0))
}
