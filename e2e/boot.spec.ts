import {test,expect,start,real} from './desktop'
test('空白不能开局，编辑器原生配对、回车和 Tab',async({w})=>{
  await w.getByLabel('模板内容').fill('   ')
  await expect(w.getByRole('button',{name:'开始训练'})).toBeDisabled()
  await start(w,'int a;')
  await w.keyboard.type('{')
  await w.keyboard.press('Enter')
  await expect.poll(()=>real(w)).toBe('{\n    \n}')
  await w.keyboard.type('main')
  await w.keyboard.press('Tab')
  await expect.poll(()=>real(w)).toBe('{\n    main    \n}')
})
