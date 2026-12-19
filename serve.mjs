import http from 'node:http'
import {createReadStream} from 'node:fs'
import {stat} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('./dist/',import.meta.url))
const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg'}
mime['.svg']='image/svg+xml'
mime['.xml']='application/xml'
const port=Number(process.env.DOTFORM_PORT||4192)
const prefix='/dotform/'
http.createServer(async (request,response)=>{
  try{
    const url=new URL(request.url,'http://localhost')
    if(!url.pathname.startsWith(prefix)) throw Error('Not found')
    const name=decodeURIComponent(url.pathname.slice(prefix.length))||'index.html'
    const file=path.resolve(root,name)
    const relative=path.relative(root,file)
    const contentType=mime[path.extname(file)]
    if(path.isAbsolute(relative)||relative.startsWith('..')||!contentType||!(await stat(file)).isFile()) throw Error('Not found')
    response.writeHead(200,{'Content-Type':contentType,'Cache-Control':'no-cache'})
    createReadStream(file).pipe(response)
  }catch{
    response.writeHead(404,{'Content-Type':'text/html; charset=utf-8'})
    createReadStream(path.join(root,'404.html')).on('error',()=>response.end('Run node build.mjs first')).pipe(response)
  }
}).listen(port,'127.0.0.1',()=>console.log(`DOTFORM · http://127.0.0.1:${port}${prefix}`))
