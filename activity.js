import { randomUUID } from 'node:crypto'
import { diagnose } from './diagnostics.js'

const limit=60
const tools=new Set(['read','read_image','write','edit','apply_patch','grep','glob','bash','skill','todo_write',
  'web_search','advanced_search','multi_search','web_fetch','structured_output','job_output','ask_user_question'])
const cancelled=new Set(['TOOL_ABORTED','TOOL_ABORTED_BEFORE_DISPATCH','TOOL_NOT_STARTED','TOOL_OUTCOME_UNKNOWN','APPROVAL_CANCELLED'])

// File arguments may name documents, exports or credentials, not just source code.
// Only show short code basenames and common project metadata, never free-form labels.
const sourceFile=/^[a-z][a-z0-9_.-]*\.(?:[cm]?[jt]sx?|vue|svelte|css|scss|html?|py|rs|go|java|cs|c|cpp|h|hpp|rb|php|swift|kt|sh)$/i
const projectFile=/^(?:readme\.md|license|changelog\.md|package(?:-lock)?\.json|tsconfig\.json|cargo\.toml|go\.mod|makefile|dockerfile)$/i
const sensitive=/(?:secret|token|passw|passwd|pwd|credential|key|sk-|private|auth|cookie|session|cert|account|wallet|confidential|personal|(?:^|[._-])(?:env|id|pem|pfx|rsa)(?:[._-]|$)|\d{6}|[a-z0-9]{24})/i
function safeTarget(path,skill=false){
  if(typeof path!=='string'||path.length>4096||/[\x00-\x1f\x7f]/.test(path))return ''
  const leaf=skill?path:path.slice(Math.max(path.lastIndexOf('/'),path.lastIndexOf('\\'))+1)
  if(leaf.length>64||sensitive.test(leaf))return ''
  const safe=skill?/^[a-z][a-z0-9_-]*$/.test(leaf):sourceFile.test(leaf)||projectFile.test(leaf)
  return safe?leaf:''
}

function commandKind(command){
  if(typeof command!=='string'||/[;&|`$<>\r\n]/.test(command))return 'bash'
  const cmd=command.trim().replace(/[ \t]+/g,' ')
  if(/^(?:node --test|(?:npm|pnpm|yarn) (?:run )?test|(?:python3? -m )?pytest|cargo test|go test)(?: |$)/.test(cmd))return 'test'
  if(/^(?:(?:npm|pnpm|yarn) (?:run )?build|cargo build|go build)(?: |$)/.test(cmd))return 'build'
  if(/^(?:(?:npm|pnpm|yarn) (?:run )?(?:lint|typecheck)|(?:npx )?(?:eslint|tsc --noEmit)|node --check|ruff check|cargo clippy)(?: |$)/.test(cmd))return 'lint'
  if(/^git (?:status|diff|log|show|ls-files)(?: |$)/.test(cmd))return 'git'
  if(/^(?:npm (?:ci|i|install)|(?:pnpm|yarn) (?:install|add)|(?:python3? -m )?pip3? install)(?: |$)/.test(cmd))return 'install'
  return 'bash'
}

// Never retain command strings, query text, tool output, assistant messages or reasoning blocks.
function describe(data){
  if(data.name==='wait_agent')return {kind:'wait',target:''}
  let kind=tools.has(data.name)?data.name:'tool',target=''
  if(['read','write','edit','apply_patch','bash','skill','job_output'].includes(kind)){
    // Native arguments are raw JSON strings. PTC supplies normalized values.
    let args=data.arguments
    if(typeof args==='string'){
      if(args.length>131072)return {kind,target}
      try { args=JSON.parse(args) } catch { return {kind,target} }
    }
    if(kind==='bash')kind=commandKind(args?.command)
    else if(kind==='job_output')kind=args?.wait===true?'wait':kind
    else if(kind==='apply_patch'){
      // Anchor on the first header, never search inserted text for file names.
      const header=typeof args?.input==='string'&&/^\*\*\* Begin Patch\r?\n\*\*\* (?:Add|Update|Delete) File: ([^\r\n]+)\r?\n/.exec(args.input)
      target=safeTarget(header?.[1])
    }else if(kind==='skill')target=safeTarget(args?.name,true)
    else target=safeTarget(args?.file_path)
  }
  return {kind,target}
}

export function beginActivity(){return {startedAt:Date.now(),step:0,rows:[],omitted:0}}

// Only live Trinity children are registered. Bind before startActivation so that even
// a first step committed before startActivation resolves is routed to the correct job.
export function createFeed(ctx){
  const children=new Map()
  ctx.on('session/event',(session,event)=>{
    const receive=children.get(session.id)
    if(receive)receive(event)
  })
  return function attach(state){
    const childId=randomUUID(),activity=state.current.activity
    const pending=new Map()
    const signals=[state.controller?.signal,state.stageController?.signal].filter(Boolean)
    let seq=-1,model=null,timer=null,attemptAt
    function finish(row,at,status){
      if(row?.status==='running'){
        row.status=status
        row.endedAt=Math.max(at,row.startedAt)
      }
    }
    function interrupt(at){
      for(const row of activity.rows)finish(row,at,'interrupted')
      pending.clear()
      model=null
      endStep(at)
    }
    function endStep(at){
      if(activity.stepStartedAt!==undefined)activity.stepEndedAt??=Math.max(activity.stepStartedAt,at)
    }
    const onAbort=()=>interrupt(Date.now())
    function add(kind,at,target=''){
      const row={id:seq,kind,target,step:activity.step,startedAt:at,status:'running'}
      activity.rows.push(row)
      if(activity.rows.length>limit){
        const index=activity.rows.findIndex(r=>r.status!=='running')
        const [removed]=activity.rows.splice(index<0?0:index,1)
        for(const [id,r] of pending)if(r===removed)pending.delete(id)
        activity.omitted++
      }
      return row
    }
    function receive({type,data,seq:n,time}){
      if(!Number.isSafeInteger(n)||n<=seq||!data||signals.some(signal=>signal.aborted))return
      seq=n
      const at=Number.isFinite(time)?time:Date.now()
      switch(type){
        case 'turn/start':
          delete activity.failure
          break
        case 'step/start':
          delete activity.failure
          finish(model,at,'done')
          if(Number.isSafeInteger(data.step))activity.step=data.step
          activity.stepStartedAt=at
          delete activity.stepEndedAt
          attemptAt=undefined
          model=add('model',at);break
        case 'step/end':
          // DSH emits this even on cancellation. Only the turn supplies a reason.
          endStep(at);break
        case 'assistant/attempt':
          // No message committed: wait for retry or turn/end to classify it.
          attemptAt=at;break
        case 'llm/retry':
          delete activity.failure
          finish(model,attemptAt??at,'error')
          model=add('retryWait',at)
          for(const key of ['retry','maxRetries','delayMs']){
            if(Number.isSafeInteger(data[key])&&data[key]>=0)model[key]=data[key]
          }
          attemptAt=undefined
          break
        case 'llm/retry-started':
          delete activity.failure
          finish(model,at,'done');model=add('model',at);break
        case 'assistant/message':
          if(!model)return
          finish(model,at,data.interrupted?'interrupted':'done');model=null;break
        case 'approval/asked':
        case 'approval/decided': {
          if(typeof data.id!=='string'||!data.id)return
          const key='approval:'+data.id
          if(type==='approval/asked'){
            if(pending.has(key))return
            pending.set(key,add('approval',at))
          }else{
            if(!pending.has(key))return
            const status=data.outcome==='allowed-once'?'done':data.outcome==='cancelled'?'interrupted':'error'
            finish(pending.get(key),at,status)
            pending.delete(key)
          }
          break
        }
        case 'tool/call':
        case 'tool/ptc-dispatch-start': {
          const native=type==='tool/call'
          const id=native?data.callId:data.subCallId
          if(typeof id!=='string'||!id)return
          const key=(native?'tool:':'ptc:')+id
          if(pending.has(key))return
          finish(model,at,'done');model=null
          const {kind,target}=describe(data)
          pending.set(key,add(kind,at,target));break
        }
        case 'tool/result':
        case 'tool/ptc-dispatch': {
          const ptc=type==='tool/ptc-dispatch'
          const id=ptc?data.subCallId:data.message?.toolCallId??data.message?.source?.callId
          if(typeof id!=='string'||!id)return
          const key=(ptc?'ptc:':'tool:')+id
          if(!pending.has(key))return
          const aborted=cancelled.has(data.error?.code)||data.error?.name==='AbortError'
          const failed=data.error||(ptc?data.isError:data.message?.isError)
          finish(pending.get(key),at,aborted?'interrupted':failed?'error':'done')
          pending.delete(key);break
        }
        case 'turn/end': {
          const reason=data.reason?.kind
          if(reason==='error')activity.failure=diagnose(data.reason.error)
          else delete activity.failure
          const aborted=['aborted','interrupted','forked'].includes(reason)
          finish(model,attemptAt??at,reason==='completed'?'done':aborted?'interrupted':'error')
          interrupt(at);break
        }
        default:return
      }
      activity.lastEventAt=at
      // Coalesce bursts from parallel tools: sync is a logged command, not a token stream.
      if(timer===null)timer=setTimeout(()=>{
        timer=null
        if(children.has(childId))state.changed()
      },350)
    }
    // Aborted children may drain pending tool results before disposal completes.
    for(const signal of signals)signal.addEventListener('abort',onAbort,{once:true})
    children.set(childId,receive)
    return {childId,close(){
      if(!children.delete(childId))return
      for(const signal of signals)signal.removeEventListener('abort',onAbort)
      clearTimeout(timer)
      activity.endedAt=Date.now()
      interrupt(activity.endedAt)
    }}
  }
}
