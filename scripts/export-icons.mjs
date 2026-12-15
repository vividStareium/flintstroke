// Rasterize the checked-in vector originals at each Windows display size,
// keeping transparent corners. The desktop app ships with the output only.
import {readFileSync,writeFileSync} from 'node:fs'
import {chromium} from '@playwright/test'
import {iconSizes,windowsIcon} from './windows-brand.mjs'

const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage()
  for(const name of ['icon','mark']){
    const svg=readFileSync('brand/'+name+'.svg','utf8')
    const data='data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')
    const frames=new Map()
    for(const size of name==='icon'?[...iconSizes,512,1024]:[512]){
      const png=await page.evaluate(async({data,size})=>{
        const image=new Image()
        image.src=data
        await image.decode()
        const canvas=document.createElement('canvas')
        canvas.width=canvas.height=size
        const ctx=canvas.getContext('2d')
        ctx.drawImage(image,0,0,size,size)
        const a=ctx.getImageData(0,0,size,size).data
        if(a[3]!==0||!a.some((v,i)=>i%4===3&&v===255))throw Error('Check icon transparency at '+size)
        return canvas.toDataURL('image/png').split(',')[1]
      },{data,size})
      const frame=Buffer.from(png,'base64')
      frames.set(size,frame)
      if(size===512||size===1024)writeFileSync('brand/'+name+'-'+size+'.png',frame)
    }
    if(name==='icon')writeFileSync('brand/icon.ico',windowsIcon(frames))
    console.log(name,[...frames.keys()].join(', '))
  }
}finally{await browser.close()}
