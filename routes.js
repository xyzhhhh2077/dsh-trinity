export const key = r => `${r.provider}/${r.model}`
const roles = {
  lead: ['统筹与验收', 'Gemini'], plan: ['分析', 'GPT'],
  exec: ['执行', 'DeepSeek'], review: ['复核', null], backup: ['备用执行', null]
}
export const usage = [
  '/trinity ui 任务描述  在对话中配置模型和推理等级，不直接运行',
  '推理等级按角色指定，例如 /trinity run --plan-effort=high -- 任务描述。只接受该模型支持的档位。',
  '/trinity check  查看授权与分工，不调用模型',
  '/trinity run 任务描述  启动协作（可能计费、修改文件）',
  '/trinity solo --exec=提供方/模型 --exec-effort=high -- 任务描述  单派一个岗位，不带助手（可能计费、修改文件）',
  '/trinity status  查看当前阶段    /trinity cancel  请求停止',
  '/trinity pause runId stepUid  暂停阶段    /trinity retry runId stepUid  重试阶段',
  '/trinity replay runId stepUid  从指定阶段重跑。重试和重跑可能再次计费，已有文件改动不会回滚。',
  '岗位选项：--lead=提供方/模型 --plan=提供方/模型 --exec=提供方/模型 --review=提供方/模型 --backup=提供方/模型。solo 只选一项；run 和 solo 的参数与任务用空格加 -- 加空格分隔。',
  'check 和 run 可为每个岗位指定一名助手，例如 --exec-helper=提供方/模型 --exec-helper-effort=low。助手档位可省略；--backup-helper 需同时指定 --backup。',
  'check 不保存选择。最多返工 2 次；只有显式指定 --backup 才在第二次返工切换到 Claude 等备用模型。'
].join('\n')

export function parse(input) {
  const [, action, tail] = /^(\S+)([\s\S]*)$/.exec(input.trim() || 'check')
  let task = tail.trim()
  const pins = {}
  const efforts = {}
  const helpers = {}
  if (!['run', 'check', 'solo'].includes(action)) throw new Error(usage)
  while (task.startsWith('--')) {
    const [, item, rest] = /^(\S+)([\s\S]*)$/.exec(task)
    task = rest.trim()
    if (item === '--') break
    const match = /^--([a-z]+)(-helper)?(-effort)?=(\S+)$/.exec(item)
    if (!match || !Object.hasOwn(roles, match[1])) throw new Error(`无效的模型参数。\n${usage}`)
    const [, role, helper, effort, value] = match
    if (helper && action === 'solo') throw new Error(`单派不能指定助手。\n${usage}`)
    const valid = effort ? /^[\w.-]+$/ : /^[^\s/]+\/\S+$/
    const target = helper ? (helpers[role] ??= {}) : effort ? efforts : pins
    const field = helper ? (effort ? 'effort' : 'route') : role
    if (!valid.test(value) || Object.hasOwn(target, field)) throw new Error(`无效或重复的模型参数。\n${usage}`)
    target[field] = value
    if (action !== 'check' && !task.startsWith('--')) throw new Error(usage)
  }
  if (action === 'check' ? task : !task) throw new Error(usage)
  if (action === 'solo') {
    const selected = Object.keys(pins)
    if (selected.length !== 1 || Object.keys(efforts).some(role => role !== selected[0])) {
      throw new Error(`单派须指定一个岗位，只能为该岗位设置推理等级。\n${usage}`)
    }
    return { action, solo: selected[0], pins, efforts, task }
  }
  for (const [role, helper] of Object.entries(helpers)) {
    if (!helper.route) throw new Error(`请用 --${role}-helper=提供方/模型 指定助手。`)
  }
  if (helpers.backup && !pins.backup) throw new Error('请先用 --backup=提供方/模型 启用备用执行，再指定备用助手。')
  return { action, task, pins, efforts, ...(Object.keys(helpers).length ? { helpers } : {}) }
}

export async function verifyEfforts(ctx,team,efforts) {
  if(!Object.keys(efforts).length)return
  const {groups}=await ctx.modelController.catalog()
  for(const [role,id] of Object.entries(efforts)) {
    const r=team[role]
    const model=r && groups.find(g=>g.id===r.provider)?.models.find(m=>m.id===r.model)
    if(!model?.reasoning?.efforts?.some(e=>e.id===id)) throw new Error('unsupported effort')
  }
}

function authorizedRoute(routes, target) {
  const matches = routes.filter(r => key(r) === target)
  if (matches.length !== 1) return null
  const { provider, model } = matches[0]
  return { provider, model }
}

export function resolveSolo(routes, pins) {
  const selected = Object.keys(pins)
  const role = selected[0]
  if (selected.length !== 1 || !Object.hasOwn(roles, role)) {
    return { team: {}, ready: false, text: '单派须指定一个岗位。' }
  }
  const route = authorizedRoute(routes, pins[role])
  const title = roles[role][0]
  if (!route) return { team: {}, ready: false, text: `${title}：指定模型未授权或不唯一。` }
  return { team: { [role]: route }, ready: true, text: `${title}：${key(route)}` }
}

export function resolveHelpers(routes, helpers = {}) {
  const team = {}
  for (const [role, helper] of Object.entries(helpers)) {
    if (!Object.hasOwn(roles, role)) throw new Error('无效的助手岗位。')
    const route = authorizedRoute(routes, helper?.route)
    if (!route) throw new Error(`${roles[role][0]}助手：指定模型未授权或不唯一。`)
    team[role] = route
  }
  return team
}

export function resolve(routes, pins) {
  const team = {}, rows = [], missing = []
  for (const [role, [title, family]] of Object.entries(roles)) {
    if (!pins[role] && !family) {
      if (role === 'review') team.review = team.plan
      rows.push(`${title}：${role === 'review' ? '同分析模型，独立会话' : '关闭'}`)
      continue
    }
    const matches = routes.filter(r => pins[role] ? key(r) === pins[role] :
      new RegExp(`(^|/)${family}([-_.:]|$)`, 'i').test(r.model))
    if (matches.length === 1) {
      team[role] = { provider: matches[0].provider, model: matches[0].model }
      rows.push(`${title}：${key(team[role])}`)
    } else {
      const reason = matches.length ? '有多个候选' : pins[role] ? '指定模型未授权' : `缺少 ${family}`
      missing.push(`${title}：${reason}，请检查授权或用 --${role}=提供方/模型 指定`)
      for (const candidate of matches) missing.push(`  --${role}=${key(candidate)}`)
    }
  }
  const example = Object.entries(team).filter(([role]) => role !== 'review' || pins.review)
    .map(([role, route]) => `--${role}=${key(route)}`).join(' ')
  const text = [missing.length ? '尚未就绪 · 未启动' : '授权匹配 · 未测试网络和余额', ...missing, ...rows,
    ...(!missing.length ? [`本次分工示例：/trinity run ${example} -- 在此填入完整任务`] : []),
    'DSH 子智能体授权列表：', routes.map(key).join('\n') || '无',
    ...(missing.length ? ['请先在 DSH 配置模型，再在「插件 → 子智能体」中允许选用对应模型。'] : []), usage].join('\n')
  return { team, text, ready: !missing.length }
}
