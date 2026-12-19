import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildPattern,bayer,maskAt} from '../src/processing.mjs'
import {defaults} from '../src/presets.mjs'
import {filterBackground} from '../src/filters.mjs'
test('software background filters preserve transparency and spread light',()=>{
  const image=make(x=>x===3?[230,30,0,255]:gray(0,0),7,7)
  filterBackground(image,{...defaults,bw:true},1)
  const offset=4*(3*7+2)
  assert.equal(image.data[offset],image.data[offset+1])
  assert.ok(image.data[offset+3]>0&&image.data[offset+3]<255)
})
const config={...defaults,algorithm:'Variable Halftone',mask:'Alpha',contrast:1,density:1,threshold:.05,spacing:5,gamma:1,edge:0}
function make(fn,w=80,h=60){
  const data=new Uint8ClampedArray(w*h*4)
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) data.set(fn(x,y),(y*w+x)*4)
  return {data,width:w,height:h}
}
const gray=(n,a=255)=>[n,n,n,a]
test('mask inversion and full-image mode respect the source alpha channel',()=>{
  for(const mask of ['Alpha','Full Image','Color Key','Remove Light','Remove Dark']){
    for(const invertMask of [false,true]){
      const s={...config,mask,invertMask,invert:true}
      assert.equal(buildPattern(make(()=>gray(0,0)),s).length,0)
      if(mask==='Alpha'||mask==='Full Image') assert.equal(maskAt(0,0,0,.4,s,[0,0,0]),.4)
    }
  }
})
test('transparency, black, white, and inverse tone',()=>{
  assert.equal(buildPattern(make(()=>gray(255,0)),config).length,0)
  assert.equal(buildPattern(make(()=>gray(0)),config).length,0)
  assert.ok(buildPattern(make(()=>gray(255)),config).length>60)
  assert.ok(buildPattern(make(()=>gray(0)),{...config,invert:true}).length>60)
})
test('gradient changes halftone size but preserves binary element size',()=>{
  const image=make(x=>gray(x*3))
  assert.ok(new Set(buildPattern(image,config).map(p=>p[2])).size>5)
  const fixed=buildPattern(image,{...config,algorithm:'Binary Matrix'})
  assert.equal(new Set(fixed.map(p=>p[2])).size,1)
  assert.ok(buildPattern(image,{...config,threshold:.6}).length<fixed.length)
})
test('Bayer is a permutation and differs from diffusion',()=>{
  for(const n of [2,4,8]){
    const values=bayer(n).flat()
    assert.deepEqual(values.sort((a,b)=>a-b),Array.from({length:n*n},(_,i)=>i))
  }
  const image=make(()=>gray(119))
  const ordered=buildPattern(image,{...config,algorithm:'Ordered Dithering',threshold:.5})
  const diffusion=buildPattern(image,{...config,algorithm:'Error Diffusion',threshold:.5})
  assert.ok(ordered.length>30&&diffusion.length>30)
  assert.notDeepEqual(ordered,diffusion)
})
test('organic output is deterministic and color leaves geometry intact',()=>{
  const image=make(x=>gray(x*3))
  const s={...config,algorithm:'Organic Halftone'}
  const points=buildPattern(image,s)
  assert.deepEqual(points,buildPattern(image,s))
  assert.notDeepEqual(points,buildPattern(image,{...s,seed:43}))
  assert.deepEqual(points.map(p=>p.slice(0,4)),buildPattern(image,{...s,color:'#0011bb'}).map(p=>p.slice(0,4)))
})
test('mask preserves opacity independently and can exclude keyed colors',()=>{
  assert.equal(maskAt(255,0,0,.25,{...config,mask:'Color Key'},[255,0,0]),0)
  assert.equal(maskAt(255,0,0,.25,{...config,mask:'Color Key'},[0,255,0]),.25)
  assert.equal(maskAt(255,255,255,0,{...config,mask:'Remove Dark'},[0,0,0]),0)
  assert.equal(maskAt(0,0,0,1,{...config,mask:'Remove Dark'},[0,0,0]),0)
})
test('edge preservation retains a fine line below the ordinary threshold',()=>{
  const image=make(x=>gray(255,x===35?255:0))
  const regular=buildPattern(image,{...config,threshold:.45})
  const enhanced=buildPattern(image,{...config,threshold:.45,edge:.8})
  assert.equal(regular.length,0)
  assert.ok(enhanced.length>2)
})
