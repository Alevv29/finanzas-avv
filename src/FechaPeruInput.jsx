import {useState,useRef} from 'react'
import {CalendarDays} from 'lucide-react'
export const fechaPeru = iso => iso ? iso.split('-').reverse().join('/') : ''
export default function FechaPeruInput({ value, onChange, required }) {
  const [texto, setTexto] = useState(() => fechaPeru(value))
  function editar(e) {
    const input = e.target
    const digitos = input.value.replace(/[^0-9]/g, '').slice(0, 8)
    const partes = [digitos.slice(0,2), digitos.slice(2,4), digitos.slice(4,8)].filter(Boolean)
    const nuevo = partes.join('/')
    setTexto(nuevo)
    const [d,m,y] = partes
    const iso = `${y}-${m}-${d}`
    const fecha = new Date(`${iso}T00:00:00Z`)
    const valido = digitos.length === 8 && Number(y) >= 1 && !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0,10) === iso
    input.setCustomValidity(!nuevo || valido ? '' : 'Ingresa una fecha válida en formato DD/MM/AAAA.')
    onChange(valido ? iso : '')
  }
  const calendario = useRef(null)
  const textoRef = useRef(null)
  return <div style={{display:"flex",gap:4,position:"relative",alignItems:"center",minWidth:0}}><input ref={textoRef} type="text" inputMode="numeric" placeholder="DD/MM/AAAA" maxLength={10} required={required} style={{width:'100%',minWidth:0,padding:10,border:'1px solid #d1d5db',borderRadius:8,boxSizing:'border-box',font:'inherit'}} value={texto} onChange={editar} />
    <button type="button" aria-label="Abrir calendario" title="Abrir calendario" style={{position:'relative',flexShrink:0,padding:8,border:'1px solid #d1d5db',borderRadius:8,background:'white',cursor:'pointer'}} onClick={()=>{try { calendario.current.showPicker() } catch { calendario.current.focus() }}}> <CalendarDays size={18}/> </button>
    <input ref={calendario} type="date" aria-label="Seleccionar fecha" tabIndex={-1} value={value||''} onChange={e=>{setTexto(fechaPeru(e.target.value));textoRef.current?.setCustomValidity('');onChange(e.target.value)}} style={{position:'absolute',right:0,bottom:0,width:1,height:1,opacity:0,pointerEvents:'none'}} />
  </div>
}
