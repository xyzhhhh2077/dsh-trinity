import { randomUUID } from 'node:crypto'
import { parse, resolve, resolveSolo, resolveHelpers, key, verifyEfforts } from './routes.js'
import { execute, FlowStop, ModelFailure, CleanupFailure, ChildInterrupted } from './flow.js'
import { preferences } from './preferences.js'
import { createFeed } from './activity.js'
import { connectMobile } from './mobile.js'

export const inject = ['commands','subagents','subagentModelSelection','workingDirectory','tools','modelController','jobs','storage','storage.backend.json']
const ok = text => ({ kind: 'success', text })
const fail = text => ({ kind: 'error', text })
const report = (state, title) => [title, ...state.history.slice().reverse()].join('\n\n')
const successTitle = state => state.solo?'Trinity · 岗位单派已完成':'Trinity · 已通过验收'
const replayable = s => !!s && s.steps.some(step=>step.uid) &&
  (['success','paused'].includes(s.outcome) || (s.outcome==='error' && s.steps.at(-1)?.verdict==='stop'))
const readTools=new Set(['read','read_image','grep','glob','skill','trinity_readiness','structured_output'])
const delegationTools=new Set(['subagent','subagent_fork','subagent_oar','connector_subagent','workflow','ralph','send_message'])

// Bind policy before the child sees its first prompt. Only ids reserved by the
// current activation can install a guard; no changes to the user's preset.
function scopedFeed(ctx){
  const attach=createFeed(ctx),reserved=new Map()
  ctx.on('agent/created',({agent})=>{
    if(!reserved.has(agent.id))return
    const readOnly=reserved.get(agent.id)
    agent.ctx.effect(()=>agent.ctx.tools.guard(({name})=>{
      if(delegationTools.has(name))return '由 Trinity 统一派遣，不再转派。'
      if(readOnly&&!readTools.has(name))return '此岗位只读，仅可读取和检索文件、提交结构化报告。'
    }))
  })
  return state=>{
    const observer=attach(state)
    reserved.set(observer.childId,state.current.helper||state.current.stage!=='执行')
    return {childId:observer.childId,close(){reserved.delete(observer.childId);observer.close()}}
  }
}

// HMR replaces the module, but the owning Agent survives. Use exact object identity,
// never session ids, and keep no persistent copies of task text or stage outputs.
const checkpointKey=Symbol.for('@xyzhhhh2077/dsh-trinity/agent-checkpoints/v1')
const checkpoints=globalThis[checkpointKey] ??= new WeakMap()
const recoveryKey=s=>s?.ticket||s?.checkpoint
function issueText(s){
  const issue=s.issue
  if(!issue)return s.reason
  return `${s.reason} [${issue.code}]\n${issue.hint}`
}
function explainStop(state,error){
  const source=state.stopSource
  const issue=(code,title,hint)=>({code,title,hint})
  if(error instanceof CleanupFailure)return issue('CLEANUP_UNCONFIRMED',error.message,'无法确认旧子任务已退出，不提供断点。请先核对后台任务和已有文件。')
  if(source)return issue('STOP_'+source.toUpperCase(),stopReasons[source],state.checkpoint||state.ticket?
    '已停止派遣。可在本会话继续，先检查执行中可能写入的文件。':'此次停止没有可安全恢复的在途步骤。')
  if(error instanceof ChildInterrupted)return issue('CHILD_ABORTED',error.message,'未收到更具体的中断原因。检查子会话和已写入的文件后再继续。')
  if(error instanceof ModelFailure)return state.current?.activity?.failure??error.issue??issue('STAGE_FAILED',error.message,'检查线路、授权和子智能体名额。没有更具体的服务端信息。')
  if(state.steps.at(-1)?.verdict==='stop')return issue('BLOCKED',state.reason,'请查看受阻步骤的报告，解决原因后再从该步骤重跑。')
  return error instanceof FlowStop&&error.issue||issue('FLOW_STOPPED',state.reason,'请检查工作区和阶段报告，本次未自动继续。')
}
function stop(state,source){
  if(state.controller.signal.aborted)return
  state.stopSource=source
  state.controller.abort()
  state.changed()
}
const stopReasons={
  command:'Trinity 收到停止指令',
  owner:'所属会话已释放',
  service:'DSH 后台服务已关闭',
  archive:'所属会话已归档',
  native:'DSH 后台任务收到停止请求',
  reload:'Trinity 插件重载或停用，任务已中断'
}
function nativeSource(reason){
  if(reason==='owner disposed')return 'owner'
  if(reason==='jobs service disposed')return 'service'
  if(reason==='session archived')return 'archive'
  return 'native'
}

export function apply(ctx) {
  const attachActivity=scopedFeed(ctx)
  const choices=preferences(ctx)
  ctx.effect(()=>()=>choices.drain())
  // Expose aggregate diagnostics only. Provider labels and the full list stay in the native model picker.
  ctx.effect(()=>ctx.tools.register({
    name:'trinity_readiness', description:'只读统计 Trinity 当前的 DSH 提供商、模型目录及子智能体授权数量，不发起推理。',
    parameters:{type:'object',properties:{},additionalProperties:false},
    output:{schema:{type:'string'},render:(_,text)=>[{type:'text',text}]},
    async execute(_, {signal}) {
      signal.throwIfAborted()
      let result
      try { result=await ctx.modelController.catalog() } catch { return JSON.stringify({error:'catalog unavailable'}) }
      signal.throwIfAborted()
      const allowed=new Set()
      let invalid=false
      try { for (const r of ctx.subagentModelSelection.allowedRoutes()??[]) allowed.add(JSON.stringify([r.provider,r.model])) }
      catch { invalid=true }
      const families={gemini:0,gpt:0,deepseek:0,claude:0}
      const unique=new Set(), providers=new Set()
      let authorized=0
      for (const group of result.groups) {
        providers.add(group.id)
        for (const m of group.models) {
          const pair=JSON.stringify([group.id,m.id])
          if (unique.has(pair)) continue
          unique.add(pair)
          if (allowed.has(pair)) authorized++
          const family=m.id.match(/(?:^|\/)(gemini|gpt|deepseek|claude)(?:[-_.:]|$)/i)?.[1]?.toLowerCase()
          if (family) families[family]++
        }
      }
      const saved=await choices.read()
      const remembered=saved.preferences
      return JSON.stringify({version:'0.8.0',providers:providers.size,models:unique.size,authorized,invalid,failures:result.failures.length,families,
        activeRuns:live.size,rememberedHelpers:Object.keys(remembered?.helpers??{}).length,
        rememberedModels:Object.values(remembered?.pins??{}).filter(Boolean).length,
        rememberedEfforts:Object.keys(remembered?.efforts??{}).length,preferenceError:saved.preferenceError})
    }
  }))
  const live = new Map()
  const last = checkpoints
  const notifyMobile=connectMobile(ctx,agent=>live.get(agent)??last.get(agent))
  const recent = new WeakMap()
  function remember(agent,state) {
    const records=recent.get(agent)??new Map()
    records.set(state.commandId,state)
    if(records.size>8)records.delete(records.keys().next().value)
    recent.set(agent,records)
  }
  // Wait for a transition rather than issuing status commands on a timer.
  async function snapshot({agent,rawInput,signal}) {
    if(/^(remember |forget$)/.test(rawInput.trim())) {
      const result=await saveChoices(rawInput.trim(),signal)
      return result.kind==='success'?ok(JSON.stringify({saved:true})):result
    }
    const [cursor,commandId]=rawInput.trim().split(/\s+/)
    const active = live.get(agent)
    if (active && (!commandId||active.commandId===commandId) && active.cursor === cursor && !signal.aborted) {
      await new Promise(resolve => {
        const done = () => {
          clearTimeout(timeout)
          active.listeners.delete(done)
          signal.removeEventListener('abort',done)
          resolve()
        }
        const timeout = setTimeout(done, 45000)
        active.listeners.add(done)
        signal.addEventListener('abort',done,{once:true})
      })
    }
    const prior=last.get(agent)
    const s = commandId ? recent.get(agent)?.get(commandId) ?? (prior?.commandId===commandId?prior:null) : live.get(agent) || prior
    const latest=!live.has(agent)&&prior===s
    const run = s ? { id:s.id, active:live.get(agent)===s, current:s.current, cursor:s.cursor,
      solo:s.solo??null,helpers:s.helpers??{},attempts:s.attempts??[],canReplay:latest&&replayable(s),
      stopping:!!(s.stageController?.signal.aborted||s.controller?.signal.aborted),
      steps:s.steps, outcome:s.outcome, reason:s.reason, task:s.task, team:s.team,
      issue:s.issue??null,checkpoint:latest?s.checkpoint??null:null,
      ticket:latest?s.ticket:null,commandId:s.commandId,efforts:s.efforts } : null
    let routes = [], invalid = false
    try { routes = ctx.subagentModelSelection.allowedRoutes() ?? [] } catch { invalid = true }
    const {team} = resolve(routes,{})
    const defaults = {}
    for (const role of ['lead','plan','exec']) if (team[role]) defaults[role]=key(team[role])
    const saved=!cursor ? await choices.read() : {}
    return ok(JSON.stringify({ routes:routes.map(key), defaults, invalid, run, ...saved }))
  }
  async function saveChoices(input,signal) {
    if(signal.aborted)return fail('已取消')
    try {
      const value=input==='forget'?null:JSON.parse(input.slice(9))
      if(input!=='forget'&&!value)return fail('偏好格式无效')
      await choices.write(value)
      return ok(value?'已记住模型和推理等级':'已清除选模偏好')
    }catch{return fail('无法保存偏好，请检查选项和本地存储。')}
  }
  async function handler({ rawInput, agent, signal, commandId }) {
    const input = rawInput.trim()
    const current = live.get(agent)
    const prior = last.get(agent)
    if(/^(remember |forget$)/.test(input))return saveChoices(input,signal)
    if(/^ui(?:\s|$)/.test(input))return ok('Trinity · 在对话卡片中选择模型和推理等级。')
    if(input.startsWith('discard ')) {
      if(current || !recoveryKey(prior) || input!=='discard '+recoveryKey(prior))return fail('恢复点已失效')
      prior.ticket=null;prior.checkpoint=null;prior.issue=null;prior.outcome='cancelled';prior.reason='已放弃断点，任务已结束';prior.cursor=randomUUID()
      notifyMobile(agent.id)
      return ok('已结束，已有文件改动不回滚。')
    }
    if(input==='status'&&!current&&recoveryKey(prior))return fail(pausedText(prior))
    if (input === 'status') {
      if(current){
        const target=current.stageController ? `${current.id} ${current.current.uid}` : ''
        const stopping=current.controller.signal.aborted||current.stageController?.signal.aborted
        const actions=target&&!stopping?`\n/trinity pause ${target}\n/trinity retry ${target}`:''
        return ok(report(current,`${stopping?'停止中':'进行中'}：${current.stage}${actions}`))
      }
      if(prior?.outcome==='success')return ok(report(prior,successTitle(prior)))
      if(prior)return fail(report(prior,`${prior.stage} · ${issueText(prior)}\n请检查已有改动后再重新运行。`))
      return ok('本会话没有运行中的任务。输入 /trinity 检查分工。')
    }
    if (input === 'cancel' || input.startsWith('cancel ')) {
      if (!current) return fail('本会话没有运行中的任务')
      if (input !== 'cancel' && input !== `cancel ${current.id}`) return fail('任务已变更，请刷新后确认')
      stop(current,'command')
      return ok('已请求停止。已写入的文件不会自动回滚。')
    }
    const control=/^(pause|retry)\s+(\S+)\s+(\S+)$/.exec(input)
    if(control){
      const active=current?.stageController
      if(signal.aborted||!active||current.id!==control[2]||current.current?.uid!==control[3]||
         current.controller.signal.aborted||active.signal.aborted)return fail('阶段已切换或正在停止，请刷新任务。')
      active.abort(control[1]);current.changed()
      return ok(control[1]==='retry'?'已请求重试，将在旧子任务退出后重新派遣。':'正在停止本阶段，清理完成后可重试。')
    }
    const resume=/^resume\s+(\S+)(?:\s+([^\s/]+\/\S+)(?:\s+([\w.-]+))?)?$/.exec(input)
    const replay=/^replay\s+(\S+)\s+(\S+)$/.exec(input)
    const continuing=!!(resume||replay)
    let request,selection,allowed,priorPart,keep=0,helperRoutes,firstRoute
    try { allowed=ctx.subagentModelSelection.allowedRoutes()??[] }
    catch { return fail('无法读取授权模型，请检查 DSH 子智能体的模型选择设置。') }
    if (continuing) {
      if(current||!prior|| (resume ? recoveryKey(prior)!==resume[1] : prior.id!==replay[1]||!replayable(prior)))
        return fail('恢复点已失效或正在处理，请查看最新任务。')
      if(ctx.workingDirectory.get(agent.session)!==prior.cwd)return fail('工作目录已变更，不能继续。')
      keep=resume?prior.steps.length:prior.steps.findIndex(s=>s.uid===replay[2])
      if(keep<0)return fail('阶段记录已失效。')
      priorPart=resume?prior.current:prior.steps[keep]
      const role=priorPart.role
      const target=resume?.[2]||priorPart.model
      const matches=allowed.filter(r=>key(r)===target)
      if(matches.length!==1)return fail('该模型当前未获授权，请选择其他已授权模型。')
      const efforts={...prior.efforts}
      const helpers={...prior.helpers},team={...prior.routes}
      const effort=resume?.[2]?resume[3]:priorPart.effort
      const {provider,model}=matches[0]
      // A replay starts on the exact route shown in that report. Later
      // occurrences keep any model change the user confirmed during recovery.
      if(replay)firstRoute={route:{provider,model},effort:effort||''}
      else if(priorPart.helper)helpers[role]={route:target,...(effort?{effort}:{})}
      else {
        team[role]={provider,model};delete efforts[role]
        if(effort)efforts[role]=effort
      }
      selection={ready:true,team}
      request={action:resume?'resume':'replay',task:prior.task,efforts,helpers,solo:prior.solo,
        validation:{route:{provider,model},effort}}
      // Retained reports need no authorization to read. Every fresh dispatch,
      // including later rounds of this role, checks its live authorization.
      helperRoutes={...prior.helperRoutes}
      if(resume&&priorPart.helper)helperRoutes[role]={provider,model}
    } else {
      try { request = parse(input) } catch (e) { return fail(e.message) }
      selection=request.solo?resolveSolo(allowed,request.pins):resolve(allowed,request.pins)
    }
    if(!continuing)try {helperRoutes=resolveHelpers(allowed,request.helpers)}catch(e){return fail(e.message)}
    if (request.action === 'check') return ok([selection.text,...Object.entries(request.helpers??{}).map(([role,h])=>`${role} 助手：${h.route} · ${h.effort||'默认'}`)].join('\n'))
    if (!selection.ready) return fail(selection.text)
    if (current) return fail('已有任务运行中，请用 /trinity status 查看。')
    if (!continuing && prior?.ticket) return fail(pausedText(prior))
    if (signal.aborted) return fail('已取消，未启动')
    if (ctx.subagents.rootOf(agent) !== agent) return fail('请在主会话运行')
    const caps = ctx.subagents.getProvider('spawn')?.capabilities
    if (!caps?.agentOptions || !caps?.outputSchema) return fail('DSH spawn 不可用或不支持选模与结构化输出。')
    const cwd=ctx.workingDirectory.get(agent.session)
    const attempts=continuing?[...(prior.attempts??[]),{...priorPart,reason:resume?prior.reason:'从此步骤重新运行'}].slice(-12):[]
    const state = { attachActivity, controller: new AbortController(), stage: '准备', history: continuing?prior.history.slice(0,keep):[],
      cwd,commandId,ticket:null,checkpoint:null,issue:null,retrying:continuing,efforts:request.efforts,routes:selection.team,
      helpers:request.helpers??{},helperRoutes,solo:request.solo??null,attempts,firstAttempt:(priorPart?.attempt??(continuing?1:0))+1,
      firstRoute,replaying:!!replay||!!(resume&&prior.replaying),stageController:null,
      task:request.task, id:randomUUID(), steps:continuing?prior.steps.slice(0,keep):[], current:null, outcome:'running', reason:'',
      team:Object.fromEntries(Object.entries(selection.team).map(([r,m])=>[r,key(m)])),
      listeners:new Set(), cursor:randomUUID(),
      changed() { this.cursor=randomUUID(); for(const notify of this.listeners) notify(); this.job?.updateProgress(this.stage);notifyMobile(agent.id) } }
    live.set(agent, state)
    // The RPC owns admission only. Once started, the Session owns the job and its cancellation.
    try {
      const jobId=ctx.jobs.start({kind:'trinity',owner:agent.id,label:state.solo?'Trinity · 岗位单派':'Trinity · 多模型协作',
        run(job) {
          remember(agent,state)
          state.job=job
          notifyMobile(agent.id)
          const done=perform(agent,state,request).then(result=>({
            status:state.outcome==='cancelled'?'killed':result.kind==='success'?'completed':'failed',
            ...(state.stopSource?{detail:state.reason}:{}),
            result:state.stopSource?`${state.stage} · ${state.reason}。已完成 ${state.steps.length} 个步骤。请在原会话输入 /trinity status 查看。`:result.text
          }))
          state.settled=done
          return {done,cancel:reason=>stop(state,nativeSource(reason))}
        }
      })
      return ok(`Trinity · 已提交后台任务 ${jobId}`)
    }catch {
      live.delete(agent)
      return fail('未能提交 DSH 后台任务，请检查后台任务名额和会话状态。')
    }
  }
  async function perform(agent,state,request){
    let rejected=false
    try {
      const levels={},routes={}
      if(request.validation){
        routes.target=request.validation.route
        if(request.validation.effort)levels.target=request.validation.effort
      }else{
        Object.assign(levels,state.efforts);Object.assign(routes,state.routes)
        for(const [role,helper] of Object.entries(state.helpers)){
          if(helper.effort){routes[role+'-helper']=state.helperRoutes[role];levels[role+'-helper']=helper.effort}
        }
      }
      if(Object.keys(levels).length){
        try { await verifyEfforts(ctx,routes,levels) }
        catch {
          state.controller.signal.throwIfAborted()
          rejected=true
          state.outcome='error'
          state.reason='所选模型不支持该推理等级或目录不可用，请刷新并重新选择。'
          state.issue={code:'EFFORT_UNAVAILABLE',title:state.reason,hint:'请刷新模型目录，再选择有效的推理等级或使用模型默认值。'}
          return fail(state.reason)
        }
        state.controller.signal.throwIfAborted()
      }
      if(!state.retrying&&!state.solo) {
        const pins={...state.team,review:request.pins.review||'',backup:state.team.backup||''}
        // A slow preference store must not delay the running phase. Reads join its write queue.
        void choices.write({pins,efforts:request.efforts,helpers:state.helpers}).catch(()=>{})
      }
      await execute(ctx, agent, request.task, state.routes, state)
      state.controller.signal.throwIfAborted()
      state.outcome='success'
      return ok(report(state,successTitle(state)))
    } catch (e) {
      const cause = state.controller.signal.aborted ? stopReasons[state.stopSource]??'已取消' :
        e instanceof FlowStop ? e.message : 'DSH 子代理调用失败，请检查模型、委派权限与可用名额'
      state.outcome=state.controller.signal.aborted ? 'cancelled' : 'error'
      state.reason=e instanceof CleanupFailure ? [stopReasons[state.stopSource],e.message].filter(Boolean).join('；') : cause
      const safe=!(e instanceof CleanupFailure)&&state.current?.activity.endedAt!=null&&
        state.steps.at(-1)?.activity!==state.current.activity
      if(safe){
        if(state.stopSource==='reload'||(!state.stopSource&&e instanceof ModelFailure)){
          state.outcome='paused';state.ticket=randomUUID()
        }else if(['command','native'].includes(state.stopSource)||(!state.stopSource&&e instanceof ChildInterrupted)){
          // A stopped job stays terminal. A separate opt-in checkpoint does not
          // lock the user into resuming it before they can start something else.
          state.checkpoint=randomUUID()
        }
      }
      state.issue=explainStop(state,e)
      if(!state.stopSource)state.reason=state.issue.title+(state.issue.status?` · HTTP ${state.issue.status}`:'')
      if(recoveryKey(state))return fail(pausedText(state))
      return fail(report(state, `${state.stage} · ${issueText(state)}\n已停止，已有改动不回滚，请检查并处理后再重新运行。`))
    } finally {
      live.delete(agent)
      state.job=null
      state.cursor=randomUUID()
      if(rejected&&state.retrying){
        // Admission failed before a child started: retain the original route,
        // progress and token, but expose the reason the new request failed.
        const saved=last.get(agent)
        if(saved){
          saved.issue={...state.issue,title:'未启动新尝试：'+state.issue.title}
          saved.reason=saved.issue.title
          saved.cursor=randomUUID()
        }
      }else{
        const {id,cwd,commandId,steps,history,current,outcome,reason,task,team,ticket,efforts,routes,stage,cursor,helpers,helperRoutes,solo,attempts,replaying}=state
        const snapshot={id,cwd,commandId,steps,history,current,outcome,reason,task,team,ticket,efforts,routes,stage,cursor,helpers,helperRoutes,solo,attempts,replaying,issue:state.issue,checkpoint:state.checkpoint}
        last.set(agent,snapshot)
        remember(agent,snapshot)
      }
      for(const notify of state.listeners)notify()
      notifyMobile(agent.id)
    }
  }
  function pausedText(s){
    const token=recoveryKey(s)
    return report(s,`Trinity · 等待处理：${s.stage}\n${issueText(s)}\n已保留 ${s.steps.length} 个步骤。从断点继续会重新派遣中断的步骤，可能计费；已有改动不会回滚。\n/trinity resume ${token}\n/trinity discard ${token}`)
  }
  ctx.effect(() => {
    const offSync = ctx.commands.register({name:'trinity-sync', description:'Trinity 面板同步（只读）',recordInput:false,handler:snapshot})
    const unregister = ctx.commands.register({ name: 'trinity', description: '多模型协作：检查分工或启动可修改文件的任务',
      input: { hint: 'ui 任务 | check | run | solo | status | pause | retry | replay | cancel | resume | discard' }, handler })
    return async () => {
      unregister()
      offSync()
      const pending=[...live.values()]
      for (const state of pending) stop(state,'reload')
      await Promise.allSettled(pending.map(state=>state.settled))
    }
  })
}
