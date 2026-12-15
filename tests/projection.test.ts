import {expect,it} from 'vitest'
import {align} from '../src/match'
import {project} from '../src/projection'

function layout(target:string,real:string){
  return project(target,real,align(target,real,real.length))
}
it('配对和随后的实分号一起投到各自位置，坐标可逆',()=>{
  const {moves,holes}=layout('f(x);','f();')
  expect(moves.map(m=>[m.at,m.target,m.text])).toEqual([[2,3,');']])
  expect(holes).toHaveLength(0)
})
it('嵌套配对不挤占下一层，漏字和普通替换都不能投影',()=>{
  expect(layout('f(g(x), y);','f(g());').moves.map(m=>[m.at,m.target,m.text])).toEqual([[4,5,')'],[5,9,');']])
  expect(layout('return x;','retrn x;')).toEqual({moves:[],holes:[3]})
  expect(layout('return x;','retx')).toEqual({moves:[],holes:[]})
})
it('有其他实字冲突的行优先显示真实字符',()=>{
  expect(layout('f(x);','f()abc').moves).toEqual([])
})
it('连续搭框架时灰色的条件留空，已知的开括号不画第二次',()=>{
  for(const text of ['if() {}','if() {\n    \n}']){
    expect(layout('if(x) {\n    y();\n}',text).moves.map(m=>m.text)).toEqual([') {','}'])
  }
})
