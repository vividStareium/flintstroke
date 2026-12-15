import { tr } from '../i18n'
// All examples are fixed. There is no link from the scratch editor to this module.
import { defaults, revision } from '../templates'
import { baseline, recommend, weights } from '../schedule'
import type { AppState } from '../records'

export const samples = (
  [
    [
      'prefix',
      'fenwick',
      'int query(int x) {\n    int res = 0;\n    for (; x; x -= x & -x) res += tr[x];\n    return res;\n}',
    ],
    [
      'add',
      'fenwick',
      'void add(int x, int delta) {\n    for (; x <= n; x += x & -x)\n        tr[x] += delta;\n}',
    ],
    [
      'power',
      'numberTheory',
      'long long power(long long a, int b) {\n    long long ans = 1;\n    while (b) {\n        if (b & 1) ans = ans * a % mod;\n        a = a * a % mod;\n        b >>= 1;\n    }\n    return ans;\n}',
    ],
    [
      'binary',
      'basic',
      'int lower(int v) {\n    int l = 0, r = n;\n    while (l < r) {\n        int m = (l + r) / 2;\n        if (a[m] < v) l = m + 1;\n        else r = m;\n    }\n    return l;\n}',
    ],
  ] as const
).map(([name, category, text]) => ({
  ...revision({ name, category, text }),
  get name() {
    return tr(`tour.${name}`)
  },
  get category() {
    return tr(`tour.${category}`)
  },
}))
export type ExampleKey = { name: string; n: number; median: number; p90: number; miss: number }
export const stats = [
  ['X', 12, 240, 327, 1],
  ['I', 29, 183, 240, 1],
  [';', 38, 161, 217, 1],
  ['A', 48, 115, 150, 0],
  ['T', 50, 94, 136, 1],
  ['R', 28, 88, 108, 0],
  ['N', 44, 80, 103, 0],
  ['S', 12, 69, 93, 0],
  ['E', 33, 76, 110, 0],
  ['D', 10, 101, 145, 0],
  ['O', 40, 78, 115, 0],
  ['L', 34, 109, 132, 1],
  ['F', 22, 110, 141, 0],
  ['B', 36, 121, 164, 1],
  ['U', 15, 87, 153, 0],
  ['V', 13, 113, 155, 0],
].map(([name, n, median, p90, miss]) => ({ name, n, median, p90, miss })) as ExampleKey[]

export const groups = [
  stats,
  [
    ['Shift + 9', 19, 211, 292, 1],
    ['Shift + 0', 15, 168, 203, 0],
    ['Shift + 7', 12, 148, 172, 0],
    ['Shift + =', 14, 111, 131, 0],
  ],
  [
    ['X → ;', 12, 411, 510, 1],
    ['I + +', 16, 329, 361, 1],
    ['I N T', 41, 240, 282, 0],
    ['F O R', 13, 206, 270, 0],
  ],
  [
    ['→ ; Enter', 18, 386, 441, 1],
    ['Enter Tab', 12, 293, 334, 0],
    ['→ →', 17, 205, 234, 0],
    ['↓ End', 14, 184, 210, 0],
  ],
  [
    ['return', 12, 580, 740, 1],
    ['while', 14, 511, 626, 0],
    ['int', 41, 240, 282, 0],
    ['+=', 21, 190, 229, 0],
  ],
].map((rows, i) =>
  i
    ? (rows as (string | number)[][]).map(([name, n, median, p90, miss]) => ({ name, n, median, p90, miss }))
    : rows,
) as ExampleKey[][]

const data: AppState = {
  templates: samples,
  runs: [],
  capacity: 0,
  record: false,
  auto: {},
  options: defaults,
}
export function matchExamples(key: string, scope: 'full' | 'part' | 'mixed', amount = 2, goal = 1) {
  const code = key === ';' ? 'Semicolon' : 'Key' + key
  const config = { ...baseline, goal, mix: weights[goal], scope, unit: 'count' as const, amount }
  // Allow the usual review repeats when a plan asks for more than the available samples.
  return recommend(data, config, { layer: 0, key: code }, () => 0.5, 0).jobs
}
