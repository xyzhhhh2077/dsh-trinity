import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {parse,resolve} from '../routes.js'
const manifest = JSON.parse(readFileSync(new URL('../package.json',import.meta.url)))
// Exercise the client's command and projection API without rendering React or connecting to DSH.
const source=readFileSync(new URL('../client.js',import.meta.url),'utf8')
const panel=runInNewContext(source,{window:{__ModuleLoader__:{load:spec=>spec}}}).factory(()=>({}))
const modelIndex=new Map(['p/one','p/two','p/three','p/pending'].map(route=>[route,{reasoning:{efforts:[{id:'low'},{id:'high'}]}}]))
const allowed=new Set(['p/one','p/two','p/three'])
test('single dispatch validates only its role, resolves a linked reviewer and never includes helpers',()=>{
  const pins={lead:'p/pending',plan:'p/one',exec:'removed/x',review:'',backup:''}
  const levels={review:{route:'p/one',id:'high'}}
  const plan=panel.dispatchPlan({pins,levels,solo:'review',helpers:{review:{route:'p/two'}}},modelIndex,allowed)
  assert.equal(plan.missing.length,0)
  assert.equal(plan.needsAuth.length,0)
  assert.equal(plan.command('--backup=other/model\n检查'),'/trinity solo --review=p/one --review-effort=high -- --backup=other/model\n检查')
  assert.equal(panel.dispatchPlan({pins,solo:'lead'},modelIndex,allowed).needsAuth.join(),'p/pending')
  assert.equal(panel.dispatchPlan({pins,solo:'backup'},modelIndex,allowed).missing.join(),'backup')
  assert.ok(source.includes('岗位单派'))
})
test('team dispatch saves only enabled helpers, omits unsupported effort and blocks revoked helper access',()=>{
  const pins={lead:'p/one',plan:'p/two',exec:'p/three',review:'',backup:''}
  const helpers={exec:{route:'p/two',effort:'low'},lead:{route:'p/three',effort:'old'},backup:{route:'p/pending'}}
  const plan=panel.dispatchPlan({pins,helpers},modelIndex,allowed)
  assert.equal(plan.blockedHelpers.length,0)
  assert.equal(plan.lostHelpers.join(),'lead')
  assert.deepEqual(JSON.parse(JSON.stringify(plan.helpers)),{exec:{route:'p/two',effort:'low'},lead:{route:'p/three'}})
  assert.equal(plan.command('work'),'/trinity run --lead=p/one --lead-helper=p/three --plan=p/two --exec=p/three --exec-helper=p/two --exec-helper-effort=low -- work')
  const revoked=panel.dispatchPlan({pins,helpers:{review:{route:'p/pending'}}},modelIndex,allowed)
  assert.equal(revoked.blockedHelpers.join(),'review')
  assert.equal(revoked.needsAuth.length,0,'no grant via helper selection')
  assert.equal(revoked.command('work'),null)
  for(const term of ['previous?.helpers','额外费用','只读助手','extra charges'])assert.ok(source.includes(term),term)
})
test('live activity shows safe labels, counts and elapsed waiting time, not raw payloads',()=>{
  const rows=[{kind:'read',target:'index.js',status:'done'},{kind:'edit',status:'done'},
    {kind:'apply_patch',target:'private.key',status:'done'},{kind:'test',target:'token=unsafe',status:'error'},
    {kind:'bash',target:'echo secret',status:'done'},{kind:'retryWait',status:'running',retry:2,delayMs:12000,startedAt:4000,arguments:'secret'}]
  const view=panel.activityView({startedAt:1000,stepStartedAt:3000,step:3,rows,omitted:2},9000)
  assert.deepEqual({...view.counts},{reads:1,writes:2,tests:1,errors:1})
  assert.equal(view.total,8)
  assert.equal(view.stepTime,'6 s')
  assert.equal(view.active[0].elapsed,'5 s')
  assert.equal(view.active[0].remaining,'7 s')
  assert.match(JSON.stringify(view),/index\.js/)
  assert.doesNotMatch(JSON.stringify(view),/private\.key|echo|unsafe|secret/)
  assert.equal(panel.activityView({startedAt:1,rows:[]},2001).idle,'2 s')
  for(const kind of ['lint','git','install','wait','approval'])assert.ok(source.includes('act_'+kind+':'),kind)
})
test('quiet stages use last event time without turning approval or retry waits into a failure',()=>{
  const stage={startedAt:1000,lastEventAt:10000,rows:[{kind:'model',startedAt:4000,status:'running'}]}
  assert.equal(panel.activityView(stage,100000).waitHint,null)
  const slow=panel.activityView(stage,101000)
  assert.equal(slow.waitHint,'quietStage')
  assert.equal(slow.idle,'1:31')
  assert.equal(panel.activityView({startedAt:1000,rows:[]},101000).waitHint,'quietStage')
  assert.equal(panel.activityView({...stage,endedAt:102000},103000).waitHint,null)
  for(const kind of ['retryWait','approval']){
    const waiting=panel.activityView({...stage,rows:[...stage.rows,{kind,status:'running',startedAt:5000}]},101000)
    assert.equal(waiting.waitHint,kind==='approval'?'waitingApproval':'waitingRetry')
  }
})
test('stage controls use exact attempt IDs; only settled primary steps complete stages',()=>{
  const helper={stage:'执行',round:1,role:'exec',helper:true,uid:'h',verdict:'done'}
  const current={stage:'执行',round:1,role:'exec',uid:'m',attempt:2}
  const run={id:'r',active:true,current,steps:[helper],attempts:[{...current,uid:'old',attempt:1}]}
  const view=panel.timelineView(run)
  assert.equal(view.path[2].done,false)
  assert.equal(view.path[2].here,true)
  assert.equal(view.attempts.length,1)
  assert.equal(view.pause,'/trinity pause r m')
  assert.equal(view.retry,'/trinity retry r m')
  assert.equal(view.cancel,'/trinity cancel r')
  assert.equal(view.replay(helper),null)
  assert.equal(panel.timelineView({...run,stopping:true}).retry,null)
  assert.equal(panel.timelineView({...run,current:{stage:'执行'}}).pause,null)
  const finished={...run,active:false,steps:[helper,{...current,verdict:'done'}]}
  assert.equal(panel.timelineView(finished).replay(helper),null)
  const settled=panel.timelineView({...finished,canReplay:true})
  assert.equal(settled.path[2].done,true)
  assert.equal(settled.replay(helper),'/trinity replay r h')
  assert.equal(settled.replay(current),'/trinity replay r m')
  assert.equal(settled.replay(run.attempts[0]),null)
  const blocked={...current,verdict:'stop'}
  const stop=panel.timelineView({...finished,steps:[helper,blocked],canReplay:true})
  assert.equal(stop.replay(blocked),'/trinity replay r m')
  assert.equal(stop.blocked,true)
  assert.ok(source.includes('不追加授权'))
  assert.equal(panel.timelineView({...finished,solo:'exec'}).path.length,1)
  for(const text of ['停止本阶段','重试本阶段','终止整个任务','从此重跑','前次尝试','确认重跑','后续','不回滚'])assert.ok(source.includes(text),text)
})
test('chat tracks solo and replay admission, preserves legacy summaries and hides status control IDs',()=>{
  for(const args of ['run task','solo --exec=p/two -- task','resume ticket','replay job step']){
    assert.equal(panel.receiptView({args}).running,true)
    assert.equal(panel.receiptView({args,outcome:{kind:'success',text:'Trinity · 已提交后台任务 job'}}).background,true)
    const legacy=panel.receiptView({args,outcome:{kind:'success',text:'任务已完成\n\n分析报告'}})
    assert.equal(legacy.open,true)
    assert.equal(legacy.report,'分析报告')
  }
  const ticket='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  const status=panel.receiptView({args:'status',outcome:{kind:'success',text:`进行中：执行\n/trinity pause ${ticket} step\n/trinity retry ${ticket} step\n\n统筹报告`}})
  assert.equal(status.title,'进行中：执行')
  assert.equal(status.report,'统筹报告')
  assert.equal(status.target,ticket)
  const paused=panel.receiptView({args:'status',outcome:{kind:'error',text:`Trinity · 等待处理：执行\n未取得结果\n/trinity resume ${ticket}\n/trinity discard ${ticket}`}})
  assert.equal(paused.ticket,ticket)
  assert.match(paused.title,/未取得结果/)
  assert.doesNotMatch(paused.title,/trinity resume/)
  assert.equal(panel.receiptView({args:'retry job step'}).running,false)
})
test('checkpoint and pause share recovery actions without publishing raw errors or stale tokens',()=>{
  const issue={code:'rate_limit',status:429,title:'服务限流',hint:'稍后重试',raw:'secret'}
  const current={stage:'分析',role:'plan',helper:true,model:'p/one'}
  const run={current,checkpoint:'a-123',issue,outcome:'cancelled',reason:'模型中断'}
  const view=panel.timelineView(run)
  assert.equal(view.token,'a-123')
  assert.equal(view.path[1].here,true)
  assert.deepEqual({...view.issue},{title:'服务限流',hint:'稍后重试',label:'rate_limit · HTTP 429'})
  assert.doesNotMatch(JSON.stringify(view.issue),/secret/)
  assert.equal(panel.timelineView({...run,ticket:'b-456'}).token,'b-456')
  assert.equal(panel.timelineView({...run,active:true}).token,null)
  assert.equal(panel.timelineView({}).token,null)
  const old=panel.receiptView({args:'status',outcome:{kind:'error',text:'Trinity · 等待处理：分析助手\n模型中断\n/trinity resume a-123\n/trinity discard a-123'}})
  assert.equal(old.ticket,'a-123')
  assert.doesNotMatch(old.title+old.report,/a-123/)
  for(const label of ['从断点继续','放弃断点','新任务会使','Resume from checkpoint','从受阻步骤重跑'])assert.ok(source.includes(label),label)
})
test('successful recovery receipts do not tell the user their checkpoint expired',()=>{
  assert.equal(panel.recoveryNotice('retry','success'),'submitted')
  assert.equal(panel.recoveryNotice('switch','success'),'submitted')
  assert.equal(panel.recoveryNotice('discard','success'),'discarded')
  assert.equal(panel.recoveryNotice('retry','error'),'expired')
})
test('timeline shows active and completed activity without copying raw tool arguments',()=>{
  const client=readFileSync(new URL('../client.js',import.meta.url),'utf8')
  for(const token of ['function Activity','activity:current.activity','activity:s.activity','role:\'status\'','clearInterval','运行测试','步骤记录'])assert.ok(client.includes(token),token)
  assert.ok(manifest.files.includes('activity.js'))
  assert.ok(client.includes('const recent=history.slice(-4)'),'settled stages must keep their latest actions visible')
})
test('live view does not wait on catalog providers and a second click cannot skip task review',()=>{
  assert.ok(!source.includes('await catalogRequest'),'do not block stage updates on the model picker')
  assert.ok(source.includes('catalogPending'))
  assert.ok(source.includes('event.detail>1'))
  assert.ok(source.includes("key:'confirm-task'"))
  assert.ok(source.includes('ref:reviewBox'))
  assert.ok(source.includes('scrollIntoView('),'bring the charge confirmation into view in dialog and inline mode')
  assert.ok(source.includes('focus({preventScroll:true})'))
})
test('switching providers rebinds compatible effort for the role and linked reviewer',()=>{
  const source=readFileSync(new URL('../client.js',import.meta.url),'utf8')
  assert.ok(source.includes('rebind(role,route)'))
  assert.ok(source.includes("rebind('review',route)"))
  assert.ok(source.includes('reasoning?.efforts?.some(e=>e.id===id)'))
})
test('both console surfaces restore preferences, warn on invalid effort and save edits before launch',()=>{
  const client=readFileSync(new URL('../client.js',import.meta.url),'utf8')
  for(const term of ['snap.preferences','/trinity-sync remember ','/trinity-sync forget','lostEfforts','saveSelection('])assert.ok(client.includes(term),term)
  assert.ok(manifest.files.includes('preferences.js'))
})
test('a settled background receipt still renders live progress and retry controls',()=>{
  const client=readFileSync(new URL('../client.js',import.meta.url),'utf8')
  for(const token of ['已提交后台任务','run?.ticket','background &&','node.commandId'])assert.ok(client.includes(token),token)
})
test('chat drops stale live state on sync errors and mismatched commands',()=>{
  const client=readFileSync(new URL('../client.js',import.meta.url),'utf8')
  assert.ok(client.includes('setRun(null);setNotice(t(\'expired\'))'))
  assert.ok(client.includes('setRun(null);setNotice(t(\'failed\'))'))
})
test('chat has a Trinity command card, catalog effort controls and scoped recovery',()=>{
  const client=readFileSync(new URL('../client.js',import.meta.url),'utf8')
  for (const term of ["key:'trinity'",'node.commandId','reasoning?.efforts','-effort=', '原模型重试','换模型继续','结束任务','/trinity resume','/trinity discard'])assert.ok(client.includes(term),term)
})
test('model picker reads DSH catalog and distinguishes pending choices',()=>{
  const client=readFileSync(new URL('../client.js',import.meta.url),'utf8')
  assert.ok(client.includes('ctx.remote.models.catalog('))
  assert.ok(client.includes("h('optgroup'"))
  assert.ok(client.includes('needsAuth.length'))
})
test('authorization is explicit, additive, revision checked and does not enable a disabled policy',()=>{
  const source=readFileSync(new URL('../client.js',import.meta.url),'utf8')
  assert.ok(source.includes("ctx.configForms.get('subagent-model-selection-settings')"))
  assert.ok(source.includes('scope.mutate('))
  assert.ok(source.includes('snapshot.value?.enabled!==true'))
  assert.ok(source.includes('snapshot.revision'))
  assert.ok(!source.includes("path:['enabled']"))
})
test('client ships alongside the native command',()=>{
  assert.equal(manifest.exports['./client'],'./client.js')
  assert.equal(manifest.dsh.client.platform,'web');assert.ok(manifest.files.includes('client.js'))
})
test('panel does not dispatch an explicit undefined Remote argument or launch while disconnected',()=>{
  const client = readFileSync(new URL('../client.js',import.meta.url),'utf8')
  assert.match(client,/commands\.execute\(sessionId,line,\[\]\)/)
  assert.match(client,/const valid=connected &&/)
  assert.match(client,/setSyncFailed\(false\)/)
})
test('panel sends selected routes and keeps option-like task text as data',()=>{
  const routes=['example/gemini-pro','gateway/example/gpt-5','example/deepseek-chat']
  const task='--backup=evil/example\n用两行描述'
  const request=parse('run --lead='+routes[0]+' --plan='+routes[1]+' --exec='+routes[2]+' -- '+task)
  assert.equal(request.task,task);assert.equal(request.pins.backup,undefined)
  assert.equal(resolve(routes.map(r=>({provider:r.split('/')[0],model:r.slice(r.indexOf('/')+1)})),request.pins).ready,true)
})
