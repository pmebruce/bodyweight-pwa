import { effortNames, type Effort } from '../lib/adapt'

export default function EffortPicker({label,value,change}:{
  label:string; value?:Effort; change:(effort?:Effort)=>void
}) {
  return <div role="group" aria-label={label+'難度（選填）'} className="effort">
    <span>{label}<small>選填</small></span>
    {(Object.keys(effortNames) as Effort[]).map(key=>
      <button key={key} aria-pressed={value===key} onClick={()=>change(key===value ? undefined : key)}>
        {effortNames[key]}
      </button>)}
  </div>
}
