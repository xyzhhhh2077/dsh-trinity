import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {apply,inject} from '../index.js'
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url)))
const scope={sessionId:'a'}
function fixture(){
  const command={},jobs=[],a={id:'a'},b={id:'b'},panels={},strips={}
  const agents=new Map([['a',a],['b',b]])
  const go={panel(id,def){panels[id]=def},strip(id,fn){strips[id]=fn}}
  let release
  const ctx={inject(names,cb){if(names.includes('dshGo'))cb({...ctx,dshGo:go})},get:n=>n==='agents'?agents:undefined,
    effect:fn=>fn(),on(){},tools:{register(){}},commands:{register(c){command[c.name]=c}},
    subagentModelSelection:{allowedRoutes:()=>[{provider:'p',model:'gpt-chat'}]},workingDirectory:{get:()=>'/tmp'},
    subagents:{rootOf:x=>x,getProvider:()=>({capabilities:{agentOptions:true,outputSchema:true}}),resolveMaxDepth:()=>1,
      startActivation:async()=>({result:new Promise(r=>release=r),dispose:async()=>release({stopReason:'aborted'})})},
    jobs:{start(spec){jobs.push(spec.run({updateProgress(){}}));return 'job'}}}
  apply(ctx)
  return {jobs,agents,panel:panels.trinity,strip:strips.activity,submit:rawInput=>command.trinity.handler({agent:a,rawInput,signal:new AbortController().signal,commandId:'cmd'})}
}
test('mobile bridge is optional and declared for chat, with a command fallback',()=>{
  assert.ok(!inject.includes('dshGo'));assert.equal(pkg.dshGo?.v,1)
  assert.ok(pkg.files.includes('mobile.js'));assert.ok(pkg.engines.dsh.includes('0.3.0-rc.2'))
  assert.ok(pkg.dshGo.contributes.panels[0].placement.includes('chat.panel'))
  const t=fixture();assert.equal(t.panel.view(scope).type,'stack')
  assert.deepEqual(t.panel.actions.status(scope),{command:{name:'trinity',args:'status'}})
  assert.ok(t.panel.actions.start(scope).insert.startsWith('/trinity run -- '));assert.equal(t.jobs.length,0)
})
test('native feed is session scoped and never executes a paid command just from a tap',async()=>{
  const t=fixture(),seen=[],other=[],strip=[]
  const caps={protocol:1,locale:'zh'}
  const stop=t.panel.data(scope,x=>seen.push(x),caps),off=t.panel.data({sessionId:'b'},x=>other.push(x),caps),close=t.strip(scope,x=>strip.push(x),caps)
  await t.submit('solo --plan=p/gpt-chat -- PRIVATE_TASK')
  const live=seen.at(-1);assert.match(live.stage,/分析/);assert.match(live.model,/gpt-chat/)
  assert.doesNotMatch(JSON.stringify([live,strip]),/PRIVATE_TASK/);assert.doesNotMatch(JSON.stringify(other),/gpt-chat/)
  const value=live.controls.find(x=>x.action.id==='pause').action.args
  assert.ok(!t.panel.actions.pause({sessionId:'b'},{value}).command)
  const pause=t.panel.actions.pause(scope,{value});assert.match(pause.command.args,/^pause /)
  await t.submit(pause.command.args);await t.jobs[0].done
  assert.ok(!t.panel.actions.pause(scope,{value}).command)
  const resume=seen.at(-1).controls.find(x=>x.action.id==='resume').action.args
  assert.match(t.panel.actions.resume(scope,{value:resume}).insert,/^\/trinity resume /)
  assert.equal(t.jobs.length,1);t.agents.set('a',{id:'a'});assert.ok(!t.panel.actions.resume(scope,{value:resume}).insert)
  stop();off();close()
})
