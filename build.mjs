import {mkdir,cp,readFile,writeFile} from 'node:fs/promises'
const base=new URL(process.env.SITE_URL||'http://127.0.0.1:4192/dotform/')
if(!base.pathname.endsWith('/')) base.pathname+='/'
if(base.protocol!=='https:'&&base.hostname!=='127.0.0.1') throw Error('Expected an HTTPS Pages address')
const output=new URL('./dist/',import.meta.url)
await mkdir(new URL('./dist/',import.meta.url),{recursive:true})
for(const name of ['styles.css','src','assets']){
  await cp(new URL(`./${name}`,import.meta.url),new URL(`./dist/${name}`,import.meta.url),{recursive:true})
}
const page=await readFile(new URL('./index.html',import.meta.url),'utf8')
const tags=`<link rel="canonical" href="${base}">
<meta property="og:url" content="${base}">
<meta property="og:image" content="${base}assets/preview.jpg">`
await writeFile(new URL('index.html',output),page.replace('<!-- page-address -->',tags))
const missing=await readFile(new URL('./404.html',import.meta.url),'utf8')
await writeFile(new URL('404.html',output),missing.replace('href="./"',`href="${base.pathname}"`))
await writeFile(new URL('sitemap.xml',output),`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}</loc></url></urlset>`)
console.log('Static site built in dist/')
