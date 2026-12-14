import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from './supabase'
import { formatearMoneda } from './tipoCambio'
import './Presupuestos.css'

export default function PresupuestosAlertas() {
  const [filas,setFilas]=useState([])
  const [error,setError]=useState('')
  const [cargando,setCargando]=useState(true)
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    let activo=true
    async function cargar(){
      try {
        const mes=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).slice(0,7)+'-01'
        const gen=await supabase.rpc('avv_generar_pagos_recurrentes')
        if(gen.error) throw gen.error
        const r=await supabase.from('presupuestos_proyeccion').select('*').eq('mes',mes).order('categoria')
        if(r.error) throw r.error
        if(activo){setFilas(r.data||[]);setError('')}
      } catch(e){if(activo)setError(e.message||'No se pudieron cargar las alertas')}
      finally{if(activo)setCargando(false)}
    }
    cargar()
    const actualizar=()=>setRevision(v=>v+1)
    window.addEventListener('focus',actualizar)
    return ()=>{activo=false;window.removeEventListener('focus',actualizar)}
  },[revision])
  const alertas=filas.filter(f=>f.estado!=='NORMAL'||f.riesgo_proyectado)
  const prioridad=f=>f.estado==='EXCEDIDO'?0:f.estado==='AGOTADO'?1:f.estado==='ALERTA'?2:3
  alertas.sort((a,b)=>prioridad(a)-prioridad(b))
  return <section className="avv-pres" style={{margin:'16px 0'}}>
    <div className="avv-pres-panel">
      <header><div><small>CONTROL FINANCIERO</small><h3>Alertas presupuestarias</h3><p>Alertas automáticas del mes actual.</p></div><Link to="/presupuestos">Ver presupuestos →</Link><button className="avv-pres-secondary" onClick={()=>setRevision(v=>v+1)}>Actualizar</button></header>
      {cargando?<p>Cargando alertas…</p>:error?<p role="alert" className="avv-pres-error">{error}</p>:!filas.length?<p>No tienes presupuestos este mes.</p>:!alertas.length?<p>No hay alertas presupuestarias activas.</p>:<div className="avv-pres-cards">{alertas.map(f=>{
        const dinero=v=>formatearMoneda(Number(v),f.moneda)
        const estado=f.estado==='NORMAL'?'RIESGO PROYECTADO':f.estado
        return <article key={f.id} className="avv-pres-panel"><small className={`avv-pres-status ${f.estado==='NORMAL'?'alerta':f.estado.toLowerCase()}`}>{estado} · {f.moneda}</small><h3>{f.categoria}</h3><p>{dinero(f.consumido)} de {dinero(f.limite)} · {Number(f.porcentaje).toFixed(1)}%</p><div className="avv-pres-track"><div className={f.estado.toLowerCase()} style={{width:`${Math.max(0,Math.min(100,Number(f.porcentaje)))}%`}}/></div><p>{Number(f.disponible)<0?'Excedido: ':'Disponible: '}{dinero(Math.abs(Number(f.disponible)))}</p>{f.riesgo_proyectado&&<p className="avv-pres-error">Riesgo de cierre: exceso estimado de {dinero(Number(f.proyectado)-Number(f.limite))}.</p>}<small>Comprometido: {dinero(f.comprometido)}</small></article>
      })}</div>}
      <small>Estas alertas se recalculan al consultar los presupuestos; no son notas guardadas ni notificaciones del teléfono.</small>
    </div>
  </section>
}
