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
