import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
const root=new URL('../dist/',import.meta.url)
const allowed=new Set(['index.html','404.html','styles.css','sitemap.xml',
  'src/app.mjs','src/controls.mjs','src/worker.mjs','src/render.mjs','src/filters.mjs',
  'src/presets.mjs','src/processing.mjs','assets/favicon.svg','assets/preview.jpg',
  'assets/film-eye.jpg','assets/steppe.jpg','assets/spider-lily.png','assets/wind-grass.jpg'])
for(const file of await readdir(root,{recursive:true})){
  const relative=file.replaceAll('\\','/')
  if(relative==='assets'||relative==='src') continue
  assert.ok(allowed.delete(relative),'Unexpected build entry '+relative)
  const bytes=await readFile(new URL(relative,root))
  assert.ok(bytes.length,'Empty file '+relative)
  assert.doesNotMatch(bytes.toString('latin1'),/github_pat_|gh[pousr]_[a-zA-Z0-9]{25}|BEGIN [A-Z ]*PRIVATE KEY|sk-[a-zA-Z0-9]{24}/)
}
assert.equal(allowed.size,0,'Missing files '+[...allowed].join(', '))
const html=await readFile(new URL('index.html',root),'utf8')
const canonical=html.match(/rel="canonical" href="([^"]+)"/)?.[1]
assert.ok(canonical)
if(process.env.SITE_URL){
  assert.equal(canonical,process.env.SITE_URL.replace(/\/?$/,'/'))
  assert.ok(canonical.startsWith('https://'))
}
assert.ok(html.includes(canonical+'assets/preview.jpg'))
console.log('Verified Pages assets and metadata.')
