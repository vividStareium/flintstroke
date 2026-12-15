import { expect, it } from 'vitest'
import { extract, parseImports, revision } from '../src/templates'
import { equivalent } from '../src/cpp'
it('只清理外围空白并保存独立版本和行号', () => {
  const original = '\r\n    void f() {  \r\n        foo();\r\n    }\r\n'
  const a = revision({ name: 'F', text: original, category: '树', tags: ['函数', '函数'] })
  const b = revision({ ...a, text: 'x;' }, a)
  expect(a.text).toBe(original)
  expect(a.tags).toEqual(['函数'])
  expect(b.version).toBe(2)
  expect(b.id).toBe(a.id)
  expect(extract(a.text, 2, 4)).toBe('void f() {\n    foo();\n}')
  expect(extract(a.text, 3, 3)).toBe('foo();')
  expect(() => extract(a.text, 3, 9)).toThrow()
})
it('Markdown 按声明语言导入，保留分类和原文', () => {
  const source = ['# 数学', '~~~cpp', 'int g;', '~~~', '```python', 'print(3)', '```'].join('\n')
  const rows = parseImports([{ name: '数学.md', category: '模板', text: source }])
  expect(rows.map((r) => r.language)).toEqual(['cpp', 'python'])
  expect(rows[0].text.trim()).toBe('int g;')
  expect(rows[0].category).toBe('模板')
})
it('宽松模式保留标识符、运算符、字面量及换行', () => {
  for (const [a, b] of [
    ['a + +b', 'a++b'],
    ['"x  y"', '"x y"'],
    ['int a', 'inta'],
    ['return x;', 'return\nx;'],
    ['R"(a b)"', 'R"(ab)"'],
    ['/ / hi', '// hi'],
    ['1 2', '12'],
  ])
    expect(equivalent(a, b)).toBe(false)
  expect(equivalent('for(int i=0;i<n;i++)', ' for ( int i = 0; i < n; i++ )')).toBe(true)
  expect(equivalent('a +  b;\r\n', 'a+b;')).toBe(true)
})
it('unregistered UTF-8 code falls back to text without swallowing exercise files or binary data', () => {
  const rows = parseImports([
    { name: 'test.lua', category: '', text: 'print(2)' },
    { name: 'sample.md', category: '', text: '~~~haskell\nmain = print 2\n~~~' },
    { name: 'file.bin', category: '', text: '\0x' },
    { name: 'test.flint', category: '', text: '{}' },
  ])
  expect(rows.map((x) => x.language)).toEqual(['plaintext', 'plaintext'])
  expect(rows[0].text).toBe('print(2)')
})
