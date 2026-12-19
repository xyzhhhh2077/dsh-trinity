// Only constants from this catalog and validated numeric statuses may leave this module.
const issues={
  RATE_LIMIT:['模型服务限流','请稍后重试，或选择仍有可用请求额度的线路。'],
  INVALID_REQUEST:['模型请求参数无效','请检查模型支持的参数、推理等级和工具调用格式。'],
  AUTH:['模型服务认证失败','请在提供商设置中确认登录状态和凭据是否有效。'],
  FORBIDDEN:['模型服务拒绝访问，权限不足','请确认该账号获准访问此接口和模型。'],
  UNKNOWN_MODEL:['未找到模型或服务接口','请检查模型名称和服务地址，刷新目录后重新选择。'],
  SERVER:['上游服务异常','请稍后重试；若持续失败，请检查服务状态或改用其他线路。'],
  CLIENT_ERROR:['模型服务未接受请求','请检查服务地址、请求参数和模型可用性。'],
  CONTEXT_WINDOW_EXCEEDED:['超出模型上下文窗口','请缩短输入和参考资料，或改用上下文窗口更大的模型。'],
  TIMEOUT:['模型请求超时','请检查网络与服务状态，确认已有操作后再重试。'],
  QUOTA:['模型服务额度不足','请检查提供商的余额和配额，恢复后再继续。'],
  TRANSPORT:['模型服务网络连接失败','请检查网络、代理和服务地址，然后重试。'],
  APPROVAL_REJECTED:['工具未获授权','请确认该操作符合任务授权和工作区权限，再决定是否继续。'],
  APPROVAL_UNAVAILABLE:['工具授权请求无人可处理','请确认会话可以接收授权提示，再重试此步骤。'],
  TOOL_PERMISSION_DENIED:['工具或文件访问权限不足','请核对工作区、工具权限和任务授权范围。'],
  INVALID_TOOL_ARGUMENTS:['模型生成的工具参数无效','请确认线路支持所需工具；反复失败时可更换模型。'],
  INVALID_RESPONSE:['模型响应格式异常','请确认服务接口与模型协议兼容，必要时更换线路。'],
  MAX_TOKENS:['模型输出达到长度上限','请精简输出要求，或改用支持更长输出的模型。'],
  INVALID_OUTPUT:['缺少有效的结构化输出','请确认模型支持工具调用及结构化输出，再重试此步骤。'],
  ACTIVATION_LIMIT_REACHED:['子智能体并发名额已满','请等待其他子任务结束后再继续。'],
  UNSUPPORTED_REASONING_EFFORT:['模型不支持所选推理等级','请使用模型默认值，或改选受支持的推理等级。'],
  STREAM_CLOSED:['模型响应流中断','请确认服务和网络已恢复，核对已有结果后再继续。'],
  EMPTY_RESPONSE:['模型返回空响应','请检查模型服务是否正常，再重试此步骤。']
}
const aliases={
  ACCOUNT_QUOTA:'QUOTA',INSUFFICIENT_QUOTA:'QUOTA',QUOTA_EXCEEDED:'QUOTA',
  INVALID_CREDENTIAL:'AUTH',MISSING_CREDENTIAL:'AUTH',ACCOUNT_SIGN_IN_REQUIRED:'AUTH',ACCOUNT_TOKEN_INVALID:'AUTH',
  CONTEXT_LENGTH_EXCEEDED:'CONTEXT_WINDOW_EXCEEDED',MALFORMED_RESPONSE:'INVALID_RESPONSE',
  ETIMEDOUT:'TIMEOUT',UND_ERR_CONNECT_TIMEOUT:'TIMEOUT',
  ECONNRESET:'TRANSPORT',ECONNREFUSED:'TRANSPORT',ENOTFOUND:'TRANSPORT',EAI_AGAIN:'TRANSPORT',
  ENETUNREACH:'TRANSPORT',EHOSTUNREACH:'TRANSPORT',NETWORK_ERROR:'TRANSPORT',
  TOOL_DENIED:'TOOL_PERMISSION_DENIED',EACCES:'TOOL_PERMISSION_DENIED',EPERM:'TOOL_PERMISSION_DENIED',
  PERMISSION_DENIED:'TOOL_PERMISSION_DENIED',STRUCTURED_OUTPUT_INVALID:'INVALID_OUTPUT',
  INVALID_STRUCTURED_OUTPUT:'INVALID_OUTPUT',OUTPUT_TOO_LONG:'MAX_TOKENS'
}
const httpIssues={400:'INVALID_REQUEST',401:'AUTH',403:'FORBIDDEN',404:'UNKNOWN_MODEL',408:'TIMEOUT',429:'RATE_LIMIT'}

function known(code){
  if(typeof code!=='string'||code.length>64)return null
  code=code.toUpperCase().replaceAll('-','_')
  if(Object.hasOwn(aliases,code))return aliases[code]
  return Object.hasOwn(issues,code)?code:null
}

function fromMessage(text){
  for(const [token] of text.matchAll(/\b[A-Za-z][A-Za-z_-]{1,63}\b/g)){
    // Plain words such as “server” and “auth” alone are not diagnostics.
    if(!/[_-]/.test(token)&&token!==token.toUpperCase())continue
    const code=known(token)
    if(code)return code
  }
  if(/\b(?:request timed out|connection timeout|request timeout)\b|请求超时/i.test(text))return 'TIMEOUT'
  if(/\b(?:fetch failed|network error|socket hang up)\b|网络连接失败/i.test(text))return 'TRANSPORT'
  if(/\b(?:missing|invalid|without) (?:a )?(?:valid )?structured output\b|结构化输出无效/i.test(text))return 'INVALID_OUTPUT'
  return null
}

// Foreign errors may carry getters, stack traces and non-serializable causes.
function field(value,key){
  if(!value||typeof value!=='object')return
  try {return Object.getOwnPropertyDescriptor(value,key)?.value} catch {return undefined}
}

export function diagnose(value){
  const rawCode=field(value,'code'),rawStatus=field(value,'status')
  const message=typeof value==='string'?value:field(value,'message')
  const text=typeof message==='string'?message.slice(0,4096):''
  const http=typeof rawCode==='string'&&/^HTTP_([45]\d\d)$/.exec(rawCode)
  const status=Number.isInteger(rawStatus)&&rawStatus>=400&&rawStatus<=599?rawStatus:
    Number(http?.[1]??/\bHTTP(?:\s+status)?[_ :=]+([45]\d\d)\b(?!\.\d)/i.exec(text)?.[1])
  const code=known(rawCode)??fromMessage(text)??
    httpIssues[status]??(status>=500?'SERVER':status>=400?'CLIENT_ERROR':null)
  if(!code)return null
  const [title,hint]=issues[code]
  return {code,...(status?{status}:{}),title,hint}
}
