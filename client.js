window.__ModuleLoader__.load({
  id: '@xyzhhhh2077/dsh-trinity',
  factory(require) {
    const React = require('react')
    const {createElement:h, useState, useEffect, useRef} = React
    const ns = 'local-trinity'
    const roles = ['lead','plan','exec','review','backup']
    const phases = ['统筹','分析','执行','复核','验收']
    const labels = {
      zh: {
        discarded:'已放弃断点，未派遣新任务。',
        quietStage:'暂未收到新进度，可继续等待或停止本阶段。',waitingApproval:'请检查待审批请求。',waitingRetry:'正在等待模型自动重试。',lastEvent:'距上次动态',
        resumePoint:'从断点继续',checkpoint:'已保留断点',checkpointLost:'启动新任务会使当前断点失效。',
        replayStop:'从受阻步骤重跑',discardPoint:'放弃断点',discardHint:'放弃断点并结束任务后，不能再从这里继续。已写入的文件不会回滚。',
        resumeFrom:'重新派遣中断的主岗或助手，不重复之前已完成的步骤。',
        resolveStop:'请先查看受阻报告并处理原因。重跑沿用原任务范围，不追加授权。',
        refreshStatus:'刷新进度',submitted:'已提交后台任务',act_approval:'等待授权',
        stagePause:'停止本阶段',stageRetry:'重试本阶段',endRun:'终止整个任务',replay:'从此重跑',attempts:'前次尝试',attempt:'尝试',primaryRole:'主岗',
        pauseHelp:'停止当前步骤并暂停，保留已完成的步骤，可换模型继续。',retryHelp:'仅中断当前尝试，立即用原模型重试，保留前序结果。可能再次计费，文件不回滚。',
        endHelp:'终止整个任务，已有改动不回滚。若当前步骤可安全恢复，停止后会保留断点，直到启动新任务。',replayHelp:'将创建新任务，从此步骤起连同后续步骤全部重跑。可能再次计费，文件不回滚。',
        retryNow:'确认重试',endNow:'确认终止',replayNow:'确认重跑',neverMind:'取消操作',helperReady:'摘要已交付',helperLive:'只读分析，完成后把摘要交给主岗',
        act_lint:'代码检查',act_git:'查看版本状态或差异',act_install:'安装依赖',act_wait:'等待任务',returned:'已返回',remaining:'预计还需',
        reads:'读取',writes:'写入',tests:'测试',errors:'错误',recentOnly:'只统计保留的记录',elapsed:'已用时',
        helper:'助手',helpers:'只读助手',helperHint:'只可选已授权线路。每次进入该阶段，先由助手只读分析，再把摘要交给主岗；统筹与验收各调用一次。',
        helperShare:'任务、相关文件和阶段报告也会发给所选助手的服务商。助手会产生额外费用，返工时会再次调用。',helperGone:'助手线路未授权或不可用，请更换或关闭：',
        team:'完整协作',solo:'岗位单派',soloRole:'单派岗位',soloLead:'统筹',soloStart:'单独派遣',soloHint:'只运行所选岗位一次，不调用助手。这里的选模不改变协作偏好。',
        soloWarning:'仅此岗位处理任务，不经其他岗位验收。可能计费；停止不回滚已有改动。',writer:'可修改工作区',reader:'只读',
        activity:'步骤记录',earlier:'展开更早的操作',omitted:'更早的记录已折叠省略',stepNo:'步骤',starting:'正在启动子会话',waiting:'等待下一步',interrupted:'已中断',actionFailed:'失败',
        act_model:'请求模型回复',act_read:'读取文件',act_read_image:'查看图片',act_write:'写入文件',act_edit:'编辑文件',act_apply_patch:'应用修改',act_grep:'搜索文件内容',act_glob:'查找文件',act_bash:'执行命令',act_skill:'加载技能',act_test:'运行测试',act_build:'构建项目',act_todo_write:'更新任务清单',act_search:'检索网页',act_web_fetch:'读取网页',act_structured_output:'提交阶段结果',act_job_output:'读取后台结果',act_ask_user_question:'等待用户回答',act_tool:'调用工具',act_retryWait:'等待模型重试',
        prefAuto:'更改后自动记住模型和推理等级',prefSaved:'已记住本次选择',prefLoaded:'已沿用上次选择',prefError:'选模偏好未能保存或读取，请检查后再启动。',prefLost:'原推理等级不再可用，已显示模型默认值：',
        effort:'推理等级',auto:'模型默认',fixed:'不支持调节',offLevel:'关闭',low:'低',medium:'中',high:'高',xhigh:'极高',max:'最高',
        paused:'等待处理',retry:'原模型重试',switchModel:'换模型继续',discard:'结束任务',resume:'确认继续',
        resumeHint:'继续可能再次计费。更换模型会把任务和阶段摘要发送给新服务商，并用于本次任务后续相同岗位或助手。',
        checkFiles:'执行中断前可能已经写入文件。请先检查已有改动，重试不是回滚。',
        expired:'这条记录已失效，请查看最新的 Trinity 卡片。',show:'在对话中配置',details:'查看阶段报告',working:'正在处理…',
        model:'模型与线路',settings:'模型及推理等级',retryLevel:'更换线路或调整推理等级',
        title:'多模型协作', close:'关闭', refresh:'刷新模型与授权', loading:'读取中…', task:'任务描述',
        providers:'提供商 / 中转站',models:'模型',available:'已授权',pending:'待授权',unavailable:'不在当前目录',
        partial:'部分提供商目录未能加载，请刷新重试。',catalogError:'模型目录读取失败，请刷新重试。',
        grant:'检查授权',saveGrant:'确认追加授权',grantInfo:'以下模型将加入 DSH 子智能体允许列表，适用于此配置的所有会话，不是仅限 Trinity。不会修改默认模型或启动任务。',
        grantError:'授权未保存或配置已变更。请刷新，或在「插件 → 子智能体」中手动勾选并保存。',
        saving:'正在保存…',granted:'授权已保存，请检查分工后再启动。',
        placeholder:'写清目标、允许修改的范围和验收标准。此任务不继承主聊天记录。',
        lead:'统筹与验收',plan:'分析',exec:'执行',review:'独立复核',backup:'备用执行',
        统筹:'统筹',分析:'分析',执行:'执行',复核:'复核',验收:'验收',
        follow:'跟随分析模型 · 新会话',off:'关闭',choose:'请选择',start:'启动协作',cancel:'停止任务',
        stopping:'正在停止…',startup:'正在启动…',roles:'角色分工',progress:'任务进度',history:'上次结果',
        reset:'恢复默认', round:'轮次', warning:'可能修改工作区并产生费用。最多返工两次，第二次才启用备用模型。停止不会撤回已写入的文件。',
        missing:'请选择模型：',help:'待授权模型也可以选。选好后点击下方「检查授权」。',ready:'分工已选定',
        failed:'无法同步，请刷新授权并检查连接。请先确认任务状态，避免重复启动。',
        error:'已停止',success:'验收通过',running:'运行中',cancelled:'已取消',done:'已完成',pass:'通过',revise:'需返工',stop:'受阻',
        live:'关闭面板不停止任务。',invalid:'授权配置无效。', empty:'等待启动',same:'多个岗位使用同一模型。',reviewing:'本轮记录',
        confirm:'确认启动',back:'返回修改',sharing:'任务内容、相关文件和阶段报告可能发送给所选模型服务商。',
        last:'最近的任务',edit:'新任务',noUndo:'如果已有改动，请先检查工作区。'
      },
      en: {
        discarded:'Checkpoint discarded. No new task was started.',
        quietStage:'No recent updates. You can wait or stop this stage.',waitingApproval:'Check pending approvals.',waitingRetry:'Waiting for an automatic model retry.',lastEvent:'Since last update',
        resumePoint:'Resume from checkpoint',checkpoint:'Checkpoint saved',checkpointLost:'Starting a new task invalidates this checkpoint.',
        replayStop:'Rerun blocked step',discardPoint:'Discard checkpoint',discardHint:'Discarding the checkpoint ends the task. You cannot resume here. Existing edits remain.',
        resumeFrom:'Redispatch the interrupted role or helper without repeating completed steps.',
        resolveStop:'Read the blocked report and resolve the cause first. Rerunning grants no new permissions or scope.',
        refreshStatus:'Refresh progress',submitted:'Background task submitted',act_approval:'Wait for approval',
        stagePause:'Stop stage',stageRetry:'Retry stage',endRun:'End entire task',replay:'Rerun from here',attempts:'Previous attempts',attempt:'Attempt',primaryRole:'Primary',
        pauseHelp:'Stop and pause this step. Keep completed steps and resume with the same or a different model.',retryHelp:'Interrupt only this attempt and immediately retry with the same model. Previous results stay. Charges may apply. No rollback.',
        endHelp:'End the task without rolling back edits. If safe, a checkpoint will remain available until you start a new task.',replayHelp:'Start a new task. This step and all later steps will run again. Charges may apply. No edits are rolled back.',
        retryNow:'Confirm retry',endNow:'Confirm end',replayNow:'Confirm rerun',neverMind:'Go back',helperReady:'Summary delivered',helperLive:'Read-only analysis, then a summary for the primary role',
        act_lint:'Lint code',act_git:'Inspect changes',act_install:'Install dependencies',act_wait:'Wait for task',returned:'Returned',remaining:'Est. left',
        reads:'Reads',writes:'Writes',tests:'Tests',errors:'Errors',recentOnly:'Counts cover retained events only',elapsed:'Elapsed',
        helper:'Helper',helpers:'Read-only helpers',helperHint:'Authorized routes only. A helper runs first and shares a summary with its role each time. The lead uses it for both brief and acceptance.',
        helperShare:'Tasks, relevant files and reports also go to the chosen helper providers. Helpers incur extra charges and run again on revisions.',helperGone:'Replace or disable unavailable or unauthorized helpers: ',
        team:'Full team',solo:'Single role',soloRole:'Role to run',soloLead:'Brief',soloStart:'Send to one role',soloHint:'Run one role once, without helpers. Changes here do not affect team preferences.',
        soloWarning:'No other role will verify this task. Charges may apply. Stopping does not undo edits.',writer:'May edit files',reader:'Read only',
        activity:'Activity',earlier:'Show earlier actions',omitted:'older actions omitted',stepNo:'Step',starting:'Starting child session',waiting:'Waiting for next step',interrupted:'Interrupted',actionFailed:'Failed',
        act_model:'Request model response',act_read:'Read file',act_read_image:'View image',act_write:'Write file',act_edit:'Edit file',act_apply_patch:'Apply changes',act_grep:'Search file contents',act_glob:'Find files',act_bash:'Run command',act_skill:'Load skill',act_test:'Run tests',act_build:'Build project',act_todo_write:'Update task list',act_search:'Search the web',act_web_fetch:'Read web page',act_structured_output:'Submit result',act_job_output:'Read job output',act_ask_user_question:'Wait for user',act_tool:'Call tool',act_retryWait:'Wait to retry',
        prefAuto:'Models and reasoning are saved automatically',prefSaved:'Selections saved',prefLoaded:'Using previous selections',prefError:'Could not save or load preferences. Check selections before starting.',prefLost:'Previous effort unavailable; using model default for: ',
        effort:'Reasoning effort',auto:'Model default',fixed:'Not adjustable',offLevel:'Off',low:'Low',medium:'Medium',high:'High',xhigh:'Extra high',max:'Max',
        paused:'Paused',retry:'Retry same model',switchModel:'Switch model',discard:'End task',resume:'Confirm resume',
        resumeHint:'Charges may apply. A switch sends the task and summaries to the new provider and changes this role or helper for the rest of this run.',
        checkFiles:'Check for partial edits before retrying. No changes are rolled back.',
        expired:'This checkpoint is no longer current. Check the latest Trinity card.',show:'Configure in chat',details:'Stage reports',working:'Working…',
        model:'Model and provider',settings:'Models and reasoning',retryLevel:'Switch provider or adjust reasoning',
        title:'Model team',close:'Close',refresh:'Refresh models',loading:'Loading…',task:'Task',
        providers:'Providers / relays',models:'Models',available:'Authorized',pending:'Needs access',unavailable:'Not listed',
        partial:'Some providers failed to load. Refresh to retry.',catalogError:'Cannot load the catalog. Refresh to retry.',
        grant:'Review access',saveGrant:'Confirm additions',grantInfo:'Allow these models for subagents in all sessions of this DSH profile, not just Trinity. No default will change and no task will run.',
        grantError:'Unable to verify changes. Refresh or use Plugins → Subagents to save your selection.',
        saving:'Saving…',granted:'Permissions saved. Check assignments before starting.',
        placeholder:'Describe the goal, scope and acceptance criteria. Chat history is not included.',
        lead:'Lead & acceptance',plan:'Analysis',exec:'Execution',review:'Independent review',backup:'Backup',
        统筹:'Brief',分析:'Plan',执行:'Build',复核:'Review',验收:'Accept',
        follow:'Use analyst · fresh session',off:'Off',choose:'Select',start:'Start team',cancel:'Stop task',stopping:'Stopping…',startup:'Starting…',
        roles:'Assignments',progress:'Progress',history:'Last result',reset:'Use defaults',round:'Round',
        warning:'May change files and incur charges. The backup takes over on the second and last revision. Stopping does not undo edits.',
        missing:'Choose a model for: ',help:'Select models marked Needs access, then choose Review access below.',ready:'Assignments ready',
        failed:'Sync failed. Refresh and check the connection and task status before retrying.',error:'Stopped',success:'Accepted',running:'Running',
        cancelled:'Cancelled',done:'Done',pass:'Passed',revise:'Revise',stop:'Blocked',live:'Closing this panel does not stop work.',
        invalid:'Invalid model authorization.',empty:'Not started',same:'Multiple roles use the same model.',reviewing:'Stage reports',
        confirm:'Confirm start',back:'Edit',sharing:'The task, relevant files and reports may be sent to the selected model providers.',
        last:'Recent task',edit:'New task',noUndo:'Check your workspace for partial changes.'
      }
    }
    const css = `
    .trn-open,.trn-ui{--ink:var(--dsw-alias-label-primary);--soft:var(--dsw-alias-label-secondary);--accent:var(--dsw-alias-brand-primary);--edge:var(--dsw-alias-border-l1);--tint:color-mix(in srgb,var(--accent) 9%,transparent);--surface:var(--dsw-alias-bg-layer-1);--ok:var(--dsw-alias-state-success-primary);--bad:var(--dsw-alias-state-error-primary);--warn:var(--dsw-alias-state-warn-primary);font:inherit;color:var(--ink);-webkit-app-region:no-drag;app-region:no-drag}
    .trn-open,.trn-ui button{display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;border:1px solid transparent;background:transparent;font:inherit;color:inherit;line-height:18px;font-size:13px;border-radius:8px;padding:0 10px;height:32px;white-space:nowrap}
    .trn-open{font-size:12px;padding:0 7px;height:28px;color:var(--soft)}.trn-open svg{color:var(--accent)}
    .trn-ui{position:fixed;inset:0;margin:auto;width:min(840px,94vw);max-height:90dvh;overflow:auto;padding:0;box-sizing:border-box;background:var(--dsw-alias-bg-overlay);border:1px solid var(--edge);border-radius:18px;white-space:normal;text-align:start;font-size:14px;line-height:1.55;user-select:text;overscroll-behavior:contain;box-shadow:0 18px 70px color-mix(in srgb,var(--ink) 15%,transparent)}
    .trn-ui::backdrop{background:color-mix(in srgb,var(--soft) 28%,transparent);backdrop-filter:blur(3px)}
    .trn-ui *{box-sizing:border-box;min-width:0}.trn-ui :focus-visible,.trn-open:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    .trn-ui button:hover:not(:disabled),.trn-open:hover{background:var(--tint);color:var(--accent)}.trn-ui button:disabled{opacity:.46;cursor:not-allowed}
    .trn-ui .trn-primary,.trn-ui .trn-stop{height:36px;padding:0 16px;font-weight:600;background:var(--tint);color:var(--accent);border-color:currentColor}
    .trn-ui .trn-stop{color:var(--bad)}.trn-ui .trn-primary:hover:not(:disabled){background:var(--accent);color:var(--dsw-alias-bg-base)}
    .trn-head,.trn-foot,.trn-line{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .trn-head,.trn-foot{padding:14px 22px;border-bottom:1px solid var(--edge);background:var(--dsw-alias-bg-overlay);position:sticky;top:0;z-index:1}
    .trn-foot{border-top:1px solid var(--edge);border-bottom:0;top:auto;bottom:0}.trn-foot small{flex:1 1 190px}
    .trn-ui h2,.trn-ui h3,.trn-ui p{margin:0}.trn-ui h2{font-size:17px;letter-spacing:-.3px}.trn-ui h3{font-size:14px;font-weight:600}
    .trn-ui small,.trn-note,.trn-ui .trn-quiet{font-size:12px;color:var(--soft);line-height:1.6}.trn-ui .trn-warn{color:var(--warn)}.trn-ui .trn-err{color:var(--bad)}.trn-ui .trn-good{color:var(--ok)}
    .trn-main{padding:18px 22px;display:grid;gap:18px}.trn-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.12fr);gap:24px}.trn-stack{display:flex;flex-direction:column;gap:11px}
    .trn-ui label{display:grid;grid-template-columns:96px minmax(0,1fr);gap:8px;font-size:13px;align-items:center}.trn-ui select,.trn-ui textarea{border:1px solid var(--dsw-alias-border-l2);border-radius:9px;width:100%;padding:7px 9px;color:var(--ink);font:inherit;background:var(--surface);text-overflow:ellipsis}
    .trn-ui textarea{resize:vertical;min-height:120px;max-height:32vh;line-height:1.6;padding:12px;user-select:text}.trn-ui textarea::placeholder{color:var(--soft)}
    .trn-path{display:flex;gap:5px;list-style:none;padding:0;margin:0}.trn-path li{flex:1;padding:7px 0;text-align:center;border-radius:7px;color:var(--soft);background:var(--dsw-alias-bg-layer-2);font-size:12px;overflow-wrap:anywhere}
    .trn-path .active{color:var(--accent);background:var(--tint);font-weight:600}.trn-path .done{color:var(--ok);background:color-mix(in srgb,var(--ok) 9%,transparent)}
    .trn-ui progress{width:100%;height:5px;accent-color:var(--accent)}.trn-ui details{border:1px solid var(--edge);border-radius:10px;padding:10px 14px;overflow-wrap:anywhere}
    .trn-ui summary{cursor:pointer;font-size:13px}.trn-ui summary small{display:block;margin-inline-start:15px}.trn-copy{white-space:pre-wrap;overflow-wrap:anywhere;max-height:32vh;overflow:auto}.trn-ui details .trn-copy{margin-top:9px}
    .trn-info{padding:12px 14px;border-radius:10px;background:var(--dsw-alias-bg-layer-2);overflow-wrap:anywhere}.trn-ui .trn-brand{color:var(--accent)}
    .trn-ui{width:min(990px,94vw);container-type:inline-size}.trn-ui.trn-inline{position:static;width:100%;max-height:none;box-shadow:none;margin:10px 0;border-radius:14px;background:var(--surface)}
    .trn-inline .trn-head,.trn-inline .trn-foot{position:static;background:transparent}.trn-inline .trn-main{padding:14px;gap:12px}
    .trn-ui .trn-role{display:grid;gap:8px;align-items:center;font-size:13px;grid-template-columns:88px minmax(0,1fr) minmax(90px,26%)}.trn-role select{height:36px;padding:5px 7px}
    .trn-ui .trn-recovery{display:grid;grid-template-columns:minmax(0,1fr) minmax(100px,30%);gap:10px}.trn-ui .trn-recovery label{display:flex;align-items:stretch;flex-direction:column}
    .trn-inline summary{overflow-wrap:anywhere}.trn-ui .trn-mode{font-size:12px;color:var(--soft);line-height:1.55}
    .trn-ui .trn-tabs{display:flex;gap:2px;padding:3px;border-radius:10px;background:var(--dsw-alias-bg-layer-2)}.trn-tabs button{flex:1}
    .trn-tabs [aria-pressed=true]{background:var(--surface);color:var(--accent);border-color:var(--edge);font-weight:600}
    .trn-ui details.trn-helpers{padding:8px 10px}.trn-helpers>summary{color:var(--accent);font-weight:550}.trn-helpers>.trn-stack{margin-top:8px;gap:7px}
    .trn-ui select[aria-invalid=true]{border-color:var(--warn)}.trn-info strong,.trn-info small{overflow-wrap:anywhere}
    .trn-activity{padding:6px 0;display:grid;gap:5px}.trn-activity>header{display:flex;justify-content:space-between;gap:6px;align-items:center;flex-wrap:wrap;font-size:13px;font-weight:550}
    .trn-activity ol{margin:0;padding:0;list-style:none}.trn-activity li{display:grid;grid-template-columns:16px minmax(0,1fr) auto auto;align-items:baseline;gap:6px;min-height:26px;font-size:13px;line-height:24px;color:var(--soft)}
    .trn-activity li[data-state=running]{color:var(--accent);font-weight:550}.trn-activity li[data-state=error]{color:var(--bad)}.trn-activity li[data-state=done] b{color:var(--ok)}
    .trn-activity b{text-align:center}.trn-activity time{font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap;min-width:46px;text-align:end}.trn-activity code{font-size:12px;overflow-wrap:anywhere;color:var(--ink);background:var(--dsw-alias-bg-layer-2);padding:1px 5px;border-radius:4px}
    .trn-activity li>span{overflow-wrap:anywhere}.trn-activity code{margin-inline-start:5px}.trn-activity .trn-now{padding:5px 9px;background:var(--tint);border-radius:8px}
    .trn-counts{display:flex;gap:5px 14px;flex-wrap:wrap;align-items:baseline;font-variant-numeric:tabular-nums}.trn-counts b{color:var(--ink)}
    .trn-ui .trn-actions{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.trn-actions>button{border-color:var(--edge);height:auto;min-height:32px;white-space:normal}
    .trn-actions>.trn-end{margin-inline-start:auto;border-color:transparent;color:var(--bad)}.trn-ui .trn-confirm{border-inline-start:3px solid var(--warn);gap:7px}
    .trn-ui .trn-current{display:grid;gap:4px;overflow-wrap:anywhere}.trn-current>.trn-copy{font-size:13px;max-height:4.65em}.trn-ui .trn-past{display:grid;gap:6px}
    .trn-past>details[open]>summary{margin-bottom:6px}.trn-ui .trn-helper-row{border-inline-start:3px solid var(--edge)}.trn-past .trn-copy{font-size:13px}
    .trn-ui .trn-replay{color:var(--accent);border-color:var(--edge);margin-top:8px}.trn-ui .trn-attempts{background:var(--dsw-alias-bg-layer-2)}
    .trn-ui .trn-activity details{border:0;padding:0}.trn-activity summary{color:var(--soft)}.trn-activity summary:hover{color:var(--ink)}.trn-activity details ol{max-height:26vh;overflow:auto}
    .trn-activity [data-state=running] b{animation:trn-pulse 1.5s ease-in-out infinite}@keyframes trn-pulse{50%{opacity:.4}}@media(prefers-reduced-motion:reduce){.trn-activity [data-state=running] b{animation:none}}
    @container(max-width:830px){.trn-cols{grid-template-columns:1fr;gap:14px}.trn-main,.trn-head,.trn-foot{padding:12px 14px}.trn-foot{position:static}}
    @container(max-width:480px){.trn-ui .trn-role{grid-template-columns:minmax(0,1fr) minmax(92px,35%)}.trn-role>span{grid-column:1/-1}.trn-ui .trn-recovery{grid-template-columns:1fr}}
    @media(max-width:680px){.trn-open span{display:none}.trn-ui:not(.trn-inline){max-height:94dvh}}`

    function icon() {
      return h('svg',{width:17,height:17,viewBox:'0 0 24 24',fill:'currentColor','aria-hidden':true},
        h('path',{d:'M12 4 4 18h16Z',fill:'none',stroke:'currentColor',strokeWidth:1.9}),
        ...[[12,4],[4,18],[20,18]].map(([cx,cy],key)=>h('circle',{key,cx,cy,r:3.1})))
    }
    const btn = (label,onClick,disabled=false,className='')=>h('button',{type:'button',onClick:event=>{
      if(event.detail>1)return
      onClick(event)
    },disabled,className},label)
    const line = (...children)=>h('div',{className:'trn-line'},...children)
    function effortName(t,id) {
      return !id?t('auto'):id==='off'?t('offLevel'):['low','medium','high','xhigh','max'].includes(id)?t(id):id
    }
    // One projection feeds validation, the confirmation sheet and the actual command.
    function dispatchPlan({pins,levels={},solo,helpers:choices={}},byKey,authorized){
      const assigned=solo?[solo]:roles
      const selected=r=>pins[r]||(r==='review'?pins.plan:'')
      const level=r=>{
        const choice=levels[r]
        return choice && choice.route===selected(r) && byKey.get(choice.route)?.reasoning?.efforts?.some(e=>e.id===choice.id)?choice.id:''
      }
      const lostEfforts=assigned.filter(r=>levels[r]?.id && byKey.has(selected(r)) && !level(r))
      const missing=assigned.filter(r=>(solo||r!=='backup'||pins.backup)&&!byKey.has(selected(r)))
      const needsAuth=[...new Set(assigned.map(selected).filter(v=>byKey.has(v)&&!authorized.has(v)))]
      const helpers={},blockedHelpers=[],lostHelpers=[]
      if(!solo)for(const role of assigned){
        const {route,effort}=choices[role]||{}
        if(!route||(role==='backup'&&!pins.backup))continue
        if(!byKey.has(route)||!authorized.has(route)){blockedHelpers.push(role);continue}
        helpers[role]={route}
        if(effort){
          if(byKey.get(route)?.reasoning?.efforts?.some(e=>e.id===effort))helpers[role].effort=effort
          else lostHelpers.push(role)
        }
      }
      function command(task){
        if(missing.length||needsAuth.length||blockedHelpers.length)return null
        const flags=assigned.flatMap(r=>{
          const route=solo?selected(r):pins[r]
          const helper=helpers[r]
          return [route&&`--${r}=${route}`,level(r)&&`--${r}-effort=${level(r)}`,
            helper&&`--${r}-helper=${helper.route}`,helper?.effort&&`--${r}-helper-effort=${helper.effort}`]
        }).filter(Boolean).join(' ')
        return `/trinity ${solo?'solo':'run'} ${flags} -- ${task.trim()}`
      }
      return {assigned,selected,level,lostEfforts,missing,needsAuth,helpers,blockedHelpers,lostHelpers,command}
    }
    function Effort({t,model,value,onChange,disabled,role}) {
      const levels=model?.reasoning?.efforts||[]
      const label=t('effort')+' · '+role
      const def=model?.reasoning?.defaultEffort
      return h('select',{'aria-label':label,title:label,value,disabled:disabled||!levels.length,onChange:e=>onChange(e.target.value)},
        h('option',{value:''},levels.length?t('auto')+(def?' · '+effortName(t,def):''):t('fixed')),
        ...levels.map(l=>h('option',{key:l.id,value:l.id},effortName(t,l.id))))
    }
    function duration(start,end){
      if(!Number.isFinite(start)||!Number.isFinite(end))return '—'
      const ms=Math.max(0,end-start)
      if(ms<1000)return Math.floor(ms)+' ms'
      const seconds=Math.floor(ms/1000)
      return seconds<60?seconds+' s':Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
    }
    function activityView(activity,now){
      const counts={reads:0,writes:0,tests:0,errors:0},active=[],history=[]
      const end=activity.endedAt??now
      let last=activity.lastEventAt??activity.startedAt
      for(const r of activity.rows||[]){
        const kind=['advanced_search','multi_search','web_search'].includes(r.kind)?'search':r.kind
        const action=Object.hasOwn(labels.zh,'act_'+kind)?kind:'tool'
        if(['read','read_image','grep','glob'].includes(action))counts.reads++
        if(['write','edit','apply_patch'].includes(action))counts.writes++
        if(action==='test')counts.tests++
        if(r.status==='error')counts.errors++
        // Targets on older receipts must obey the same restrictions as live events.
        const target=['read','read_image','edit','write','apply_patch','skill'].includes(action)&&
          /^[\p{L}\p{N}][\p{L}\p{N} ._()-]{0,63}$/u.test(r.target||'')&&
          !/(?:secret|token|password|credential|api[-_]?key|sk-|\.pem$|\.key$)/i.test(r.target)?r.target:''
        const row={id:r.id,status:r.status,step:r.step,action,target,elapsed:duration(r.startedAt,r.endedAt??end)}
        if(action==='retryWait'){
          if(Number.isInteger(r.retry))row.retry=r.retry+(Number.isInteger(r.maxRetries)?'/'+r.maxRetries:'')
          if(r.status==='running'&&Number.isFinite(r.delayMs))row.remaining=duration(end,r.startedAt+r.delayMs)
        }
        if(r.startedAt>last)last=r.startedAt
        if(r.endedAt>last)last=r.endedAt
        if(r.status==='running')active.push(row)
        else history.push(row)
      }
      const total=active.length+history.length+(activity.omitted||0)
      const stepTime=activity.stepStartedAt!=null?duration(activity.stepStartedAt,activity.stepEndedAt??end):''
      const waitHint=activity.endedAt!=null?null:active.some(r=>r.action==='approval')?'waitingApproval':
        active.some(r=>r.action==='retryWait')?'waitingRetry':end-last>90000?'quietStage':null
      return {counts,active,history,total,stepTime,waitHint,idle:duration(last,end),elapsed:duration(activity.startedAt,end)}
    }
    function Activity({activity,t,live=false}) {
      const [now,setNow]=useState(()=>Date.now())
      useEffect(()=>{
        if(!live)return
        const timer=setInterval(()=>setNow(Date.now()),1000)
        return ()=>clearInterval(timer)
      },[live])
      if(!activity)return null
      const {active,history,counts,total,idle,elapsed,stepTime,waitHint}=activityView(activity,now)
      const recent=history.slice(-4)
      const older=history.slice(0,history.length-recent.length)
      const renderRow=r=>{
        const state=t(r.status==='error'?'actionFailed':r.status==='done'?'returned':r.status)
        return h('li',{key:r.id,'data-state':r.status},
          h('b',{'aria-hidden':true},({running:'●',done:'✓',error:'!',interrupted:'–'})[r.status]),
          h('span',null,r.step>0&&h('small',null,r.step,' · '),t('act_'+r.action),r.target&&h('code',null,r.target),
            r.retry&&' '+r.retry,r.remaining&&h('small',null,' · ',t('remaining'),' ',r.remaining)),
          h('span',null,state),h('time',{'aria-live':'off'},r.elapsed))
      }
      return h('div',{className:'trn-activity'},
        h('header',null,h('span',null,t('activity'),' · ',total),
          h('small',null,activity.step>0?`${t('stepNo')} ${activity.step}${stepTime?' / '+stepTime:''} · `:'',t('elapsed'),' ',elapsed)),
        live&&h('div',{className:'trn-now',role:'status','aria-live':'polite'},active.length?h('ol',null,...active.map(renderRow)):
          !waitHint&&h('small',null,t(total?'waiting':'starting'),' · ',h('time',{'aria-live':'off'},idle)),
          waitHint&&h('small',{className:waitHint==='waitingRetry'?'':'trn-warn'},t(waitHint),' ',t('lastEvent'),' ',h('time',{'aria-live':'off'},idle))),
        h('div',{className:'trn-counts'},...Object.entries(counts).map(([k,n])=>h('small',{key:k},t(k),' ',
          h('b',{className:k==='errors'&&n?'trn-err':''},n))),activity.omitted>0&&h('small',null,t('recentOnly'))),
        older.length>0&&h('details',null,h('summary',null,t('earlier'),' (',older.length,')'),
          activity.omitted>0&&h('small',null,activity.omitted,' · ',t('omitted')),h('ol',null,...older.map(renderRow))),
        recent.length>0&&h('ol',null,...recent.map(renderRow)))
    }
    const stageFor={lead:'统筹',plan:'分析',exec:'执行',review:'复核',backup:'执行'}
    function recoveryToken(run){
      return run?.active?null:run?.ticket||run?.checkpoint||null
    }
    // Only the Host's sanitized public fields belong in a card. Never stringify a thrown error.
    function issueView(issue){
      if(!issue||typeof issue.title!=='string')return null
      const {code,status,title,hint}=issue
      const label=[typeof code==='string'&&/^[\w.-]{1,64}$/.test(code)&&code,
        /^[1-5]\d\d$/.test(status)&&'HTTP '+status].filter(Boolean).join(' · ')
      return {title,hint:typeof hint==='string'?hint:'',label}
    }
    function timelineView(run){
      const {current,steps=[],attempts=[],active,stopping,id,solo}=run||{}
      const token=recoveryToken(run),issue=issueView(run?.issue)
      const last=current||steps.at(-1)
      const path=(solo?[last?.stage||stageFor[solo]]:phases).map((stage,i)=>{
        const row=steps.slice().reverse().find(s=>!s.helper&&s.stage===stage&&(i<2||s.round===last?.round))
        return {stage,here:!!(active||token)&&current?.stage===stage,done:['done','pass'].includes(row?.verdict)}
      })
      const available=active&&id&&!stopping
      const stage=available&&current?.uid&&!steps.some(s=>s.uid===current.uid)
      return {path,steps,token,issue,blocked:steps.some(s=>s.verdict==='stop'),attempts:attempts.filter(s=>!s.uid||s.uid!==current?.uid),
        pause:stage?`/trinity pause ${id} ${current.uid}`:null,
        retry:stage?`/trinity retry ${id} ${current.uid}`:null,
        cancel:available?`/trinity cancel ${id}`:null,
        replay:s=>!active&&!stopping&&run?.canReplay===true&&id&&s.uid&&steps.some(step=>step.uid===s.uid)?`/trinity replay ${id} ${s.uid}`:null}
    }
    function stepTitle(s,t){
      const role=s.role==='backup'?t('backup'):t(s.stage)
      return [role,s.helper?t('helper'):t('primaryRole'),s.round?`${t('round')} ${s.round}`:'',
        s.attempt?`${t('attempt')} ${s.attempt}`:''].filter(Boolean).join(' · ')
    }
    function Timeline({run,t,ctx,sessionId,onChange,disabled,solo}) {
      const [confirm,setConfirm]=useState(null),[pending,setPending]=useState(false),[error,setError]=useState('')
      const lock=useRef(false)
      const view=timelineView(run||{solo}),{steps,attempts,token,issue}=view
      const current=run?.current,active=run?.active
      const busy=pending||disabled||!!run?.stopping
      const scope=run?.id+':'+current?.uid+':'+active+':'+!!run?.canReplay
      useEffect(()=>{setConfirm(null);setError('')},[scope])
      async function perform(cmd){
        if(!cmd||lock.current||busy)return
        lock.current=true;setPending(true);setError('');setConfirm(null)
        try{
          const r=await ctx.remote.commands.execute(sessionId,cmd,[])
          if(!r?.ok||!r.value?.result)throw Error()
          if(r.value.result.kind==='error')setError(r.value.result.text.split('\n')[0]||t('failed'))
        }catch{setError(t('failed'))}
        finally{lock.current=false;setPending(false);onChange()}
      }
      function ask(cmd,step,help,action){
        return ()=>{if(!busy&&!lock.current){setError('');setConfirm({scope,cmd,step,help,action})}}
      }
      const choice=confirm?.scope===scope&&!run?.stopping?confirm:null
      const confirmation=choice&&h('div',{className:'trn-info trn-stack trn-confirm',role:'alert'},
        choice.step&&h('strong',null,stepTitle(choice.step,t),' · ',choice.step.model),
        choice.action==='replayNow'&&view.blocked&&h('strong',{className:'trn-warn'},t('resolveStop')),
        h('p',null,t(choice.help)),
        choice.action!=='endNow'&&Object.keys(run.helpers||{}).length>0&&h('small',null,t('helperShare')),
        line(btn(t('neverMind'),()=>setConfirm(null),busy),btn(t(choice.action),()=>perform(choice.cmd),busy,choice.action==='endNow'?'trn-stop':'trn-primary')))
      const report=(s,i,previous=false)=>{
        const replay=!previous&&view.replay(s)
        const verdict=previous?'interrupted':s.helper&&s.verdict==='done'?'helperReady':s.verdict||'done'
        return h('details',{key:s.uid||run.id+'-'+i,className:s.helper?'trn-helper-row':'',open:!previous&&!active&&!token&&i===steps.length-1},
          h('summary',null,stepTitle(s,t),' · ',t(verdict),h('small',null,s.model,' · ',effortName(t,s.effort))),
          s.reason&&h('p',{className:'trn-warn'},s.reason),
          s.summary&&h('div',{className:'trn-copy'},s.summary),
          h(Activity,{t,activity:s.activity}),
          replay&&s.verdict!=='stop'&&(choice?.cmd===replay?confirmation:btn(t('replay'),ask(replay,s,'replayHelp','replayNow'),busy,'trn-replay')))
      }
      const blocked=steps.find(s=>s.verdict==='stop')
      const restart=blocked&&view.replay(blocked)
      const shown=current?.uid?steps.some(s=>s.uid===current.uid):steps.at(-1)?.activity?.startedAt===current?.activity?.startedAt
      return h(React.Fragment,null,
        h('ol',{className:'trn-path','aria-label':t('progress')},view.path.map(({stage,here,done},i)=>
          h('li',{key:stage,className:here?'active':done?'done':'','aria-current':here?'step':undefined},`${here?'●':done?'✓':i+1} ${t(stage)}`))),
        run&&h('div',{className:'trn-stack'},
          line(h('h3',null,t(run.solo?'solo':'team'),' · ',t(active?'progress':'history')),
            h('strong',{role:'status',className:run.outcome==='success'?'trn-good':active?'trn-brand':'trn-warn'},
              t(run.stopping?'stopping':pending?'working':run.solo&&run.outcome==='success'?'done':run.outcome))),
          h('div',{className:'trn-info trn-current'},
            h('div',{className:'trn-copy'},run.task),
            current&&!shown&&h(React.Fragment,null,h('strong',{className:'trn-brand'},stepTitle(current,t)),
              h('small',null,current.model,' · ',effortName(t,current.effort)),
              active&&current.helper&&h('small',null,t('helperLive'))),
            run.reason&&(!issue||!run.reason.startsWith(issue.title))&&h('p',{className:'trn-warn'},run.reason),
            issue&&h('div',{role:'status'},line(h('strong',{className:'trn-err'},issue.title),h('small',null,issue.label)),
              issue.hint&&h('p',null,issue.hint))),
          token&&h(Recovery,{key:token+':'+run.cursor,ctx,sessionId,t,ticket:token,initial:run,disabled:busy||!!choice,onDone:onChange}),
          restart&&(choice?.cmd===restart?confirmation:line(h('small',null,t('resolveStop')),
            btn(t('replayStop'),ask(restart,blocked,'replayHelp','replayNow'),busy,'trn-primary'))),
          active&&h('progress',{'aria-label':t('running')}),
          active&&!run.stopping&&(choice?confirmation:h(React.Fragment,null,
            h('div',{className:'trn-actions'},
              view.pause&&btn(t('stagePause'),()=>perform(view.pause),busy),
              view.retry&&btn(t('stageRetry'),ask(view.retry,current,'retryHelp','retryNow'),busy),
              view.cancel&&btn(t('endRun'),ask(view.cancel,null,'endHelp','endNow'),busy,'trn-end')),
            view.pause&&h('small',null,t('pauseHelp')))),
          error&&h('span',{className:'trn-err',role:'alert'},error),
          current?.activity&&!shown&&h(Activity,{key:current.uid||current.activity.startedAt,t,activity:current.activity,live:active}),
          attempts.length>0&&h('details',{className:'trn-attempts'},h('summary',null,t('attempts'),' · ',attempts.length),
            h('div',{className:'trn-past'},...attempts.map((s,i)=>report(s,i,true)))),
          steps.length>0&&h('div',{className:'trn-past'},h('h3',null,t('reviewing'),' · ',steps.length),...steps.map((s,i)=>report(s,i)))))
    }
    function recoveryNotice(mode,kind){
      return kind!=='success'?'expired':mode==='discard'?'discarded':'submitted'
    }
    function Recovery({ctx,sessionId,t,ticket,initial,disabled=false,onDone}) {
      const [mode,setMode]=useState(''), [error,setError]=useState(''), [done,setDone]=useState(false)
      const [options,setOptions]=useState([]),[route,setRoute]=useState(''),[effort,setEffort]=useState('')
      const [current,setCurrent]=useState(initial?.current),[pending,setPending]=useState(false)
      const busy=disabled||pending
      const lock=useRef(false)
      async function send(line){
        const result=await ctx.remote.commands.execute(sessionId,line,[])
        if(!result?.ok||!result.value?.result)throw new Error(t('failed'))
        return result.value.result
      }
      async function select(action){
        if(lock.current||busy)return
        lock.current=true;setPending(true);setError('')
        try {
          const response=await send('/trinity-sync')
          const snap=JSON.parse(response.text)
          if(recoveryToken(snap.run)!==ticket||!snap.run.current){setDone('expired');onDone?.();return}
          const failed=snap.run.current
          setCurrent(failed)
          if(action==='switch'){
            const result=await ctx.remote.models.catalog()
            if(!result.ok)throw new Error(t('failed'))
            const choices=result.value.groups.flatMap(g=>g.models.map(m=>({...m,route:g.id+'/'+m.id})))
              .filter(m=>snap.routes.includes(m.route)&&/^[^\s/]+\/\S+$/.test(m.route))
            setOptions(choices);setRoute('');setEffort('')
          }
          setMode(action)
        }catch{setError(t('failed'))}finally{lock.current=false;setPending(false)}
      }
      async function submit(){
        if(lock.current||busy||!mode||(mode==='switch'&&!route))return
        lock.current=true;setPending(true);setError('')
        try {
          const cmd=mode==='discard'?`/trinity discard ${ticket}`:
            `/trinity resume ${ticket}`+(mode==='switch'?` ${route}${effort?' '+effort:''}`:'')
          const r=await send(cmd)
          if(r.kind==='error') {
            const v=JSON.parse((await send('/trinity-sync')).text)
            if(recoveryToken(v.run)===ticket){setError(r.text.split('\n')[0]);setMode('');return}
          }
          setDone(recoveryNotice(mode,r.kind));onDone?.()
        }catch{setError(t('failed'))}finally{setPending(false);lock.current=false}
      }
      if(done)return h('small',{role:'status'},t(done))
      return h('div',{className:'trn-info trn-stack'},
        line(h('strong',{className:'trn-brand'},t('checkpoint')),pending&&h('small',{role:'status'},t('working'))),
        !mode&&h('small',null,t('retry'),' · ',t('resumeFrom'),initial?.checkpoint&&' '+t('checkpointLost')),
        error&&h('span',{className:'trn-err',role:'alert'},error),
        !mode?h('div',{className:'trn-actions'},btn(t('resumePoint'),()=>select('retry'),busy,'trn-primary'),btn(t('switchModel'),()=>select('switch'),busy),btn(t('discardPoint'),()=>select('discard'),busy,'trn-end')):
        h(React.Fragment,null,
          h('strong',null,stepTitle(current,t),' · ',current.model,' · ',effortName(t,current.effort)),
          mode==='switch'&&h('div',{className:'trn-recovery'},
            h('label',null,t('retryLevel'),h('select',{value:route,disabled:busy,onChange:e=>{setRoute(e.target.value);setEffort('')}},
              h('option',{value:''},t('choose')),...options.map(m=>h('option',{key:m.route,value:m.route},m.route)))),
            h('label',null,t('effort'),h(Effort,{t,role:t(current.stage),model:options.find(m=>m.route===route),value:effort,onChange:setEffort,disabled:busy}))),
          h('small',null,mode==='discard'?t('discardHint'):t('resumeFrom')+' '+t('resumeHint')),
          current.stage==='执行'&&!current.helper&&mode!=='discard'&&h('strong',{className:'trn-warn'},t('checkFiles')),
          line(btn(t('back'),()=>setMode(''),busy),btn(mode==='discard'?t('discardPoint'):t('resume'),submit,busy||(mode==='switch'&&!route),mode==='discard'?'trn-stop':'trn-primary'))))
    }
    function receiptView(node){
      const args=(node.args||'').trim(), text=node.outcome?.text||''
      const setup=/^ui(?:\s|$)/.test(args)||!args
      const background=node.outcome?.kind==='success' && text.startsWith('Trinity · 已提交后台任务 ')
      const startsJob=/^(run|solo|resume|replay)\s/.test(args)
      const ticket=text.startsWith('Trinity · 等待处理：')?text.split('\n\n')[0].match(/^\/trinity resume (\S+)$/m)?.[1]:null
      // A status receipt may be reopened years later. Never attach it to a different run.
      const target=args==='status'&&text.startsWith('进行中：')?text.match(/^\/trinity pause ([\da-f-]{36}) \S+$/m)?.[1]:null
      const display=text.replace(/^\/trinity (?:pause|retry|resume|discard|replay) .+$/gm,'').replace(/\n{3,}/g,'\n\n').trim()
      const split=display.indexOf(ticket?'\n\n':'\n')
      const title=split<0?display:display.slice(0,split)
      const report=split<0?'':display.slice(split).trim()
      return {args,setup,background,ticket,target,title,report,running:!node.outcome&&startsJob,open:node.outcome?.kind==='success'&&startsJob}
    }
    function ChatCard({node,ctx,sessionId,t}) {
      const receipt=receiptView(node)
      const {args,setup,background,running,target,title,report}=receipt
      const [run,setRun]=useState(null), [notice,setNotice]=useState('')
      const [revision,setRevision]=useState(0)
      const refresh=()=>setRevision(n=>n+1)
      useEffect(()=>{
        if(!background&&!target)return
        setNotice('')
        const control=new AbortController(),signal=control.signal
        async function watch(){
          let cursor='-'
          while(!signal.aborted){
            const cmd=target?`/trinity-sync ${cursor}`:`/trinity-sync ${cursor} ${node.commandId}`
            const r=await ctx.remote.commands.execute(sessionId,cmd,[],signal)
            if(signal.aborted)return
            if(!r.ok||!r.value?.result)throw new Error()
            const s=JSON.parse(r.value.result.text).run
            if(!s||(target?s.id!==target:s.commandId!==node.commandId)){setRun(null);setNotice(t('expired'));return}
            setRun(s)
            if(!s.active)return
            cursor=s.cursor
          }
        }
        watch().catch(()=>{if(!signal.aborted){setRun(null);setNotice(t('failed'))}})
        return ()=>control.abort()
      },[background,target,sessionId,node.commandId,revision])
      const ticket=!run&&receipt.ticket
      return h('section',{className:'trn-ui trn-inline'},h('style',null,css),
        h('div',{className:'trn-main'},
          line(line(icon(),h('strong',null,'Trinity · ',t('title'))),background&&!run&&!notice&&h('small',null,t('submitted'))),
          setup&&h(Console,{inline:true,ctx,sessionId,t,draft:args.replace(/^ui\s*/,'')}),
          (running||background||target)&&(run?h(Timeline,{run,t,ctx,sessionId,onChange:refresh}):!notice&&h('progress',{'aria-label':t('working')})),
          notice&&line(h('small',{role:'status'},notice),btn(t('refreshStatus'),refresh)),
          !setup&&!run&&node.outcome&&!background&&h('div',{className:'trn-copy '+(node.outcome.kind==='error'?'trn-warn':'')},title),
          ticket&&h(Recovery,{key:ticket,ticket,ctx,sessionId,t,onDone:refresh}),
          !background && !run && report && !/^ui(?:\s|$)/.test(args) && h('details',{open:receipt.open},h('summary',null,t('details')),
            h('div',{className:'trn-copy'},report))))
    }
    // Serialize writes across the header and chat cards, including while a card is closing.
    let preferenceQueue=Promise.resolve()
    function Console({sessionId,ctx,t,inline=false,draft=''}) {
      const [single,setSingle]=useState(null)
      const [helpers,setHelpers]=useState({})
      const solo=single?.role
      const roleName=r=>t(solo&&r==='lead'?'soloLead':r)
      const [levels,setLevels]=useState({})
      const [prefStatus,setPrefStatus]=useState('prefAuto')
      const editVersion=useRef(0)
      const [catalog,setCatalog]=useState(null), [catalogError,setCatalogError]=useState(false)
      const [catalogPending,setCatalogPending]=useState(true)
      const [approval,setApproval]=useState(null), [saving,setSaving]=useState(false), [saved,setSaved]=useState(false)
      const writeLock=useRef(false)
      const [open,setOpen]=useState(false), dialog=useRef(null)
      const [data,setData]=useState(null), [pins,setPins]=useState({}), [task,setTask]=useState(draft)
      const [error,setError]=useState(''), [loading,setLoading]=useState(false)
      const [connected,setConnected]=useState(false)
      const [syncFailed,setSyncFailed]=useState(false)
      const [confirm,setConfirm]=useState(false), [pending,setPending]=useState(false)
      const [revision,setRevision]=useState(0), locked=useRef(false)
      const reviewBox=useRef(null)
      useEffect(()=>{
        const section=reviewBox.current
        if(!confirm||!section)return
        section.focus({preventScroll:true})
        section.scrollIntoView({block:'center',inline:'nearest'})
      },[confirm])
      const refresh=()=>setRevision(n=>n+1)
      async function command(line,signal) {
        const response=await (signal ? ctx.remote.commands.execute(sessionId,line,[],signal) : ctx.remote.commands.execute(sessionId,line,[]))
        if(!response?.ok || !response.value?.result) throw new Error(t('failed'))
        return response.value.result
      }
      useEffect(()=>{
        if (!open || inline) return
        const modal=dialog.current
        if (!modal.open) modal.showModal()
        return ()=>{ if (modal.open) modal.close() }
      },[open])
      useEffect(()=>{
        if (!open) return
        const control=new AbortController(),signal=control.signal
        async function follow() {
          setLoading(true);setCatalogPending(true)
          const atOpen=editVersion.current
          await preferenceQueue
          if(signal.aborted)return
          let cursor=''
          // A slow model provider must never delay progress or the emergency stop.
          ctx.remote.models.catalog().catch(()=>null).then(response=>{
            if(signal.aborted)return
            setCatalog(response?.ok ? response.value : null)
            setCatalogError(!response?.ok);setCatalogPending(false)
          })
          do {
            const r=await command('/trinity-sync '+cursor,signal)
            if(signal.aborted) return
            if(r.kind!=='success') throw new Error(t('failed'))
            const snap=JSON.parse(r.text)
            if(!cursor) {
              if(editVersion.current===atOpen){
                const previous=snap.preferences
                const next=previous?.pins||{}
                setPins(next)
                setHelpers(previous?.helpers||{})
                setLevels(Object.fromEntries(Object.entries(previous?.efforts||{}).map(([role,id])=>
                  [role,{route:next[role]||(role==='review'?next.plan:''),id}])))
                setPrefStatus(snap.preferenceError?'prefError':previous?'prefLoaded':'prefAuto')
              }
            }
            setData(snap); setConnected(true); setSyncFailed(false); setLoading(false)
            if(!snap.run?.active)return
            setConfirm(false)
            cursor=snap.run.cursor
          } while(!signal.aborted)
        }
        follow().catch(()=>{if(!signal.aborted){setLoading(false);setConnected(false);setConfirm(false);setSyncFailed(true)}})
        return ()=>control.abort()
      },[open,revision,sessionId])
      const run=data?.run, busy=!!run?.active || pending
      const authorized=new Set(data?.routes||[])
      const byKey=new Map()
      const groups=(catalog?.groups||[]).map(group=>{
        const models=[]
        for(const m of group.models){
          const route=group.id+'/'+m.id
          if(!/^[^\s/]+$/.test(group.id)||!/^\S+$/.test(m.id)||byKey.has(route))continue
          const entry={provider:group.id,model:m.id,route,name:m.name||m.id,reasoning:m.reasoning}
          byKey.set(route,entry);models.push(entry)
        }
        return {id:group.id,label:group.name&&group.name!==group.id?`${group.name} (${group.id})`:group.id,models}
      })
      const values=Object.fromEntries(roles.map(role=>[role,pins[role]??data?.defaults?.[role]??'']))
      if(single?.route!==undefined)values[solo]=single.route
      const plan=dispatchPlan({pins:values,helpers,solo,levels:single?.choice?{[solo]:single.choice}:levels},byKey,authorized)
      const {assigned,selected,level,lostEfforts,missing,needsAuth}=plan
      const helperCount=Object.keys(plan.helpers).length
      function switchMode(role){
        setSingle(role?{role}:null);setError('');setSaved(false);setConfirm(false)
      }
      function saveSelection(nextPins,nextLevels,reset=false,nextHelpers=helpers){
        if(solo)return
        nextHelpers=reset?{}:{...nextHelpers}
        if(!nextPins.backup)delete nextHelpers.backup
        setHelpers(nextHelpers)
        const version=++editVersion.current
        setPins(nextPins);setLevels(nextLevels);setSaved(false);setError('');setPrefStatus('saving')
        const efforts={}
        for(const role of roles){
          const route=nextPins[role]||(role==='review'?nextPins.plan:'')
          if(route && nextLevels[role]?.route===route && nextLevels[role].id)efforts[role]=nextLevels[role].id
        }
        const line=reset?'/trinity-sync forget':'/trinity-sync remember '+JSON.stringify({pins:nextPins,efforts,helpers:nextHelpers})
        preferenceQueue=preferenceQueue.then(async()=>{
          const response=await command(line)
          if(response.kind!=='success'||!JSON.parse(response.text).saved)throw Error()
          if(version===editVersion.current)setPrefStatus(reset?'prefAuto':'prefSaved')
        }).catch(()=>{if(version===editVersion.current)setPrefStatus('prefError')})
      }
      function changeHelper(role,route,effort){
        const next={...helpers}
        if(route)next[role]=effort?{route,effort}:{route}
        else delete next[role]
        saveSelection(values,levels,false,next)
      }
      function changeRoute(role,route){
        const next={...levels}
        function rebind(r,target){
          const id=level(r)
          if(!target||!id)delete next[r]
          else if(byKey.get(target)?.reasoning?.efforts?.some(e=>e.id===id))next[r]={route:target,id}
          else next[r]={route:null,id} // warn locally; never send or persist a stale effort
        }
        if(role==='review'&&!route)rebind(role,values.plan)
        else rebind(role,route)
        if(solo){setSingle({role,route,choice:next[role]||{}});return}
        if(role==='plan'&&!values.review)rebind('review',route)
        saveSelection({...values,[role]:route},next)
      }
      const valid=connected && !!data && !run?.ticket && !loading && !catalogPending && !data.invalid && !missing.length && !needsAuth.length && !plan.blockedHelpers.length && !approval && !saving && task.trim().length>0 && !busy
      const frozen=confirm||loading||catalogPending||!connected||!!approval||saving
      async function grant(){
        if(!connected||busy||loading||catalogPending||writeLock.current||!needsAuth.length)return
        const reject=()=>{setApproval(null);setError(t('grantError'));setSaved(false)}
        try {
          const scope=ctx.configForms.get('subagent-model-selection-settings')
          const snapshot=scope.getSnapshot()
          if(snapshot.status!=='ready'||!snapshot.writable||snapshot.value?.enabled!==true||!Number.isSafeInteger(snapshot.revision))return reject()
          if(!approval){setError('');setApproval({revision:snapshot.revision,keys:needsAuth});return}
          if(snapshot.revision!==approval.revision||JSON.stringify(approval.keys)!==JSON.stringify(needsAuth))return reject()
          writeLock.current=true;setSaving(true)
          const routes=snapshot.value.allowedModels.map(({provider,model})=>({provider,model}))
          for(const k of approval.keys){
            const {provider,model}=byKey.get(k)
            if(!routes.some(r=>r.provider===provider&&r.model===model))routes.push({provider,model})
          }
          await scope.mutate([{op:'set',path:['allowedModels'],value:routes}],approval.revision)
          const check=scope.getSnapshot()
          if(check.status!=='ready'||!check.value?.enabled||!routes.every(r=>check.value.allowedModels.some(x=>x.provider===r.provider&&x.model===r.model)))return reject()
          setApproval(null);setSaved(true);setError('');setLoading(true);refresh()
        }catch{reject()}finally{writeLock.current=false;setSaving(false)}
      }
      const repeat=!solo&&new Set(roles.slice(0,3).map(r=>values[r])).size<3
      async function start() {
        if(!valid || locked.current) return
        if(!confirm){setConfirm(true);return}
        locked.current=true;setPending(true);setError('');setConfirm(false)
        try {
          await preferenceQueue
          const result=command(plan.command(task))
          refresh()
          const r=await result
          if(r.kind==='error') setError(r.text.split('\n')[0])
        } catch {setError(t('failed'))}
        finally {locked.current=false;setPending(false);refresh()}
      }
      const close=()=>{setConfirm(false);setApproval(null);setOpen(false)}
      const helperPicker=!solo&&h('details',{className:'trn-helpers',open:plan.blockedHelpers.length?true:undefined},
        h('summary',null,t('helpers'),' · ',helperCount||t('off')),
        h('div',{className:'trn-stack'},h('small',null,t('helperHint')),
          ...roles.map(role=>{
            const inactive=role==='backup'&&!values.backup
            const value=inactive?'':helpers[role]?.route||'', blocked=plan.blockedHelpers.includes(role)
            const name=t(role)+' · '+t('helper')
            return h('div',{key:role,className:'trn-role'},h('span',null,t(role)),
              h('select',{value,title:value||name,'aria-label':name,'aria-invalid':blocked,disabled:inactive||frozen||catalogError,
                onChange:e=>changeHelper(role,e.target.value)},h('option',{value:''},t('off')),
                blocked&&h('option',{value,disabled:true},t('unavailable')+' · '+value),
                ...groups.map(group=>{
                  const available=group.models.filter(m=>authorized.has(m.route))
                  return available.length?h('optgroup',{key:group.id,label:group.label},...available.map(m=>
                    h('option',{key:m.route,value:m.route},m.route))):null
                })),
              h(Effort,{t,role:name,model:byKey.get(value),value:plan.helpers[role]?.effort||'',
                disabled:inactive||frozen||blocked||!value,onChange:id=>changeHelper(role,value,id)}))
          })))
      const assignments=h('section',{className:'trn-stack'},
        h('div',{className:'trn-tabs',role:'group','aria-label':t('roles')},...['team','solo'].map(mode=>
          h('button',{type:'button',key:mode,disabled:frozen,'aria-pressed':mode===(solo?'solo':'team'),onClick:()=>{if((mode==='solo')!==!!solo)switchMode(mode==='solo'?'exec':null)}},t(mode)))),
        solo?h('label',null,t('soloRole'),h('select',{value:solo,disabled:frozen,onChange:e=>switchMode(e.target.value)},
          ...roles.map(r=>h('option',{key:r,value:r},roleName(r))))):
          line(h('h3',null,t('settings')),btn(t('reset'),()=>saveSelection({},{},true),frozen,'trn-quiet')),
        !loading&&h('small',{role:'status',className:!solo&&prefStatus==='prefError'?'trn-err':''},t(solo?'soloHint':prefStatus)),
        !loading&&lostEfforts.length>0&&h('small',{className:'trn-warn'},t('prefLost')+lostEfforts.map(roleName).join(' · ')),
        h('small',null,`${t('providers')} ${groups.length} · ${t('models')} ${byKey.size} · ${t('available')} ${[...byKey.keys()].filter(k=>authorized.has(k)).length}`),
        !loading && !catalogError && h('small',null,t('help')),
        catalogError && h('small',{className:'trn-err'},t('catalogError')),
        !!catalog?.failures?.length && h('small',{className:'trn-warn'},t('partial'),' ',catalog.failures.map(f=>f.name||f.id).join(' · ')),
        ...assigned.map(role=>{
          const value=values[role], absent=value && !byKey.has(value)
          const hint=role==='review'?t('follow')+(solo&&values.plan?' · '+values.plan:''):solo?t('choose'):role==='backup'?t('off'):`${t('choose')} · ${{lead:'Gemini',plan:'GPT',exec:'DeepSeek'}[role]}`
          return h('div',{key:role,className:'trn-role'},h('span',null,roleName(role)),h('select',{value,title:value||hint,'aria-label':roleName(role),
            disabled:frozen||catalogError,'aria-invalid':missing.includes(role),onChange:e=>changeRoute(role,e.target.value)},
            h('option',{value:''},hint),absent?h('option',{value,disabled:true},`${t('unavailable')} · ${value}`):null,
            ...groups.map(g=>h('optgroup',{key:g.id,label:g.label},
              ...g.models.map(m=>h('option',{key:m.route,value:m.route,title:m.route},
                `${authorized.has(m.route)?'✓':t('pending')} · ${m.name} · ${g.id}${m.name===m.model?'':' / '+m.model}`))))),
            h(Effort,{t,role:roleName(role),model:byKey.get(selected(role)),value:level(role),disabled:frozen,
              onChange:id=>{
                const choice={route:selected(role),id}
                if(solo)setSingle({...single,choice})
                else saveSelection(values,{...levels,[role]:choice})
              }}))
        }),helperPicker,
        !loading&&plan.lostHelpers.length>0&&h('small',{className:'trn-warn'},t('prefLost')+plan.lostHelpers.map(roleName).join(' · ')+' · '+t('helper')),
        !loading&&plan.blockedHelpers.length>0&&h('small',{className:'trn-warn',role:'alert'},t('helperGone')+plan.blockedHelpers.map(roleName).join(' · ')))
      const form=h('div',{className:'trn-cols'},assignments,h('section',{className:'trn-stack'},
        line(h('h3',null,t('task')),h('small',null,task.length+' / 12000')),
        h('textarea',{value:task,readOnly:confirm,'aria-label':t('task'),placeholder:t('placeholder'),maxLength:12000,rows:5,onChange:e=>setTask(e.target.value)}),
        h('div',{className:'trn-info','aria-live':'polite'},loading||catalogPending?t('loading'):missing.length||data?.invalid?
          h('div',{className:'trn-warn'},data?.invalid?t('invalid'):t('missing')+missing.map(roleName).join(' · ')):
          needsAuth.length||plan.blockedHelpers.length?h('span',{className:'trn-warn'},t('pending')):h('span',{className:repeat?'trn-warn':'trn-good'},repeat?t('same'):t('ready')))))
      return h(React.Fragment,null,h('style',null,css),
        h('button',{type:'button',className:inline?'trn-primary':'trn-open',title:'Trinity · '+t('title'),'aria-label':inline?t('show'):'Trinity · '+t('title'),
          'aria-haspopup':inline?undefined:'dialog','aria-expanded':open,
          onClick:()=>{if(open)return close();setOpen(true);setLoading(true);setError('');setSaved(false)}},icon(),h('span',null,inline?t('show'):'Trinity')),
        open && h(inline?'section':'dialog',{ref:dialog,className:inline?'trn-ui trn-inline':'trn-ui','aria-label':'Trinity · '+t('title'),onCancel:e=>{e.preventDefault();close()},onKeyDown:e=>e.stopPropagation()},
          h('div',{className:'trn-head'},line(icon(),h('h2',null,'Trinity · '+t('title'))),
            line(btn(t('refresh'),()=>{setConfirm(false);setApproval(null);setError('');setSaved(false);refresh()},loading||saving,'trn-quiet'),btn(t('close'),close))),
          h('div',{className:'trn-main'},
            h(Timeline,{run,t,ctx,sessionId,solo,onChange:refresh,disabled:!connected||loading||confirm||!!approval||pending}),
            (syncFailed || error) && h('div',{role:'alert',className:'trn-err trn-copy'},syncFailed?t('failed'):error),
            !busy && !run?.ticket && form,
            !busy && saved && h('div',{role:'status',className:'trn-good'},t('granted')),
            !busy && !catalogPending && !run?.ticket && needsAuth.length>0 && h('div',{className:'trn-info trn-stack'},
              h('strong',null,t('pending'),' · ',needsAuth.length),
              ...needsAuth.map(k=>h('div',{key:k,className:'trn-copy'},k)),
              approval && h('div',{role:'alert',className:'trn-warn'},t('grantInfo')),
              line(approval && btn(t('back'),()=>setApproval(null),saving),
                btn(saving?t('saving'):approval?t('saveGrant'):t('grant'),grant,saving||loading||!connected||data?.invalid,'trn-primary'))),
            confirm && h('div',{key:'confirm-task',ref:reviewBox,tabIndex:-1,role:'alert',className:'trn-info trn-stack trn-confirm'},h('strong',null,t(solo?'solo':'team'),' · ',t(solo&&!['exec','backup'].includes(solo)?'reader':'writer')),
              run?.checkpoint&&h('strong',{className:'trn-warn'},t('checkpointLost')),
              h('p',null,t('sharing')),
              helperCount>0&&h('p',{className:'trn-warn'},t('helperShare')),
              ...assigned.map(r=>h('div',{key:r},h('small',null,roleName(r),' · '),selected(r)?selected(r)+' · '+effortName(t,level(r)):t('off'),
                plan.helpers[r]&&h('small',null,' + ',t('helper'),' · ',plan.helpers[r].route,' · ',effortName(t,plan.helpers[r].effort)))),
              line(btn(t('back'),()=>setConfirm(false)),btn(t('confirm'),start,!valid,'trn-primary')))),
          !run?.ticket && h('div',{className:'trn-foot'},h('small',null,busy?t('live'):t(solo?'soloWarning':'warning')),
            busy?!run?.active&&h('small',{role:'status'},t('startup')):
              !confirm&&btn(t(solo?'soloStart':'start'),start,!valid,'trn-primary'))))
    }
    return {
      dispatchPlan,activityView,timelineView,receiptView,recoveryNotice,
      inject:['slots','locale','remote','remote.commands','remote.models','configForms'],
      apply(ctx) {
        ctx.effect(()=>ctx.locale.register(ns,labels))
        const seat='conversation.session.header.utilities'
        ctx.slots.inject(seat,()=>ctx.slots.register({name:seat,id:'local-trinity',order:-6,locale:ns},
          props=>h(Console,{key:props.sessionId,sessionId:props.sessionId,ctx,t:ctx.locale.bind(ns)})))
        const sync='conversation.chat.commandview'
        ctx.slots.inject(sync,()=>ctx.slots.register({name:sync,key:'trinity-sync'},()=>null))
        ctx.slots.inject(sync,()=>ctx.slots.register({name:sync,key:'trinity',locale:ns},
          props=>h(ChatCard,{key:props.sessionId+':'+props.node.commandId,node:props.node,sessionId:props.sessionId,ctx,t:ctx.locale.bind(ns)})))
      }
    }
  }
})
