import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
const target=process.argv[2]||'http://127.0.0.1:4192/dotform/'
const screenshots=process.env.DOTFORM_SCREENSHOTS||process.argv[3]||path.join(tmpdir(),'dotform-screenshots')
const profile=await mkdtemp(path.join(tmpdir(),'dotform-chrome-'))
const browser=spawn(process.env.DOTFORM_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',[
  '--headless','--disable-gpu','--no-first-run','--disable-background-networking',
  '--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'
],{windowsHide:true,stdio:'ignore'})
const server=process.argv[2]?null:spawn(process.execPath,['serve.mjs'],{env:{...process.env,DOTFORM_PORT:'4192'},stdio:['ignore','pipe','inherit'],windowsHide:true})
let ws
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function until(fn){
  const deadline=Date.now()+12000
  for(;;){
    const value=await fn()
    if(value) return value
    if(Date.now()>deadline) throw Error('Timed out waiting for browser state')
    await sleep(80)
  }
}
try{
  if(server) await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('exit',()=>reject(Error('Dev server failed')))})
  const port=await until(()=>readFile(path.join(profile,'DevToolsActivePort'),'utf8').then(t=>t.split('\n')[0]).catch(()=>null))
  console.log('Chrome debugging endpoint ready')
  const pages=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json())
  ws=new WebSocket(pages.find(page=>page.type==='page').webSocketDebuggerUrl)
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})})
  let id=0
  const pending=new Map(), errors=[]
  ws.addEventListener('message',event=>{
    const data=JSON.parse(event.data)
    if(data.method==='Runtime.exceptionThrown') errors.push(data.params.exceptionDetails.exception?.description||data.params.exceptionDetails.text)
    if(data.method==='Runtime.consoleAPICalled'&&data.params.type==='error') errors.push('Console error')
    if(data.method==='Network.responseReceived'&&data.params.response.status>=400) errors.push(data.params.response.url)
    if(data.method==='Network.loadingFailed'&&!data.params.canceled) errors.push(data.params.errorText)
    const reply=pending.get(data.id)
    if(reply){pending.delete(data.id);if(data.error) reply.reject(Error(JSON.stringify(data.error)));else reply.resolve(data.result)}
  })
  function call(method,params={}){
    return new Promise((resolve,reject)=>{
      pending.set(++id,{resolve,reject})
      ws.send(JSON.stringify({id,method,params}))
    })
  }
  async function evalInBrowser(expression){
    const response=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true})
    if(response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text)
    return response.result.value
  }
  await call('Page.enable');await call('Runtime.enable')
  await call('Network.enable')
  const downloadDir=path.join(profile,'downloads')
  await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDir})
  await mkdir(screenshots,{recursive:true})
  for(const [width,height] of [[1440,900],[768,1024],[320,568],[360,800],[375,812],[430,932],[844,390],[390,844]]){
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600})
    await call('Page.navigate',{url:target})
    await until(()=>evalInBrowser(`document.querySelector('#status')?.textContent==='Pattern ready'&&document.querySelectorAll('.example').length===5`).catch(()=>false))
    await evalInBrowser('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
    assert.ok(await evalInBrowser(`document.querySelector('.credit')?.innerText==='created by Anastasia'`))
    for(const selector of ['.credit','.studio-link']){
      const point=await evalInBrowser(`(()=>{
        const box=document.querySelector('${selector}').getBoundingClientRect()
        return {x:box.left+box.width/2,y:box.top+box.height/2}
      })()`)
      for(const type of ['mousePressed','mouseReleased']){
        await call('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1})
      }
      const page=selector==='.credit'?'#creator':'#studio'
      await until(()=>evalInBrowser(`!document.querySelector('${page}').hidden`))
    }
    await evalInBrowser(`document.querySelector('.creator-link').click()`)
    await until(()=>evalInBrowser(`!document.querySelector('#creator').hidden && document.querySelector('#studio').hidden`))
    assert.ok(await evalInBrowser(`document.querySelector('.bio').innerText.includes('Central University') && document.documentElement.scrollWidth<=innerWidth+1`))
    await evalInBrowser(`document.querySelector('#creator a').click()`)
    await until(()=>evalInBrowser(`!document.querySelector('#studio').hidden`))
    assert.ok(await evalInBrowser('document.documentElement.scrollWidth <= innerWidth + 1'), 'Page overflow at '+width)
    await evalInBrowser(`document.querySelectorAll('details').forEach(el=>el.open=true)`)
    assert.ok(await evalInBrowser('document.documentElement.scrollWidth <= innerWidth + 1'), 'Settings overflow at '+width)
    await evalInBrowser(`document.querySelectorAll('details').forEach(el=>el.open=false)`)
    await evalInBrowser(`document.querySelector('[data-export]').click()`)
    assert.ok(await evalInBrowser('document.querySelector("dialog").scrollWidth <= document.querySelector("dialog").clientWidth+1'), 'Export overflow at '+width)
    await evalInBrowser(`document.querySelector('#close-export').click()`)
    if(width===1440&&process.env.DOTFORM_PREVIEW==='1'){
      const jpeg=await evalInBrowser(`(()=>{
        const card=document.createElement('canvas')
        card.width=1200
        card.height=630
        const ctx=card.getContext('2d')
        ctx.fillStyle='#f5f5f0'
        ctx.fillRect(0,0,1200,630)
        ctx.fillStyle='#20221e'
        ctx.font='bold 66px Arial'
        ctx.fillText('DOTFORM®',38,102)
        ctx.font='18px monospace'
        ctx.fillText('EXPERIMENTAL IMAGE SYSTEMS',42,142)
        ctx.font='italic 68px Georgia'
        ctx.fillText('Reconstruct',38,335)
        ctx.fillText('the visible.',38,405)
        ctx.font='20px Arial'
        ctx.fillText('created by Anastasia',42,575)
        ctx.drawImage(document.querySelector('#art'),440,45,720,540)
        return card.toDataURL('image/jpeg',.94)
      })()`)
      await writeFile('assets/preview.jpg',Buffer.from(jpeg.split(',')[1],'base64'))
    }
    const {data}=await call('Page.captureScreenshot',{format:'png',fromSurface:true})
    await writeFile(path.join(screenshots,`dotform-${width}x${height}.png`),Buffer.from(data,'base64'))
    console.log(`Rendered ${width}×${height}`)
  }
  const click=selector=>evalInBrowser(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const ready=async()=>{await until(()=>evalInBrowser(`document.querySelector('#status').textContent==='Pattern ready'`));await evalInBrowser('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')}
  await click('.sample-item:nth-child(1) .example');await ready()
  const bloom=await evalInBrowser('document.querySelector("#art").toDataURL()')
  await click('.sample-item:nth-child(2) .example');await ready()
  const matrix=await evalInBrowser('document.querySelector("#art").toDataURL()')
  assert.notEqual(bloom,matrix)
  await click('#theme')
  await sleep(120)
  assert.ok(await evalInBrowser('document.querySelector("#art").toDataURL()')===matrix,'Theme must preserve composition pixels')
  await click('[data-view=Pattern]')
  await sleep(120)
  assert.equal(await evalInBrowser('document.querySelector("#art").getContext("2d").getImageData(0,0,1,1).data[3]'),0)
  await click('[data-export]')
  await evalInBrowser(`(()=>{
    const resolution=document.querySelector('#resolution')
    resolution.value='Custom'
    resolution.dispatchEvent(new Event('input',{bubbles:true}))
    const width=document.querySelector('#export-width')
    width.value=800
    width.dispatchEvent(new Event('input',{bubbles:true}))
  })()`)
  assert.equal(await evalInBrowser('document.querySelector("#export-height").valueAsNumber'),600)
  await evalInBrowser(`(()=>{
    const resolution=document.querySelector('#resolution')
    resolution.value='Original'
    resolution.dispatchEvent(new Event('input',{bubbles:true}))
  })()`)
  await evalInBrowser(`(()=>{const type=document.querySelector('#export-type');type.value='SVG';type.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  await click('#download')
  const svg=await until(()=>readFile(path.join(downloadDir,'dotform-pattern.svg'),'utf8').catch(()=>null))
  assert.ok(svg.includes('<path')&&svg.includes('<use')&&!svg.includes('<image'))
  await click('[data-export]')
  await evalInBrowser(`(()=>{const type=document.querySelector('#export-type');type.value='PNG';type.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  await click('#download')
  const png=await until(()=>readFile(path.join(downloadDir,'dotform-pattern.png')).catch(()=>null))
  assert.equal(png.subarray(1,4).toString(),'PNG')
  assert.equal(png.readUInt32BE(16),1024)
  assert.equal(png.readUInt32BE(20),768)
  for(const [format,ext] of [['JPEG','jpg'],['WebP','webp']]){
    await click('[data-export]')
    await evalInBrowser(`(()=>{const layer=document.querySelector('#export-layer'), type=document.querySelector('#export-type');layer.value='Composition';type.value='${format}';type.dispatchEvent(new Event('input',{bubbles:true}))})()`)
    await click('#download')
    const file=await until(()=>readFile(path.join(downloadDir,`dotform-composition.${ext}`)).catch(()=>null))
    if(ext==='jpg') assert.equal(file.readUInt16BE(),0xffd8)
    else assert.equal(file.subarray(8,12).toString(),'WEBP')
  }
  await evalInBrowser(`(async()=>{for(const [name,asset] of [['bg','wind-grass.jpg'],['source','spider-lily.png']]){
    const input=document.querySelector('[data-slot='+name+'] input'), data=new DataTransfer()
    const blob=await fetch('assets/'+asset).then(r=>r.blob())
    data.items.add(new File([blob],'uploaded-'+asset,{type:blob.type}))
    input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}))
    await new Promise(resolve=>setTimeout(resolve,250))
  }})()`)
  await ready()
  assert.ok(await evalInBrowser(`[...document.querySelectorAll('.file-meta')].every(el=>el.textContent.includes('uploaded-'))`))
  await click('[data-remove=bg]')
  await click('[data-view=Composition]')
  await sleep(120)
  assert.equal(await evalInBrowser('document.querySelector("#art").getContext("2d").getImageData(0,0,1,1).data[3]'),0)
  await click('[data-remove=source]')
  await until(()=>evalInBrowser(`document.querySelector('#stats').textContent.startsWith('0 ELEMENTS')`))
  await call('Page.navigate',{url:target+'#creator'})
  await until(()=>evalInBrowser(`location.hash==='#creator'&&!document.querySelector('#creator').hidden`))
  await call('Page.reload')
  await sleep(1000)
  console.log(await evalInBrowser(`[location.href,document.title,document.querySelector('#status')?.textContent]`),errors)
  await until(()=>evalInBrowser(`document.querySelector('#creator')?.hidden===false&&document.querySelector('#status')?.textContent==='Pattern ready'`).catch(()=>false))
  assert.deepEqual(errors,[])
  const missing=await fetch(new URL('missing/test',target))
  assert.equal(missing.status,404)
  assert.ok((await missing.text()).includes('BACK TO STUDIO'))
  console.log('Verified example selection, theme invariance, transparent pattern, SVG, PNG, JPEG and WebP downloads, two uploads, and layer removal.')
}finally{
  ws?.close()
  browser.kill()
  server?.kill()
}
