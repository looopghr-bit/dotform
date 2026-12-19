import {defaults,presets,applyPreset} from './presets.mjs'
import {essential,groups,field} from './controls.mjs'
import {buildPattern,clamp} from './processing.mjs'
import {canvas,draw,maskPreview,importShape,vector,sourceTransform} from './render.mjs'

const $=selector=>document.querySelector(selector)
const all=selector=>[...document.querySelectorAll(selector)]
const art=$('#art'),frame=$('#frame'),viewport=$('#viewport')
const scene={bg:null,source:null,points:new Float32Array(),layer:canvas(1,1),w:1024,h:768,originalW:1024,originalH:768}
const themes=['paper','signal','blueprint']
const views=['Composition','Source','Pattern','Mask']
let s={...defaults}, active=2, mode='Composition', zoom=1, panX=0, panY=0, panning=false, eyedropper=false, custom
let generation=0, done=0, sent=0, worker, workerSource, timer, animation, maskDirty=true, working=false, message='Loading demo…'
let processingError='', waiters=[]
const paintOnly=new Set(['shape','shapeRotation','aspect','stroke','roundness','opacity','blend','x','y','scale','rotation','flipX','flipY','hidden','ratio','canvasWidth','canvasHeight','fit','bgBrightness','bgContrast','bgSaturation','bgBlur','bgGrain','bw'])
const maskKeys=new Set(['mask','maskThreshold','softness','key','tolerance','invertMask'])
const recents=['#f7b9dd','#e96a99','#ffffff','#dfff45','#d4c2ff']
const requests={bg:0,source:0}

$('#essential').innerHTML=essential.map(field).join('')
$('#groups').innerHTML=groups.map(([name,fields],i)=>`<details><summary>${String(i+1).padStart(2,'0')} / ${name}</summary><div class="detail-body">${fields.map(field).join('')}${
  i===0?'<label class="upload-module">SVG module <input id="module" type="file" accept=".svg,image/svg+xml"></label><p class="mask-note">Use a flat SVG containing filled paths and a viewBox.</p>':
  i===2?'<button class="minor-button" id="color-picker">Sample primary color</button>':
  i===3?'<button class="minor-button" id="key-picker">Sample key color</button><button class="minor-button" id="show-mask">View mask</button><p class="mask-note">Color and luminance masks remove pixels by tone or color. Use Alpha for a source with transparency.</p>':''
}</div></details>`).join('')
$('.tabs').innerHTML=views.map(view=>`<button type="button" data-view="${view}">${view}</button>`).join('')
$('#samples').innerHTML=presets.map((p,i)=>`<button class="sample" data-preset="${i}"><canvas width="320" height="188" aria-hidden="true"></canvas><strong>0${i+1} / ${p.name}</strong><small>${p.description}</small></button>`).join('')
$('#file-slots').innerHTML=[['bg','01','Background image'],['source','02','Source image']].map(([key,i,title])=>`<section class="file-slot" data-slot="${key}"><h3 class="file-label">[${i}] ${title}</h3><img class="thumb" alt="" hidden><div class="file-message" hidden>Drop an image here</div><div class="file-meta"></div><div class="file-actions"><button data-pick="${key}">Replace ↗</button><button data-remove="${key}">Remove</button></div><input type="file" accept="image/*" aria-label="${title}" hidden></section>`).join('')

function writeStatus(next){
  if(next!==undefined) message=next
  $('#status').textContent=message
  $('#stats').textContent=`${(scene.points.length/7).toLocaleString('en')} ELEMENTS / GRID ${s.spacing} PX / SEED ${s.seed}`
}
function sync(skip){
  const tonalMask=['Remove Light','Remove Dark','Color Key'].includes(s.mask)
  $('[data-field=invertMask]').hidden=!tonalMask
  for(const input of all('[data-key]')){
    if(input.type==='range'){const min=Number(input.min),max=Number(input.max);input.style.setProperty('--progress',100*(s[input.dataset.key]-min)/(max-min)+'%')}
    if(input===skip) continue
    const value=s[input.dataset.key]
    if(input.type==='checkbox') input.checked=value
    else input.value=value
  }
  for(const option of all('[data-key=shape] option')) if(option.value==='Custom SVG') option.disabled=!custom
  for(const button of all('[data-preset]')) button.setAttribute('aria-pressed',Number(button.dataset.preset)===active)
  for(const button of all('[data-view]')) button.setAttribute('aria-pressed',button.dataset.view===mode)
  const colors=$('#recent-colors')
  if(colors) colors.innerHTML=[...new Set(recents)].slice(-10).map(color=>`<option value="${color}"></option>`).join('')
  $('#plate').innerHTML=`FIG. 01 <b>/</b> ${active<0?s.algorithm:presets[active].name}`
}
function set(key,value,input){
  if(s[key]===value) return
  s[key]=value
  active=-1
  if(maskKeys.has(key)) maskDirty=true
  sync(input)
  if(paintOnly.has(key)) schedulePaint()
  else requestPattern()
}
function handleControl(event){
  const input=event.target, key=input.dataset.key
  if(!key) return
  if(input.type==='checkbox') set(key,input.checked,input)
  else if(input.type==='number'||input.type==='range'){
    if(!Number.isFinite(input.valueAsNumber)) return
    const value=clamp(input.valueAsNumber,Number(input.min),Number(input.max))
    if(event.type==='change') input.value=value
    set(key,value,input)
  }else if(input.type==='text'||input.type==='color'){
    if(!/^#[\da-f]{6}$/i.test(input.value)){
      if(event.type==='change') input.value=s[key]
      return
    }
    if(event.type==='change'&&key==='color') recents.push(input.value)
    set(key,input.value,input)
    if(event.type==='change') sync()
  }else set(key,key==='bayer'?Number(input.value):input.value,input)
}
document.addEventListener('input',handleControl)
document.addEventListener('change',handleControl)

function dimensions(){
  const reference=scene.bg||scene.source
  const rw=reference?.width||1024,rh=reference?.height||768
  let w=rw,h=rh
  if(s.ratio==='Custom'){w=s.canvasWidth;h=s.canvasHeight}
  else if(s.ratio!=='Original'){
    const [a,b]=s.ratio.split(':').map(Number)
    if(w/h>a/b) w=Math.round(h*a/b)
    else h=Math.round(w*b/a)
  }
  const q=Math.min(1,1200/Math.max(w,h))
  Object.assign(scene,{w:Math.max(1,Math.round(w*q)),h:Math.max(1,Math.round(h*q)),originalW:Math.max(w,1),originalH:Math.max(h,1)})
}
function positionView(){
  const rect=frame.getBoundingClientRect()
  const scale=Math.min(rect.width/scene.w,rect.height/scene.h)
  viewport.style.width=`${scene.w*scale}px`
  viewport.style.height=`${scene.h*scale}px`
  viewport.style.transform=`translate(${panX}px,${panY}px) scale(${zoom})`
  $('#fit').textContent=`${Math.round(zoom*100)}%`
}
function paint(){
  animation=0
  dimensions()
  const ratio=Math.min(devicePixelRatio||1,1.5)
  const rect=frame.getBoundingClientRect(), scale=Math.min(rect.width/scene.w,rect.height/scene.h)*ratio
  const width=Math.max(1,Math.round(scene.w*scale)), height=Math.max(1,Math.round(scene.h*scale))
  if(art.width!==width||art.height!==height){art.width=width;art.height=height}
  if(mode==='Mask'&&scene.source&&maskDirty){scene.maskImage=maskPreview(scene.source,s);maskDirty=false}
  frame.classList.toggle('transparent',mode==='Pattern'||mode==='Source'||(!scene.bg&&mode==='Composition'))
  draw(art,scene,s,custom,mode)
  positionView()
  $('#dimensions').textContent=`${scene.originalW} × ${scene.originalH} PX`
  writeStatus()
  if($('#export-dialog').open) updateExport()
}
function schedulePaint(){if(!animation) animation=requestAnimationFrame(paint)}
new ResizeObserver(schedulePaint).observe(frame)

function finishPattern(id,error,points){
  working=false
  if(id===generation){
    done=id
    processingError=error||''
    if(!error) scene.points=points
    writeStatus(error||(!scene.source?'Add a source image':scene.points.length?'Pattern ready':'No elements · adjust mask or threshold'))
    schedulePaint()
    for(const resolve of waiters.splice(0)) resolve()
  }else sendPattern()
}
function sendPattern(){
  if(working||sent===generation) return
  const id=generation
  sent=id
  if(!scene.source){finishPattern(id,null,new Float32Array());return}
  working=true
  if(!worker&&typeof Worker!=='undefined'){
    try{
      worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'})
      worker.onmessage=({data})=>finishPattern(data.id,data.error,data.points)
      worker.onerror=()=>{
        worker?.terminate();worker=null
        const failed=sent
        workerSource=null
        if(failed!==generation){working=false;sendPattern();return}
        try{finishPattern(failed,null,Float32Array.from(buildPattern(scene.source.pixels,s).flat()))}
        catch(error){finishPattern(failed,error.message)}
      }
    }catch{worker=null}
  }
  if(worker){
    const pixels=workerSource!==scene.source?scene.source.pixels:undefined
    workerSource=scene.source
    worker.postMessage({id,image:pixels,settings:{...s}})
  }else{
    try{finishPattern(id,null,Float32Array.from(buildPattern(scene.source.pixels,s).flat()))}
    catch(error){finishPattern(id,error.message)}
  }
}
function requestPattern(){
  generation++
  clearTimeout(timer)
  if(!scene.source){scene.points=new Float32Array();schedulePaint()}
  writeStatus(scene.source?'Processing pattern…':'Add a source image')
  timer=setTimeout(sendPattern,35)
}
function available(){
  return done===generation?Promise.resolve():new Promise(resolve=>waiters.push(resolve))
}
async function decode(url,name,source){
  const image=new Image()
  image.src=url
  await image.decode()
  const {naturalWidth:width,naturalHeight:height}=image
  if(!width||!height) throw Error('This image has no readable pixels.')
  const item={image,width,height,name,preview:''}
  const miniature=canvas(192,128), context=miniature.getContext('2d')
  const scale=Math.max(192/width,128/height)
  context.drawImage(image,(192-width*scale)/2,(128-height*scale)/2,width*scale,height*scale)
  item.preview=miniature.toDataURL()
  if(source){
    const down=Math.min(1,1024/Math.max(width,height))
    const sample=canvas(Math.max(1,Math.round(width*down)),Math.max(1,Math.round(height*down)))
    const ctx=sample.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(image,0,0,sample.width,sample.height)
    item.pixels=ctx.getImageData(0,0,sample.width,sample.height)
  }
  return item
}
function slots(){
  for(const section of all('[data-slot]')){
    const key=section.dataset.slot,item=scene[key],img=section.querySelector('img')
    img.hidden=!item
    if(item) img.src=item.preview
    section.querySelector('.file-message').hidden=!!item
    const info=section.querySelector('.file-meta')
    info.hidden=!item
    info.replaceChildren()
    if(item){
      const size=document.createElement('small')
      size.textContent=`${item.width} × ${item.height}`
      info.title=item.name
      info.append(item.name,size)
    }
    section.querySelector('[data-pick]').textContent=item?'Replace ↗':'Upload ↗'
    section.querySelector('[data-remove]').hidden=!item
  }
}
async function upload(key,file){
  if(!file) return
  const id=++requests[key]
  if(file.size>75*1024*1024){writeStatus('Choose an image smaller than 75 MB.');return}
  writeStatus(`Loading ${key==='bg'?'background':'source'}…`)
  const url=URL.createObjectURL(file)
  try{
    const item=await decode(url,file.name,key==='source')
    if(id!==requests[key]) return
    scene[key]=item
    if(key==='source'){
      s={...s,mask:'Alpha',x:0,y:0,scale:1,rotation:0,flipX:false,flipY:false,hidden:false}
      scene.points=new Float32Array();maskDirty=true;active=-1;sync()
      requestPattern()
    }else writeStatus('Background loaded')
    slots();schedulePaint()
  }catch{if(requests[key]===id) writeStatus('Could not open this image. Try PNG, JPEG or WebP.')}
  finally{URL.revokeObjectURL(url)}
}
for(const section of all('[data-slot]')){
  const key=section.dataset.slot,input=section.querySelector('input')
  input.addEventListener('change',()=>{upload(key,input.files[0]);input.value=''})
  section.addEventListener('dragover',event=>{event.preventDefault();section.classList.add('over')})
  section.addEventListener('dragleave',event=>{if(!section.contains(event.relatedTarget)) section.classList.remove('over')})
  section.addEventListener('drop',event=>{event.preventDefault();section.classList.remove('over');upload(key,event.dataTransfer.files[0])})
}

function fit(){zoom=1;panX=0;panY=0;positionView()}
function setZoom(value){zoom=clamp(value,1,5);if(zoom===1) fit();else positionView()}
function show(view){mode=view;sync();schedulePaint()}
function pickColor(key){
  if(!scene.source){writeStatus('Load a source image first.');return}
  eyedropper=key;show('Source');writeStatus('Select a pixel in the source preview.')
  viewport.style.cursor='crosshair'
}
let drag
viewport.addEventListener('pointerdown',event=>{
  if(event.button!==0) return
  if(eyedropper){
    const rect=viewport.getBoundingClientRect()
    const [x,y,r,sx,sy,ox,oy]=sourceTransform(scene,s)
    const px=(event.clientX-rect.left)*scene.w/rect.width-x
    const py=(event.clientY-rect.top)*scene.h/rect.height-y
    const a=r*Math.PI/180
    const u=Math.floor((px*Math.cos(a)+py*Math.sin(a))/sx-ox), v=Math.floor((-px*Math.sin(a)+py*Math.cos(a))/sy-oy)
    const {data,width,height}=scene.source.pixels
    if(u<0||u>=width||v<0||v>=height) return
    const pos=(v*width+u)*4
    const hex='#'+[...data.slice(pos,pos+3)].map(vv=>vv.toString(16).padStart(2,'0')).join('')
    const key=eyedropper; eyedropper=false; viewport.style.cursor=''
    if(key==='key') set('mask','Color Key')
    set(key,hex)
    show(key==='key'?'Mask':'Composition')
    return
  }
  if(!panning&&!event.shiftKey&&!scene.source) return
  const rect=viewport.getBoundingClientRect()
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,pan:panning||event.shiftKey,px:panX,py:panY,sx:s.x,sy:s.y,k:scene.w/rect.width}
  viewport.setPointerCapture(event.pointerId)
})
viewport.addEventListener('pointermove',event=>{
  if(drag?.id!==event.pointerId) return
  const dx=event.clientX-drag.x, dy=event.clientY-drag.y
  if(drag.pan){panX=drag.px+dx;panY=drag.py+dy;positionView()}
  else{
    s.x=clamp(Math.round(drag.sx+dx*drag.k),-1600,1600)
    s.y=clamp(Math.round(drag.sy+dy*drag.k),-1600,1600)
    sync();schedulePaint()
  }
})
viewport.addEventListener('lostpointercapture',()=>{drag=undefined})
frame.addEventListener('wheel',event=>{
  if(!event.ctrlKey) return
  event.preventDefault();setZoom(zoom+(event.deltaY<0?.15:-.15))
},{passive:false})

function theme(name){
  document.documentElement.dataset.theme=name
  $('#theme span').textContent=name
  $('#theme').setAttribute('aria-label',`Theme: ${name}. Change theme`)
  try{localStorage.setItem('dotform-theme',name)}catch{}
}
try{theme(themes.includes(localStorage.getItem('dotform-theme'))?localStorage.getItem('dotform-theme'):'paper')}catch{theme('paper')}
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'){frame.classList.remove('expanded');eyedropper=false;viewport.style.cursor=''}
})
$('#module').addEventListener('change',async event=>{
  const file=event.target.files[0]
  if(!file) return
  try{custom=await importShape(file);set('shape','Custom SVG');schedulePaint();writeStatus('SVG module loaded')}
  catch(error){writeStatus(error.message)}
})
document.addEventListener('click',async event=>{
  const button=event.target.closest('button')
  if(!button) return
  const {dataset,id}=button
  if(dataset.pick) button.closest('.file-slot').querySelector('input').click()
  if(dataset.remove){
    requests[dataset.remove]++
    scene[dataset.remove]=null
    if(dataset.remove==='source'){
      scene.points=new Float32Array()
      requestPattern()
    }else writeStatus('Background removed')
    slots();schedulePaint()
  }
  if(dataset.view){eyedropper=false;viewport.style.cursor='';show(dataset.view)}
  if(dataset.reset) set(dataset.reset,defaults[dataset.reset])
  if(dataset.preset!==undefined){
    active=Number(dataset.preset)
    s=applyPreset(active,s)
    sync();requestPattern()
  }
  if(id==='reset'){
    s={...defaults,mask:scene.source?.demo?'Remove Dark':'Alpha'}
    active=-1;maskDirty=true;sync();requestPattern()
  }
  if(id==='show-mask') show('Mask')
  if(id==='key-picker') pickColor('key')
  if(id==='color-picker') pickColor('color')
  if(id==='fit') fit()
  if(id==='zoom-in') setZoom(zoom+.25)
  if(id==='zoom-out') setZoom(zoom-.25)
  if(id==='pan'){panning=!panning;button.setAttribute('aria-pressed',panning)}
  if(id==='expand'){
    if(document.fullscreenElement) await document.exitFullscreen()
    else if(frame.requestFullscreen) await frame.requestFullscreen().catch(()=>frame.classList.toggle('expanded'))
    else frame.classList.toggle('expanded')
    schedulePaint()
  }
  if(id==='theme') theme(themes[(themes.indexOf(document.documentElement.dataset.theme)+1)%themes.length])
  if(id==='guides'){
    const on=frame.classList.toggle('guides')
    button.setAttribute('aria-pressed',on);button.textContent=on?'Guides on':'Guides off'
  }
  if('export' in dataset){
    dimensions()
    adjustRatio('export-width')
    $('#export-dialog').showModal()
    updateExport()
  }
  if(id==='close-export') $('#export-dialog').close()
})
frame.classList.add('guides')

function exportSize(){
  const resolution=$('#resolution').value
  if(resolution==='Original') return [scene.originalW,scene.originalH]
  if(resolution==='Custom') return [$('#export-width').valueAsNumber,$('#export-height').valueAsNumber]
  const mult=parseInt(resolution,10)
  return [scene.w*mult,scene.h*mult]
}
let exporting=false
function adjustRatio(changed){
  if(!$('#lock-ratio').checked) return
  const width=$('#export-width'), height=$('#export-height')
  const ratio=scene.originalW/scene.originalH
  if(changed==='export-height'){
    if(height.valueAsNumber>0) width.value=Math.max(1,Math.round(height.valueAsNumber*ratio))
  }else if(width.valueAsNumber>0){
    height.value=Math.max(1,Math.round(width.valueAsNumber/ratio))
  }
}
function updateExport(){
  const format=$('#export-type').value, layer=$('#export-layer').value
  const [w,h]=exportSize()
  $('#custom-export').hidden=$('#resolution').value!=='Custom'
  for(const input of all('#custom-export input')) input.disabled=$('#custom-export').hidden
  $('#transparent-row').hidden=['JPEG','SVG'].includes(format)||layer==='Pattern'
  $('#quality-row').hidden=!['JPEG','WebP'].includes(format)
  const invalid=!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>8192||h>8192||w*h>24000000
  const wrongLayer=format==='SVG'&&layer!=='Pattern'
  const summary=invalid?'Use dimensions up to 8192 px per side and 24 megapixels.':wrongLayer?'SVG is available for the pattern layer.':`${w} × ${h} px${format==='JPEG'?' · white matte':format==='SVG'?' · vector paths':layer==='Pattern'?' · transparent':''}`
  $('#export-summary').textContent=summary
  $('#download').disabled=exporting||invalid||wrongLayer
  return !invalid&&!wrongLayer
}
$('#export-form').addEventListener('input',event=>{
  if(['export-width','export-height','lock-ratio','resolution'].includes(event.target.id)) adjustRatio(event.target.id)
  if(event.target.id==='export-type'&&event.target.value==='SVG') $('#export-layer').value='Pattern'
  if(event.target.id==='export-layer'&&event.target.value==='Composition'&&$('#export-type').value==='SVG') $('#export-type').value='PNG'
  updateExport()
})
$('#export-form').addEventListener('submit',async event=>{
  event.preventDefault()
  dimensions()
  if(exporting||!updateExport()) return
  exporting=true
  let target
  writeStatus('Preparing export…')
  const download=$('#download')
  download.disabled=true
  try{
    while(done!==generation) await available()
    const [w,h]=exportSize(), format=$('#export-type').value, layer=$('#export-layer').value
    const [type,extension]={PNG:['image/png','png'],JPEG:['image/jpeg','jpg'],WebP:['image/webp','webp'],SVG:['image/svg+xml','svg']}[format]
    if(processingError) throw Error(processingError)
    if(!updateExport()) return
    download.disabled=true
    let blob
    if(format==='SVG') blob=new Blob([vector(scene,s,custom,w,h)],{type})
    else{
      target=canvas(w,h)
      if(!target.getContext('2d')) throw Error('Insufficient canvas memory. Choose a smaller resolution.')
      draw(target,{...scene,layer:null},s,custom,layer,format==='JPEG'||(layer==='Composition'&&!$('#transparent').checked))
      blob=await new Promise(resolve=>target.toBlob(resolve,type,Number($('#quality').value)))
      if(!blob) throw Error('Export failed. Try a smaller resolution or PNG.')
      if(blob.type!==type) throw Error(`This browser cannot encode ${format}. Choose PNG instead.`)
    }
    const url=URL.createObjectURL(blob), link=document.createElement('a')
    link.href=url;link.download=`dotform-${layer.toLowerCase()}.${extension}`
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
    $('#export-dialog').close()
    writeStatus('Export completed')
  }catch(error){$('#export-summary').textContent=error.message;writeStatus(error.message)}
  finally{
    if(target) target.width=target.height=0
    exporting=false
    download.disabled=false
  }
})

function drawOrnament(){
  const image=canvas(1024,768),ctx=image.getContext('2d')
  ctx.fillStyle='#000';ctx.fillRect(0,0,1024,768)
  ctx.strokeStyle='#fff';ctx.lineWidth=14;ctx.lineCap='round';ctx.fillStyle='#fff'
  for(const y of [210,550]){
    ctx.save();ctx.translate(512,y)
    for(let i=0;i<4;i++){
      ctx.save();ctx.rotate(i*Math.PI/2)
      ctx.beginPath();ctx.moveTo(13,-14);ctx.bezierCurveTo(34,-31,18,-80,0,-97);ctx.bezierCurveTo(-18,-80,-34,-31,-13,-14);ctx.quadraticCurveTo(0,-24,13,-14);ctx.fill()
      ctx.restore()
    }
    ctx.rotate(Math.PI/4);ctx.strokeRect(-9,-9,18,18);ctx.rotate(-Math.PI/4)
    for(const sx of [-1,1]) for(const sy of [-1,1]){
      ctx.save();ctx.scale(sx,sy)
      ctx.beginPath();ctx.moveTo(48,49);ctx.bezierCurveTo(89,109,146,129,192,92);ctx.bezierCurveTo(264,41,335,84,306,127);ctx.bezierCurveTo(276,166,229,130,257,109);ctx.stroke()
      ctx.beginPath();ctx.moveTo(105,60);ctx.bezierCurveTo(152,48,187,16,213,11);ctx.bezierCurveTo(181,58,148,77,105,60);ctx.fill()
      ctx.beginPath();ctx.arc(370,44,8,0,2*Math.PI);ctx.fill()
      ctx.restore()
    }
    for(const x of [-372,372]){
      ctx.beginPath();ctx.moveTo(x-44,0);ctx.lineTo(x,-16);ctx.lineTo(x+44,0);ctx.lineTo(x,16);ctx.closePath();ctx.fill()
    }
    ctx.restore()
  }
  return image.toDataURL()
}
let demos=[]
async function initialize(){
  const [bg,source]=await Promise.all([
    decode('./assets/wind-grass.jpg','wind-grass.jpg',false),
    decode('./assets/spider-lily.png','spider-lily.png',true)
  ])
  source.demo=true
  const original={bg,source}
  if(!requests.bg) scene.bg=bg
  if(!requests.source) scene.source=source
  slots();sync();requestPattern()
  const [eye,steppe,ornament]=await Promise.all([
    decode('./assets/film-eye.jpg','film-eye.jpg',false).catch(()=>bg),
    decode('./assets/steppe.jpg','steppe.jpg',false).catch(()=>bg),
    decode(drawOrnament(),'ornament.png',true)
  ])
  ornament.demo=true
  demos=[{bg:eye,source},{bg:steppe,source:ornament},original,{bg:eye,source},original]
  for(const button of all('[data-preset]')){
    const i=Number(button.dataset.preset), demo=demos[i], settings={...defaults,...presets[i].settings}
    const reduced=canvas(448,336), ctx=reduced.getContext('2d')
    ctx.drawImage(demo.source.image,0,0,448,336)
    const pixels=ctx.getImageData(0,0,448,336)
    const points=Float32Array.from(buildPattern(pixels,{...settings,spacing:Math.max(2,settings.spacing*.55)}).flat())
    draw(button.querySelector('canvas'),{...demo,source:{...demo.source,pixels},points,w:448,h:263,originalW:448},settings)
    const example=document.createElement('button')
    example.className='example'
    example.textContent='Load example ↗'
    example.setAttribute('aria-label',`Load ${presets[i].name} example images and settings`)
    example.addEventListener('click',()=>{
      requests.bg++;requests.source++
      Object.assign(scene,demo,{points:new Float32Array()})
      active=i;s=settingsFor(i);maskDirty=true
      slots();sync();fit();requestPattern();show('Composition')
      frame.scrollIntoView({block:'center'})
    })
    const item=document.createElement('div')
    item.className='sample-item'
    button.replaceWith(item)
    item.append(button,example)
  }
  sync()
}
function settingsFor(index){return {...defaults,...presets[index].settings}}
const studioTitle=document.title
function displayPage(){
  const creator=location.hash==='#creator'
  $('#creator').hidden=!creator
  $('#studio').hidden=creator
  $('.creator-link').hidden=creator
  $('[data-export]').hidden=creator
  document.title=creator?'About the creator — DOTFORM®':studioTitle
  if(creator){
    window.scrollTo({top:0,behavior:'instant'})
    $('#creator h1').focus({preventScroll:true})
  }else schedulePaint()
}
window.addEventListener('hashchange',displayPage)
displayPage()
sync();slots();schedulePaint()
initialize().catch(error=>writeStatus(`Demo could not load: ${error.message}`))
