// DSH Go v1: only command effects are allowed to act on a session. This
// adapter never runs a job or changes permissions on behalf of a client.
const outcomes={running:'运行中',paused:'已暂停',error:'已停止',success:'已完成',cancelled:'已取消'}
const kinds={model:'等待模型',retryWait:'等待重试',approval:'等待审批',read:'读取文件',read_image:'查看图片',
  write:'写入文件',edit:'编辑文件',apply_patch:'应用修改',build:'构建',test:'测试',lint:'代码检查',git:'检查版本',
  install:'安装依赖',grep:'搜索内容',glob:'查找文件',bash:'执行命令',wait:'等待任务',structured_output:'提交报告',skill:'加载技能'}
const label=s=>s?(s.role==='backup'?'备用执行':s.stage)+(s.helper?'助手':'')+(s.round?` · 第 ${s.round} 轮`:''):'准备中'
const command=args=>({command:{name:'trinity',args}})
const expired=()=>({toast:'步骤已变化，请刷新后重试'})
const bind=name=>({$:'data.'+name})
function view(){
  return {type:'stack',children:[
    {type:'keyValue',items:[['状态',bind('state')],['岗位',bind('stage')],['模型',bind('model')],['已完成步骤',bind('count')]]},
    {type:'text',text:bind('detail')},
    {type:'list',items:bind('controls')},
    {type:'actions',items:[{label:'查看报告',action:'status',icon:'summary'},{label:'检查授权',action:'check',icon:'list'}]},
    {type:'text',text:'停止本阶段、查看报告和检查授权直接执行。其他操作只填入命令，请在空白输入框核对后发送。可能计费或修改文件；停止不会回滚。',tone:'muted'}
  ]}
}
function controls(s){
  const items=[]
  const add=(id,title,ref,subtitle)=>items.push({title,subtitle,action:{id,args:{ref}}})
  const row=s?.current
  if(s?.outcome==='running'){
    if(s.stageController&&!s.stageController.signal.aborted&&!s.controller.signal.aborted&&row?.uid){
      add('pause','停止本阶段',row.uid,'立即暂停，保留前序结果')
      add('retry','重试本阶段',row.uid,'发送确认后重新派遣当前步骤')
    }
    if(!s.controller.signal.aborted)add('end','终止整个任务',s.id,'需发送确认，发送前任务仍在运行')
  }else if(s?.ticket||s?.checkpoint){
    add('resume','从断点继续',row?.uid||s.id,'可在命令后追加 提供方/模型 和推理等级')
    add('discard','放弃断点',row?.uid||s.id,'需发送确认，放弃后不能恢复')
  }else if(s?.steps.at(-1)?.verdict==='stop'&&row?.uid){
    add('replay','从受阻步骤重跑',row.uid,'请先处理受阻原因')
  }
  if(s?.outcome==='running'&&!items.length)items.push({title:'正在停止，请稍候'})
  if(!items.length||s?.checkpoint)items.push({title:'新建协作',subtitle:'补充任务描述后发送',action:{id:'start',args:{}}},
    {title:'执行岗单派',subtitle:'先检查授权，再填写模型和任务；只读分析请改用 --plan',action:{id:'solo',args:{}}})
  return items
}
function summary(s){
  if(!s)return {state:'暂无任务',stage:'—',model:'—',count:0,detail:'先检查远端的模型授权，再启动协作。',controls:controls(null)}
  const row=s.current,activity=row?.activity
  const stopping=s.stageController?.signal.aborted||s.controller?.signal.aborted
  const state=stopping?'停止中':outcomes[s.outcome]||'等待中'
  const last=activity?.rows.findLast(r=>r.status==='running')||activity?.rows.at(-1)
  const action=last?(kinds[last.kind]||'工具调用')+(last.status==='running'?'…':last.status==='error'?' · 失败':' · 已结束'):'等待步骤更新'
  const detail=s.issue?[s.issue.title,s.issue.status&&`HTTP ${s.issue.status}`,s.issue.hint].filter(Boolean).join(' · '):
    s.outcome==='running'?`步骤 ${activity?.step||0} · ${action}`:'在「查看报告」中查看结果。'
  return {state,stage:label(row),model:row?`${row.model} · ${row.effort||'默认'}`.slice(0,160):'—',count:s.steps.length,detail,controls:controls(s)}
}

export function connectMobile(ctx,lookup){
  const listeners=new Set()
  ctx.inject?.(['dshGo'],child=>{
    function current(scope){
      if(!scope?.sessionId)return null
      const owner=child.get('agents')?.get(scope.sessionId)
      return owner?lookup(owner):null
    }
    function watch(scope,emit,strip=false){
      const push=id=>{
        if(id!==scope?.sessionId)return
        const s=current(scope),data=summary(s)
        emit(strip?{text:`Trinity · ${data.state}${s?' · '+data.stage:''}`.slice(0,24),icon:'team'}:data)
      }
      push(scope?.sessionId);listeners.add(push)
      return ()=>listeners.delete(push)
    }
    const actions={status:()=>command('status'),check:()=>command('check'),start:()=>({insert:'/trinity run -- '}),
      solo:()=>({insert:'/trinity solo --exec=提供方/模型 -- '})}
    for(const id of ['pause','retry','end','resume','discard','replay']){
      actions[id]=(scope,event)=>{
        const s=current(scope),ref=event?.value?.ref
        if(!s||!ref||!controls(s).some(c=>c.action?.id===id&&c.action.args.ref===ref))return expired()
        if(id==='pause')return command(`pause ${s.id} ${ref}`)
        const args=id==='end'?`cancel ${s.id}`:id==='resume'||id==='discard'?`${id} ${s.ticket||s.checkpoint}`:`${id} ${s.id} ${ref}`
        return {insert:'/trinity '+args}
      }
    }
    child.dshGo.panel('trinity',{view,data:(scope,emit)=>watch(scope,emit),actions})
    child.dshGo.strip('activity',(scope,emit)=>watch(scope,emit,true))
    child.effect(()=>()=>listeners.clear())
  })
  return id=>{for(const push of listeners)try{push(id)}catch{/* A detached phone cannot block the job. */}}
}
