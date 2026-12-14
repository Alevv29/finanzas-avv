import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from './supabase'
import { formatearMoneda } from './tipoCambio'
import './Presupuestos.css'

export default function PresupuestosResumen() {
  const [filas,setFilas]=useState([])
  const [error,setError]=useState('')
  const [cargando,setCargando]=useState(true)
  const mes=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).slice(0,7)+'-01'
  useEffect(()=>{
    let activo=true
    async function cargar(){
      try {
        const gen=await supabase.rpc('avv_generar_pagos_recurrentes')
        if(gen.error) throw gen.error
        const r=await supabase.from('presupuestos_proyeccion').select('*').eq('mes',mes).order('categoria')
        if(r.error) throw r.error
        if(activo){setFilas(r.data||[]);setError('')}
      }catch(e){if(activo)setError(e.message||'No se pudieron cargar los presupuestos')}
      finally{if(activo)setCargando(false)}
    }
    cargar()
    return ()=>{activo=false}
  },[mes])
  return <section className="avv-pres" style={{padding:0}}>
    <div className="avv-pres-panel">
      <header><div><small>PLANIFICACIÓN MENSUAL</small><h3>Presupuestos del mes</h3><p>Consumo real y riesgo de cierre por moneda.</p></div><Link to="/presupuestos">Ver presupuestos →</Link></header>
      {cargando?<p>Cargando presupuestos…</p>:error?<p role="alert" className="avv-pres-error">{error}</p>:!filas.length?<p>Aún no tienes presupuestos para este mes. <Link to="/presupuestos">Crear presupuesto</Link></p>:['PEN','USD'].map(moneda=>{
        const items=filas.filter(f=>f.moneda===moneda)
        if(!items.length)return null
        const total=k=>items.reduce((s,f)=>s+Number(f[k]||0),0)
        const dinero=v=>formatearMoneda(v,moneda)
        const alertas=items.filter(f=>f.estado==='ALERTA').length
        const excedidos=items.filter(f=>f.estado==='EXCEDIDO'||f.estado==='AGOTADO').length
        const riesgo=items.filter(f=>f.riesgo_proyectado).length
        return <div key={moneda} style={{marginTop:16}}><h4>{moneda==='PEN'?'Soles (PEN)':'Dólares (USD)'}</h4>
          <div className="avv-pres-summary">{[['Límite total',total('limite')],['Consumido',total('consumido')],['Disponible',total('disponible')],['Comprometido',total('comprometido')],['Proyección',total('proyectado')],['Disponible proyectado',total('disponible_proyectado')]].map(([label,v])=><div key={label}><small>{label}</small><strong className={v<0?'avv-pres-error':''}>{dinero(v)}</strong></div>)}</div>
          <p>{alertas} en alerta · {excedidos} agotados o excedidos · {riesgo} con riesgo proyectado</p>
          {items.map(f=><div key={f.id} style={{marginBottom:12}}><div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><strong>{f.categoria}</strong><span>{dinero(Number(f.consumido))} / {dinero(Number(f.limite))}</span></div><div role="progressbar" aria-label={f.categoria} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,Number(f.porcentaje))} style={{height:8,background:'#d1d5db',borderRadius:8,overflow:'hidden',marginTop:6}}><div style={{height:'100%',width:`${Math.max(0,Math.min(100,Number(f.porcentaje)))}%`,background:Number(f.porcentaje)>=100?'#dc2626':f.estado==='ALERTA'?'#d97706':'#16a34a'}}/></div><small>{Number(f.porcentaje).toFixed(1)}% · {f.estado}{f.riesgo_proyectado?' · Riesgo de cierre':''}</small></div>)}
        </div>
      })}
      <small>Totales de categorías presupuestadas. La proyección es estimada.</small>
    </div>
  </section>
}
