import React,{useState,useEffect} from 'react'
export const categories=['Starters','Main Course','Indian Specialties','South Indian','Desserts','Beverages'],events=['Birthday Celebrations','Family Gatherings','Anniversary Dinners','Private Dining','Small Corporate Events']
export const photos=['1414235077428-338989a2e8c0','1473093295043-cdd812d0e601','1555939594-58d7cb561ad1','1512621776951-a57141f2eefd','1517248135467-4c7edcad34c4','1551024506-0bccd828d307'].map(id=>'https://images.unsplash.com/photo-'+id+'?auto=format&fit=crop&w=1600&q=85')
export function Field({name,label,type='text',options,value,required=true}){const props={name,defaultValue:value,required};return <label>{label||name}{options?<select {...props}>{options.map(x=><option key={x}>{x}</option>)}</select>:type==='textarea'?<textarea {...props} rows="4"/>:<input {...props} type={type} min={type==='number'?1:type==='date'?new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'}):undefined}/>}</label>}
export function Form({children,submit,action='Send enquiry'}){const [msg,set]=useState(''),[busy,lock]=useState(false);return <form onInput={()=>set('')} onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;lock(true);set('');try{const out=await submit(Object.fromEntries(new FormData(f)));set(out||'Saved successfully.')}catch(err){set(err.message)}finally{lock(false)}}}>{children}<button disabled={busy}>{busy?'Saving…':action}</button><div role="status">{msg}</div></form>}



