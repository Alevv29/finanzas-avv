import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {supabase} from './supabase'
import {formatearMoneda} from './tipoCambio'
import {fechaPeru} from './FechaPeruInput'
import {hoyPeru} from './RecurrentesResumen'
export function useCuotas(){
 const [data,setData]=useState({cuotas:[],loading:true,error:''})
 useEffect(()=>{let active=true,seq=0;async function load(){const token=++seq;try{let cuotas=[],offset=0;while(true){const {data,error}=await supabase.from('deudas_cuotas_estado').select('id,deuda_id,nombre,numero,vencimiento,moneda,capital,capital_pagado,pendiente,estado').order('vencimiento').order('id').range(offset,offset+499);if(error)throw error;cuotas.push(...(data||[]));if(!data||data.length<500)break;offset+=500}if(active&&token===seq)setData({cuotas,loading:false,error:''})}catch(e){if(active&&token===seq)setData({cuotas:[],loading:false,error:e.message||'No se pudieron consultar las cuotas'})}}load();window.addEventListener('focus',load);return()=>{active=false;window.removeEventListener('focus',load)}},[])
 return data
}
export const fechaLimite=(dias)=>new Date(Date.parse(hoyPeru())+dias*86400000).toISOString().slice(0,10)
const suma=(xs,k)=>xs.reduce((a,q)=>a+Number(q[k]||0),0)
export default function DeudasResumen({vista='dashboard'}){
 const {cuotas,loading,error}=useCuotas(), hoy=hoyPeru(), pendientes=cuotas.filter(q=>Number(q.pendiente)>0), alertas=pendientes.filter(q=>q.vencimiento<=fechaLimite(7)), mes=pendientes.filter(q=>q.vencimiento.startsWith(hoy.slice(0,7)))
 return <section style={{border:'1px solid #9ca3af55',borderRadius:16,padding:18,marginBottom:20}}><h3>{vista==='notas'?'Alertas de cuotas y deudas':'Cuotas y deudas'}</h3>{loading?<p>Cargando cuotas...</p>:error?<p role="alert">{error}</p>:<>{vista!=='notas'&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12}}>{['PEN','USD'].map(m=><div key={m} style={{border:'1px solid #9ca3af55',borderRadius:10,padding:12}}><small>Capital pendiente · {m}</small><h3>{formatearMoneda(suma(cuotas.filter(q=>q.moneda===m),'capital')-suma(cuotas.filter(q=>q.moneda===m),'capital_pagado'),m)}</h3><p>Cuotas pendientes del mes: {formatearMoneda(suma(mes.filter(q=>q.moneda===m),'pendiente'),m)}</p></div>)}</div>}<p>{pendientes.filter(q=>q.vencimiento<hoy).length} vencidas · {alertas.filter(q=>q.vencimiento>=hoy).length} próximas (7 días)</p>{alertas.length===0?<p>No hay cuotas vencidas ni próximas.</p>:alertas.map(q=><div key={q.id} style={{borderLeft:`3px solid ${q.vencimiento<hoy?'#dc2626':'#d97706'}`,padding:'8px 12px',marginBottom:8}}><b>{q.nombre} · cuota {q.numero}</b><div>{fechaPeru(q.vencimiento)} · {formatearMoneda(q.pendiente,q.moneda)} · {q.vencimiento<hoy?'Vencida':q.vencimiento===hoy?'Vence hoy':'Próxima'}</div></div>)}</>}<Link to="/deudas">Ver cuotas y deudas</Link><p style={{fontSize:12}}>Importes informativos; no se suman nuevamente a gastos ni saldos de tarjetas.</p></section>
}
