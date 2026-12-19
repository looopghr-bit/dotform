import {maskAt,rgb,noise} from './processing.mjs'
import {filterBackground} from './filters.mjs'
export const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const paths={
  Circle:'M .5 0 A .5 .5 0 1 1 -.5 0 A .5 .5 0 1 1 .5 0 Z',
  Square:'M -.5 -.5 H .5 V .5 H -.5 Z',
  Diamond:'M 0 -.5 L .5 0 0 .5 -.5 0 Z',
  'Four-point Star':'M 0 -.5 L .13 -.13 .5 0 .13 .13 0 .5 -.13 .13 -.5 0 -.13 -.13 Z'
}
export function geometry(s,custom){
  const a=.5-s.stroke, t=s.stroke/2
  const plus=`M ${-t} -.5 H ${t} V ${-t} H .5 V ${t} H ${t} V .5 H ${-t} V ${t} H -.5 V ${-t} H ${-t} Z`
  const r=s.roundness, b=.5-r
  if(s.shape==='Custom SVG'&&custom) return custom
  if(s.shape==='Rounded Square') return {d:`M ${-b} -.5 H ${b} Q .5 -.5 .5 ${-b} V ${b} Q .5 .5 ${b} .5 H ${-b} Q -.5 .5 -.5 ${b} V ${-b} Q -.5 -.5 ${-b} -.5 Z`}
  if(s.shape==='Ring') return {d:paths.Circle+` M ${a} 0 A ${a} ${a} 0 1 1 ${-a} 0 A ${a} ${a} 0 1 1 ${a} 0 Z`}
  if(s.shape==='Plus') return {d:plus}
  if(s.shape==='Cross') return {d:plus,matrix:[.7071,.7071,-.7071,.7071,0,0]}
  if(s.shape==='Horizontal Line') return {d:`M -.5 ${-t} H .5 V ${t} H -.5 Z`}
  if(s.shape==='Vertical Line') return {d:`M ${-t} -.5 H ${t} V .5 H ${-t} Z`}
  return {d:paths[s.shape]||paths.Circle}
}
export function sourceTransform(scene,s){
  const {w,h,source}=scene
  const sw=source?.pixels.width||w, sh=source?.pixels.height||h
  const scale=Math.min(w/sw,h/sh)*s.scale
  return [w/2+s.x,h/2+s.y,s.rotation,scale*(s.flipX?-1:1),scale*(s.flipY?-1:1),-sw/2,-sh/2]
}
function move(ctx,[x,y,rotation,sx,sy,ox,oy]){
  ctx.translate(x,y); ctx.rotate(rotation*Math.PI/180); ctx.scale(sx,sy); ctx.translate(ox,oy)
}
export function drawPattern(ctx,scene,s,custom){
  if(!scene.source||s.hidden||!scene.points?.length) return
  const shape=geometry(s,custom)
  const path=new Path2D(shape.d)
  const angle=s.shapeRotation*Math.PI/180, c=Math.cos(angle), d=Math.sin(angle)
  ctx.save()
  move(ctx,sourceTransform(scene,s))
  const transform=ctx.getTransform()
  for(let i=0;i<scene.points.length;i+=7){
    const [x,y,z,opacity,r,g,b]=scene.points.subarray(i,i+7)
    ctx.setTransform(transform)
    ctx.transform(z*c*s.aspect,z*d*s.aspect,-z*d,z*c,x,y)
    if(shape.matrix) ctx.transform(...shape.matrix)
    ctx.fillStyle=`rgb(${r},${g},${b})`
    ctx.globalAlpha=opacity
    ctx.fill(path,'evenodd')
  }
  ctx.restore()
}
export function maskPreview(source,s){
  const {width,height,data}=source.pixels
  const layer=canvas(width,height), ctx=layer.getContext('2d')
  const out=ctx.createImageData(width,height), key=rgb(s.key)
  for(let i=0;i<data.length;i+=4){
    const shade=255*maskAt(data[i],data[i+1],data[i+2],data[i+3]/255,s,key)
    out.data[i]=out.data[i+1]=out.data[i+2]=shade
    out.data[i+3]=255
  }
  ctx.putImageData(out,0,0)
  return layer
}
export function draw(target,scene,s,custom,mode='Composition',opaque=false){
  const ctx=target.getContext('2d')
  const {w,h,bg,source}=scene
  const sx=target.width/w, sy=target.height/h
  ctx.setTransform(1,0,0,1,0,0)
  ctx.clearRect(0,0,target.width,target.height)
  if(opaque){ctx.fillStyle='#fff';ctx.fillRect(0,0,target.width,target.height)}
  ctx.setTransform(sx,0,0,sy,0,0)
  if(mode==='Composition'&&bg){
    const scale=s.fit==='Original'?w/scene.originalW:s.fit==='Contain'?Math.min(w/bg.width,h/bg.height):Math.max(w/bg.width,h/bg.height)
    const dw=bg.width*scale, dh=bg.height*scale
    ctx.save()
    const blur=s.bgBlur*Math.max(sx,sy)
    const filters='filter' in ctx
    if(filters) ctx.filter=`brightness(${s.bgBrightness}) contrast(${s.bgContrast}) saturate(${s.bw?0:s.bgSaturation}) blur(${blur}px)`
    const fallback=!filters&&(blur||s.bw||s.bgBrightness!==1||s.bgContrast!==1||s.bgSaturation!==1)
    if(fallback&&opaque) ctx.clearRect(0,0,w,h)
    ctx.drawImage(bg.image,(w-dw)/2,(h-dh)/2,dw,dh)
    if(fallback){
      const pixels=ctx.getImageData(0,0,target.width,target.height)
      filterBackground(pixels,s,blur)
      ctx.putImageData(pixels,0,0)
      if(opaque){
        ctx.globalCompositeOperation='destination-over'
        ctx.fillStyle='#fff'
        ctx.fillRect(0,0,w,h)
      }
    }
    ctx.restore()
    if(s.bgGrain){
      ctx.save()
      for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
        const n=noise(x,y,51)-.5
        ctx.fillStyle=n>0?'#fff':'#000'
        ctx.globalAlpha=Math.abs(n)*s.bgGrain
        ctx.fillRect(x,y,2,2)
      }
      ctx.restore()
    }
  }
  if(mode==='Source'||mode==='Mask'){
    if(source){
      ctx.save();move(ctx,sourceTransform(scene,s))
      ctx.drawImage(mode==='Mask'?scene.maskImage:source.image,0,0,source.pixels.width,source.pixels.height)
      ctx.restore()
    }
    return
  }
  if(!s.hidden&&scene.points?.length){
    if(s.opacity===1&&(mode==='Pattern'||!bg||s.blend==='Normal')){
      drawPattern(ctx,scene,s,custom)
      return
    }
    const layer=scene.layer||canvas(target.width,target.height)
    if(layer.width!==target.width||layer.height!==target.height){layer.width=target.width;layer.height=target.height}
    const ink=layer.getContext('2d')
    ink.setTransform(1,0,0,1,0,0); ink.clearRect(0,0,layer.width,layer.height); ink.setTransform(sx,0,0,sy,0,0)
    drawPattern(ink,scene,s,custom)
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=s.opacity
    if(mode==='Composition'&&bg) ctx.globalCompositeOperation=s.blend==='Normal'?'source-over':s.blend.toLowerCase().replace(' ','-')
    ctx.drawImage(layer,0,0);ctx.restore()
    if(!scene.layer) layer.width=layer.height=0
  }
}
const fixed=n=>Number(n.toFixed(4))
export function vector(scene,s,custom,width,height){
  const shape=geometry(s,custom)
  const [x,y,r,sx,sy,ox,oy]=sourceTransform(scene,s).map(fixed)
  const rows=[]
  if(!s.hidden) for(let i=0;i<(scene.points?.length||0);i+=7){
    const [px,py,size,a,red,green,blue]=scene.points.subarray(i,i+7)
    rows.push(`<use href="#shape" transform="translate(${fixed(px)} ${fixed(py)}) rotate(${s.shapeRotation}) scale(${fixed(size*s.aspect)} ${fixed(size)})" fill="rgb(${red},${green},${blue})" opacity="${fixed(a)}"/>`)
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${scene.w} ${scene.h}" preserveAspectRatio="none" overflow="hidden"><defs><path id="shape" d="${shape.d}" fill-rule="evenodd" ${shape.matrix?`transform="matrix(${shape.matrix.join(' ')})"`:''}/></defs><g opacity="${s.opacity}" transform="translate(${x} ${y}) rotate(${r}) scale(${sx} ${sy}) translate(${ox} ${oy})">${rows.join('')}</g></svg>`
}
export async function importShape(file){
  if(file.size>256000) throw Error('SVG module must be smaller than 256 KB.')
  const root=new DOMParser().parseFromString(await file.text(),'image/svg+xml').documentElement
  const vb=(root.getAttribute('viewBox')||'').trim().split(/[ ,]+/).map(Number)
  if(root.localName!=='svg'||vb.length!==4||!vb.every(Number.isFinite)||vb[2]<=0||vb[3]<=0) throw Error('Upload an SVG with a valid viewBox.')
  const paths=[...root.querySelectorAll(':scope > path')]
  if(!paths.length||root.children.length!==paths.length||root.hasAttribute('transform')||paths.some(p=>p.hasAttribute('transform')))
    throw Error('Use a flat SVG with untransformed paths. Convert shapes and outline strokes first.')
  const d=paths.map(path=>path.getAttribute('d')||'').join(' ')
  if(!d.trim()||!/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\s-]+$/.test(d)) throw Error('The SVG contains unsupported path data.')
  const scale=1/Math.max(vb[2],vb[3])
  return {d,matrix:[scale,0,0,scale,-(vb[0]+vb[2]/2)*scale,-(vb[1]+vb[3]/2)*scale]}
}
