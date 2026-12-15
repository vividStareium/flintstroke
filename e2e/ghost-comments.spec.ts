import { test, expect, start, real, shots, smallWindow } from './desktop'
import type { Page } from '@playwright/test'

const demo =
  'struct Demo {\n    // Process one value\n    void run() { // entry\n        f(g(xx));\n    }\n};'
const clean = 'struct Demo {\n    void run() {\n        f(g(xx));\n    }\n};'
const shot = async (w: Page, name: string) => {
  await w.mouse.move(2, 40)
  await w.waitForTimeout(170)
  await w.screenshot({ path: shots('ghost-comments') + name + '.png' })
}
const click = (w: Page, cmd: string) =>
  w
    .locator('[data-do="' + cmd + '"]:visible')
    .first()
    .click()
const toggle = (w: Page) => w.locator('#practiceComments')
const row = (w: Page, n: number) => w.locator('.ghost-row[data-line="' + n + '"]')
const focus = (w: Page) => expect(w.locator('#input .monaco-editor.focused')).toBeVisible()
async function demoStart(w: Page) {
  await w.keyboard.type('struct Demo {')
  await w.keyboard.press('Enter')
  await w.keyboard.type('void run() {')
  await w.keyboard.press('Enter')
}
test('跳过整行和尾注，从嵌套括号到成绩、重练，保留原文与当次规则', async ({ w }) => {
  const k = w.keyboard
  await w.locator('#title').fill('Demo.cpp')
  await w.locator('#source').fill(demo)
  await expect(toggle(w)).toBeChecked()
  await click(w, 'save')
  await w.locator('#draft .view-lines').waitFor()
  await w.locator('#notice').waitFor({ state: 'hidden' })
  await shot(w, 'library-wide')
  await smallWindow(w)
  await shot(w, 'library')
  await toggle(w).uncheck()
  await expect(w.locator('.version')).toHaveText('v1')
  await expect(w.locator('#size')).toContainText(String(clean.length))
  await shot(w, 'library-off')
  await click(w, 'exercise')
  await expect(w.locator('dialog pre')).toHaveText(clean)
  await w.keyboard.press('Escape')
  await click(w, 'start')
  await focus(w)
  await demoStart(w)
  await k.type('f(g(')
  await shot(w, 'training')
  await expect.poll(() => real(w)).toBe(clean.replace('xx));', '))').slice(0, -1))
  await expect(row(w, 3)).toHaveText('xx));')
  await expect(row(w, 3).locator('.ghost-pair')).toHaveText([')', ')'])
  await expect(row(w, 3).locator('.ghost-current')).toHaveCount(1)
  await expect(row(w, 3).locator('.ghost-pending')).toHaveText(';')
  await expect(w.locator('#input .reference-comment')).toHaveText(['// Process one value', '// entry'])
  await expect(w.locator('#input .missing-cell,#input .wrong')).toHaveCount(0)
  await expect(row(w, 5)).toHaveText(/;$/)
  await k.type('xx')
  await k.press('ArrowRight')
  await k.press('ArrowRight')
  await k.type(';')
  await k.press('Control+End')
  await k.type(';')
  await expect(w.locator('.success')).toBeVisible()
  const data = await w.evaluate(() => window.desktop.store('state'))
  expect(data.templates[0]).toMatchObject({ text: demo, practiceComments: false, version: 1 })
  expect(data.runs[0]).toMatchObject({
    commentsOmitted: true,
    targetLines: 5,
    targetSize: clean.length,
    acc: 1,
    complete: true,
  })
  await click(w, 'back')
  await expect(toggle(w)).not.toBeChecked()
  await toggle(w).check()
  await click(w, 'start')
  await focus(w)
  await expect(w.locator('#pb,.reference-comment')).toHaveCount(0)
  await expect(row(w, 2)).toContainText('// Process one value')
  await click(w, 'back')
  await click(w, 'go:history')
  await click(w, 'again')
  await focus(w)
  await expect(w.locator('#input .reference-comment')).toHaveCount(2)
  await expect(w.locator('#pb')).toHaveCount(1)
})

test('C、C++ 可配置，其他语言禁用，三语窄窗、纯注释防误启动', async ({ w }) => {
  await smallWindow(w)
  await w.locator('#source').fill('// words\n/* note */')
  await w.locator('#program').selectOption('c')
  await toggle(w).uncheck()
  await expect(w.locator('#size')).toContainText('只有注释')
  await w.keyboard.press('Control+Enter')
  await expect(w.locator('#source')).toBeVisible()
  await w.locator('#program').selectOption('python')
  await expect(toggle(w)).toBeChecked()
  await expect(toggle(w)).toBeDisabled()
  await shot(w, 'disabled')
  await w.locator('#program').selectOption('cpp')
  await expect(toggle(w)).not.toBeChecked()
  await toggle(w).check()
  for (const lang of ['ru', 'en', 'zh-CN']) {
    await w.locator('.language-switch').click()
    await w.locator('[data-language="' + lang + '"]').click()
    await expect(toggle(w)).toBeChecked()
    await shot(w, lang)
    const fits = await w
      .locator('#meta .row')
      .last()
      .evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          new Set([...el.children].map((c) => Math.round(c.getBoundingClientRect().y / 4))).size <= 2,
      )
    expect(fits).toBe(true)
  }
})

test('分栏注释只在参考侧，行中块注移尾，默写不泄露', async ({ w }) => {
  const sample = demo.replace('        f(', '        int x = /* seed */ 0;\n        f(')
  await toggle(w).uncheck()
  await click(w, 'layout:columns')
  await start(w, sample)
  await demoStart(w)
  await w.keyboard.type('int x = 0;')
  await w.keyboard.press('Enter')
  await w.keyboard.type('f(g(')
  await shot(w, 'split')
  await expect(w.locator('#target .reference-comment')).toHaveCount(3)
  await expect(w.locator('#input .reference-comment')).toHaveCount(0)
  await expect.poll(() => real(w)).not.toContain('seed')
  await click(w, 'back')
  await expect(toggle(w)).not.toBeChecked()
  await click(w, 'mode:recall')
  await click(w, 'start')
  await focus(w)
  await shot(w, 'recall')
  await expect(w.locator('.ghost-reference,#target,.reference-comment')).toHaveCount(0)
  await expect(w.locator('body')).not.toContainText('Process one value')
})

test('末行误按 Tab 和空格仍能看到真实大括号', async ({ w }) => {
  await smallWindow(w)
  await start(w, '{\n    abcdef();\n}')
  const k = w.keyboard
  await k.type('{')
  for (const key of ['Enter', 'Control+End', 'ArrowLeft', 'Tab']) await k.press(key)
  await shot(w, 'tab')
  await expect.poll(() => real(w)).toBe('{\n\n    }')
  const last = w.locator('#input .view-lines .view-line').last()
  await expect(last.locator('.ghost-source')).toHaveCount(0)
  await k.press('Backspace')
  await k.press('Space')
  await expect.poll(() => real(w)).toBe('{\n\n }')
  await expect(last.locator('.ghost-source')).toHaveCount(0)
})

// A synthetic tree exercise, mirroring the five inline comments, nested
// subscripts and final method/struct of the reported 49-line case.

const rows = [
  'struct Demo {',
  '    int n;',
  '    vector<vector<int>> box, adj;',
  '    vector<int> lg, dep;',
  '    Demo(int n) {',
  '        this->n = n;',
  '        adj.resize(n + 1);',
  '        box.resize(n + 1, vector<int>(20));',
  '        lg.resize(n + 1);',
  '        dep.resize(n + 1);',
  '        for (int i = 1; i <= n; i++) { // table',
  '            lg[i] = lg[i - 1] + (1 << lg[i - 1] == i);',
  '        }',
  '    }',
  '    void add(int u, int v) { // edge',
  '        adj[u].push_back(v);',
  '        adj[v].push_back(u);',
  '    }',
  '    void dfs(int u, int fa) {',
  '        box[u][0] = fa; // parent',
  '        dep[u] = dep[fa] + 1;',
  '        for (int j = 1; j <= lg[dep[u]]; j++) {',
  '            box[u][j] = box[box[u][j - 1]][j - 1];',
  '        }',
  '        for (auto v : adj[u]) {',
  '            if (v == fa) continue;',
  '            dfs(v, u);',
  '        }',
  '    }',
  '    int ask(int a, int b) {',
  '        if (dep[a] < dep[b]) swap(a, b);',
  '        while (dep[a] > dep[b]) {',
  '            a = box[a][lg[dep[a] - dep[b]] - 1];',
  '        }',
  '        if (a == b) return a;',
  '        for (int j = lg[dep[a]] - 1; j >= 0; j--) {',
  '            if (box[a][j] == box[b][j]) continue;',
  '            a = box[a][j];',
  '            b = box[b][j];',
  '        }',
  '        return box[a][0];',
  '    }',
  '    int dist(int a, int b) { // length',
  '        return dep[a] + dep[b] - 2 * dep[ask(a, b)];',
  '    }',
  '    void init(int root = 1) { // setup',
  '        dfs(root, 0);',
  '    }',
  '};',
]

for (const include of [true, false])
  test('49 行多层下标及收尾，练习注释 ' + include, async ({ w }) => {
    test.setTimeout(100_000)
    const k = w.keyboard
    await smallWindow(w)
    if (!include) await toggle(w).uncheck()
    await start(w, rows.join('\n'))
    const blocks: boolean[] = []
    const suffix = include ? 'on' : 'off'
    for (let n = 1; n <= rows.length; n++) {
      const line = (include ? rows[n - 1] : rows[n - 1].replace(/ \/\/.*/, '')).trim()
      if (line[0] === '}') {
        await k.press(blocks.pop() ? 'Enter' : 'ArrowDown')
        await k.press('End')
        if (n === 49) await k.type(';')
        continue
      }
      if (n !== 1) await k.press('Enter')
      if (n === 17 && include) await k.press('Tab')
      if (line.includes('{')) blocks.push(line.includes('//'))
      if ([23, 33].includes(n)) {
        const point = line.indexOf(']]') - 1
        await k.type(line.slice(0, point))
        await shot(w, 'index-' + n + '-' + suffix)
        await expect(row(w, n).locator('.ghost-pair')).toHaveText(n === 23 ? [']', ']'] : [']', ']', ']'])
        await expect(row(w, n).locator('.missing-cell')).toHaveCount(0)
        await expect(row(w, n)).toHaveText(n === 23 ? '1]][j - 1];' : 'b]] - 1];')
        await k.type(line.slice(point))
      } else await k.type(line)
      if (n === 10) {
        await shot(w, 'early-' + suffix)
        await expect(w.locator('#input .cursors-layer .cursor').first()).toBeInViewport()
        await expect(row(w, 49)).not.toBeInViewport()
      }
      if (n === 47) {
        await shot(w, 'end-' + suffix)
        for (const line of [47, 48, 49]) {
          const rect = await row(w, line).boundingBox()
          expect(rect!.y + rect!.height).toBeLessThanOrEqual(597)
        }
        await expect(row(w, 49)).toContainText(';')
        await expect(w.locator('#input .wrong')).toHaveCount(0)
      }
    }
    await expect(w.locator('.success')).toBeVisible()
    await shot(w, 'finished-' + suffix)
  })

test('长模板最后连续四个闭合行在两种视口都完整可见', async ({ w }) => {
  test.setTimeout(60_000)
  const body = [...Array(40)].map(() => '    x++;')
  const lines = [
    'struct Demo {',
    ...body,
    '    void run() {',
    '        if (ok) {',
    '            if (ok) {',
    '                dfs(i, 0);',
    '            }',
    '        }',
    '    }',
    '};',
  ]
  await smallWindow(w)
  await start(w, lines.join('\n'))
  for (const [n, line] of lines.slice(0, 45).entries()) {
    if (n) await w.keyboard.press('Enter')
    await w.keyboard.type(line.trim())
  }
  for (const [width, height] of [
    [960, 640],
    [1440, 900],
  ]) {
    await w.setViewportSize({ width, height })
    await shot(w, 'four-' + width)
    const caret = await w.locator('#input .cursors-layer .cursor').first().boundingBox()
    const box = await w.locator('#input').boundingBox()
    const end = await row(w, 49).boundingBox()
    console.log({ width, caret, box, end })
    expect(caret!.y).toBeGreaterThanOrEqual(box!.y)
    expect(end!.y + end!.height).toBeLessThanOrEqual(box!.y + box!.height)
    await expect(row(w, 49).locator('.ghost-pending')).toHaveText(';')
    // Monaco recycles rows after resizing. DOM order can differ from screen order.
    const visible = await w.locator('#input .view-lines .ghost-solid').evaluateAll((nodes) =>
      nodes
        .filter((node) => node.textContent === '}')
        .map((node) => ({
          y: node.closest('.view-line')!.getBoundingClientRect().y,
          color: getComputedStyle(node).color,
        }))
        .sort((a, b) => a.y - b.y),
    )
    console.log('Visible closing braces', visible)
    expect(visible).toHaveLength(4)
    expect(visible.every((c) => c.color === 'rgb(220, 226, 236)')).toBe(true)
    expect(Math.abs(visible.at(-1)!.y - end!.y)).toBeLessThan(3)
    await expect(w.locator('#input .wrong')).toHaveCount(0)
  }
  await w.keyboard.press('Control+End')
  await w.keyboard.type(';')
  await expect(w.locator('.success')).toBeVisible()
})

test('宽松模式空格不同也不会吞掉或多画嵌套闭符', async ({ w }) => {
  await click(w, 'loose:yes')
  for (const [target, input] of [
    ['f( g( xx ));', 'f(g('],
    ['f(g(xx));', 'f(  g(  '],
  ]) {
    await start(w, target)
    await w.keyboard.type(input)
    await expect(row(w, 1).locator('.ghost-pair')).toHaveText([')', ')'])
    await shot(w, input.includes(' ') ? 'loose-extra' : 'loose-fewer')
    await expect.poll(() => row(w, 1).evaluate((n) => n.textContent?.replace(/\s/g, ''))).toBe('xx));')
    await w.keyboard.type('xx')
    await w.keyboard.press('ArrowRight')
    await w.keyboard.press('ArrowRight')
    await w.keyboard.type(';')
    await expect(w.locator('.success')).toBeVisible()
    await click(w, 'back')
  }
})

test('跳过开头和多行注释，复制和撤销不带背景，原始选段可切换', async ({ w }) => {
  await w.locator('#source').fill('// header\nf(x); // tail\n/* block\n   label */\ng(y);\n// end')
  await toggle(w).uncheck()
  await click(w, 'scope:part')
  await w.locator('#lo').fill('3')
  await w.locator('#hi').fill('4')
  await expect(w.locator('#size')).toContainText('只有注释')
  await expect(w.locator('[data-do=start]').first()).toBeDisabled()
  await click(w, 'scope:all')
  await click(w, 'start')
  await focus(w)
  await w.keyboard.type('f(x);')
  await w.keyboard.press('Enter')
  await w.keyboard.type('g(')
  await expect.poll(() => real(w)).toBe('f(x);\ng()')
  await expect(w.locator('.reference-comment')).toHaveCount(5)
  await shot(w, 'block')
  for (const line of [1, 2]) {
    const realRow = await w
      .locator('#input .view-line')
      .nth(line - 1)
      .boundingBox()
    const ghostRow = await row(w, line).boundingBox()
    expect(Math.abs(realRow!.y - ghostRow!.y)).toBeLessThan(2)
  }
  for (const key of ['Control+a', 'Control+c', 'Control+End', 'Control+v']) await w.keyboard.press(key)
  await expect.poll(() => real(w)).toBe('f(x);\ng()f(x);\ng()')
  await w.keyboard.press('Control+z')
  await expect.poll(() => real(w)).toBe('f(x);\ng()')
  await w.keyboard.press('Control+End')
  await w.keyboard.press('ArrowLeft')
  await w.keyboard.type('y')
  await w.keyboard.press('ArrowRight')
  await w.keyboard.type(';')
  await expect(w.locator('.success')).toBeVisible()
})
