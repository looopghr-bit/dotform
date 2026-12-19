export const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x))
export const mix = (a,b,t) => a+(b-a)*t
export const rgb = hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
export function noise(x,y,seed) {
  let n = Math.imul(x+137,73856093)^Math.imul(y+23,19349663)^Math.imul(seed,83492791)
  n = Math.imul(n^(n>>>16),0x45d9f3b)
  return ((n^(n>>>16))>>>0)/4294967296
}
function smooth(a,b,x) {
  const t = clamp((x-a)/Math.max(0.0001,b-a))
  return t*t*(3-2*t)
}
export function maskAt(r,g,b,a,s,key) {
  const light=(r*.2126+g*.7152+b*.0722)/255
  const distance=Math.hypot(r-key[0],g-key[1],b-key[2])/441.673
  const softness=s.softness+0.0001
  let value=1
  if(s.mask==='Remove Dark') value=smooth(s.maskThreshold-softness,s.maskThreshold+softness,light)
  if(s.mask==='Remove Light') value=1-smooth(s.maskThreshold-softness,s.maskThreshold+softness,light)
  if(s.mask==='Color Key') value=smooth(s.tolerance-softness,s.tolerance+softness,distance)
  // Inversion affects the selection, never the source's transparency.
  if(s.mask==='Alpha'||s.mask==='Full Image') return a
  return a*(s.invertMask?1-value:value)
}
export function bayer(size) {
  if(size===1) return [[0]]
  const previous=bayer(size/2)
  return Array.from({length:size},(_,y)=>Array.from({length:size},(_,x)=>
    4*previous[y%(size/2)][x%(size/2)]+[[0,2],[3,1]][+(y>=size/2)][+(x>=size/2)]))
}
export function sample(image,s) {
  const {width,height,data}=image
  const step=s.spacing
  const angle=s.gridRotation*Math.PI/180, c=Math.cos(angle), d=Math.sin(angle)
  const halfX=Math.ceil((Math.abs(width*c)+Math.abs(height*d))/step/2)+1
  const halfY=Math.ceil((Math.abs(width*d)+Math.abs(height*c))/step/2)+1
  const cols=halfX*2+1, rows=halfY*2+1
  if(cols*rows>450000) throw Error('Grid exceeds 450,000 cells. Increase spacing.')
  const key=rgb(s.key)
  const cells=[]
  for(let j=0;j<rows;j++) for(let i=0;i<cols;i++){
    const gx=(i-halfX)*step, gy=(j-halfY)*step
    const x=width/2+gx*c-gy*d+s.offsetX, y=height/2+gx*d+gy*c+s.offsetY
    let weight=0, tone=0, peak=0, red=0, green=0, blue=0
    const taps=step>=10?5:3
    for(let v=0;v<taps;v++) for(let u=0;u<taps;u++){
      const dx=((u+.5)/taps-.5)*step, dy=((v+.5)/taps-.5)*step
      const px=Math.floor(x+dx*c-dy*d), py=Math.floor(y+dx*d+dy*c)
      if(px<0||py<0||px>=width||py>=height) continue
      const p=(py*width+px)*4, r=data[p], g=data[p+1], b=data[p+2]
      const a=maskAt(r,g,b,data[p+3]/255,s,key)
      let t=(.2126*r+.7152*g+.0722*b)/255
      if(s.invert) t=1-t
      peak=Math.max(peak,t*a)
      tone+=t*a
      weight+=a
      red+=r*a; green+=g*a; blue+=b*a
    }
    const cover=weight/(taps*taps)
    const average=tone/(weight||1)
    let t=clamp((average-.5)*s.contrast+.5+s.brightness)
    t=clamp(t+s.shadows*(1-t)**2+s.highlights*t*t)
    if(s.curve==='Soft') t=smooth(0,1,Math.sqrt(t))
    if(s.curve==='High Contrast') t=smooth(.2,.8,t)
    const response=s.curve==='Custom Gamma'?s.responseGamma:1
    t=t**(1/(s.gamma*response))
    t=mix(t*cover,Math.max(t*cover,peak),s.edge)
    cells.push({x,y,i,j,t,r:red/(weight||1),g:green/(weight||1),b:blue/(weight||1),valid:weight>0})
  }
  return {cells,cols,rows}
}
function colorAt(cell,s,width,height,a,b) {
  if(s.colorMode==='Original Color') return [cell.r,cell.g,cell.b]
  if(s.colorMode==='Monochrome') return a
  let t=cell.t
  if(s.colorMode==='Gradient'){
    const x=cell.x/width-.5, y=cell.y/height-.5, angle=s.gradientAngle*Math.PI/180
    t=s.gradientType==='Radial'?Math.hypot(x,y)*2:.5+x*Math.cos(angle)+y*Math.sin(angle)
    t=clamp((t-s.gradientStart)/Math.max(.001,s.gradientEnd-s.gradientStart))
  } else if(s.distribution==='Threshold') t=+(t>=s.colorThreshold)
  return a.map((channel,i)=>mix(channel,b[i],t))
}
export function buildPattern(image,s) {
  const {cells,cols,rows}=sample(image,s)
  const result=[]
  const ordered=s.algorithm==='Ordered Dithering'||s.algorithm==='Tonal Matrix'
  const diffusion=s.algorithm==='Error Diffusion'
  const variable=['Variable Halftone','Organic Halftone'].includes(s.algorithm)
  const organic=s.algorithm==='Organic Halftone'
  const matrix=ordered?bayer(s.bayer):null
  const err=diffusion?new Float32Array(cells.length):null
  const a=rgb(s.color), b=rgb(s.secondary)
  for(let j=0;j<rows;j++){
    const direction=diffusion&&s.serpentine&&j%2?-1:1
    for(let ix=0;ix<cols;ix++){
      const i=direction<0?cols-1-ix:ix, index=j*cols+i, cell=cells[index]
      if(!cell.valid) continue
      let tone=clamp(cell.t*s.density+(organic?(noise(i>>3,j>>3,s.seed)-.5)*s.grain:0))
      if(tone<=0) continue
      let active=tone>s.threshold
      if(ordered) active=clamp(tone+.5-s.threshold)>(matrix[j%s.bayer][i%s.bayer]+.5)/s.bayer**2
      if(diffusion){
        tone=clamp(tone+.5-s.threshold)+err[index]
        active=tone>=.5
        for(const [dx,dy,w] of [[direction,0,7],[-direction,1,3],[0,1,5],[direction,1,1]])
          if(i+dx>=0&&i+dx<cols&&j+dy<rows&&cells[index+dy*cols+dx].valid)
            err[index+dy*cols+dx]+=(tone-Number(active))*w/16
      }
      if(!active) continue
      const random=offset=>noise(i,j,s.seed+offset)
      if(organic&&random(3)<s.dropout*(1-tone*s.roughness)) continue
      const coverage=variable?Math.sqrt(clamp((tone-s.threshold)/(1-s.threshold))):1
      const size=s.spacing*mix(s.minimum,s.size,coverage)*(organic?1+(random(4)-.5)*s.sizeVariation:1)
      const jitter=organic?s.spacing*s.jitter:0
      const alpha=organic?1-random(5)*s.opacityVariation*(.3+.7*(1-tone)):1
      const fill=colorAt(cell,s,image.width,image.height,a,b).map(Math.round)
      if(size>0) result.push([cell.x+(random(1)-.5)*jitter,cell.y+(random(2)-.5)*jitter,size,alpha,...fill])
    }
  }
  return result
}
