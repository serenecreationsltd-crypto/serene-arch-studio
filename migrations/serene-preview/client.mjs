// Same-origin adapter for a future private gateway. Never store bearer tokens.
export function stagingClient(getFirebaseToken){
  async function call(path,body,ref){
    const token=await getFirebaseToken()
    if(!token)throw Error('Sign in required')
    const headers={Authorization:'Bearer '+token}
    if(body)headers['Content-Type']='application/json'
    if(ref)headers['Idempotency-Key']=ref
    const response=await fetch('/api/preview/'+path,{
      method:body?'POST':'GET',headers,body:JSON.stringify(body),
      credentials:'omit',cache:'no-store',redirect:'error'
    })
    const data=await response.json()
    if(!response.ok)throw Error(data.error||'Unavailable')
    return data
  }
  return {
    register:profile=>call('register',profile),
    professionals:()=>call('professionals'),
    requestProfessional:(brief,preferred,key)=>call('briefs',{brief,preferred},key),
    importTenders:items=>call('tenders',{items}),
    tenders:()=>call('tenders'),
    calculate:lines=>call('boq',{lines}),
    checkout:(sku,key)=>call('checkout',{sku},key),
    render:(request,key)=>call('renders',request,key),
    jobs:()=>call('jobs')
  }
}
