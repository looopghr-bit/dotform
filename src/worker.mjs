import {buildPattern} from './processing.mjs'
let image
self.onmessage=({data})=>{
  try{
    if(data.image) image=data.image
    const points=image?buildPattern(image,data.settings):[]
    const packed=Float32Array.from(points.flat())
    self.postMessage({id:data.id,points:packed},[packed.buffer])
  }catch(error){self.postMessage({id:data.id,error:error.message})}
}
