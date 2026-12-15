import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {test,expect,launch,start,real,shots} from './desktop'

const out=shots('stability')
const example=readFileSync('tests/fixtures/fenwick.cpp','utf8').trimEnd()
const long=['void f() {',...Array.from({length:60},(_,i)=>'    x('+i+');'),'}'].join('\n')

test('括号可选可点，空位和漏字不叠字，退格露出原位提示',async({w})=>{
  await start(w,'f(x);')
  await w.keyboard.type('f(')
  const pair=w.locator('#input .ghost-pair')
  await expect(pair).toHaveText(')')
  await expect(w.locator('#input .ghost-source')).toHaveCount(1)
  const row=w.locator('.ghost-row[data-line="1"]')
  await expect(row).toHaveText('x);')
  await w.waitForTimeout(150)
  await w.screenshot({path:out+'paired.png'})
  await pair.click({position:{x:1,y:10}})
  await w.keyboard.type('x')
  await expect.poll(()=>real(w)).toBe('f(x)')
  await w.keyboard.press('ArrowRight')
  await w.keyboard.type(';')
  await expect(w.locator('.success')).toBeVisible()
  await w.locator('.result [data-do=back]').click()
  await start(w,'return x;')
  await w.keyboard.type('retx')
  await expect(w.locator('.wrong')).toHaveText('x')
  await expect(row).toHaveText('rn x;')
  await w.keyboard.press('Backspace')
  await expect(row).toHaveText('urn x;')
  await w.keyboard.type('rn x;')
  await expect(w.locator('.missing-cell')).toHaveCount(1)
  await expect(w.locator('.wrong')).toHaveCount(0)
  await expect(row).toHaveText('')
  await w.screenshot({path:out+'omission.png'})
  await w.keyboard.press('Home')
  for(let i=0;i<3;i++)await w.keyboard.press('ArrowRight')
  await w.keyboard.type('u')
  await expect(w.locator('.success')).toBeVisible()
})

for(const width of [1440,960])test(width+' 先搭 f(); 再逐格选择闭合符和分号，回填后完成',async()=>{
  const {w,electron}=await launch()
  try{
    if(width===960)await electron.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(960,640))
    await start(w,'f(x);')
    await w.keyboard.type('f(')
    await w.keyboard.press('ArrowRight')
    await w.keyboard.type(';')
    await expect.poll(()=>real(w)).toBe('f();')
    const selected=w.locator('#input .ghost-selected')
    await w.keyboard.press('Shift+ArrowLeft')
    await w.waitForTimeout(120)
    await w.screenshot({path:out+width+'-select-tail.png'})
    await expect(selected).toHaveText(';')
    await expect(selected).toHaveClass(/ghost-head-start/)
    await expect(w.locator('.ghost-row .ghost-inline')).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
    await expect(w.locator('#input .selected-text').first()).toBeHidden()
    await expect(w.locator('#input .cursors-layer').first()).toHaveCSS('opacity','0')
    await w.keyboard.press('ArrowLeft')
    await w.keyboard.press('Shift+ArrowLeft')
    await expect(selected).toHaveText(')')
    await expect(selected).toHaveClass(/ghost-head-start/)
    await w.screenshot({path:out+width+'-select-pair.png'})
    await w.keyboard.press('Shift+ArrowLeft')
    await expect(w.locator('#input .ghost-real-selected')).toHaveText('(')
    await expect(selected).toHaveText(')')
    await w.keyboard.press('Shift+ArrowRight')
    await w.keyboard.press('ArrowLeft')
    await expect(w.locator('#input .cursors-layer').first()).toHaveCSS('opacity','1')
    await w.keyboard.type('x')
    await expect(w.locator('.success')).toBeVisible()
    await expect(w.locator('#acc')).toHaveText('100.0%')
  }finally{await electron.close()}
})

test('if 条件和代码块均保留独立的自动配对，先写块再补条件',async({w})=>{
  await start(w,'if(x) {\n    y();\n}')
  await w.keyboard.type('if(')
  await w.keyboard.press('ArrowRight')
  await w.keyboard.type(' {')
  await w.keyboard.press('Enter')
  await expect(w.locator('.ghost-row[data-line="1"]')).toHaveText('x) {')
  await expect(w.locator('.ghost-row .ghost-pair')).toHaveText([')','}'])
  await w.screenshot({path:out+'condition.png'})
  await w.keyboard.type('y(')
  await w.keyboard.press('ArrowRight')
  await w.keyboard.type(';')
  await w.keyboard.press('Control+Home')
  for(let i=0;i<3;i++)await w.keyboard.press('ArrowRight')
  await w.keyboard.type('x')
  await expect(w.locator('.success')).toBeVisible()
  await expect(w.locator('#acc')).toHaveText('100.0%')
})

test('多行右大括号只显示在目标行，能手动浏览后返回真实光标',async({w})=>{
  await start(w,'void f() {\n    int a;\n    int b;\n}')
  await w.keyboard.type('void f() {')
  await w.keyboard.press('Enter')
  await expect(w.locator('.ghost-row[data-line="4"] .ghost-pair')).toHaveText('}')
  await expect(w.locator('.ghost-row[data-line="3"]')).toContainText('int b;')
  await w.screenshot({path:out+'block.png'})
  await w.locator('[data-do=back]').click()
  await start(w,long)
  await w.keyboard.type('void f() {')
  await w.keyboard.press('Enter')
  const thumb=await w.locator('#input .scrollbar.vertical .slider').first().boundingBox()
  await w.mouse.move(thumb!.x+5,thumb!.y+10)
  await w.mouse.down()
  await w.mouse.move(thumb!.x+5,844,{steps:8})
  await w.mouse.up()
  await expect(w.locator('.ghost-row[data-line="62"] .ghost-pair')).toBeInViewport()
  await w.screenshot({path:out+'long-end.png'})
  await w.keyboard.type('x')
  await expect(w.locator('#input .cursors-layer .cursor').first()).toBeInViewport()
})

test('Enter 后停在新缩进位置，长后缀不会把视口拉到底部',async()=>{
  const {w,electron}=await launch()
  try{
    await electron.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(960,640))
    await start(w,long)
    await w.keyboard.type('void f() {')
    await w.waitForTimeout(180)
    await w.evaluate(()=>{
      const samples:number[]=[]
      Object.assign(window,{samples})
      const start=performance.now()
      const check=()=>{
        const first=document.querySelector<HTMLElement>('.ghost-row[data-line="1"]')
        samples.push(first?.getBoundingClientRect().top??-1)
        if(performance.now()-start<260)requestAnimationFrame(check)
      }
      requestAnimationFrame(check)
    })
    await w.keyboard.press('Enter')
    await w.waitForTimeout(360)
    await w.screenshot({path:out+'enter.png'})
    const caret=await w.locator('#input .cursors-layer .cursor').first().boundingBox()
    console.log('Caret after Enter',caret)
    expect(caret).not.toBeNull()
    expect(caret!.y).toBeGreaterThan(44)
    expect(caret!.y).toBeLessThan(190)
    const samples:number[]=await w.evaluate(()=>Reflect.get(window,'samples'))
    console.log('First row during Enter',samples)
    expect(samples.length).toBeGreaterThan(1)
    expect(Math.min(...samples)).toBeGreaterThan(44)
    await expect.poll(()=>real(w)).toBe('void f() {\n    \n}')
    await w.mouse.move(460,320)
    const last=w.locator('.ghost-row[data-line="62"] .ghost-pair')
    const reached=[]
    for(let n=0;n<48;n++){
      await w.mouse.wheel(0,520)
      await w.waitForTimeout(40)
      reached.push(await w.locator('.ghost-row').evaluateAll(rows=>Math.max(...rows.map(row=>Number(row.getAttribute('data-line'))))))
      const rect=await last.first().evaluateAll(nodes=>nodes[0]?.getBoundingClientRect().bottom)
      if(rect&&rect<600)break
    }
    console.log('Wheel, last rendered line',reached)
    await w.mouse.wheel(0,520)
    await w.waitForTimeout(200)
    await expect(last).toBeInViewport()
    await expect(last).toHaveText('}')
    await expect(w.locator('#input .ghost-pair')).toHaveCount(1)
    await w.screenshot({path:out+'960-end.png'})
    await w.keyboard.type('x')
    await expect(w.locator('#input .cursors-layer .cursor').first()).toBeInViewport()
    // Monaco virtualizes the first line if it is just above the viewport.
    await expect.poll(()=>real(w)).toMatch(/(?:^|\n)    x\n}$/)
    await w.screenshot({path:out+'960-return.png'})
    await w.keyboard.press('Control+Home')
    await expect.poll(()=>real(w)).toBe('void f() {\n    x\n}')
  }finally{await electron.close()}
})

test('两种顺打误键纠正后准确率一致，明确错键也应被强制纠错阻止',async({w})=>{
  const scores=[]
  for(const bad of ['x','z']){
    await start(w,'return x;')
    await w.keyboard.type('ret'+bad,{delay:35})
    await w.waitForTimeout(100)
    await w.screenshot({path:out+'ret'+bad+'.png'})
    await w.keyboard.press('Backspace')
    await w.keyboard.type('urn x;')
    await expect(w.locator('.success')).toBeVisible()
    scores.push(await w.locator('#acc').innerText())
    await w.locator('.result [data-do=back]').click()
  }
  console.log('Scores for x and z',scores)
  expect.soft(scores).toEqual(['90.0%','90.0%'])
  await w.locator('[data-do="feedback:block"]').click()
  await start(w,'return x;')
  await w.keyboard.type('retx')
  await expect.poll(()=>real(w)).toBe('ret')
})

test('左右和上下分栏的同一个错键保持原位，纠正后得到相同准确率',async({w})=>{
  for(const layout of ['columns','rows']){
    await w.locator('[data-do="layout:'+layout+'"]:visible').first().click()
    await start(w,'return x;')
    await w.keyboard.type('retx')
    await expect(w.locator('#input .wrong')).toHaveText('x')
    await w.keyboard.press('Backspace')
    await w.keyboard.type('urn x;')
    await expect(w.locator('.success')).toBeVisible()
    await expect(w.locator('#acc')).toHaveText('90.0%')
    await w.locator('.result [data-do=back]').click()
  }
})

test('合成帧中第一行连续输入不清空其余幽灵',async()=>{
  const {w,electron}=await launch()
  try{
    await start(w,example)
    await w.waitForTimeout(400)
    await electron.evaluate(({BrowserWindow})=>{
      const wc=BrowserWindow.getAllWindows()[0].webContents
      const counts:number[]=[]
      Object.assign(globalThis,{ghostCounts:counts})
      wc.beginFrameSubscription(false,(image)=>{
        const pixels=image.crop({x:220,y:145,width:565,height:635}).toBitmap()
        let n=0
        for(let i=0;i<pixels.length;i+=4){
          const a=pixels[i],g=pixels[i+1],b=pixels[i+2]
          if(Math.abs(g-91)<=3&&Math.abs(Math.max(a,b)-104)<=3&&Math.abs(Math.min(a,b)-84)<=3)n++
        }
        counts.push(n)
      })
    })
    await w.keyboard.type('struct Fenwick ',{delay:125})
    await w.waitForTimeout(180)
    const counts=await electron.evaluate(({BrowserWindow})=>{
      BrowserWindow.getAllWindows()[0].webContents.endFrameSubscription()
      return (globalThis as typeof globalThis&{ghostCounts:number[]}).ghostCounts
    })
    mkdirSync(out,{recursive:true})
    const report={frames:counts.length,blank:counts.filter(n=>!n).length,counts}
    console.log('Unchanged suffix pixels',report)
    writeFileSync(out+'frames.json',JSON.stringify(report))
    expect(report.frames).toBeGreaterThanOrEqual(8)
    expect(report.blank).toBe(0)
    expect(Math.min(...counts)).toBeGreaterThan(Math.max(...counts)*.9)
  }finally{await electron.close()}
})
