import { fondoTarjeta } from './coloresTarjeta'
import { Link } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { Plus, Edit2, Trash2, Eye, EyeOff, ArrowUpRight, CalendarDays, CreditCard, Wallet, PiggyBank, X, Check } from 'lucide-react'
import './Tarjetas.css'
import { supabase } from './supabase'
import { obtenerTipoCambioActivo, formatearMoneda } from './tipoCambio'

// Paleta de colores basada en tu captura
const COLORES = ['#8b5cf6', '#3b82f6', '#10b981', '#ef4444', '#f59e0b', '#ec4899', '#14b8a6', '#f97316',
  '#64748b', '#0ea5e9', '#84cc16', '#f43f5e', '#d946ef', '#6366f1'
]

export default function Tarjetas() {
  const [cuentas, setCuentas] = useState([])
  const [oculto, setOculto] = useState(false)
  const [loading, setLoading] = useState(true)
  const [cambio, setCambio] = useState(null)
  const [errorCambio, setErrorCambio] = useState('')
  const [errorGuardar, setErrorGuardar] = useState('')
  
  // Estados para el Modal
  const [modalAbierto, setModalAbierto] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [mostrarDashboard, setMostrarDashboard] = useState(true) // Visual por ahora
  
  // Estado del formulario
  const estadoInicial = { id: null, tipo: 'credito', moneda: 'PEN', nombre: '', entidad: '', linea_credito: '', saldo: '', dia_corte: '', dia_pago: '', color: COLORES[1] }
  const [formData, setFormData] = useState(estadoInicial)

  // Cargar datos al entrar
  useEffect(() => {
    fetchCuentas()
    obtenerTipoCambioActivo().then(setCambio).catch(e => setErrorCambio(e.message))
  }, [])

  const fetchCuentas = async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data, error } = await supabase
        .from('cuentas')
        .select('*')
        .eq('usuario_id', user.id)
        .order('id', { ascending: true })
      
      if (!error && data) setCuentas(data)
    }
    setLoading(false)
  }

  const formatearSoles = (monto) => {
    return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(monto || 0)
  }

  // Lógica del Formulario (Crear y Editar)
  const handleAbrirModal = (cuenta = null) => {
    setErrorGuardar('')
    if (cuenta) {
      setFormData({ ...cuenta, moneda: cuenta.moneda || 'PEN' }) // Editar
    } else {
      setFormData(estadoInicial) // Nueva
    }
    setModalAbierto(true)
  }

  const handleGuardar = async (e) => {
    e.preventDefault()
    setErrorGuardar('')
    const anterior = cuentas.find(c => c.id === formData.id)
    if (anterior && (anterior.moneda || 'PEN') !== formData.moneda && !window.confirm('Cambiar la moneda reinterpretará el saldo y la línea de crédito sin convertir sus importes. Los movimientos anteriores no cambiarán. ¿Confirmas?')) return
    setGuardando(true)
    try {
    
    const { data: { user } } = await supabase.auth.getUser()
    
    if (!user) throw new Error('Debes iniciar sesión')
    // Preparamos los datos según el tipo
    const payload = {
      usuario_id: user.id,
      tipo: formData.tipo,
      moneda: formData.moneda,
      nombre: formData.nombre,
      entidad: formData.entidad,
      saldo: parseFloat(formData.saldo) || 0,
      linea_credito: formData.tipo === 'credito' ? (parseFloat(formData.linea_credito) || 0) : 0,
      dia_corte: formData.tipo === 'credito' ? (parseInt(formData.dia_corte) || null) : null,
      dia_pago: formData.tipo === 'credito' ? (parseInt(formData.dia_pago) || null) : null,
      color: formData.color
    }

    const { error } = formData.id
      ? await supabase.from('cuentas').update(payload).eq('id', formData.id).eq('usuario_id', user.id).select('id').single()
      : await supabase.from('cuentas').insert([payload]).select('id').single()
    if (error) throw error
    await fetchCuentas()
    setModalAbierto(false)
    } catch (error) {
      setErrorGuardar(error.message || 'No se pudo guardar la cuenta')
    } finally {
      setGuardando(false)
    }
  }

  const handleEliminar = async (id) => {
    if (window.confirm('¿Estás seguro de eliminar esta cuenta?')) {
      await supabase.from('cuentas').delete().eq('id', id)
      fetchCuentas()
    }
  }

  // Filtrado de cuentas para mostrar en la interfaz
  const tarjetasCredito = cuentas.filter(c => c.tipo === 'credito')
  const cuentasDebito = cuentas.filter(c => c.tipo === 'debito')
  const cuentasAhorro = cuentas.filter(c => c.tipo === 'ahorro')
  const ahorroPEN = cuentasAhorro.filter(c => c.moneda !== 'USD').reduce((a,c) => a + Number(c.saldo || 0), 0)
  const ahorroUSD = cuentasAhorro.filter(c => c.moneda === 'USD').reduce((a,c) => a + Number(c.saldo || 0), 0)
  const totalAhorro = ahorroUSD !== 0 && !cambio ? null : ahorroPEN + ahorroUSD * (cambio?.valor || 0)
  const equivalente = c => c.moneda === 'USD' ? (cambio ? `≈ ${formatearSoles(Number(c.saldo || 0) * cambio.valor)}` : 'Equivalente no disponible') : null

  if (loading) return <div style={{ padding: '40px' }}>Cargando tus cuentas...</div>

  const dinero = (v, moneda='PEN') => oculto ? '••••••' : formatearMoneda(v, moneda)
  const tono = c => /scotia/i.test(c.entidad) ? 1 : /falabella|cmr/i.test(c.entidad+' '+c.nombre) ? 2 : /financiera oh|sip/i.test(c.entidad+' '+c.nombre) ? 0 : c.tipo==='ahorro' ? 1 : 2
  const renderCuenta = c => {
    const credito = c.tipo === 'credito', saldo = Number(c.saldo||0), linea = Number(c.linea_credito||0), pct = linea>0 ? saldo/linea*100 : 0
    const Icon = credito ? CreditCard : c.tipo==='ahorro' ? PiggyBank : Wallet
    return <article key={c.id} className="avvt-card" style={{background: fondoTarjeta(c.color)}}>
      <header><div><small>{c.entidad} · {c.moneda||'PEN'}</small><h3>{c.nombre}</h3></div><Icon size={27}/></header>
      <small>{credito?'Crédito disponible':c.tipo==='ahorro'?'Saldo ahorrado':'Saldo disponible'}</small>
      <strong className="avvt-amount">{dinero(credito?linea-saldo:saldo,c.moneda||'PEN')}</strong>
      {!oculto && !credito && equivalente(c) && <small>{equivalente(c)}</small>}
      {credito && <><div className="avvt-track"><div style={{width:Math.max(0,Math.min(100,pct))+'%'}}/></div><div className="avvt-line"><span>Usado {dinero(saldo,c.moneda||'PEN')}</span><span>{linea>0?pct.toFixed(0)+'%':'Sin línea'}</span></div><div className="avvt-line"><span>Línea {dinero(linea,c.moneda||'PEN')}</span></div><div className="avvt-line"><span><CalendarDays size={14}/> Pago día {c.dia_pago||'—'}</span><span>Corte día {c.dia_corte||'—'}</span></div></>}
      <footer>{credito && <><Link className="avvt-pay" to={'/transferencias?destino='+c.id}>Pagar tarjeta <ArrowUpRight size={15}/></Link><Link to={'/deudas?tarjeta='+c.id}>Ver compras en cuotas <ArrowUpRight size={14}/></Link></>}<div className="avvt-edit"><button onClick={()=>handleAbrirModal(c)}><Edit2 size={15}/> Editar</button><button aria-label={'Eliminar '+c.nombre} onClick={()=>handleEliminar(c.id)}><Trash2 size={16}/></button></div></footer>
    </article>
  }
  return (
    <main className="avvt">
      <header className="avvt-top"><div><small>FINANZAS AVV / CUENTAS</small><h2>Cuentas y tarjetas</h2><p>Gestiona tus cuentas bancarias</p></div><div className="avvt-actions"><button aria-label={oculto?'Mostrar saldos':'Ocultar saldos'} onClick={()=>setOculto(!oculto)}>{oculto?<EyeOff size={18}/>:<Eye size={18}/>}</button><button className="avvt-new" onClick={()=>handleAbrirModal()}><Plus size={18}/> Nueva cuenta</button></div></header>
      <section className="avvt-summary"><PiggyBank size={25}/><div><small>Total en cuentas de ahorro</small><strong>{oculto?'••••••':totalAhorro===null?'Pendiente de cotización':formatearSoles(totalAhorro)}</strong><small>{dinero(ahorroPEN)} + {dinero(ahorroUSD,'USD')}</small></div><small>{cambio?`USD/PEN ${Number(cambio.valor).toFixed(4)}${cambio.desactualizado?' · Cotización guardada':''}`:errorCambio||'Consultando tipo de cambio…'}</small></section>
      {[['Tarjetas de crédito',tarjetasCredito],['Cuentas de débito',cuentasDebito],['Cuentas de ahorro',cuentasAhorro]].map(([titulo,items])=><section className="avvt-section" key={titulo}><h3>{titulo} <small>{items.length}</small></h3>{items.length?<div className="avvt-grid">{items.map(renderCuenta)}</div>:<p>No hay cuentas registradas.</p>}</section>)}
      {/* =========================================================
          MODAL DE CREACIÓN / EDICIÓN (Diseño idéntico a captura)
      ========================================================= */}
      {modalAbierto && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ backgroundColor: 'white', borderRadius: '16px', width: '100%', maxWidth: '500px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            
            {/* Cabecera del Modal */}
            <div style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f3f4f6' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 'bold', color: '#111827' }}>
                {formData.id ? 'Editar' : 'Nueva cuenta'}
              </h3>
              <button onClick={() => setModalAbierto(false)} style={{ background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleGuardar} style={{ padding: '20px' }}>
              
              {/* Selector de Tipo (Crédito, Débito, Ahorro) */}
              <div style={{ display: 'flex', gap: '10px', marginBottom: '25px' }}>
                {[
                  { id: 'credito', label: 'Crédito', icon: <CreditCard size={18}/> },
                  { id: 'debito', label: 'Débito', icon: <Wallet size={18}/> },
                  { id: 'ahorro', label: 'Ahorro', icon: <PiggyBank size={18}/> }
                ].map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFormData({ ...formData, tipo: t.id })}
                    style={{
                      flex: 1, padding: '12px 10px', borderRadius: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px', cursor: 'pointer', transition: 'all 0.2s',
                      backgroundColor: formData.tipo === t.id ? '#6d28d9' : 'white',
                      color: formData.tipo === t.id ? 'white' : '#6b7280',
                      border: formData.tipo === t.id ? 'none' : '1px solid #e5e7eb',
                      fontWeight: formData.tipo === t.id ? '600' : '400',
                    }}
                  >
                    {t.icon}
                    <span style={{ fontSize: '13px' }}>{t.label}</span>
                  </button>
                ))}
              </div>

              {/* Grid de Inputs */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151' }}>Nombre *</label>
                  <input required value={formData.nombre} onChange={e => setFormData({...formData, nombre: e.target.value})} placeholder="Ej. SIP" style={{ padding: '10px', borderRadius: '8px', border: '1px solid #d1d5db' }} />
                </div>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151' }}>Banco</label>
                  <input value={formData.entidad} onChange={e => setFormData({...formData, entidad: e.target.value})} placeholder="Ej. FINANCIERA OH" style={{ padding: '10px', borderRadius: '8px', border: '1px solid #d1d5db' }} />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151' }}>Moneda</label>
                  <select value={formData.moneda} onChange={e => setFormData({...formData, moneda: e.target.value})} style={{ padding: '10px', borderRadius: '8px', border: '1px solid #d1d5db' }}>
                    <option value="PEN">Soles (PEN)</option>
                    <option value="USD">Dólares (USD)</option>
                  </select>
                </div>
                {formData.tipo === 'credito' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151' }}>Línea de crédito *</label>
                    <input type="number" step="0.01" required value={formData.linea_credito} onChange={e => setFormData({...formData, linea_credito: e.target.value})} style={{ padding: '10px', borderRadius: '8px', border: '1px solid #d1d5db' }} />
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151' }}>
                    {formData.tipo === 'credito' ? 'Saldo usado' : 'Saldo disponible'} ({formData.moneda})
                  </label>
                  <input type="number" step="0.01" value={formData.saldo} onChange={e => setFormData({...formData, saldo: e.target.value})} style={{ padding: '10px', borderRadius: '8px', border: '1px solid #d1d5db' }} />
                </div>

                {formData.tipo === 'credito' && (
                  <>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151' }}>Día de corte</label>
                      <input type="number" min="1" max="31" value={formData.dia_corte} onChange={e => setFormData({...formData, dia_corte: e.target.value})} style={{ padding: '10px', borderRadius: '8px', border: '1px solid #d1d5db' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151' }}>Día de pago</label>
                      <input type="number" min="1" max="31" value={formData.dia_pago} onChange={e => setFormData({...formData, dia_pago: e.target.value})} style={{ padding: '10px', borderRadius: '8px', border: '1px solid #d1d5db' }} />
                    </div>
                  </>
                )}
              </div>

              {/* Selector de Color */}
              <div style={{ marginBottom: '20px' }}>
                <label style={{ fontSize: '13px', fontWeight: '500', color: '#374151', display: 'block', marginBottom: '8px' }}>Color</label>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  {COLORES.map(color => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setFormData({...formData, color})}
                      style={{
                        width: '30px', height: '30px', borderRadius: '50%', border: 'none', cursor: 'pointer', backgroundColor: color, display: 'flex', justifyContent: 'center', alignItems: 'center'
                      }}
                    >
                      {formData.color === color && <Check size={16} color="white" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Toggle de Dashboard (Visual por ahora) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '30px' }}>
                <div 
                  onClick={() => setMostrarDashboard(!mostrarDashboard)}
                  style={{ width: '40px', height: '24px', backgroundColor: mostrarDashboard ? '#6d28d9' : '#e5e7eb', borderRadius: '12px', position: 'relative', cursor: 'pointer', transition: 'background-color 0.2s' }}
                >
                  <div style={{ width: '18px', height: '18px', backgroundColor: 'white', borderRadius: '50%', position: 'absolute', top: '3px', left: mostrarDashboard ? '19px' : '3px', transition: 'left 0.2s' }}></div>
                </div>
                <span style={{ fontSize: '14px', color: '#374151', fontWeight: '500' }}>Mostrar en dashboard</span>
              </div>

              {errorGuardar && <p role="alert" style={{color: '#dc2626'}}>{errorGuardar}</p>}
              {/* Botones de acción Footer */}
              <div style={{ display: 'flex', gap: '15px' }}>
                <button type="button" onClick={() => setModalAbierto(false)} style={{ flex: 1, padding: '12px', backgroundColor: 'white', border: '1px solid #d1d5db', borderRadius: '8px', cursor: 'pointer', color: '#374151', fontWeight: '500' }}>
                  Cancelar
                </button>
                <button type="submit" disabled={guardando} style={{ flex: 1, padding: '12px', backgroundColor: '#6d28d9', border: 'none', borderRadius: '8px', cursor: 'pointer', color: 'white', fontWeight: '500', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
                  {guardando ? 'Guardando...' : <><Check size={18} /> Guardar</>}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </main>
  )
} 