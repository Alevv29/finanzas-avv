import PerfilFinanciero from './PerfilFinanciero'
import { useState, useEffect } from 'react'
import { obtenerConfiguracionCambio, guardarModoTipoCambio, actualizarTipoCambioAutomatico } from './tipoCambio'

export default function Configuracion() {
  const [loading,setLoading]=useState(true)
  const [listo,setListo]=useState(false)
  const [guardando,setGuardando]=useState(false)
  const [actualizando,setActualizando]=useState(false)
  const [cotizacion,setCotizacion]=useState(null)
  const [errorCambio,setErrorCambio]=useState('')
  const [mensaje,setMensaje]=useState('')
  const [formData,setFormData]=useState({modo_tipo_cambio:'AUTOMATICO',tipo_cambio_manual:''})
  useEffect(()=>{let activo=true; obtenerConfiguracionCambio().then(data=>{if(!activo)return;setFormData({modo_tipo_cambio:data.modo_tipo_cambio||'AUTOMATICO',tipo_cambio_manual:data.tipo_cambio_manual??''});if(data.tipo_cambio_automatico)setCotizacion({valor:data.tipo_cambio_automatico,fecha:data.fecha_tipo_cambio,fuente:data.fuente_tipo_cambio});setListo(true)}).catch(e=>{if(activo)setErrorCambio(e.message||'No se pudo cargar la configuración')}).finally(()=>{if(activo)setLoading(false)});return()=>{activo=false}},[])
  async function actualizarCambio(){setActualizando(true);setErrorCambio('');setMensaje('');try{setCotizacion(await actualizarTipoCambioAutomatico())}catch(e){setErrorCambio(e.message||'No se pudo actualizar la cotización')}finally{setActualizando(false)}}
  async function handleGuardar(e){e.preventDefault();if(!listo||guardando||actualizando)return;setGuardando(true);setErrorCambio('');setMensaje('');try{await guardarModoTipoCambio(formData.modo_tipo_cambio,formData.tipo_cambio_manual);setMensaje('Tipo de cambio guardado correctamente.')}catch(e){setErrorCambio(e.message||'No se pudo guardar el tipo de cambio')}finally{setGuardando(false)}}
  return <div style={{padding:'clamp(12px,3vw,30px)',maxWidth:800,margin:'0 auto'}}>
    <h2 style={{fontSize:28,margin:'0 0 5px',color:'#111827'}}>Configuración</h2>
    <p style={{color:'#6b7280',margin:0}}>Personaliza tu planificación financiera y conversión de monedas.</p>
    <PerfilFinanciero />
    <form onSubmit={handleGuardar} style={{marginTop:20,background:'white',borderRadius:12}}>
      {loading?<p>Cargando tipo de cambio...</p>:!listo?<p role="alert" style={{color:'#b91c1c'}}>{errorCambio}</p>:<>
            <section style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: 20, display: 'grid', gap: 12 }}>
              <h3 style={{ margin: 0 }}>Tipo de cambio USD / PEN</h3>
              <label htmlFor="modo-cambio">Modo de conversión</label>
              <select id="modo-cambio" value={formData.modo_tipo_cambio} onChange={e => setFormData(prev => ({...prev, modo_tipo_cambio: e.target.value}))} style={{padding:12,borderRadius:8,border:'1px solid #d1d5db'}}>
                <option value="AUTOMATICO">Automático</option>
                <option value="MANUAL">Manual</option>
              </select>
              {formData.modo_tipo_cambio === 'MANUAL' && <>
                <label htmlFor="cambio-manual">Soles por 1 dólar</label>
                <input id="cambio-manual" type="number" min="0.000001" max="99.999999" step="0.000001" required value={formData.tipo_cambio_manual} onChange={e => setFormData(prev => ({...prev,tipo_cambio_manual:e.target.value}))} style={{padding:12,borderRadius:8,border:'1px solid #d1d5db'}} />
              </>}
              <div style={{background:'#eff6ff',padding:14,borderRadius:8,color:'#1e40af'}}>
                <strong>Última cotización automática: {cotizacion ? `S/ ${Number(cotizacion.valor).toFixed(4)}` : 'Sin cotización'}</strong>
                {cotizacion?.fecha && <p>Fecha: {new Date(cotizacion.fecha).toLocaleString('es-PE')}</p>}
                {cotizacion?.fuente && <small>Fuente: {cotizacion.fuente}</small>}
                <p style={{fontSize:13}}>Cotización referencial; puede diferir de la de tu banco.</p>
              </div>
              <button type="button" disabled={actualizando || guardando} onClick={actualizarCambio} style={{padding:12,border:0,borderRadius:8,background:'#2563eb',color:'white',cursor:'pointer'}}>{actualizando ? 'Consultando...' : 'Actualizar cotización automática'}</button>
              {errorCambio && <p role="alert" style={{color:'#b91c1c'}}>{errorCambio}</p>}
              <small>Presiona Guardar tipo de cambio para aplicar el modo seleccionado.</small>
            </section>
      <button type="submit" disabled={guardando||actualizando} style={{width:'100%',padding:14,marginTop:12,border:0,borderRadius:8,background:'#6d28d9',color:'white',fontWeight:600}}>{guardando?'Guardando...':'Guardar tipo de cambio'}</button>
      {mensaje&&<p role="status" style={{color:'#15803d'}}>{mensaje}</p>}
      </>}
    </form>
  </div>
}
