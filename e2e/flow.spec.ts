import {test,expect,start,real,shots} from './desktop'
test('从粘贴模板开始，修改、暂停、完成和更换模板',async({w})=>{
  const k=w.keyboard
  const t='int lowbit(int x) {\n    return x & -x;\n}'
  await start(w,t)
  await k.type('int lowbit(int x) {',{delay:80})
  await k.press('Enter')
  await k.type('return x *',{delay:100})
  await k.press('Backspace')
  await k.press('Escape')
  await w.getByRole('button',{name:/继续训练/}).click()
  await k.type('& -x;',{delay:80})
  await expect(w.locator('.success')).toBeVisible()
  await w.screenshot({path:shots('M2')+'short-result-actual.png'})
  await w.getByRole('button',{name:'重新训练'}).click()
  await w.keyboard.type('int')
  await expect.poll(()=>real(w)).toBe('int')
  await w.getByRole('button',{name:/更换模板/}).click()
  await expect(w.getByLabel('模板内容')).toHaveValue(t)
  await start(w,'x;')
  await k.type('x;')
  await expect(w.locator('.success')).toBeVisible()
})
