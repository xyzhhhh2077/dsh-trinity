import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

const url = new URL('../index.js', import.meta.url)
const plugin = existsSync(url) ? await import(url) : {}
const catalog = ['gemini-pro', 'gpt-5', 'deepseek-test', 'claude-sonnet'].map(model => ({ provider: 'p', model }))
function fixture(routes = catalog, decide = () => 'pass', disk = {}) {
  assert.equal(typeof plugin.apply, 'function', 'Trinity must register a native command')
  const calls = [], closed = [], agent = { id: 'parent' }, ctrl = new AbortController()
  const jobs=new Map()
  let command, unload, sync
  const ctx = {
    on(name,fn) { if(name==='session/event')ctx.emitSession=fn; if(name==='agent/created')ctx.emitCreated=fn },
    storage:{backend:{get:()=>({kv:{open:async()=>({
      loadAll:async()=>({global:structuredClone(disk.value??null)}),
      setGlobal:async value=>{if(disk.fail)throw Error('private');disk.value=structuredClone(value)},close:async()=>{}
    })}})}},
    jobs:{start(spec){
      const id='trinity-'+String(jobs.size+1).padStart(16,'0')
      const hooks=spec.run({id,updateProgress(){}})
      jobs.set(id,{...hooks,owner:spec.owner});return id
    }},
    effect(fn) { unload = fn() },
    tools: { register(def) { ctx.inspector=def;return ()=>{} } },
    modelController: { catalog:async()=>({groups:[{id:'p',name:'Main',models:catalog.map(r=>({id:r.model,name:r.model,reasoning:{efforts:(r.model==='gpt-5'?['high','max']:['low']).map(id=>({id}))}}))}],failures:[]}) },
    commands: { register(c) { if(c.name==='trinity-sync')sync=c;else command = c; return () => {} } },
    subagentModelSelection: { allowedRoutes: () => routes },
    workingDirectory: { get: () => 'E:/repo' },
    subagents: {
      rootOf: a => a, resolveMaxDepth: () => 1,
      getProvider: () => ({ capabilities: { agentOptions: true, outputSchema: true } }),
      async startActivation(spec) {
        calls.push(spec)
        const n = calls.length
        const mode = decide(n, spec)
        const structured = { summary: `报告${n}`, ...(spec.outputSchema.properties.verdict ? { verdict: mode } : { blocked: mode === 'stop' }) }
        return { result: Promise.resolve({ stopReason: ['error','refusal','aborted'].includes(mode)?mode:'completed', structured, output: [] }), dispose: async () => { closed.push(n) } }
      }
    }
  }
  plugin.apply(ctx, {})
  assert.equal(command.name,'trinity')
  let seq=0
  const submit = (rawInput = '',signal=ctrl.signal) => command.handler({ rawInput,agent,signal,commandId:'cmd-'+(++seq) })
  const send = async(rawInput='')=>{
    const result=await submit(rawInput)
    const job=jobs.get(result.text.split(' ').at(-1))
    if(!job)return result
    await job.done
    return submit('status')
  }
  const view = async (cursor='',owner=agent) => {
    assert.ok(sync,'a session-scoped panel reader must be registered')
    const r=await sync.handler({rawInput:cursor,agent:owner,signal:ctrl.signal})
    return JSON.parse(r.text)
  }
  return { send, calls, closed, ctrl, ctx, unload, view, submit, jobs,agent }
}
test('solo uses only its own authorized model and never overwrites team preferences or claims acceptance',async()=>{
  for(const role of ['lead','plan','exec','review','backup']){
    const disk={},t=fixture([catalog[1]],()=>role==='review'?'revise':'pass',disk)
    const result=await t.send(`solo --${role}=p/gpt-5 --${role}-effort=high -- 只做一项`)
    assert.equal(result.kind,'success');assert.match(result.text,/单派/);assert.doesNotMatch(result.text,/已通过验收/)
    assert.equal(t.calls.length,1);assert.equal(t.calls[0].agentOptions.reasoningEffort,'high')
    const {run}=await t.view();assert.equal(run.solo,role);assert.equal(run.steps[0].role,role)
    assert.equal(disk.value,undefined)
  }
})
test('only the intended main stage receives the read-only assistant report',async()=>{
  const t=fixture();const result=await t.send('run --exec-helper=p/claude-sonnet --exec-helper-effort=low -- 完成任务')
  assert.equal(result.kind,'success');assert.equal(t.calls.length,6)
  const {run,preferences}=await t.view();const row=run.steps[2]
  assert.equal(row.helper,true);assert.equal(row.role,'exec');assert.equal(row.model,'p/claude-sonnet')
  assert.equal(row.effort,'low');assert.match(t.calls[2].prompt[0].text,/只读/)
  assert.match(t.calls[3].prompt[0].text,/报告3/);assert.doesNotMatch(t.calls[4].prompt[0].text,/报告3/)
  assert.deepEqual(preferences.helpers,{exec:{route:'p/claude-sonnet',effort:'low'}})
  assert.deepEqual(run.helpers,preferences.helpers);assert.equal(run.steps[3].helper,false)
  assert.ok(t.calls.every(c=>c.parent===t.agent&&c.maxDepth===1));assert.equal(new Set(run.steps.map(s=>s.uid)).size,6)
})
test('assistant authorization and reasoning are checked before dispatch and after revocation',async()=>{
  for(const flags of ['--exec-helper=p/unknown','--exec-helper=p/claude-sonnet --exec-helper-effort=max']){
    const t=fixture();assert.equal((await t.send(`run ${flags} -- x`)).kind,'error');assert.equal(t.calls.length,0)
  }
  const list=[...catalog],t=fixture(list,n=>{if(n===2)list.pop();return 'pass'})
  await t.send('run --exec-helper=p/claude-sonnet -- x');assert.equal(t.calls.length,2)
  const {run}=await t.view();assert.equal(run.current.helper,true);assert.ok(run.ticket)
  assert.equal((await t.send(`resume ${run.ticket} p/gpt-5 high`)).kind,'success')
  assert.equal(t.calls[2].agentOptions.model,'gpt-5');assert.equal(t.calls[3].agentOptions.model,catalog[2].model)
})
test('the read-only guard binds only to reserved child ids',async()=>{
  const t=fixture();const start=t.ctx.subagents.startActivation,guards=[]
  t.ctx.subagents.startActivation=async spec=>{
    const scoped=id=>({id,ctx:{effect:fn=>fn(),tools:{guard:g=>{guards.push([id,g]);return ()=>{}}}}})
    t.ctx.emitCreated?.({agent:scoped('unrelated')});t.ctx.emitCreated?.({agent:scoped(spec.childId)})
    return start(spec)
  }
  await t.send('solo --plan=p/gpt-5 -- 检查')
  assert.equal(guards.length,1);assert.equal(guards[0][0],t.calls[0].childId)
  for(const name of ['read','glob','grep','structured_output'])assert.equal(guards[0][1]({name}),undefined)
  for(const name of ['write','bash','subagent','unfamiliar'])assert.ok(guards[0][1]({name}))
})
// A late successful result while stopping must not become a handoff.
async function hold(t,command,at=1,cleanup=async()=>{}){
  const start=t.ctx.subagents.startActivation,gate=Promise.withResolvers(),ready=Promise.withResolvers()
  t.ctx.subagents.startActivation=async spec=>{
    const child=await start(spec)
    if(t.calls.length!==at)return child
    ready.resolve()
    return {result:gate.promise,dispose:async()=>{gate.resolve(await child.result);await cleanup();await child.dispose()}}
  }
  const ack=await t.submit(command);const job=t.jobs.get(ack.text.split(' ').at(-1))
  assert.ok(job,ack.text);await Promise.race([ready.promise,job.done]);assert.equal(t.calls.length,at)
  const {run}=await t.view();assert.ok(run.current.uid)
  return {job,run,target:run.id+' '+run.current.uid}
}
test('pause execution, preserve only earlier steps and resume without repeating them',async()=>{
  const t=fixture();const {job,target,run}=await hold(t,'run x',3)
  assert.equal((await t.submit(`pause ${run.id} ${run.steps[0].uid}`)).kind,'error')
  assert.equal((await t.submit('pause '+target)).kind,'success');await job.done
  const paused=(await t.view()).run;assert.equal(paused.outcome,'paused');assert.ok(paused.ticket)
  assert.equal(paused.steps.length,2);assert.equal(paused.current.stage,'执行');assert.deepEqual(t.closed,[1,2,3])
  assert.equal((await t.send(`resume ${paused.ticket}`)).kind,'success');assert.equal(t.calls.length,6)
  assert.match(t.calls[3].prompt[0].text,/已有改动/);assert.doesNotMatch(t.calls[3].prompt[0].text,/报告3/)
  assert.equal((await t.view()).run.steps[2].attempt,2)
})
test('retry waits for disposal, gives a fresh identity and rejects double clicks on solo jobs',async()=>{
  const t=fixture(),cleanup=Promise.withResolvers()
  const {target,job,run}=await hold(t,'solo --exec=p/deepseek-test -- x',1,()=>cleanup.promise)
  assert.equal((await t.submit('retry '+target)).kind,'success')
  assert.equal((await t.submit('retry '+target)).kind,'error');assert.equal((await t.view()).run.stopping,true)
  assert.equal(t.calls.length,1);cleanup.resolve();assert.equal((await job.done).status,'completed')
  const final=(await t.view()).run;assert.equal(final.id,run.id);assert.equal(final.attempts.length,1)
  assert.equal(final.attempts[0].uid,run.current.uid);assert.notEqual(final.current.uid,run.current.uid)
  assert.equal(final.steps[0].attempt,2);assert.equal(t.calls.length,2);assert.deepEqual(t.closed,[1,2])
})
test('retry never overlaps an unconfirmed cleanup or survives a terminal cancel',async()=>{
  for(const failed of [false,true]){
    const t=fixture(),cleanup=Promise.withResolvers()
    const {job,target}=await hold(t,'run x',1,async()=>{await cleanup.promise;if(failed)throw Error('PRIVATE')})
    await t.submit('retry '+target);if(!failed)await t.submit('cancel');cleanup.resolve();await job.done
    const {run}=await t.view();assert.equal(t.calls.length,1);assert.ok(!run.ticket);assert.ok(!run.canReplay)
    if(failed)assert.match(run.reason,/清理/)
  }
})
test('paused assistant and parent are independent recovery points',async()=>{
  const t=fixture(catalog,n=>n===4?'error':'pass')
  const {job,target}=await hold(t,'run --exec-helper=p/claude-sonnet -- x',3)
  await t.submit('pause '+target);await job.done;const first=(await t.view()).run
  assert.equal(first.current.helper,true);await t.send('resume '+first.ticket+' p/gpt-5 max')
  const next=(await t.view()).run;assert.notEqual(next.ticket,first.ticket);assert.equal(next.current.helper,true)
  await t.send('resume '+next.ticket);assert.equal(t.calls[4].agentOptions.reasoningEffort,'max')
  assert.equal(t.calls[5].agentOptions.model,catalog[2].model);assert.equal(t.calls.length,8)
})
test('replay keeps the prefix and rejects a stale card, never passes discarded summaries',async()=>{
  const t=fixture();await t.send('run --exec-helper=p/claude-sonnet -- x');const old=(await t.view()).run
  assert.equal(old.canReplay,true);const cmd=`replay ${old.id} ${old.steps[3].uid}`
  assert.equal((await t.send(cmd)).kind,'success');assert.equal(t.calls.length,9)
  const newer=(await t.view()).run;assert.equal(newer.steps[2].uid,old.steps[2].uid);assert.equal(newer.steps[3].attempt,2)
  assert.match(t.calls[6].prompt[0].text,/已有改动/);assert.match(t.calls[6].prompt[0].text,/报告3/)
  assert.doesNotMatch(t.calls[6].prompt[0].text,/报告[456]/)
  assert.equal((await t.send(cmd)).kind,'error');assert.equal((await t.view('- cmd-1')).run.canReplay,false)
  assert.equal(t.calls.length,9)
})
test('a reported blocker can be retried by hand but never auto-passes or changes models',async()=>{
  for(const n of [2,3,5,6]){
    const t=fixture(catalog,i=>i===n?'stop':'pass')
    const result=await t.send('run --exec-helper=p/claude-sonnet -- x')
    assert.equal(result.kind,'error');assert.equal(t.calls.length,n)
    const {run}=await t.view();assert.equal(run.ticket,null);assert.equal(run.canReplay,true)
    assert.equal(run.steps.at(-1).verdict,'stop')
    assert.equal((await t.send(`replay ${run.id} ${run.steps.at(-1).uid}`)).kind,'success')
    assert.equal(t.calls.length,7);assert.deepEqual(t.calls[n-1].agentOptions,t.calls[n].agentOptions)
    assert.match(t.calls[n].prompt[0].text,/不代表新增授权/)
  }
})
test('retrying a later step does not depend on an earlier one-off helper still being authorized',async()=>{
  const routes=[...catalog],t=fixture(routes,n=>n===5?'error':'pass')
  await t.send('run --plan-helper=p/claude-sonnet --plan-helper-effort=low -- x')
  const {run}=await t.view();assert.ok(run.ticket);routes.pop()
  assert.equal((await t.send('resume '+run.ticket)).kind,'success');assert.equal(t.calls.length,7)
  assert.equal(t.calls.filter(c=>c.agentOptions.model==='claude-sonnet').length,1)
})
test('retrying an earlier step never changes a later model that was switched during recovery',async()=>{
  const t=fixture(catalog,n=>n===5?'error':'pass');await t.send('run x')
  const ticket=(await t.view()).run.ticket
  await t.send(`resume ${ticket} p/claude-sonnet low`)
  const {run}=await t.view();assert.equal(run.steps.at(-1).model,'p/claude-sonnet')
  await t.send(`replay ${run.id} ${run.steps[0].uid}`)
  assert.equal(t.calls[6].agentOptions.model,catalog[0].model)
  assert.equal(t.calls.at(-1).agentOptions.model,'claude-sonnet')
})
test('whole-job stop keeps a nonblocking, single-use checkpoint after cleanup only',async()=>{
  for(const native of [true,false]){
    const t=fixture(),cleanup=Promise.withResolvers()
    const {job,run}=await hold(t,'run x',3,()=>cleanup.promise)
    if(native)job.cancel('PRIVATE_REASON');else await t.submit('cancel '+run.id)
    const stopping=(await t.view()).run;assert.equal(stopping.stopping,true);assert.ok(!stopping.checkpoint)
    cleanup.resolve();assert.equal((await job.done).status,'killed')
    const stopped=(await t.view()).run;assert.equal(stopped.outcome,'cancelled');assert.equal(stopped.ticket,null)
    assert.ok(stopped.checkpoint);assert.ok(stopped.issue.hint);assert.equal(stopped.steps.length,2)
    const status=await t.send('status');assert.ok(status.text.includes('/trinity resume '+stopped.checkpoint));assert.doesNotMatch(status.text,/PRIVATE_REASON/)
    const res='resume '+stopped.checkpoint;assert.equal((await t.send(res)).kind,'success');assert.equal(t.calls.length,6)
    assert.match(t.calls[3].prompt[0].text,/已有改动/);assert.equal((await t.send(res)).kind,'error')
  }
})
test('discard, a new task, or loss of the owner invalidates the optional checkpoint',async()=>{
  for(const mode of ['discard','replace','owner disposed','session archived','jobs service disposed']){
    const t=fixture(),{job}=await hold(t,'run x',2)
    const normal=['discard','replace'].includes(mode);job.cancel(normal?'user':mode);await job.done
    const {run}=await t.view();assert.equal(!!run.checkpoint,normal)
    if(mode==='discard')assert.equal((await t.submit('discard '+run.checkpoint)).kind,'success')
    if(mode==='replace')assert.equal((await t.send('run y')).kind,'success')
    assert.ok(!(await t.view()).run.checkpoint);assert.equal((await t.submit('resume '+run.checkpoint)).kind,'error')
  }
})
test('a provider HTTP error has an actionable sanitized reason and retains the exact failed helper',async()=>{
  const t=fixture(catalog,n=>n===2?'error':'pass'),start=t.ctx.subagents.startActivation
  t.ctx.subagents.startActivation=async spec=>{
    const child=await start(spec)
    if(t.calls.length===2)t.ctx.emitSession({id:spec.childId},{seq:5,type:'turn/end',data:{reason:{kind:'error',error:{code:'RATE_LIMIT',status:429,message:'PRIVATE_STREAM'}}}})
    return child
  }
  const result=await t.send('run --plan-helper=p/claude-sonnet -- x');const {run}=await t.view()
  assert.equal(run.current.helper,true);assert.equal(run.issue.status,429);assert.ok(run.issue.hint)
  assert.match(result.text,/429/);assert.doesNotMatch(JSON.stringify({run,result}),/PRIVATE_STREAM/)
  assert.equal((await t.send('resume '+run.ticket)).kind,'success');assert.equal(t.calls.length,7)
  const next=(await t.view()).run;assert.ok(!next.issue);assert.match(next.attempts[0].reason,/429/)
})
test('result diagnostics are classified without raw payloads and terminal reasons stay distinct',async()=>{
  for(const [reason,diagnostic,pattern,checkpoint] of [
    ['error','CONTEXT_WINDOW_EXCEEDED PRIVATE',/上下文/,false],['max-tokens','PRIVATE',/上限|过长/,false],
    ['aborted','PRIVATE',/中断|停止/,true],['refusal','PRIVATE',/拒绝/,false]
  ]){
    const t=fixture();t.ctx.subagents.startActivation=async()=>({result:Promise.resolve({stopReason:reason,diagnostic}),dispose:async()=>{}})
    const result=await t.send('run x');const {run}=await t.view()
    assert.match(result.text,pattern);assert.ok(run.issue.hint);assert.equal(!!run.checkpoint,checkpoint)
    assert.doesNotMatch(JSON.stringify({result,run}),/PRIVATE/)
  }
})
test('a rejected model switch explains validation failure without consuming the checkpoint',async()=>{
  const t=fixture(catalog,n=>n===2?'error':'pass');await t.send('run x')
  const original=(await t.view()).run
  const res=await t.send('resume '+original.ticket+' p/claude-sonnet max')
  const after=(await t.view()).run
  assert.equal(after.issue.code,'EFFORT_UNAVAILABLE');assert.match(res.text,/推理等级/)
  assert.equal(after.ticket,original.ticket);assert.equal(after.current.model,original.current.model)
  assert.equal((await t.send('resume '+original.ticket)).kind,'success');assert.equal(t.calls.length,6)
})
test('unsafe teardown produces a specific error instead of any continue button',async()=>{
  const t=fixture(),{job}=await hold(t,'run x',2,async()=>{throw Error('PRIVATE')})
  await t.submit('cancel');await job.done;const {run}=await t.view()
  assert.equal(run.issue.code,'CLEANUP_UNCONFIRMED');assert.ok(!run.checkpoint&&!run.ticket&&!run.canReplay)
  assert.doesNotMatch(JSON.stringify(run),/PRIVATE/)
})
test('plugin replacement during analysis preserves a recoverable checkpoint in the owning session',async()=>{
  const t=fixture(),started=Promise.withResolvers(),gate=Promise.withResolvers(),launch=t.ctx.subagents.startActivation
  t.ctx.subagents.startActivation=async spec=>{
    const child=await launch(spec)
    if(t.calls.length!==2)return child
    started.resolve()
    return {result:gate.promise,dispose:async()=>{await child.dispose();gate.resolve({stopReason:'aborted'})}}
  }
  const ack=await t.submit('run x');await started.promise
  const job=t.jobs.get(ack.text.split(' ').at(-1))
  await t.unload();const outcome=await job.done
  assert.notEqual(outcome.status,'killed','plugin replacement must not be reported as user cancellation')
  assert.match(outcome.detail,/插件/)
  const fresh=await import('../index.js?reload-test');fresh.apply(t.ctx)
  const {run}=await t.view();assert.equal(run.outcome,'paused');assert.ok(run.ticket)
  assert.equal(run.steps.length,1);assert.equal(run.current.stage,'分析');assert.equal(t.calls.length,2)
  assert.equal((await t.view('',{id:t.agent.id})).run,null)
  assert.equal((await t.send('resume '+run.ticket)).kind,'success');assert.equal(t.calls.filter(x=>x.label.includes('统筹')).length,1)
})
test('reload cannot offer replay if child cleanup failed',async()=>{
  const t=fixture(),gate=Promise.withResolvers()
  t.ctx.subagents.startActivation=async()=>({result:gate.promise,dispose:async()=>{gate.resolve({stopReason:'aborted'});throw Error('PRIVATE')}})
  const ack=await t.submit('run x');await t.unload()
  const result=await t.jobs.get(ack.text.split(' ').at(-1)).done
  assert.equal((await t.view()).run.ticket,null);assert.match(result.detail,/清理/);assert.doesNotMatch(result.result,/PRIVATE/)
})
test('explicit stops remain terminal and job details identify the source without echoing arbitrary reasons',async()=>{
  for(const [origin,expected] of [['command',/Trinity.*停止/],['owner disposed',/会话/],['jobs service disposed',/后台服务/],['SECRET',/后台任务/]]){
    const t=fixture(),gate=Promise.withResolvers()
    t.ctx.subagents.startActivation=async()=>({result:gate.promise,dispose:async()=>gate.resolve({stopReason:'aborted'})})
    const ack=await t.submit('run x');const job=t.jobs.get(ack.text.split(' ').at(-1))
    if(origin==='command')await t.submit('cancel');else job.cancel(origin)
    const result=await job.done;assert.equal(result.status,'killed');assert.match(result.detail,expected)
    assert.doesNotMatch(result.result,/SECRET/);assert.equal((await t.view()).run.ticket,null)
  }
})
test('live child steps, concurrent tools and failures are scoped, summarized and frozen after settlement',async()=>{
  const t=fixture(), gate=Promise.withResolvers(), start=t.ctx.subagents.startActivation
  t.ctx.subagents.startActivation=async spec=>{
    const child=await start(spec)
    if(t.calls.length===1)return {...child,result:gate.promise.then(()=>child.result)}
    return child
  }
  const ack=await t.submit('run x'),id=t.calls[0].childId
  assert.ok(id);assert.equal(typeof t.ctx.emitSession,'function')
  let seq=0
  const emit=(type,data,owner=id)=>t.ctx.emitSession({id:owner},{type,data,time:Date.now(),seq:++seq})
  const before=(await t.view()).run
  emit('step/start',{step:1,turn:1})
  emit('tool/call',{callId:'x',name:'read',arguments:'{"file_path":"private/other.txt"}'},'another')
  emit('tool/call',{callId:'a',name:'read',arguments:JSON.stringify({file_path:'private/src/main.js'})})
  emit('tool/call',{callId:'b',name:'bash',arguments:JSON.stringify({command:'node --test SECRET',description:'SECRET'})})
  emit('assistant/message',{message:{content:[{type:'reasoning',text:'SECRET'}]}})
  const live=(await t.view()).run
  assert.equal(live.current.activity.step,1);assert.equal(live.current.activity.rows.length,3)
  assert.equal(live.current.activity.rows[1].target,'main.js');assert.equal(live.current.activity.rows[2].kind,'test')
  assert.equal(live.current.activity.rows[2].status,'running')
  assert.doesNotMatch(JSON.stringify(live),/SECRET|private|other.txt/)
  emit('tool/result',{message:{toolCallId:'b',isError:true,content:[{text:'SECRET'}]}})
  emit('tool/result',{message:{toolCallId:'a',isError:false}})
  gate.resolve();await t.jobs.get(ack.text.split(' ').at(-1)).done
  emit('step/start',{step:88,turn:1})
  const final=(await t.view()).run
  assert.notEqual(final.cursor,before.cursor)
  assert.equal(final.steps[0].activity.step,1)
  assert.deepEqual(final.steps[0].activity.rows.map(r=>r.status),['done','done','error'])
  assert.equal(final.steps[1].activity.rows.length,0)
  assert.doesNotMatch(JSON.stringify(final),/SECRET/)
})
test('activity updates wake the card before a stage finishes and stop on cancellation',async()=>{
  const t=fixture(), gate=Promise.withResolvers()
  t.ctx.subagents.startActivation=async spec=>{
    t.calls.push(spec);return {result:gate.promise,dispose:async()=>gate.resolve({stopReason:'aborted'})}
  }
  const ack=await t.submit('run x');const {run}=await t.view()
  assert.ok(t.calls[0].childId)
  const watching=t.view(run.cursor)
  t.ctx.emitSession({id:t.calls[0].childId},{seq:1,time:Date.now(),type:'tool/call',data:{name:'grep',callId:'1',arguments:'{}'}})
  const next=(await watching).run;assert.equal(next.active,true);assert.notEqual(next.cursor,run.cursor)
  assert.equal(next.current.activity.rows[0].kind,'grep')
  await t.submit('cancel');await t.jobs.get(ack.text.split(' ').at(-1)).done
  assert.equal((await t.view()).run.current.activity.rows[0].status,'interrupted')
})
test('step end alone does not mark an aborted model request as successful',async()=>{
  const t=fixture(catalog,()=> 'aborted'),start=t.ctx.subagents.startActivation
  t.ctx.subagents.startActivation=async spec=>{
    const child={id:spec.childId}
    t.ctx.emitSession(child,{seq:1,type:'step/start',data:{step:1}})
    t.ctx.emitSession(child,{seq:2,type:'step/end',data:{step:1}})
    t.ctx.emitSession(child,{seq:3,type:'turn/end',data:{reason:{kind:'aborted'}}})
    return start(spec)
  }
  await t.send('run x');assert.equal((await t.view()).run.current.activity.rows[0].status,'interrupted')
})
test('activity history is bounded, hides sensitive file names, and exposes retry states',async()=>{
  const t=fixture(); const start=t.ctx.subagents.startActivation
  t.ctx.subagents.startActivation=async spec=>{
    const session={id:spec.childId};let seq=0
    function event(type,data){t.ctx.emitSession(session,{type,data,seq:++seq,time:Date.now()})}
    for(let i=0;i<65;i++){
      event('tool/call',{callId:String(i),name:'read',arguments:JSON.stringify({file_path:'C:/private/credentials.json'})})
      event('tool/result',{message:{toolCallId:String(i)}})
    }
    event('llm/retry',{message:'PRIVATE'});event('llm/retry-started',{});event('assistant/message',{})
    return start(spec)
  }
  await t.send('run x');const trace=(await t.view()).run.steps[0].activity
  assert.equal(trace.rows.length,60);assert.equal(trace.omitted,7)
  assert.equal(trace.rows.at(-2).kind,'retryWait');assert.doesNotMatch(JSON.stringify(trace),/credentials|private/i)
})
test('last team and independent efforts survive restart, without saving the prompt or run',async()=>{
  const disk={};const a=fixture(catalog,()=> 'pass',disk)
  await a.send('run --lead-effort=low --plan-effort=high --review-effort=max --backup=p/claude-sonnet -- SECRET_TASK')
  const b=fixture(catalog,()=> 'pass',disk);const v=await b.view()
  assert.deepEqual(v.preferences.pins,{lead:'p/gemini-pro',plan:'p/gpt-5',exec:'p/deepseek-test',review:'',backup:'p/claude-sonnet'})
  assert.deepEqual(v.preferences.efforts,{lead:'low',plan:'high',review:'max'})
  assert.doesNotMatch(JSON.stringify(disk),/SECRET_TASK|报告/);assert.equal(v.run,null);assert.equal(b.calls.length,0)
})
test('panel changes persist before starting; reset and clearing optional roles survive reopening',async()=>{
  const t=fixture();const set={pins:{lead:'p/gemini-pro',plan:'p/gpt-5',exec:'p/deepseek-test',review:'',backup:''},efforts:{plan:'max'}}
  assert.equal((await t.send('remember '+JSON.stringify(set))).kind,'success')
  assert.deepEqual((await t.view('',{id:'new'})).preferences,set)
  assert.equal((await t.send('remember invalid')).kind,'error')
  assert.equal((await t.send('forget')).kind,'success');assert.equal((await t.view()).preferences,null);assert.equal(t.calls.length,0)
})
test('invalid effort and ephemeral recovery do not replace previous team',async()=>{
  const t=fixture(catalog,n=>n===2?'error':'pass');await t.send('run --plan-effort=high -- x')
  const v=await t.view();assert.ok(v.preferences)
  await t.send('resume '+v.run.ticket+' p/claude-sonnet low');await t.send('run --exec-effort=max -- nope')
  assert.deepEqual((await t.view()).preferences,v.preferences)
})
test('broken storage does not pretend to save or prevent execution',async()=>{
  const t=fixture(catalog,()=> 'pass',{fail:true})
  const draft={pins:{lead:'p/gemini-pro',plan:'',exec:'',review:'',backup:''},efforts:{}}
  assert.equal((await t.send('remember '+JSON.stringify(draft))).kind,'error')
  assert.equal((await t.send('run x')).kind,'success');assert.equal((await t.view()).preferenceError,true)
})
test('sync saves model edits in order, subsequent opening restores only the latest choices',async()=>{
  const t=fixture(); const pins={lead:'p/gemini-pro',plan:'p/gpt-5',exec:'',review:'',backup:''}
  const changes=['high','max'].map(plan=>t.view('remember '+JSON.stringify({pins,efforts:{plan},task:'not saved'})))
  assert.deepEqual(await Promise.all(changes),[{saved:true},{saved:true}])
  assert.deepEqual((await t.view()).preferences,{pins,efforts:{plan:'max'}})
  assert.deepEqual(await t.view('forget'),{saved:true});assert.equal((await t.view()).preferences,null)
})
test('RPC deadline during analysis does not abort the session job or discard the brief',async()=>{
  const t=fixture();const launch=t.ctx.subagents.startActivation
  const gate=Promise.withResolvers(),started=Promise.withResolvers()
  t.ctx.subagents.startActivation=async spec=>{
    const child=await launch(spec)
    if(t.calls.length!==2)return child
    started.resolve()
    return {...child,result:gate.promise.then(()=>child.result),dispose:async()=>{gate.resolve();await child.dispose()}}
  }
  const rpc=new AbortController()
  const request=t.submit('run --plan-effort=high -- test',rpc.signal)
  await started.promise
  const ack=await Promise.race([request,new Promise(resolve=>setImmediate(()=>resolve(null)))])
  rpc.abort();await new Promise(resolve=>setImmediate(resolve))
  const middle=(await t.view()).run
  gate.resolve();await request
  assert.equal(middle.active,true,`transport cancellation incorrectly ended run: ${middle.outcome}`)
  assert.equal(middle.current.stage,'分析');assert.equal(middle.steps.length,1)
  assert.equal(ack?.kind,'success');const job=t.jobs.get(ack.text.split(' ').at(-1))
  assert.equal(job.owner,'parent');assert.equal((await job.done).status,'completed')
  assert.equal(t.calls.length,5);assert.equal((await t.view()).run.outcome,'success')
})
test('native job cancellation stops a running analysis, without starting execution',async()=>{
  const t=fixture();const launch=t.ctx.subagents.startActivation
  const started=Promise.withResolvers(),gate=Promise.withResolvers()
  t.ctx.subagents.startActivation=async spec=>{
    const child=await launch(spec)
    if(t.calls.length!==2)return child
    started.resolve()
    return {result:gate.promise,dispose:async()=>{await child.dispose();gate.resolve({stopReason:'aborted'})}}
  }
  const ack=await t.submit('run x');await started.promise
  const job=t.jobs.get(ack.text.split(' ').at(-1))
  job.cancel('user')
  assert.equal((await job.done).status,'killed');assert.equal(t.calls.length,2)
  assert.deepEqual(t.closed,[1,2]);assert.equal((await t.view()).run.outcome,'cancelled')
})
test('job admission rejection starts no children and does not lock the session',async()=>{
  const t=fixture();const start=t.ctx.jobs.start
  t.ctx.jobs.start=()=>{throw new Error('PRIVATE')}
  const rejected=await t.submit('run x');assert.equal(rejected.kind,'error');assert.doesNotMatch(rejected.text,/PRIVATE/)
  assert.equal(t.calls.length,0);t.ctx.jobs.start=start;assert.equal((await t.send('run x')).kind,'success')
})
test('chat can reattach by command id after acknowledgement, resume and ignore stale recovery',async()=>{
  const t=fixture(catalog,n=>n===2?'error':'pass')
  const ack=await t.submit('run x');const job=t.jobs.get(ack.text.split(' ').at(-1));await job.done
  const old=(await t.view('- cmd-1')).run;assert.ok(old.ticket)
  const r=await t.submit('resume '+old.ticket);await t.jobs.get(r.text.split(' ').at(-1)).done
  assert.equal((await t.view('- cmd-1')).run.ticket,null)
  assert.equal((await t.view('- cmd-2')).run.outcome,'success')
  assert.equal((await t.view('- fake')).run,null)
})
test('inspection does not run; a missing required role blocks all calls', async () => {
  const t = fixture([catalog[2]])
  const info = await t.send()
  assert.match(info.text,/Gemini/); assert.match(info.text,/GPT/); assert.match(info.text,/deepseek-test/)
  assert.equal((await t.send('run 修复')).kind,'error'); assert.equal(t.calls.length,0)
})
test('efforts are route-specific, optional, and independent for analysis and review',async()=>{
  const t=fixture()
  assert.equal((await t.send('run --plan-effort=high --review-effort=max -- x')).kind,'success')
  assert.deepEqual(t.calls.map(s=>s.agentOptions.reasoningEffort),[undefined,'high',undefined,'max',undefined])
  assert.equal((await t.view()).run.steps[1].effort,'high')
  const bad=fixture();assert.equal((await bad.send('run --exec-effort=max -- x')).kind,'error');assert.equal(bad.calls.length,0)
})
test('review failure switches only the failed stage without repeating execution',async()=>{
  const t=fixture(catalog,n=>n===4?'error':'pass')
  const r=await t.send('run --review-effort=max -- x');const {run}=await t.view()
  assert.equal(run.outcome,'paused');assert.ok(run.ticket);assert.ok(r.text.includes(run.ticket))
  assert.equal((await t.send(`resume ${run.ticket} p/claude-sonnet low`)).kind,'success')
  assert.equal(t.calls.length,6);assert.equal(t.calls[4].agentOptions.reasoningEffort,'low')
  assert.equal(t.calls[4].agentOptions.model,'claude-sonnet');assert.match(t.calls[4].prompt[0].text,/报告3/)
  assert.equal((await t.send(`resume ${run.ticket}`)).kind,'error')
})
test('retry after a second-round outage preserves round and is single-use',async()=>{
  const t=fixture(catalog,n=>n===4?'revise':n===5?'error':'pass')
  await t.send('run x');const v=(await t.view()).run;assert.ok(v.ticket)
  const cmd='resume '+v.ticket
  for(const arg of [' p/unknown',' p/claude-sonnet max'])assert.equal((await t.send(cmd+arg)).kind,'error')
  const a=t.send(cmd);const b=t.send(cmd);assert.equal((await b).kind,'error');assert.equal((await a).kind,'success')
  assert.equal(t.calls.length,8);assert.match(t.calls[5].prompt[0].text,/已有改动/);assert.match(t.calls[5].prompt[0].text,/报告4/)
  assert.equal((await t.view()).run.steps[4].round,2)
})
test('no model hopping after refusal, manual stop or abort',async()=>{
  for(const mode of ['refusal','stop','aborted']) {
    const t=fixture(catalog,()=>mode);await t.send('run x');assert.ok(!(await t.view()).run.ticket)
  }
})
test('changed workspace, revoked route and disposal prevent replay',async()=>{
  const list=[...catalog], t=fixture(list,()=> 'error');await t.send('run x')
  const {ticket}= (await t.view()).run;assert.ok(ticket)
  list.shift();assert.equal((await t.send('resume '+ticket)).kind,'error')
  t.ctx.workingDirectory.get=()=> 'other';assert.equal((await t.send('resume '+ticket+' p/gpt-5')).kind,'error')
  assert.equal((await t.send('discard '+ticket)).kind,'success');assert.ok(!(await t.view()).run.ticket)
  assert.equal(t.calls.length,1)
})
test('a chat setup command never starts inference',async()=>{
  const t=fixture();assert.equal((await t.send('ui 写一个示例')).kind,'success');assert.equal(t.calls.length,0)
})
test('an interrupted resume gets a fresh ticket and preserves completed work',async()=>{
  const t=fixture(catalog,n=>[4,5].includes(n)?'error':'pass')
  await t.send('run x');const a=(await t.view()).run
  await t.send('resume '+a.ticket);const b=(await t.view()).run
  assert.notEqual(a.ticket,b.ticket);assert.equal(b.steps.length,3)
  assert.equal((await t.send('resume '+a.ticket)).kind,'error');assert.equal((await t.send('resume '+b.ticket)).kind,'success')
  assert.equal(t.calls.filter(s=>s.label.includes('执行')).length,1)
})
test('chat can stop during effort validation without allowing any child to start',async()=>{
  const t=fixture();let release;const load=t.ctx.modelController.catalog
  t.ctx.modelController.catalog=()=>new Promise(r=>{release=()=>r(load())})
  const started=t.send('run --plan-effort=high -- x');const v=await t.view()
  const stop=await t.send('cancel');release();await started
  assert.equal(v.run?.active,true);assert.equal(stop.kind,'success');assert.equal(t.calls.length,0)
})
test('fresh children get exact model routes, handoff and independent acceptance', async () => {
  const t = fixture(); const r = await t.send(' run 编写测试')
  assert.equal(r.kind,'success'); assert.match(r.text,/报告5/)
  assert.ok(r.text.indexOf('报告5') < r.text.indexOf('报告1'))
  assert.deepEqual(t.calls.map(c=>c.agentOptions.model),[0,1,2,1,0].map(i=>catalog[i].model))
  assert.ok(t.calls.every(c=>c.provider==='spawn' && c.delivery==='caller' && c.agentOptions.provider==='p' && c.maxDepth===1))
  assert.match(t.calls[2].prompt[0].text,/报告2/); assert.deepEqual(t.closed,[1,2,3,4,5])
})
test('only explicit fallback after two rejections, not on the first failure',async()=>{
  const t = fixture(catalog,n=>[4,6].includes(n)?'revise':'pass')
  const r = await t.send('run --backup=p/claude-sonnet -- 修复')
  assert.equal(r.kind,'success'); assert.equal(t.calls[4].agentOptions.model,catalog[2].model)
  assert.equal(t.calls[6].agentOptions.model,'claude-sonnet'); assert.match(t.calls[6].prompt[0].text,/报告6/)
})
test('rework cap stops without approval or unrequested fallback',async()=>{
  const t = fixture(catalog,()=>'revise'); const r = await t.send('run 修复')
  assert.equal(r.kind,'error'); assert.equal(t.calls.length,8); assert.ok(!t.calls.some(c=>c.agentOptions.model.includes('claude')))
})
test('malformed decisions never approve; acceptance can veto',async()=>{
  for (const [i,v] of [[4,'yes'],[5,'stop']]) {
    const t = fixture(catalog,n=>n===i?v:'pass'); assert.equal((await t.send('run 修复')).kind,'error'); assert.equal(t.calls.length,i)
  }
})
test('an ambiguous route needs an authorized explicit pin',async()=>{
  const t = fixture([...catalog,{provider:'q',model:'gpt-5'}]);
  assert.match((await t.send()).text,/--plan=q\/gpt-5/)
  for(const arg of ['run 修复','run --plan=x/gpt-5 -- 修复','run --wrong=foo -- 修复']) assert.equal((await t.send(arg)).kind,'error')
  assert.equal(t.calls.length,0); assert.equal((await t.send('run --plan=q/gpt-5 -- 修复')).kind,'success')
  assert.equal(t.calls[3].agentOptions.provider,'q')
})
test('revocation halts before next child',async()=>{
  const list = [...catalog]; const t = fixture(list,n=>{if(n===1)list.splice(1,1);return 'pass'})
  assert.equal((await t.send('run 修复')).kind,'error'); assert.equal(t.calls.length,1)
})
test('a blocked plan cannot authorize execution',async()=>{
  const t = fixture(catalog,n=>n===2?'stop':'pass')
  const r = await t.send('run 修复'); assert.equal(r.kind,'error'); assert.equal(t.calls.length,2); assert.match(r.text,/报告2/); assert.match(r.text,/重新运行/)
})
test('internal error details are not copied into command history',async()=>{
  const t = fixture(); t.ctx.subagents.startActivation=async()=>{throw new Error('PRIVATE_ENDPOINT')}
  const r=await t.send('run 修复'); assert.equal(r.kind,'error'); assert.doesNotMatch(r.text,/PRIVATE_ENDPOINT/)
})
test('no invocation when depth disabled or already cancelled',async()=>{
  for(const stop of [t=>t.ctrl.abort(),t=>{t.ctx.subagents.resolveMaxDepth=()=>0}]){
    const t = fixture(); stop(t); assert.equal((await t.send('run 修复')).kind,'error'); assert.equal(t.calls.length,0)
  }
})
test('cancel disposes an active child and concurrent submissions are blocked',async()=>{
  const t = fixture(); let started,finish; const ready = new Promise(r=>started=r)
  t.ctx.subagents.startActivation = async()=>({result:new Promise(r=>{finish=r;started()}),dispose:async()=>{t.closed.push(1);finish({stopReason:'aborted'})}})
  const run = t.send('run 修复'); await ready
  assert.equal((await t.send('run 新任务')).kind,'error'); assert.match((await t.send('status')).text,/统筹/)
  await t.send('cancel'); assert.equal((await run).kind,'error'); assert.deepEqual(t.closed,[1])
})
test('panel exposes only authorized model ids and resolved defaults without starting work',async()=>{
  const t=fixture([{...catalog[2],privateInfo:'omit'}]);const v=await t.view()
  assert.deepEqual(v.routes,['p/deepseek-test']);assert.deepEqual(v.defaults,{exec:v.routes[0]})
  assert.equal(v.run,null);assert.equal(t.calls.length,0);assert.doesNotMatch(JSON.stringify(v),/omit/)
})
test('panel tracks stage transitions and keeps the latest result per live session',async()=>{
  const t=fixture(catalog,n=>n===4?'revise':'pass');const run=t.send('run -- 逐步验证')
  const first=await t.view();assert.equal(first.run.active,true);assert.equal(first.run.current.stage,'统筹')
  const second=await t.view(first.run.cursor);assert.notEqual(second.run.cursor,first.run.cursor)
  await run;const v=await t.view();assert.equal(v.run.outcome,'success');assert.equal(v.run.active,false)
  assert.equal(v.run.steps[3].verdict,'revise');assert.equal(v.run.steps[4].round,2)
  assert.equal(v.run.steps.at(-1).summary,'报告7');assert.equal((await t.view('',{id:'other'})).run,null)
})
test('stale cancel does not stop a new run, matching cancel stops it',async()=>{
  const t=fixture();const run=t.send('run hello');const {run:v}=await t.view()
  assert.equal((await t.send('cancel stale')).kind,'error');assert.ok(v.id)
  assert.equal((await t.send('cancel '+v.id)).kind,'success');await run
  assert.equal((await t.view()).run.outcome,'cancelled')
})
test('provider readiness counts include relays, never reveal private metadata or grant routes',async()=>{
  const t=fixture([catalog[2]])
  t.ctx.modelController.catalog=async()=>({groups:[
    {id:'p',name:'Private',models:[{id:catalog[2].model},{id:'example/gpt-5'}]},
    {id:'other',name:'Private2',models:[{id:'example/gpt-5'},{id:'gemini-pro'}]}
  ],failures:[{id:'tmp',message:'SECRET'}]})
  assert.equal(t.ctx.inspector?.name,'trinity_readiness')
  const stats=JSON.parse(await t.ctx.inspector.execute({}, {signal:t.ctrl.signal}))
  assert.deepEqual([stats.providers,stats.models,stats.authorized,stats.failures],[2,4,1,1])
  assert.equal(stats.families.gpt,2);assert.doesNotMatch(JSON.stringify(stats),/Private|SECRET/)
  assert.equal((await t.send('run --lead=other/gemini-pro --plan=p/example/gpt-5 -- x')).kind,'error')
  assert.equal(t.calls.length,0)
})
