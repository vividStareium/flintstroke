import {expect,it} from 'vitest'
import {classify,judgment} from '../src/events'
import {align} from '../src/match'

const change=(text:string)=>({rangeOffset:0, rangeLength:0, text})
it('普通错字不因后文有同一个键而漏计，配对后越过括号不扣分',()=>{
  const s='return x;\nint y;'
  for(const letter of ['x','y','z'])expect(judgment(s,'ret',{...change(letter),rangeOffset:3},align(s,'ret',3),letter)).toBe(false)
  expect(judgment('f(x);','f()',{...change(';'),rangeOffset:3},align('f(x);','f()',3),';')).toBe(true)
})
it('多光标与自动闭合一次只算一个手打字符',()=>{
  expect(classify([change('()'),change('()')],'(',undefined)).toMatchObject({manual:1,source:'manual'})
  expect(classify([change('\n    \n')],'Enter',undefined).manual).toBe(1)
  expect(classify([change('ab')],'v','reuse').manual).toBe(0)
  expect(classify([change('(')],'z','undo').manual).toBe(0)
  expect(judgment('()', '', change('()'), align('()','',0),'(')).toBe(true)
  expect(judgment('();','()', change(''),align('();','()',1),'')).toBeUndefined()
})
it('搭框架、先敲另一行、跨行回填不当作错字，明确的错键单独计入',()=>{
  const target='f(x);\nreturn;'
  const m=align(target,'',0)
  for(const key of ['(','\n','r'])expect(judgment(target,'',change(key),m,key)).toBeUndefined()
  expect(judgment(target,'',change('z'),m,'z')).toBe(false)
  expect(judgment(target,'',change('f'),m,'f')).toBe(true)
})
