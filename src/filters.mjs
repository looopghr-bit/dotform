import {clamp} from './processing.mjs'

// A sliding window keeps work per pixel independent of the blur radius.
function blurLines(pixels, length, count, stride, lineStep, radius) {
  const line=new Uint8ClampedArray(length*4)
  const windowSize=radius*2+1
  for(let row=0;row<count;row++){
    const start=row*lineStep
    for(let channel=0;channel<4;channel++){
      const offset=start+channel
      let sum=0
      for(let pos=0;pos<=radius;pos++) sum+=pixels[offset+pos*stride]
      for(let pos=0;pos<length;pos++){
        line[4*pos+channel]=sum/windowSize
        if(pos>=radius) sum-=pixels[offset+(pos-radius)*stride]
        if(pos+radius+1<length) sum+=pixels[offset+(pos+radius+1)*stride]
      }
    }
    for(let pos=0;pos<length;pos++){
      for(let ch=0;ch<4;ch++) pixels[start+pos*stride+ch]=line[4*pos+ch]
    }
  }
}

export function filterBackground(image,s,blur){
  const {data,width,height}=image
  const saturation=s.bw?0:s.bgSaturation
  const radius=Math.round(blur)
  for(let i=0;i<data.length;i+=4){
    const luminance=.213*data[i]+.715*data[i+1]+.072*data[i+2]
    const alpha=radius?data[i+3]/255:1
    for(let j=0;j<3;j++){
      const color=luminance+(data[i+j]-luminance)*saturation
      data[i+j]=alpha*clamp((color*s.bgBrightness-127.5)*s.bgContrast+127.5,0,255)
    }
  }
  if(!radius) return
  // Three box passes approximate Gaussian blur in premultiplied color.
  for(let pass=0;pass<3;pass++){
    blurLines(data,width,height,4,width*4,Math.min(radius,width-1))
    blurLines(data,height,width,width*4,4,Math.min(radius,height-1))
  }
  for(let i=0;i<data.length;i+=4){
    if(data[i+3]) for(let j=0;j<3;j++) data[i+j]*=255/data[i+3]
  }
}
