export const defaults={
  algorithm:'Organic Halftone',shape:'Circle',spacing:4,size:1.18,density:1.18,threshold:.07,color:'#ffffff',secondary:'#dfff45',opacity:1,
  minimum:0,shapeRotation:0,gridRotation:0,aspect:1,offsetX:0,offsetY:0,stroke:.25,roundness:.22,
  contrast:1.08,brightness:0,gamma:1.1,highlights:0,shadows:0,invert:false,curve:'Linear',responseGamma:1.55,bayer:4,serpentine:true,
  grain:.05,jitter:.38,sizeVariation:.38,opacityVariation:.16,dropout:.08,roughness:.6,seed:42,
  colorMode:'Duotone',distribution:'Threshold',colorThreshold:.86,gradientType:'Linear',gradientAngle:0,gradientStart:0,gradientEnd:1,blend:'Normal',
  mask:'Remove Dark',maskThreshold:.12,softness:.10,key:'#000000',tolerance:.12,invertMask:false,edge:.28,
  x:0,y:0,scale:1,rotation:0,flipX:false,flipY:false,hidden:false,
  fit:'Cover',ratio:'Original',canvasWidth:1200,canvasHeight:800,bgBrightness:1,bgContrast:1,bgSaturation:1,bgBlur:0,bgGrain:0,bw:false
}
export const presets=[
  {name:'Digital Bloom',description:'Variable density / Regular grid',settings:{algorithm:'Variable Halftone',color:'#f7b9dd',colorMode:'Monochrome',size:1.34,spacing:3,threshold:.05,bw:true}},
  {name:'Embroidered Matrix',description:'Binary occupancy / Fixed elements',settings:{algorithm:'Binary Matrix',shape:'Rounded Square',color:'#e96a99',colorMode:'Monochrome',size:.72,spacing:7,threshold:.34}},
  {name:'Organic Signal',description:'Variable density / Controlled randomness',settings:{}},
  {name:'Print Artifact',description:'Analog grain / High contrast',settings:{algorithm:'Organic Halftone',color:'#eee5d0',colorMode:'Monochrome',spacing:5,bw:true,grain:.27,jitter:.44,contrast:1.6}},
  {name:'Digital Constellation',description:'Sparse field / Four-point stars',settings:{algorithm:'Variable Halftone',shape:'Four-point Star',color:'#d4c2ff',colorMode:'Monochrome',spacing:9,threshold:.23,size:1.35}}
]
export function applyPreset(index,current=defaults){
  const next={...defaults,...presets[index].settings}
  for(const key of ['x','y','scale','rotation','flipX','flipY','hidden','fit','ratio','canvasWidth','canvasHeight','mask','maskThreshold','softness','key','tolerance','invertMask','edge'])
    next[key]=current[key]
  return next
}
