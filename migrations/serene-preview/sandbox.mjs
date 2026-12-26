// Server only. Supply a persisted order, never a callback body or a client price.
export async function checkPesapalSandbox(order,accessToken,transport=fetch){
  if(!accessToken||!order.reference||!Number.isSafeInteger(order.amount)||order.amount<=0||
     !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(order.trackingId))throw Error('Unlinked intent')
  const url=new URL('https://cybqa.pesapal.com/pesapalv3/api/Transactions/GetTransactionStatus')
  url.searchParams.set('orderTrackingId',order.trackingId)
  const res=await transport(url,{headers:{Authorization:'Bearer '+accessToken,Accept:'application/json'},
    redirect:'error',signal:AbortSignal.timeout(6000)})
  if(!res.ok)throw Error('Verification unavailable')
  const p=await res.json()
  if(p.merchant_reference!==order.reference||p.amount!==order.amount||p.currency!=='UGX')
    return {state:'mismatch'}
  if(p.status_code===3)return {state:'reversed'}
  if(p.status_code===2)return {state:'failed'}
  if(p.status_code!==1||p.error||typeof p.confirmation_code!=='string'||!p.confirmation_code.trim())
    return {state:'unverified'}
  return {state:'sandbox_confirmed',confirmation:p.confirmation_code}
}
// Never send an arbitrary URL from a form to a rendering provider.
export async function renderPayload(job,findAsset){
  if(job.kind!=='render_request'||job.state!=='pending_review')throw Error('Invalid job')
  const input=JSON.parse(job.payload)
  const asset=await findAsset(input.sourceKey)
  if(!asset||job.uid!==asset.owner||asset.approved!==true||!asset.previewURL||
    new URL(asset.previewURL).protocol!=='https:')throw Error('Asset unavailable')
  return {uid:job.uid,sourceURL:asset.previewURL,style:input.style,environment:input.environment,material:input.material}
}

export async function pesapalDemoToken(key,secret,transport=fetch){
  if(!key||!secret)throw Error('Sandbox credentials missing')
  const response=await transport('https://cybqa.pesapal.com/pesapalv3/api/Auth/RequestToken',{
    method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},
    redirect:'error',signal:AbortSignal.timeout(15000),
    body:JSON.stringify({consumer_key:key,consumer_secret:secret})
  })
  if(!response.ok)throw Error('Sandbox authentication failed')
  const result=await response.json()
  if(!result.token||result.error)throw Error('No sandbox token')
  return result.token
}

// Read provider metadata only. Never initiates a billable prediction.
export async function checkModel(token,transport=fetch){
  if(!token)throw Error('Missing provider credential')
  const res=await transport('https://api.replicate.com/v1/models/lucataco/sdxl-controlnet',{
    headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(15000)
  })
  if(!res.ok)throw Error('Model unavailable: '+res.status)
  const model=await res.json()
  if(!model.latest_version?.id)throw Error('Missing model version')
  return model.latest_version.id
}
