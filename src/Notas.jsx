import PresupuestosAlertas from './PresupuestosAlertas'
import RecurrentesResumen from './RecurrentesResumen'
import FechaPeruInput, {fechaPeru} from './FechaPeruInput'
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { Plus, Pin, Pencil, Trash2, Check, Bell } from 'lucide-react'

const inicial = { titulo: '', descripcion: '', tipo: 'NOTA', categoria: 'General', prioridad: 'MEDIA', fecha_vencimiento: '', hora_recordatorio: '', frecuencia: 'NINGUNA', fijado: false, completado: false, color: '#6d28d9' }
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })
const fechaSiguiente = (fecha, frecuencia) => {
  const [y,m,d] = fecha.split('-').map(Number)
  const f = new Date(Date.UTC(y,m-1,d))
  if (frecuencia === 'DIARIA' || frecuencia === 'SEMANAL') f.setUTCDate(d + (frecuencia === 'DIARIA' ? 1 : 7))
  else { f.setUTCDate(1); f.setUTCMonth(m-1+(frecuencia === 'ANUAL' ? 12 : 1)); const ultimo = new Date(Date.UTC(f.getUTCFullYear(),f.getUTCMonth()+1,0)).getUTCDate(); f.setUTCDate(Math.min(d,ultimo)) }
  return f.toISOString().slice(0,10)
}
const campo = { padding: 10, border: '1px solid #d1d5db', borderRadius: 8, width: '100%', boxSizing: 'border-box', font: 'inherit' }
const boton = { padding: '9px 13px', border: '1px solid #d1d5db', borderRadius: 8, cursor: 'pointer', background: 'white', color: '#374151', display: 'inline-flex', alignItems: 'center', gap: 6 }
const primario = { ...boton, background: '#6d28d9', color: 'white', border: 'none' }
export default function Notas() {
  const [notas,setNotas] = useState([]), [form,setForm] = useState(null), [filtro,setFiltro] = useState('Pendientes'), [busqueda,setBusqueda] = useState(''), [error,setError] = useState(''), [cargando,setCargando] = useState(true), [ocupado,setOcupado] = useState(false)
  async function cargar() {
    const {data,error} = await supabase.from('notas_recordatorios').select('*').order('fijado',{ascending:false}).order('fecha_vencimiento',{ascending:true,nullsFirst:false}).order('creado_en',{ascending:false})
    if(error) throw error
    setNotas(data || [])
  }
  useEffect(() => { cargar().catch(e=>setError(e.message)).finally(()=>setCargando(false)) },[])
  async function operar(fn) { setOcupado(true); setError(''); try { await fn(); await cargar() } catch(e) { setError(e.message) } finally { setOcupado(false) } }
  const revisar = async (consulta) => { const {error} = await consulta; if(error) throw error }
  const actualizar = (id,datos) => revisar(supabase.from('notas_recordatorios').update(datos).eq('id',id).select('id').single())
  function guardar(e) { e.preventDefault(); operar(async()=>{
    const {id,titulo,descripcion,tipo,categoria,prioridad,fecha_vencimiento,hora_recordatorio,frecuencia,fijado,completado,color}=form
    if(!titulo.trim()) throw new Error('Ingresa un título.')
    if((tipo==='RECORDATORIO'||frecuencia!=='NINGUNA')&&!fecha_vencimiento) throw new Error('Selecciona una fecha.')
    const datos={titulo:titulo.trim(),descripcion,tipo,categoria:categoria.trim()||'General',prioridad,fecha_vencimiento:fecha_vencimiento||null,hora_recordatorio:hora_recordatorio||null,frecuencia,fijado,completado,color}
    if(id) await actualizar(id,datos); else await revisar(supabase.from('notas_recordatorios').insert(datos).select('id').single())
    setForm(null)
  }) }
  function completar(n) { operar(()=>actualizar(n.id,!n.completado&&n.frecuencia!=='NINGUNA'&&n.fecha_vencimiento ? {fecha_vencimiento:fechaSiguiente(n.fecha_vencimiento,n.frecuencia),completado:false} : {completado:!n.completado})) }
  const visibles=notas.filter(n=>(filtro==='Todos'||(filtro==='Completadas'?n.completado:filtro==='Vencidas'?!n.completado&&n.fecha_vencimiento&&n.fecha_vencimiento<hoy():!n.completado))&&`${n.titulo} ${n.descripcion||''} ${n.categoria}`.toLowerCase().includes(busqueda.toLowerCase()))
  const cambiar=(k,v)=>setForm(f=>({...f,[k]:v}))
  return <section style={{padding:'clamp(16px,4vw,36px)',maxWidth:1200,margin:'auto',color:'#374151'}}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:12}}><div><h1 style={{margin:0}}>Notas y recordatorios</h1><p>Organiza tus pendientes y fechas importantes.</p></div><button style={primario} disabled={ocupado} onClick={()=>setForm({...inicial})}><Plus size={18}/> Nueva nota</button></div>
    <RecurrentesResumen vista="notas"/>
    <PresupuestosAlertas/>
    {error&&<p role="alert" style={{color:'#dc2626'}}>{error}</p>}
    <div style={{display:'flex',gap:10,flexWrap:'wrap',marginBottom:20}}><input style={{...campo,maxWidth:300}} placeholder="Buscar notas..." value={busqueda} onChange={e=>setBusqueda(e.target.value)}/>{['Pendientes','Todos','Completadas','Vencidas'].map(f=><button key={f} style={f===filtro?primario:boton} onClick={()=>setFiltro(f)}>{f}</button>)}</div>
    {form&&<form onSubmit={guardar} style={{background:'white',padding:20,borderRadius:12,border:'1px solid #e5e7eb',marginBottom:24,display:'grid',gap:12}}>
      <h2>{form.id?'Editar nota':'Nueva nota'}</h2>
      <label>Título<input required maxLength={200} style={campo} value={form.titulo} onChange={e=>cambiar('titulo',e.target.value)}/></label>
      <label>Descripción<textarea rows={4} style={campo} value={form.descripcion||''} onChange={e=>cambiar('descripcion',e.target.value)}/></label>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:12}}>
      {Object.entries({tipo:['NOTA','RECORDATORIO'],prioridad:['BAJA','MEDIA','ALTA'],frecuencia:['NINGUNA','DIARIA','SEMANAL','MENSUAL','ANUAL']}).map(([k,op])=><label key={k}>{k[0].toUpperCase()+k.slice(1)}<select style={campo} value={form[k]} onChange={e=>cambiar(k,e.target.value)}>{op.map(o=><option key={o}>{o}</option>)}</select></label>)}
      <label>Categoría<input style={campo} value={form.categoria} onChange={e=>cambiar('categoria',e.target.value)}/></label><label>Fecha<FechaPeruInput key={form.id||'nueva'} value={form.fecha_vencimiento} required={form.tipo==='RECORDATORIO'||form.frecuencia!=='NINGUNA'} onChange={v=>cambiar('fecha_vencimiento',v)}/></label><label>Hora<input type="time" style={campo} value={(form.hora_recordatorio||'').slice(0,5)} onChange={e=>cambiar('hora_recordatorio',e.target.value)}/></label><label>Color<input type="color" style={campo} value={form.color||'#6d28d9'} onChange={e=>cambiar('color',e.target.value)}/></label></div>
      <label><input type="checkbox" checked={form.fijado} onChange={e=>cambiar('fijado',e.target.checked)}/> Fijar nota</label><div style={{display:'flex',gap:10}}><button style={primario} disabled={ocupado}>Guardar</button><button type="button" style={boton} disabled={ocupado} onClick={()=>setForm(null)}>Cancelar</button></div>
    </form>}
    {cargando?<p>Cargando...</p>:visibles.length===0?<p>No hay notas para mostrar.</p>:<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,280px),1fr))',gap:16}}>{visibles.map(n=><article key={n.id} style={{background:'white',border:'1px solid #e5e7eb',borderTop:`4px solid ${n.color||'#6d28d9'}`,borderRadius:12,padding:18,overflowWrap:'anywhere'}}><div style={{display:'flex',gap:8,alignItems:'center',fontSize:12}}>{n.tipo==='RECORDATORIO'&&<Bell size={15}/>} {n.categoria} · {n.prioridad} {n.fijado&&<Pin size={15}/>}</div><h3 style={{textDecoration:n.completado?'line-through':'none'}}>{n.titulo}</h3><p style={{whiteSpace:'pre-wrap'}}>{n.descripcion}</p>{n.fecha_vencimiento&&<p style={{color:!n.completado&&n.fecha_vencimiento<hoy()?'#dc2626':'inherit'}}>Fecha: {fechaPeru(n.fecha_vencimiento)} {(n.hora_recordatorio||'').slice(0,5)} {n.frecuencia!=='NINGUNA'&&`· ${n.frecuencia}`}</p>}<div style={{display:'flex',flexWrap:'wrap',gap:6}}><button style={boton} disabled={ocupado} onClick={()=>completar(n)}><Check size={16}/>{n.completado?'Reabrir':n.frecuencia!=='NINGUNA'?'Siguiente fecha':'Completar'}</button><button style={boton} disabled={ocupado} aria-label="Fijar o desfijar" onClick={()=>operar(()=>actualizar(n.id,{fijado:!n.fijado}))}><Pin size={16}/></button><button style={boton} disabled={ocupado} aria-label="Editar" onClick={()=>setForm({...n})}><Pencil size={16}/></button><button style={boton} disabled={ocupado} aria-label="Eliminar" onClick={()=>{if(window.confirm('¿Eliminar esta nota?')) operar(()=>revisar(supabase.from('notas_recordatorios').delete().eq('id',n.id).select('id').single()))}}><Trash2 size={16}/></button></div></article>)}</div>}
  </section>
}
