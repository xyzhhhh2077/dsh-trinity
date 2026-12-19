const roles = ['lead','plan','exec','review','backup']
const descriptor = { name:'local_trinity_choices', version:1, tables:[], hasGlobal:true }
const validRoute = route => typeof route === 'string' && route.length <= 512 && /^[^\s/]+\/\S+$/.test(route)
const validEffort = id => typeof id === 'string' && /^[-\w.]{1,64}$/.test(id)

// Keep the storage boundary independent of job snapshots and provider credentials.
function normalize(input) {
  if(input===null) return null
  const pins={},efforts={},helpers={}
  for(const role of roles) {
    const route=input?.pins?.[role]
    if(route!==''&&!validRoute(route))throw Error('invalid route')
    pins[role]=route
    const id=input?.efforts?.[role]
    if(id!==undefined) {
      if(!validEffort(id)||!(route||(role==='review'&&pins.plan)))throw Error('invalid effort')
      efforts[role]=id
    }
    const helper=input?.helpers?.[role]
    if(helper!==undefined) {
      if(!validRoute(helper?.route))throw Error('invalid helper route')
      if(helper.effort!==undefined&&!validEffort(helper.effort))throw Error('invalid helper effort')
      helpers[role]={route:helper.route}
      if(helper.effort!==undefined)helpers[role].effort=helper.effort
    }
  }
  return {pins,efforts,...(Object.keys(helpers).length?{helpers}:{})}
}

export function preferences(ctx) {
  let tail=Promise.resolve(), value=null, failed=false, loaded=false
  function enqueue(operation) {
    const result=tail.then(operation)
    tail=result.catch(()=>{failed=true;loaded=false})
    return result
  }
  async function access(change) {
    const unit=await ctx.storage.backend.get('json').kv.open(descriptor)
    try {
      if(change===undefined) value=normalize((await unit.loadAll()).global??null)
      else {await unit.setGlobal(change);value=change}
      loaded=true
      if(change!==undefined)failed=false
    } finally {await unit.close()}
  }
  return {
    read:()=>enqueue(async()=>{
      if(!loaded)try{await access()}catch{failed=true}
      return {preferences:value,preferenceError:failed}
    }),
    write(input) {
      const next=normalize(input)
      return enqueue(async()=>{
        if(loaded&&!failed&&JSON.stringify(next)===JSON.stringify(value))return
        await access(next)
      })
    },
    drain:()=>tail
  }
}
