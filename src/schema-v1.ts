// These values are persisted in SQLite, replays and v1 backups. Matching
// against a UI translation would split one person's historical statistics.
// Keep compatibility with existing TypeTest releases without a DB migration.
export const defaultCategory = '未分类'
export const practiceKinds = ['弱项强化', '间隔复习', '综合巩固', '探索覆盖'] as const

export const bucketCategories = {
  modifier: '修饰',
  editing: '编辑',
  letter: '字母',
  digit: '数字',
  symbol: '符号',
  command: '快捷键',
  chord: '组合',
  keys: (n: number) => n + '键',
  steps: (n: number) => n + '步',
  characters: (n: number) => n + '字',
} as const
