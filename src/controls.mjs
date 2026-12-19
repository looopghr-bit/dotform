export const groups=[
  ['Structure',[
    ['spacing','Spacing','range',2,32,1],['size','Size','range',.1,2,.01],['minimum','Minimum size','range',0,1,.01],
    ['shape','Shape','select','Circle','Square','Rounded Square','Diamond','Cross','Four-point Star','Plus','Horizontal Line','Vertical Line','Ring','Custom SVG'],
    ['shapeRotation','Shape rotation','range',-180,180,1],['gridRotation','Grid rotation','range',-180,180,1],
    ['aspect','Aspect ratio','range',.2,3,.01],['offsetX','Grid offset X','range',-32,32,1],['offsetY','Grid offset Y','range',-32,32,1],
    ['stroke','Line thickness','range',.02,.48,.01],['roundness','Corner radius','range',0,.5,.01]
  ]],
  ['Tonal range',[
    ['brightness','Brightness','range',-1,1,.01],['contrast','Contrast','range',0,3,.01],['gamma','Gamma','range',.1,4,.01],
    ['threshold','Threshold','range',0,.99,.01],['highlights','Highlights','range',-1,1,.01],['shadows','Shadows','range',-1,1,.01],['invert','Dark areas form dots','check'],
    ['curve','Response curve','select','Linear','Soft','High Contrast','Custom Gamma'],
    ['responseGamma','Custom curve gamma','range',.1,4,.01],
    ['bayer','Bayer size','select',2,4,8],['serpentine','Serpentine diffusion','check']
  ]],
  ['Color',[
    ['color','Primary color','color'],['secondary','Secondary color','color'],['colorMode','Color mode','select','Monochrome','Duotone','Original Color','Gradient'],
    ['distribution','Duotone distribution','select','Interpolate','Threshold'],['colorThreshold','Color threshold','range',0,1,.01],
    ['gradientType','Gradient type','select','Linear','Radial'],['gradientAngle','Gradient angle','range',-180,180,1],
    ['gradientStart','Gradient start','range',0,.99,.01],['gradientEnd','Gradient end','range',.01,1,.01],
    ['opacity','Opacity','range',0,1,.01],['blend','Blend mode','select','Normal','Multiply','Screen','Overlay','Soft Light','Hard Light','Difference','Lighten','Darken']
  ]],
  ['Mask',[
    ['mask','Mask mode','select','Alpha','Remove Light','Remove Dark','Color Key','Full Image'],['maskThreshold','Mask threshold','range',0,1,.01],
    ['softness','Mask softness','range',0,.5,.01],['key','Key color','color'],['tolerance','Color tolerance','range',0,1,.01],
    ['invertMask','Invert mask','check'],['edge','Edge preservation','range',0,1,.01]
  ]],
  ['Texture',[
    ['grain','Grain','range',0,1,.01],['jitter','Jitter','range',0,2,.01],['sizeVariation','Size variation','range',0,1,.01],
    ['opacityVariation','Opacity variation','range',0,1,.01],['dropout','Dropout','range',0,1,.01],['roughness','Edge roughness','range',0,1,.01],
    ['seed','Seed','number',0,2147483647,1]
  ]],
  ['Transform',[
    ['x','Position X','range',-1600,1600,1],['y','Position Y','range',-1600,1600,1],['scale','Scale','range',.05,4,.01],
    ['rotation','Rotation','range',-180,180,1],['flipX','Flip horizontal','check'],['flipY','Flip vertical','check'],['hidden','Hide pattern','check'],
    ['ratio','Canvas ratio','select','Original','1:1','4:5','3:4','2:3','9:16','16:9','Custom'],
    ['canvasWidth','Custom width','number',1,8192,1],['canvasHeight','Custom height','number',1,8192,1]
  ]],
  ['Background',[
    ['fit','Background fit','select','Cover','Contain','Original'],['bgBrightness','Brightness','range',0,3,.01],['bgContrast','Contrast','range',0,3,.01],
    ['bgSaturation','Saturation','range',0,3,.01],['bgBlur','Blur','range',0,24,.5],['bgGrain','Grain','range',0,1,.01],['bw','Black & white','check']
  ]]
]
const all=Object.fromEntries(groups.flatMap(([,fields])=>fields).map(field=>[field[0],field]))
export const essential=[
  ['algorithm','Algorithm','select','Variable Halftone','Binary Matrix','Tonal Matrix','Ordered Dithering','Error Diffusion','Organic Halftone'],
  all.shape,all.spacing,all.size,['density','Density','range',0,2,.01],all.threshold,all.color,all.opacity
]
let id=0
export function field([key,label,type,...args]){
  const [min,max,step]=args
  const name=++id, input=`data-key="${key}" aria-label="${label}"`
  const limits=`min="${min}" max="${max}" step="${step}"`
  const numeric=`<input type="number" ${input} ${limits}>`
  const reset=`<button type="button" data-reset="${key}" aria-label="Reset ${label}" title="Reset ${label}">↺</button>`
  const colors=key==='color'?'<datalist id="recent-colors"></datalist>':''
  const widget={
    select:`<select ${input}>${args.map(v=>`<option>${v}</option>`).join('')}</select>`,
    range:`<span class="range-numbers">${numeric}${reset}</span><input type="range" ${input} ${limits}>`,
    number:`<span class="range-numbers">${numeric}${reset}</span>`,
    check:`<input type="checkbox" ${input}>`,
    color:`<span class="color-fields"><input type="color" id="swatch-${name}" ${input}><input type="text" ${input} maxlength="7" ${key==='color'?'list="recent-colors"':''} pattern="#[a-fA-F0-9]{6}"></span>${colors}`
  }
  return `<div class="control ${type==='select'?'select-row':''}" data-field="${key}"><span aria-hidden="true">${label}</span>${widget[type]}</div>`
}
