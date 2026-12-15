import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { align, normalizeStrict } from '../src/match'

const code = readFileSync(new URL('./fixtures/fenwick.cpp', import.meta.url), 'utf8').trimEnd()
const lines = code.split('\n')

it('正在顺打的错字留在输入格，不能借用结尾或另一行的相同字符',()=>{
  for(const [target,bad] of [['return x;','retx'],['return x','retx'],['return x;\nint y;','rety'],['f(abc x);','f(x)']]){
    const at=bad.startsWith('f')?2:3
    const match=align(target,bad,at+1)
    expect(match.wrong).toEqual([{start:at,end:at+1}])
    expect(match.missing.some(g=>g.at===at&&g.target.end>at+1)).toBe(false)
  }
})
it('一处漏字后有连续证据时只标一个缺口，不能把后缀涂红',()=>{
  const result=align('return x;','retrn x;',8)
  expect(result.missing).toEqual([{at:3,target:{start:3,end:4}}])
  expect(result.wrong).toEqual([])
})
it('错字后接自动配对也不能把错字改配到后文',()=>{
  for(const real of ['retx()', 'retx(abc)', 'retx();']){
    expect(align('return x();',real,5).wrong[0]).toEqual({start:3,end:4})
  }
})
it('从另一行开始搭框架时能持续打字，不因首字后又输入第二个字而整行变红',()=>{
  for(const real of ['r','re','ret','return;','\nreturn;']){
    const result=align('f(x);\nreturn;',real,real.length)
    expect(result.wrong).toEqual([])
    expect(result.done).toBe(false)
  }
})
it('首个空参数之后仍按对应开符找到下一个结构的真实闭合位置',()=>{
  const target='if(x) {\n    y();\n}\nz();'
  const real='if() {}'
  expect(align(target,real,6).pairs).toEqual([
    {open:2,at:3,target:4},{open:5,at:6,target:target.indexOf('}')}
  ])
})
it('C++ 带定界符的原始字符串内的引号和右括号不影响外层',()=>{
  const target='void f() {\n  auto s = R"cpp(" } )cpp";\n}'
  expect(align(target,'void f() {}',10).pairs).toEqual([{open:9,at:10,target:target.length-1}])
})
it('已敲出的嵌套结构、方括号和引号回填不借用其它配对',()=>{
  for(const [target,actual] of [['f(g(x), y);','f(g());'],['a[i] + b[j];','a[]'],['puts("text");','puts("")']]){
    const result=align(target,actual,actual.length)
    expect(result.wrong).toEqual([])
    let shown=actual
    for(const g of result.missing.toReversed())shown=shown.slice(0,g.at)+target.slice(g.target.start,g.target.end)+shown.slice(g.at)
    expect(shown).toBe(target)
  }
})
it('配对显示偏移基于开符并保留原生坐标',()=>{
  expect(align('f(x);','f()',2).pairs).toEqual([{open:1,at:2,target:3}])
  expect(align('f(g(x), y);','f(g())',4).pairs).toEqual([
    {open:3,at:4,target:5},{open:1,at:5,target:9}
  ])
  expect(align('return x;','retx',4).pairs).toBeUndefined()
})

it('保留内部缩进、空格及空行，只忽略行尾横向空白和末尾换行', () => {
  expect(normalizeStrict("a  \r\n    b\r\n")).toBe("a\n    b")
  expect(align("a b", "ab", 1).done).toBe(false)
  expect(align("a\n\nb", "a\nb", 2).done).toBe(false)
  expect(align('x;', 'x; \t\r\n', 2).done).toBe(true)
  expect(align('  ', '', 0).done).toBe(false)
})

it('跳回自动闭合的括号内补完，不要求光标在末尾', () => {
  expect(align("f(x);", "f();", 2).missing).toEqual([{ at: 2, target: { start: 2, end: 3 } }])
  expect(align("f(x);", "f(x);", 3).done).toBe(true)
})

it('Fenwick 目标第 8、10、17、18 行按实际配对定位', () => {
  const before = code.slice(0, code.indexOf(' & -i'))
  const actual = before + ')\n    }\n}'
  const m = align(code, actual, before.length)
  expect(m.pairs?.map(p=>code.slice(0,p.target).split('\n').length)).toEqual([8,10,18])
  const ghost = (line: number, fragment: string) => {
    const offset = lines.slice(0, line - 1).join('\n').length + 1 + lines[line - 1].indexOf(fragment)
    return m.missing.some(({target}) => target.start <= offset && offset < target.end)
  }
  expect(m.wrong).toEqual([])
  expect(ghost(8, ' & -i')).toBe(true)
  expect(ghost(8, ')')).toBe(false)
  expect(ghost(10, '}')).toBe(false)
  expect(ghost(17, '}')).toBe(true)
  expect(ghost(18, '}')).toBe(false)
  expect(ghost(18, ';')).toBe(true)
  let shown = actual
  for (const {at, target} of m.missing.slice().reverse())
    shown = shown.slice(0, at) + code.slice(target.start, target.end) + shown.slice(at)
  expect(shown).toBe(code)
})

it('重复行与注释字符串不带偏外层右括号', () => {
  const target = 'f(){\n  puts("}"); // }\n  x();\n  x();\n}\ng(){}'
  const m = align(target, 'f(){}', 4)
  expect(m.missing.map(x => [x.at, target.slice(x.target.start, x.target.end)])).toEqual([
    [4, '\n  puts("}"); // }\n  x();\n  x();\n'], [5, '\ng(){}'],
  ])
})

it('替换单个错误后，撤销再重做不遗留错误', () => {
  const initial = align('return x & -x;', 'return x * -x;', 10)
  expect(initial.wrong).toEqual([{start:9,end:10}])
  const fixed = align('return x & -x;', 'return x & -x;', 10, initial)
  expect(fixed).toEqual({ done:true, missing:[], wrong:[] })
  expect(align('return x & -x;', 'return x * -x;', 10, fixed)).toEqual(initial)
})
