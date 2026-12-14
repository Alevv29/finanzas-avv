import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { formatearMoneda } from './tipoCambio'
import './Presupuestos.css'
import ResumenGrupos from './ResumenGrupos'

const hoy = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
import { CATEGORIAS_GASTO as categoriasBase, normalizarCategoria } from './categoriasGasto'
const inicial = () => ({ categoria:'', limite:'', alerta_porcentaje:80 })
const num = x => Number(x || 0)
const clave = x => x.trim().toLocaleLowerCase('es-PE')
export default function Presupuestos() {
  const [mes,setMes] = useState(hoy().slice(0,7)), [moneda,setMoneda] = useState('PEN')
  const [filas,setFilas] = useState([]), [categorias,setCategorias] = useState(categoriasBase), [form,setForm] = useState(null)
  const [busy,setBusy] = useState(false), [error,setError] = useState(''), [aviso,setAviso] = useState(''), [filtro,setFiltro] = useState('TODOS')
  const lock = useRef(false)
  const periodo = mes+'-01'
  async function ejecutar(fn) {
    if(lock.current) return
    lock.current=true; setBusy(true); setError(''); setAviso('')
    try { await fn() } catch(e) { setError(e.message || String(e)) } finally { lock.current=false; setBusy(false) }
  }
  async function cargar() {
    const gen=await supabase.rpc('avv_generar_pagos_recurrentes')
    if(gen.error) throw gen.error
    const rs=await Promise.all([supabase.from('presupuestos_proyeccion').select('*').eq('mes',periodo).eq('moneda',moneda).order('categoria'),supabase.from('movimientos').select('categoria').eq('tipo','gasto'),supabase.from('gastos_recurrentes').select('categoria')])
    for(const r of rs) if(r.error) throw r.error
    setFilas(rs[0].data||[])
    const map=new Map(); for(const c of [...categoriasBase,...rs[1].data.map(x=>x.categoria),...rs[2].data.map(x=>x.categoria)]) if(c?.trim()&&!map.has(clave(c))) map.set(clave(c),c.trim())
    setCategorias([...map.values()].sort((a,b)=>a.localeCompare(b,'es')))
  }
  useEffect(()=>{setFilas([]);setForm(null);ejecutar(cargar)},[mes,moneda])
  const cambiar=(k,v)=>setForm(f=>({...f,[k]:v}))
  async function guardar(e) { e.preventDefault(); await ejecutar(async()=>{
    const categoria=normalizarCategoria(form.categoria), limite=Number(form.limite), alerta=Number(form.alerta_porcentaje)
    if(!categoria||categoria.length>200||!Number.isFinite(limite)||limite<=0||!Number.isInteger(alerta)||alerta<1||alerta>100) throw Error('Revisa la categoría, el límite y la alerta.')
    const datos={categoria,limite,alerta_porcentaje:alerta,mes:periodo,moneda}
    const r=form.id?await supabase.from('presupuestos').update(datos).eq('id',form.id).select('id').single():await supabase.from('presupuestos').insert(datos).select('id').single()
    if(r.error) throw r.error
    setForm(null); await cargar();setAviso('Presupuesto guardado.')
  }) }
  async function eliminar(f) { if(!window.confirm('¿Eliminar este límite? Tus gastos no se eliminarán.'))return;await ejecutar(async()=>{const r=await supabase.from('presupuestos').delete().eq('id',f.id).select('id').single();if(r.error)throw r.error;await cargar();setAviso('Presupuesto eliminado.')}) }
  async function copiar(){if(!window.confirm('¿Copiar los presupuestos del mes anterior en ambas monedas? Los existentes se conservarán.'))return;await ejecutar(async()=>{const r=await supabase.rpc('avv_copiar_presupuestos',{p_mes:periodo});if(r.error)throw r.error;await cargar();setAviso(`${r.data} presupuestos copiados en total.`)})}
  const total=k=>filas.reduce((s,f)=>s+num(f[k]),0), dinero=v=>formatearMoneda(num(v),moneda)
  const lista=filas.filter(f=>filtro==='TODOS'||(filtro==='RIESGO'?f.riesgo_proyectado:f.estado===filtro))
  return <section className="avv-pres">
    <header><div><small>FINANZAS AVV · PLANIFICACIÓN</small><h2>Mis presupuestos</h2><p>Controla tus gastos y anticipa el cierre mensual.</p></div><button disabled={busy||!!form} onClick={()=>setForm(inicial())}>+ Nuevo presupuesto</button></header>
    {error&&<p role="alert" className="avv-pres-error">{error}</p>}{aviso&&<p role="status">{aviso}</p>}
    <div className="avv-pres-tools"><label>Mes<input type="month" value={mes} disabled={busy||!!form} onChange={e=>{if(e.target.value)setMes(e.target.value)}}/></label><label>Moneda<select value={moneda} disabled={busy||!!form} onChange={e=>setMoneda(e.target.value)}><option value="PEN">Soles (PEN)</option><option value="USD">Dólares (USD)</option></select></label><button className="avv-pres-secondary" disabled={busy||!!form} onClick={copiar}>Copiar mes anterior</button><button className="avv-pres-secondary" disabled={busy} onClick={()=>ejecutar(cargar)}>Actualizar</button></div>
    <ResumenGrupos mes={mes}/>
    {form&&<form className="avv-pres-panel" onSubmit={guardar}><h3>{form.id?'Editar presupuesto':'Nuevo presupuesto'}</h3><div className="avv-pres-fields"><label>Categoría<select required value={normalizarCategoria(form.categoria)} onChange={e=>cambiar('categoria',e.target.value)}><option value="">Selecciona una categoría</option>{[...new Set([...categorias, ...(form.id ? [normalizarCategoria(form.categoria)] : [])])].map(c=><option key={c} value={c}>{c}</option>)}</select></label><label>Límite ({moneda})<input required type="number" min="0.01" max="999999999999.99" step="0.01" value={form.limite} onChange={e=>cambiar('limite',e.target.value)}/></label><label>Alerta (%)<input required type="number" min="1" max="100" step="1" value={form.alerta_porcentaje} onChange={e=>cambiar('alerta_porcentaje',e.target.value)}/></label></div><p>Las categorías deben coincidir con las de tus gastos. Los pagos de tarjeta históricos requieren revisión.</p><button disabled={busy}>Guardar presupuesto</button> <button type="button" className="avv-pres-secondary" disabled={busy} onClick={()=>setForm(null)}>Cancelar</button></form>}
    <div className="avv-pres-summary">{[['Presupuesto total','limite'],['Consumo real','consumido'],['Disponible real','disponible'],['Gastos comprometidos','comprometido'],['Proyección de cierre','proyectado'],['Disponible proyectado','disponible_proyectado']].map(([n,k])=><div key={k}><small>{n}</small><strong className={total(k)<0?'avv-pres-error':''}>{dinero(total(k))}</strong></div>)}</div>
    <p className="avv-pres-note">Resumen de categorías presupuestadas únicamente. La proyección es estimada; los compromisos incluyen pagos pendientes generados del mes. En meses futuros pueden faltar pagos aún no generados.</p>
    <div className="avv-pres-tools"><h3>Presupuestos por categoría</h3><label>Estado<select value={filtro} onChange={e=>setFiltro(e.target.value)}>{['TODOS','NORMAL','ALERTA','AGOTADO','EXCEDIDO','RIESGO'].map(x=><option key={x}>{x}</option>)}</select></label></div>
    {!lista.length&&<div className="avv-pres-panel">{busy?'Cargando…':'No hay presupuestos para este filtro.'}</div>}
    <div className="avv-pres-cards">{lista.map(f=><article className="avv-pres-panel" key={f.id}><div className="avv-pres-line"><h3>{f.categoria}</h3><span className={'avv-pres-status '+f.estado.toLowerCase()}>{f.estado}</span></div><div className="avv-pres-line"><strong>{dinero(f.consumido)} / {dinero(f.limite)}</strong><b>{num(f.porcentaje).toFixed(1)}%</b></div><div className="avv-pres-track" role="progressbar" aria-label={'Consumo '+f.categoria} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0,Math.min(100,num(f.porcentaje)))}><div className={f.estado.toLowerCase()} style={{width:Math.max(0,Math.min(100,num(f.porcentaje)))+'%'}}/></div><dl>{[['Disponible','disponible'],['Comprometido','comprometido'],['Proyectado','proyectado'],['Disponible proyectado','disponible_proyectado']].map(([n,k])=><div key={k}><dt>{n}</dt><dd className={num(f[k])<0?'avv-pres-error':''}>{dinero(f[k])}</dd></div>)}</dl>{f.riesgo_proyectado&&<p className="avv-pres-error">Riesgo de superar el límite al cierre.</p>}<small>Alerta al {f.alerta_porcentaje}%</small><div className="avv-pres-actions"><button className="avv-pres-secondary" disabled={busy||!!form} onClick={()=>setForm({...f})}>Editar</button><button className="avv-pres-secondary avv-pres-error" disabled={busy||!!form} onClick={()=>eliminar(f)}>Eliminar</button></div></article>)}</div>
  </section>
}
