import { test } from 'node:test'
import assert from 'node:assert/strict'
import { beginActivity, createFeed } from '../activity.js'
import { diagnose } from '../diagnostics.js'

function watch(t) {
  let publish, seq=0
  const attach=createFeed({on(name,listener){
    assert.equal(name,'session/event')
    publish=listener
  }})
  const activity=beginActivity()
  const state={current:{activity}, controller:new AbortController(), stageController:new AbortController(), changed(){}}
  const observer=attach(state)
  t.after(observer.close)
  function emit(type,data,time=Date.now()) {
    publish({id:observer.childId},{type,seq:++seq,time,data:{turn:1,step:1,...data}})
  }
  function call(callId,name,args) {
    emit('tool/call',{callId,name,arguments:JSON.stringify(args)})
  }
  return {activity,state,observer,emit,call}
}

test('stopping a stage or job interrupts in-flight work despite successful late results',t=>{
  for(const scope of ['stageController','controller']) {
    const {activity,state,emit,call}=watch(t)
    emit('step/start')
    emit('assistant/message',{message:{content:[]}})
    call('a','read',{file_path:'src/main.js'})
    state[scope].abort()
    emit('tool/result',{message:{toolCallId:'a',source:{kind:'tool',callId:'a'}}})
    emit('step/end')
    emit('turn/end',{reason:{kind:'completed'}})
    assert.deepEqual(activity.rows.map(r=>r.status),['done','interrupted'])
  }
})

test('DSH cancellation results are distinct from tool failures and unreturned calls',t=>{
  const {activity,emit,call}=watch(t)
  emit('step/start')
  for(const id of ['a','b','c','d'])call(id,'grep',{pattern:'HIDDEN'})
  emit('tool/result',{message:{source:{kind:'tool',callId:'b'},isError:true},error:{name:'AbortError',code:'TOOL_ABORTED'}})
  emit('tool/result',{message:{toolCallId:'c',isError:true},error:{name:'AbortError',code:'TOOL_ABORTED_BEFORE_DISPATCH'}})
  emit('tool/result',{message:{toolCallId:'a',isError:true,content:[{text:'HIDDEN'}]},error:{code:'BAD_ARGS',reason:'HIDDEN'}})
  emit('turn/end',{reason:{kind:'aborted',reason:{kind:'user'}}})
  assert.deepEqual(activity.rows.map(r=>r.status),['done','error','interrupted','interrupted','interrupted'])
  assert.doesNotMatch(JSON.stringify(activity),/HIDDEN|BAD_ARGS|AbortError/)
})

test('one timed step may include a failed attempt, retry countdown and fresh model request',t=>{
  const {activity,emit}=watch(t)
  emit('step/start',{},1000)
  emit('assistant/attempt',{stream:[{texts:['HIDDEN']}]},1200)
  emit('llm/retry',{retryId:'HIDDEN',mode:'normal',retry:1,maxRetries:3,delayMs:500,failure:{message:'HIDDEN'}},1300)
  const wait=activity.rows.at(-1)
  assert.deepEqual([wait.kind,wait.status,wait.retry,wait.maxRetries,wait.delayMs],['retryWait','running',1,3,500])
  emit('llm/retry-started',{retryId:'HIDDEN',retry:1},1810)
  emit('assistant/message',{interrupted:true,message:{content:[{text:'HIDDEN'}]}},1940)
  emit('step/end',{},1950)
  assert.deepEqual(activity.rows.map(r=>[r.kind,r.status,r.startedAt,r.endedAt]),[
    ['model','error',1000,1200],['retryWait','done',1300,1810],['model','interrupted',1810,1940]
  ])
  assert.deepEqual([activity.stepStartedAt,activity.stepEndedAt],[1000,1950])
  emit('step/start',{step:2},2100)
  assert.deepEqual([activity.step,activity.stepStartedAt,activity.stepEndedAt],[2,2100,undefined])
  assert.doesNotMatch(JSON.stringify(activity),/HIDDEN|failure|stream|content/)
})

test('only safe project basenames leave file calls and the first apply_patch header',t=>{
  const {activity,call,emit}=watch(t)
  const patch='*** Begin Patch\r\n*** Update File: src/main.test.mjs\r\n@@\r\n+HIDDEN\r\n*** Add File: HIDDEN.js\r\n+HIDDEN\r\n*** End Patch'
  call('a','apply_patch',{input:patch})
  call('b','write',{file_path:'C:\\HIDDEN\\src\\app.ts',content:'HIDDEN'})
  call('c','edit',{file_path:'/HIDDEN/README.md',old_string:'HIDDEN',new_string:'HIDDEN'})
  call('d','apply_patch',{input:'*** Begin Patch\n*** Add File: HIDDEN/api-key.ts\n+HIDDEN\n*** End Patch'})
  call('e','apply_patch',{input:'HIDDEN\n*** Add File: forged.ts\n+HIDDEN'})
  for(const file_path of ['.env','id_ed25519','private-key.js','auth.json','cookie.ts','HIDDEN.png','HIDDEN.txt',
    'personal records.md','config.env.local','用户隐私.ts','HIDDEN.pfx','abc\nHIDDEN.js','account_key.ts','secret.js','session.json']){
    call(file_path,'read',{file_path})
  }
  emit('tool/call',{name:'write',callId:'invalid',arguments:'{"file_path":"HIDDEN.js"'})
  assert.deepEqual(activity.rows.slice(0,3).map(r=>r.target),['main.test.mjs','app.ts','README.md'])
  assert.ok(activity.rows.slice(3).every(r=>r.target===''))
  assert.doesNotMatch(JSON.stringify(activity),/HIDDEN|forged|src|[\\/]|input|patch body/)
})

test('commands and waits disclose only known action categories, not descriptions or arguments',t=>{
  const {activity,call}=watch(t)
  for(const command of ['pnpm run lint','git diff --stat','npm ci','python3 -m pytest','go build','git push','npm test && echo']){
    call(command,'bash',{command:command+' HIDDEN',description:'HIDDEN'})
  }
  call('watch','job_output',{job_id:'HIDDEN',wait:true})
  call('poll','job_output',{job_id:'HIDDEN',wait:false})
  call('agent','wait_agent',{timeout_ms:30000})
  call('unknown','HIDDEN',{name:'HIDDEN'})
  assert.deepEqual(activity.rows.map(r=>r.kind),['lint','git','install','test','build','bash','bash','wait','job_output','wait','tool'])
  assert.ok(activity.rows.every(r=>r.target===''))
  assert.doesNotMatch(JSON.stringify(activity),/HIDDEN|pnpm|git diff|pytest|echo|push|description|command|job_id/)
})

test('PTC nested calls use normalized arguments and their own paired status',t=>{
  const {activity,call,emit}=watch(t)
  call('HIDDEN','run_code',{code:'HIDDEN'})
  const nested={rootCallId:'HIDDEN',parentCallId:'HIDDEN',subCallId:'HIDDEN:ptc:1',name:'read',arguments:{file_path:'/HIDDEN/app.ts'}}
  emit('tool/ptc-dispatch-start',nested,1000)
  emit('tool/ptc-dispatch',{...nested,isError:true,content:[{text:'HIDDEN'}],meta:{cwd:'HIDDEN'}},1100)
  emit('tool/result',{message:{toolCallId:'HIDDEN',isError:false}})
  assert.deepEqual(activity.rows.map(r=>[r.kind,r.target,r.status]),[['tool','','done'],['read','app.ts','error']])
  assert.doesNotMatch(JSON.stringify(activity),/HIDDEN|code|cwd|content/)
})

test('waiting for approval is visible separately from the tool without copying the request',t=>{
  const {activity,call,emit}=watch(t)
  call('HIDDEN','bash',{command:'HIDDEN'})
  emit('approval/asked',{id:'HIDDEN',toolName:'bash',callId:'HIDDEN',reason:'HIDDEN'})
  assert.deepEqual(activity.rows.map(r=>[r.kind,r.status]),[['bash','running'],['approval','running']])
  emit('approval/decided',{id:'HIDDEN',outcome:'allowed-once'})
  assert.deepEqual(activity.rows.map(r=>r.status),['running','done'])
  emit('approval/asked',{id:'b',toolName:'HIDDEN'})
  emit('approval/decided',{id:'b',outcome:'cancelled'})
  assert.equal(activity.rows.at(-1).status,'interrupted')
  assert.doesNotMatch(JSON.stringify(activity),/HIDDEN|reason|toolName/)
})

test('only an error turn exposes a sanitized terminal failure and retry clears it',t=>{
  const {activity,emit}=watch(t)
  const error={code:'RATE_LIMIT',status:429,message:'HIDDEN',requestId:'HIDDEN'}
  emit('step/start')
  emit('llm/retry',{failure:error,retry:1,delayMs:1000})
  assert.ok(!activity.failure)
  emit('llm/retry-started')
  emit('turn/end',{reason:{kind:'error',error}})
  assert.equal(activity.failure?.code,'RATE_LIMIT')
  assert.equal(activity.failure.status,429)
  assert.match(activity.failure.title,/限流|频繁/)
  assert.doesNotMatch(JSON.stringify(activity),/HIDDEN|requestId|message/)
  emit('turn/start',{turn:2})
  assert.ok(!activity.failure)
  emit('turn/end',{reason:{kind:'aborted',error}})
  assert.ok(!activity.failure)
})

test('last activity timestamp comes from matching events, never unrelated traffic or cleanup',t=>{
  const {activity,emit,observer}=watch(t)
  emit('step/start',{},1000)
  assert.equal(activity.lastEventAt,1000)
  emit('assistant/attempt',{stream:[]},1300)
  emit('tool/result',{message:{toolCallId:'unknown'}},1400)
  emit('user/message',{content:[]},1500)
  assert.equal(activity.lastEventAt,1300)
  emit('llm/retry',{delayMs:1000},1600)
  assert.equal(activity.lastEventAt,1600)
  emit('turn/end',{reason:{kind:'aborted'}},1700)
  observer.close()
  emit('step/start',{},2000)
  assert.equal(activity.lastEventAt,1700)
})

test('diagnostic strings and provider error codes map only to fixed Chinese explanations',()=>{
  for(const [code,topic] of [
    ['CONTEXT_WINDOW_EXCEEDED',/上下文/],['TIMEOUT',/超时/],['ACCOUNT_QUOTA',/额度|配额/],['QUOTA',/额度|配额/],
    ['TRANSPORT',/网络/],['APPROVAL_REJECTED',/授权|工具/],['INVALID_TOOL_ARGUMENTS',/工具参数/],
    ['MAX_TOKENS',/上限/],['INVALID_OUTPUT',/结构化/],['ACTIVATION_LIMIT_REACHED',/名额|并发/],
    ['UNSUPPORTED_REASONING_EFFORT',/推理/],['STREAM_CLOSED',/中断/],['EMPTY_RESPONSE',/空/]
  ]){
    const issue=diagnose(`${code} PRIVATE`)
    assert.match(issue?.title??'',topic,code)
    assert.match(issue.hint,/\p{Script=Han}/u)
    assert.doesNotMatch(JSON.stringify(issue),/PRIVATE/)
    assert.deepEqual(diagnose({code,message:'HIDDEN'}),issue)
    assert.deepEqual(diagnose(Object.assign(new Error('HIDDEN'),{code})),issue)
  }
})

test('only explicit HTTP errors provide status, not unrelated numbers or opaque provider data',()=>{
  for(const [status,title] of [[400,/参数|请求/],[401,/认证/],[403,/权限/],[404,/未找到/],[408,/超时/],
    [429,/限流/],[500,/服务/],[502,/服务/],[503,/服务/],[599,/服务/]]){
    const expected=diagnose({status,code:'HIDDEN',message:'PRIVATE',cause:'PRIVATE'})
    assert.equal(expected?.status,status)
    assert.match(expected.title,title)
    assert.deepEqual(diagnose({code:`HTTP_${status}`}),expected)
    assert.deepEqual(diagnose(`Provider error: HTTP ${status} PRIVATE`),expected)
    assert.deepEqual(diagnose(new Error(`HTTP status: ${status} PRIVATE`)),expected)
    assert.doesNotMatch(JSON.stringify(expected),/PRIVATE|HIDDEN/)
  }
  assert.equal(diagnose({code:'QUOTA',status:429}).code,'QUOTA')
  for(const invalid of [null,'','PRIVATE 429','HTTP_4096','HTTP 401.2','HTTP 200','HTTP 600',
    {status:599.5},{status:'403'},{code:'toString'},{code:'__proto__'},{code:'TIMEOUT_PRIVATE'},
    {get message(){throw Error('PRIVATE')}}])assert.equal(diagnose(invalid),null)
  assert.equal(diagnose({code:'TIMEOUT',status:900}).status,undefined)
})

test('network, output, credential and permission failures normalize to known codes',()=>{
  for(const [signal,code] of [
    ['ECONNRESET','TRANSPORT'],['ENOTFOUND','TRANSPORT'],['fetch failed','TRANSPORT'],['ETIMEDOUT','TIMEOUT'],
    ['request timed out','TIMEOUT'],['invalid_credential','AUTH'],['MISSING_CREDENTIAL','AUTH'],['INSUFFICIENT_QUOTA','QUOTA'],
    ['EACCES','TOOL_PERMISSION_DENIED'],['APPROVAL_UNAVAILABLE','APPROVAL_UNAVAILABLE'],['TOOL_DENIED','TOOL_PERMISSION_DENIED'],
    ['max-tokens','MAX_TOKENS'],['STRUCTURED_OUTPUT_INVALID','INVALID_OUTPUT'],['missing structured output','INVALID_OUTPUT'],
    ['context_length_exceeded','CONTEXT_WINDOW_EXCEEDED'],['MALFORMED_RESPONSE','INVALID_RESPONSE']
  ]){
    const issue=diagnose(new Error(`${signal} PRIVATE`))
    assert.equal(issue?.code,code,signal)
    assert.doesNotMatch(JSON.stringify(issue),/PRIVATE/)
  }
  assert.equal(diagnose({code:'ECONNREFUSED'}).code,'TRANSPORT')
  assert.equal(diagnose({code:'TIMEOUT',message:'PRIVATE HTTP 400'}).code,'TIMEOUT')
  assert.equal(diagnose({code:'UNKNOWN',message:'unrecognized PRIVATE'}),null)
})
