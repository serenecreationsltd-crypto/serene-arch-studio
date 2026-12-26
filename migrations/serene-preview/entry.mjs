// Private staging only. Keep the original endpoint contract, including /health.
// A single isolate avoids an extra deployment and preserves the D1 binding.
import gateway from './gateway.mjs'
import backend from './stage.mjs'
export default {
  fetch(request,env){
    const path=new URL(request.url).pathname
    if(!path.startsWith('/api/preview/'))return backend.fetch(request,env)
    return gateway.fetch(request,{SERENE_PREVIEW:{fetch:inner=>backend.fetch(inner,env)}})
  }
}
