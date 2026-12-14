import ClasificarHistoricos from './ClasificarHistoricos'
import { Link } from 'react-router-dom'
import IngresosFijos from './IngresosFijos'
import GastosFijos from './GastosFijos'
import FechaPeruInput, {fechaPeru} from './FechaPeruInput'
import { useState, useEffect } from 'react'
import { Plus, Download, ArrowDownCircle, ArrowUpCircle, X, Check, Edit2, Trash2 } from 'lucide-react'
import { supabase } from './supabase'
import { obtenerTipoCambioActivo, formatearMoneda } from './tipoCambio'

import { CATEGORIAS_GASTO, opcionesGasto, normalizarCategoria } from './categoriasGasto'
const GRUPOS = { NECESIDADES: 'Necesidades', ESTILO_VIDA: 'Estilo de vida', AHORRO_INVERSION: 'Ahorro / inversión' }
const sugerirGrupo = c => ['Entretenimiento','Suscripciones'].includes(c) ? 'ESTILO_VIDA' : ['Alimentación','Comisiones bancarias','Educación','Intereses financieros','Salud','Servicios','Transporte'].includes(c) ? 'NECESIDADES' : ''
const CATEGORIAS_INGRESO = ['Sueldo', 'Negocio', 'Inversiones', 'Préstamo', 'Otros']

function HistorialMovimientos() {
  const [historicos,setHistoricos]=useState(false)
  const [comisiones,setComisiones]=useState(null)
  const [movimientos, setMovimientos] = useState([])
  const [cuentas, setCuentas] = useState([])
  const [cotizacion, setCotizacion] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filtroGrupo,setFiltroGrupo] = useState('')
  const [filtroActivo, setFiltroActivo] = useState('Todos')
  
  const [modalAbierto, setModalAbierto] = useState(false)
  const [guardando, setGuardando] = useState(false)
  
  const fechaHoy = new Date().toISOString().split('T')[0]
  const estadoInicial = { id: null, tipo: 'gasto', monto: '', descripcion: '', categoria: 'Otros', grupo_financiero: '', fecha: fechaHoy, cuenta_id: '', moneda: 'PEN', tipo_cambio: null }
  const [formData, setFormData] = useState(estadoInicial)

  useEffect(() => {
    fetchDatos()
    obtenerTipoCambioActivo().then(c => setCotizacion(c.valor)).catch(console.warn)
  }, [])

  const fetchDatos = async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    
    if (user) {
      const [resMovs, resCuentas, resComisiones] = await Promise.all([
        supabase
          .from('movimientos')
          .select('*, cuentas(nombre)')
          .eq('usuario_id', user.id)
          .order('fecha', { ascending: false })
          .order('id', { ascending: false }),
        supabase
          .from('cuentas')
          .select('id, nombre, tipo, entidad, saldo, moneda') 
          .eq('usuario_id', user.id),
        supabase.from('transferencias').select('movimiento_comision_id').eq('usuario_id',user.id).eq('estado','CONFIRMADA')
      ])
      setComisiones(resComisiones.error?null:new Set((resComisiones.data||[]).map(x=>x.movimiento_comision_id)))
      
      if (resMovs.error) {
        console.error("Error al cargar movimientos:", resMovs.error)
      } else {
        setMovimientos(resMovs.data || [])
      }

      if (!resCuentas.error) setCuentas(resCuentas.data || [])
    }
    setLoading(false)
  }
  
  const formatearSoles = (monto) => {
    return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(monto || 0)
  }

  const formatearFecha = fechaPeru

  const handleAbrirModal = (mov = null) => {
    if (mov) {
      setFormData({...mov, grupo_financiero: mov.grupo_financiero || ''})
    } else {
      setFormData(estadoInicial)
    }
    setModalAbierto(true)
  }

  const cuentaForm = cuentas.find(c => c.id === formData.cuenta_id)
  const monedaForm = cuentaForm?.moneda || formData.moneda || 'PEN'
  const tasaForm = formData.tipo_cambio || cotizacion

  const handleGuardar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Inicia sesión')
      const monto = Number(formData.monto)
      if (!Number.isFinite(monto) || monto <= 0) throw new Error('Monto inválido')
      const tasa = monedaForm === 'USD' ? Number(tasaForm) : 1
      if (!Number.isFinite(tasa) || tasa <= 0 || tasa >= 100) throw new Error('Configura el tipo de cambio primero')
      if (formData.tipo === 'gasto' && !GRUPOS[formData.grupo_financiero]) throw new Error('Selecciona una distribución financiera')
      const payload = { usuario_id: user.id, tipo: formData.tipo, monto,
        descripcion: formData.descripcion, categoria: formData.tipo === 'gasto' ? normalizarCategoria(formData.categoria) : formData.categoria,
        fecha: formData.fecha, cuenta_id: formData.cuenta_id || null,
        moneda: monedaForm, tipo_cambio: tasa, grupo_financiero: formData.tipo === 'gasto' ? formData.grupo_financiero : null }
      const { error } = await supabase.rpc('avv_guardar_movimiento', { p_id: formData.id || null, p_datos: payload })
      if (error) throw error
      await fetchDatos()
      setModalAbierto(false)
      setFormData(estadoInicial)
    } catch (error) { alert(error.message) }
    finally { setGuardando(false) }
  }

  const handleEliminar = async (mov) => {
    if (!window.confirm('¿Eliminar este movimiento y revertir su efecto en el saldo?')) return
    const { error } = await supabase.rpc('avv_eliminar_movimiento', { p_id: mov.id })
    if (error) alert(error.message)
    else await fetchDatos()
  }

  const equivalente = m => m.moneda === 'USD' ? (Number(m.tipo_cambio) > 0 ? Number(m.monto) * Number(m.tipo_cambio) : null) : Number(m.monto)
  const incompletos = movimientos.some(m => equivalente(m) === null)

  const movimientosFiltrados = movimientos.filter(m => {
    if (filtroGrupo && (m.tipo !== 'gasto' || (filtroGrupo === 'SIN_CLASIFICAR' ? !!m.grupo_financiero : m.grupo_financiero !== filtroGrupo))) return false
    if (filtroActivo === 'Todos') return true
    if (filtroActivo === 'Ingresos') return m.tipo === 'ingreso'
    if (filtroActivo === 'Gastos') return m.tipo === 'gasto'
    return true
  })

  const totalIngresos = movimientos.filter(m => m.tipo === 'ingreso').reduce((acc, curr) => acc + (equivalente(curr) ?? 0), 0)
  const totalGastos = movimientos.filter(m => m.tipo === 'gasto').reduce((acc, curr) => acc + (equivalente(curr) ?? 0), 0)

  const opcionesCategoria = formData.tipo === 'gasto' ? opcionesGasto(formData.categoria) : CATEGORIAS_INGRESO

  if (loading) return <div style={{ padding: '40px' }}>Cargando tus datos...</div>

  return (
    <div className="container-principal" style={{ padding: '30px', maxWidth: '1200px', margin: '0 auto', position: 'relative' }}>
      
      {/* BLOQUE DE ESTILOS INFALIBLE (Ignora la caché de index.css) */}
      <style>{`
        @media (max-width: 768px) {
          .container-principal { padding: 15px !important; padding-top: 70px !important; }
          .header-mov { flex-direction: column !important; align-items: flex-start !important; gap: 15px !important; }
          .filtros-mov { flex-wrap: wrap !important; }
          .fila-mov { flex-wrap: wrap !important; padding: 15px !important; }
          .acciones-mov {
            margin-left: 0 !important;
            width: 100% !important;
            justify-content: flex-end !important;
            border-top: 1px dashed #e5e7eb !important;
            padding-top: 15px !important;
            margin-top: 10px !important;
          }
        }
        .mov-dialog { max-height: 94dvh !important; }
        .mov-dialog > div:first-child { padding: 14px 20px !important; }
        .mov-form { min-height:0; }
        .mov-form input, .mov-form select { min-width:0; box-sizing:border-box; }
        .mov-form select { width:100%; }
        .mov-grupos { border:0; padding:0; margin:0 0 10px; min-width:0; }
        .mov-grupos legend { font-size:13px; font-weight:600; margin-bottom:5px; }
        .mov-grupos-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:6px; }
        .mov-grupo { display:flex; align-items:center; justify-content:center; gap:5px; padding:9px 5px; border:1px solid #d1d5db; border-radius:8px; font-size:12px; text-align:center; cursor:pointer; min-height:40px; box-sizing:border-box; }
        .mov-grupo input { margin:0; flex-shrink:0; accent-color:var(--grupo-color); }
        .mov-grupo[data-selected="true"] { border-color:var(--grupo-color); color:var(--grupo-color); font-weight:600; }
        .mov-footer { position:sticky; bottom:0; background:white; padding:12px 0; border-top:1px solid #e5e7eb; z-index:2; }
        body.dark-theme .mov-footer { background:#211a30; border-color:#2d243e; }
        @media(max-width:480px) {
          .mov-overlay { padding:8px !important; }
          .mov-dialog > div:first-child { padding:12px !important; }
          .mov-form { padding:0 12px !important; }
          .mov-grupo { flex-direction:column; gap:3px; padding:6px 3px; font-size:11px; }
          .mov-form input[type=text] { padding-left:6px !important; padding-right:6px !important; }
        }
        body.dark-theme .acciones-mov { border-top-color: #2d243e !important; }
      `}</style>

      {/* Encabezado */}
      <div className="header-mov" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px' }}>
        <div>
          <h2 style={{ fontSize: '28px', fontWeight: 'bold', color: '#111827', margin: '0 0 5px 0' }}>Movimientos</h2>
          <p style={{ color: '#6b7280', margin: 0 }}>Historial de ingresos y gastos</p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap:'wrap' }}>
          <button onClick={()=>setHistoricos(true)} style={{padding:'10px',border:'1px solid #6d28d9',borderRadius:8,color:'#6d28d9',background:'transparent'}}>Clasificar pendientes</button>
          <button style={{ backgroundColor: 'white', color: '#374151', border: '1px solid #d1d5db', padding: '10px 15px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: '500' }}>
            <Download size={18} /> Exportar
          </button>
          <button onClick={() => handleAbrirModal()} style={{ backgroundColor: '#6d28d9', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 'bold' }}>
            <Plus size={18} /> Nuevo
          </button>
        </div>
      </div>

      {historicos && <ClasificarHistoricos cerrar={()=>setHistoricos(false)} actualizar={fetchDatos} />}
      {incompletos && <p role="alert">Totales parciales: hay movimientos USD sin cotización histórica.</p>}
      {/* Resumen Superior */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '20px', marginBottom: '30px' }}>
        <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', padding: '20px', borderRadius: '12px' }}>
          <span style={{ color: '#10b981', fontSize: '14px', fontWeight: '500' }}>Ingresos</span>
          <h3 style={{ margin: '5px 0 0 0', fontSize: '24px', fontWeight: 'bold', color: '#047857' }}>{formatearSoles(totalIngresos)}</h3>
        </div>
        <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', padding: '20px', borderRadius: '12px' }}>
          <span style={{ color: '#ef4444', fontSize: '14px', fontWeight: '500' }}>Gastos</span>
          <h3 style={{ margin: '5px 0 0 0', fontSize: '24px', fontWeight: 'bold', color: '#b91c1c' }}>{formatearSoles(totalGastos)}</h3>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="filtros-mov" style={{ display: 'flex', gap: '10px', marginBottom: '20px', alignItems: 'center' }}>
        {['Todos', 'Ingresos', 'Gastos'].map(filtro => (
          <button
            key={filtro}
            onClick={() => setFiltroActivo(filtro)}
            style={{
              padding: '8px 16px', borderRadius: '20px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: '500', transition: 'all 0.2s',
              backgroundColor: filtroActivo === filtro ? '#6d28d9' : '#f3f4f6',
              color: filtroActivo === filtro ? 'white' : '#4b5563'
            }}
          >
            {filtro}
          </button>
        ))}
        <select style={{ padding: '8px 16px', borderRadius: '20px', border: 'none', backgroundColor: '#f3f4f6', color: '#4b5563', fontSize: '13px', fontWeight: '500', outline: 'none', cursor: 'pointer', marginLeft: '10px' }}>
          <option>Todos los meses</option>
          <option>Este mes</option>
        </select>
      </div>

      <label style={{display:'block',marginBottom:15}}>Distribución financiera <select value={filtroGrupo} onChange={e=>setFiltroGrupo(e.target.value)}><option value="">Todos los grupos</option>{Object.entries(GRUPOS).map(([k,v])=><option key={k} value={k}>{v}</option>)}<option value="SIN_CLASIFICAR">Sin clasificar</option></select></label>
      {/* Lista de Movimientos */}
      <div style={{ backgroundColor: 'white', borderRadius: '12px', border: '1px solid #e5e7eb', overflow: 'hidden' }}>
        {movimientosFiltrados.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>No hay movimientos registrados.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {movimientosFiltrados.map((mov, index) => (
              <div key={mov.id} className="fila-mov" style={{ display: 'flex', alignItems: 'center', padding: '16px 20px', borderBottom: index === movimientosFiltrados.length - 1 ? 'none' : '1px solid #f3f4f6' }}>
                
                <div style={{ marginRight: '15px', color: mov.tipo === 'gasto' ? '#f87171' : '#60a5fa' }}>
                  {mov.tipo === 'gasto' ? <ArrowDownCircle size={28} strokeWidth={1.5} /> : <ArrowUpCircle size={28} strokeWidth={1.5} />}
                </div>

                <div style={{ flex: 1, minWidth: '150px' }}>
                  <h4 style={{ margin: '0 0 4px 0', fontSize: '15px', fontWeight: '600', color: '#1f2937' }}>{mov.descripcion}</h4>
                  <div style={{ fontSize: '13px', color: '#6b7280', display: 'flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' }}>
                    {mov.categoria} • {formatearFecha(mov.fecha)}
                    {mov.tipo === 'gasto' && <span style={{padding:'3px 8px',borderRadius:8,border:'1px solid currentColor',color:({NECESIDADES:'#2563eb',ESTILO_VIDA:'#b45309',AHORRO_INVERSION:'#15803d'})[mov.grupo_financiero] || '#6b7280'}}>{GRUPOS[mov.grupo_financiero] || 'Sin clasificar'}</span>} 
                    {mov.cuentas?.nombre && (
                      <span style={{ backgroundColor: '#f3f4f6', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', marginLeft: '5px' }}>
                        💳 {mov.cuentas.nombre}
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ fontSize: '16px', fontWeight: 'bold', color: mov.tipo === 'gasto' ? '#ef4444' : '#10b981', textAlign: 'right' }}>
                  {mov.tipo === 'gasto' ? '-' : ''}{formatearMoneda(mov.monto, mov.moneda || 'PEN')}
                </div>

                {/* Contenedor de Acciones (Botones) */}
                <div className="acciones-mov" style={{ display: 'flex', gap: '15px', marginLeft: '25px' }}>
                  {!comisiones ? <span>Protección sin verificar</span> : comisiones.has(mov.id) ? <Link to="/transferencias">Comisión protegida</Link> : <>
                  <button onClick={() => handleAbrirModal(mov)} style={{ background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                    <Edit2 size={18} />
                  </button>
                  <button onClick={() => handleEliminar(mov)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                    <Trash2 size={18} />
                  </button></>}
                </div>

              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODAL "NUEVO / EDITAR MOVIMIENTO" */}
      {modalAbierto && (
        <div className="mov-overlay" style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000, padding: '20px' }}>
          <div className="mov-dialog" style={{ backgroundColor: 'white', borderRadius: '16px', width: '100%', maxWidth: '580px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            
            <div style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 'bold', color: '#111827' }}>
                {formData.id ? 'Editar movimiento' : 'Nuevo movimiento'}
              </h3>
              <button onClick={() => setModalAbierto(false)} style={{ background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form className="mov-form" onSubmit={handleGuardar} style={{ padding: '0 20px 0', overflowY: 'auto' }}>
              
              <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, tipo: 'ingreso', categoria: CATEGORIAS_INGRESO[0], grupo_financiero: '' })}
                  style={{
                    flex: 1, padding: '10px', borderRadius: '8px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', cursor: 'pointer', transition: 'all 0.2s',
                    backgroundColor: formData.tipo === 'ingreso' ? 'white' : 'white',
                    color: formData.tipo === 'ingreso' ? '#10b981' : '#6b7280',
                    border: formData.tipo === 'ingreso' ? '1px solid #10b981' : '1px solid #e5e7eb',
                    fontWeight: '500',
                  }}
                >
                  <ArrowUpCircle size={16}/> Ingreso
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, tipo: 'gasto', categoria: CATEGORIAS_GASTO[0], grupo_financiero: sugerirGrupo(CATEGORIAS_GASTO[0]) })}
                  style={{
                    flex: 1, padding: '10px', borderRadius: '8px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', cursor: 'pointer', transition: 'all 0.2s',
                    backgroundColor: formData.tipo === 'gasto' ? '#ef4444' : 'white',
                    color: formData.tipo === 'gasto' ? 'white' : '#6b7280',
                    border: formData.tipo === 'gasto' ? 'none' : '1px solid #e5e7eb',
                    fontWeight: '500',
                  }}
                >
                  <ArrowDownCircle size={16}/> Gasto
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginBottom: '10px' }}>
                <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151' }}>Descripción *</label>
                <input required value={formData.descripcion} onChange={e => setFormData({...formData, descripcion: e.target.value})} placeholder="ej. Almuerzo trabajo" style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', outline: 'none' }} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.25fr)', gap: '10px', marginBottom: '10px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151' }}>Monto ({monedaForm}) *</label>
                  <input type="number" step="0.01" min="0.01" required value={formData.monto} onChange={e => setFormData({...formData, monto: e.target.value})} placeholder="0.00" style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', outline: 'none' }} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', position: 'relative' }}>
                  <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151' }}>Fecha *</label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <FechaPeruInput required value={formData.fecha} onChange={v => setFormData(prev=>({...prev, fecha:v}))}/>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginBottom: '10px' }}>
                <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151' }}>Categoría</label>
                <select value={formData.tipo === 'gasto' ? normalizarCategoria(formData.categoria) : formData.categoria} onChange={e => setFormData({...formData, categoria: e.target.value, grupo_financiero: formData.tipo === 'gasto' ? sugerirGrupo(e.target.value) : ''})} style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid #a855f7', fontSize: '14px', backgroundColor: 'white', color: '#374151', outline: 'none' }}>
                  {opcionesCategoria.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              {formData.tipo === 'gasto' && <fieldset className="mov-grupos">
                <legend>Distribución financiera *</legend>
                <div className="mov-grupos-grid">{Object.entries(GRUPOS).map(([k,v])=><label key={k} className="mov-grupo" data-selected={formData.grupo_financiero===k} style={{'--grupo-color':({NECESIDADES:'#2563eb',ESTILO_VIDA:'#b45309',AHORRO_INVERSION:'#15803d'})[k]}}><input type="radio" name="grupo_financiero" required checked={formData.grupo_financiero===k} onChange={()=>setFormData(prev=>({...prev,grupo_financiero:k}))}/><span>{v}</span></label>)}</div>
              </fieldset>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginBottom: '10px' }}>
                <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151' }}>Tarjeta (opcional)</label>
                <select value={formData.cuenta_id || ''} onChange={e => setFormData({...formData, cuenta_id: e.target.value, moneda: cuentas.find(c => c.id === e.target.value)?.moneda || 'PEN', tipo_cambio: null})} style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: '#374151', outline: 'none' }}>
                  <option value="">Ninguna</option>
                  {cuentas.map(cuenta => (
                    <option key={cuenta.id} value={cuenta.id}>{cuenta.nombre} ({cuenta.entidad} · {cuenta.moneda || 'PEN'})</option>
                  ))}
                </select>
              </div>

              {!cuentaForm && <label>Moneda <select value={monedaForm} onChange={e => setFormData({...formData, moneda: e.target.value, tipo_cambio: null})}><option value="PEN">Soles</option><option value="USD">Dólares</option></select></label>}
              {monedaForm === 'USD' && <div style={{margin: '15px 0'}}><label>Tipo de cambio (PEN por USD)<input type="number" min="0.000001" max="99.999999" step="0.000001" required value={tasaForm || ''} onChange={e => setFormData({...formData, tipo_cambio: e.target.value})}/></label><p>Equivalente: {tasaForm ? formatearSoles(Number(formData.monto || 0) * Number(tasaForm)) : 'Sin cotización'}</p></div>}

              <div className="mov-footer" style={{ display: 'flex', gap: '10px' }}>
                <button type="button" onClick={() => setModalAbierto(false)} style={{ flex: 1, padding: '10px', backgroundColor: 'white', border: '1px solid #d1d5db', borderRadius: '8px', cursor: 'pointer', color: '#374151', fontWeight: '500', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
                  <X size={16} /> Cancelar
                </button>
                <button type="submit" disabled={guardando} style={{ flex: 1, padding: '10px', backgroundColor: '#a855f7', border: 'none', borderRadius: '8px', cursor: 'pointer', color: 'white', fontWeight: '500', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
                  {guardando ? 'Guardando...' : <><Check size={16} /> Guardar</>}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  )
}
export default function Movimientos(){
 const [vista,setVista]=useState('historial');
 return <><nav style={{display:'flex',gap:8,flexWrap:'wrap',padding:'20px 30px 0'}}>{[['historial','Historial'],['gastos','Gastos fijos'],['ingresos','Ingresos fijos'],['pagos','Control de pagos'],['cobros','Control de cobros']].map(([id,n])=><button key={id} onClick={()=>setVista(id)} style={{padding:'10px 16px',border:0,borderRadius:8,cursor:'pointer',background:vista===id?'#6d28d9':'#f3f4f6',color:vista===id?'white':'#374151'}}>{n}</button>)}</nav>{vista==='historial'?<HistorialMovimientos/>:<div style={{padding:'0 30px',maxWidth:1200,margin:'auto'}}>{['ingresos','cobros'].includes(vista)?<IngresosFijos key={vista} vista={vista}/>:<GastosFijos key={vista} vista={vista}/>}</div>}</>
}
