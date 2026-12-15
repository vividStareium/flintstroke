import { diffChars } from 'diff'
import type { CodeLanguage } from './code-language'

export type Span = { start: number; end: number }
export type Match = {
  done: boolean
  missing: { at: number; target: Span }[]
  wrong: Span[]
  // UTF-16 offsets, kept separate from ordinary letters matched by the diff.
  pairs?: { open: number; at: number; target: number }[]
}
export function normalizeStrict(text: string) {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n+$/, '')
}

// Link a closing delimiter to its actual opener, even when later functions
// have the same indentation and closing text. Offsets use Monaco UTF-16 units.
export function delimiterLinks(text: string, language: CodeLanguage) {
  const python = language === 'python'
  const lineComment = !python && language !== 'plaintext'
  const links = new Map<number, number>()
  const stack: number[] = []
  const link = (a: number, b: number) => {
    links.set(a, b)
    links.set(b, a)
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (language === 'cpp' && c === 'R' && text[i + 1] === '"') {
      // C++ raw strings may contain quotes and span multiple lines. Only
      // the matching delimiter ends the literal, e.g. R"tag(" } )tag".
      const open = /^R"([^\s()\\]{0,16})\(/.exec(text.slice(i, i + 19))
      if (!open) continue
      const suffix = ')' + open[1] + '"'
      const end = text.indexOf(suffix, i + open[0].length)
      if (end < 0) break
      link(i + 1, end + suffix.length - 1)
      i = end + suffix.length - 1
    } else if ((python && c === '#') || (lineComment && c === '/' && text[i + 1] === '/')) {
      const end = text.indexOf('\n', i + 1)
      if (end < 0) break
      i = end
    } else if (lineComment && c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      if (end < 0) break
      i = end + 1
    } else if (
      (python || language === 'java' || language === 'csharp') &&
      (c === '"' || c === "'") &&
      text.startsWith(c.repeat(3), i)
    ) {
      const end = text.indexOf(c.repeat(3), i + 3)
      if (end < 0) break
      link(i, end + 2)
      i = end + 2
    } else if (c === '`' && ['go', 'javascript', 'typescript'].includes(language)) {
      const start = i
      while (++i < text.length) {
        if (language !== 'go' && text[i] === '\\') i++
        else if (text[i] === c) {
          link(start, i)
          break
        }
      }
    } else if (c === '"' || c === "'") {
      if (language === 'rust' && c === "'" && /[a-zA-Z_]/.test(text[i + 1] ?? '') && text[i + 2] !== "'")
        continue
      if (c === "'" && /\d/.test(text[i - 1]) && /\d/.test(text[i + 1])) continue
      const start = i
      while (++i < text.length && text[i] !== '\n') {
        if (text[i] === '\\') i++
        else if (text[i] === c) {
          link(start, i)
          break
        }
      }
    } else if ('([{'.includes(c)) stack.push(i)
    else if (stack.length && ')]}'.includes(c)) {
      const start = stack[stack.length - 1]
      if ('([{'.indexOf(text[start]) === ')]}'.indexOf(c)) {
        link(start, i)
        stack.pop()
      }
    }
  }
  return links
}

export function align(
  target: string,
  actual: string,
  caret: number,
  previous?: Match,
  language: CodeLanguage = 'cpp',
): Match {
  const expected = normalizeStrict(target)
  const done = expected !== '' && expected === normalizeStrict(actual)
  const result: Match = { done, missing: [], wrong: [] }
  if (done || !expected) return result
  let pos = 0
  while (pos < actual.length && target[pos] === actual[pos]) pos++
  let goal = pos
  const missing = (at: number, start: number, end: number) => {
    if (end > start) result.missing.push({ at, target: { start, end } })
  }
  if (pos === actual.length) {
    missing(pos, goal, target.length)
    return result
  }
  // Diff only between known anchors. A large ambiguous region can suppress
  // hints but must never block editing or affect the equality decision.
  function segment(to: number, until: number) {
    // A single character in a partially typed line is not an anchor. Otherwise
    // even the *last* x in the template can turn "retx" into a perfect prefix.
    // Require two adjacent matches before inferring a skipped or added cell.
    // A later opener must not turn the ordinary typing BEFORE it into a
    // structural jump. Limit the fallback diff to the rest of the segment.
    let end = pos
    while (end < to && !/[\n(){}[\]'"]/.test(actual[end])) end++
    if (pos < end) {
      // Preserve an intentional start at another line while its prefix
      // continues to match. Never borrow a letter in the middle of a line.
      if (!pos) {
        const fragment = actual.slice(0, end)
        for (let br = target.indexOf('\n'); br >= 0 && br < until; br = target.indexOf('\n', br + 1)) {
          let start = br + 1
          while (start < until && /[ \t]/.test(target[start])) start++
          if (start + end <= until && target.startsWith(fragment, start)) {
            missing(0, 0, start)
            goal = start
            break
          }
        }
      }
      const confirms = (a: number, b: number) =>
        a + 2 <= end && b + 2 <= until && actual[a] === target[b] && actual[a + 1] === target[b + 1]
      while (pos < end) {
        if (goal < until && actual[pos] === target[goal]) {
          pos++
          goal++
          continue
        }
        if (goal < until && target[goal] !== '\n' && confirms(pos, goal + 1)) {
          missing(pos, goal, goal + 1)
          goal++
          continue
        }
        const extra = confirms(pos + 1, goal)
        const last = result.wrong.at(-1)
        if (last?.end === pos) last.end++
        else result.wrong.push({ start: pos, end: pos + 1 })
        if (!extra && goal < until && target[goal] !== '\n') {
          missing(pos, goal, goal + 1)
          goal++
        }
        pos++
      }
      if (pos === to) {
        missing(pos, goal, until)
        goal = until
        return
      }
    }
    let tail = 0
    while (tail < to - pos && tail < until - goal && actual[to - 1 - tail] === target[until - 1 - tail])
      tail++
    const before = actual.slice(pos, to - tail)
    const after = target.slice(goal, until - tail)
    if (!before) missing(pos, goal, until - tail)
    else if (!after) result.wrong.push({ start: pos, end: to - tail })
    else {
      // A wrong letter near the beginning must not require diffing an
      // entire, potentially thousand-line, untyped suffix.
      let limit = after.length
      if (after.length > before.length + 128) {
        const recent = before.slice(-20)
        const hit = recent.length >= 5 ? after.indexOf(recent) : -1
        limit = hit >= 0 ? hit + recent.length : Math.min(after.length, before.length + 32)
        if (before.length === 1 && !'(){}[]\n'.includes(before)) limit = 1
      }
      const parts = diffChars(before, after.slice(0, limit), { maxEditLength: 256 })
      if (parts) {
        for (const part of parts) {
          const n = part.value.length
          if (part.added) missing(pos, goal, goal + n)
          if (part.removed) result.wrong.push({ start: pos, end: pos + n })
          if (!part.added) pos += n
          if (!part.removed) goal += n
        }
        missing(pos, goal, until - tail)
      } else if (caret === to && !previous?.wrong.length && !before.includes('\n')) {
        missing(to, goal, until - tail)
      }
    }
    pos = to
    goal = until
  }
  const prefix = pos
  const targetLinks = delimiterLinks(target, language)
  const actualLinks = delimiterLinks(actual, language)
  const laterOpeners = new Map<number, number>()
  for (let i = prefix; i < actual.length; i++) {
    if (i < pos) continue
    const open = actualLinks.get(i)
    if (open === undefined || open >= i) continue
    const mapped = open < prefix ? open : laterOpeners.get(open)
    if (mapped === undefined) continue
    const close = targetLinks.get(mapped)
    if (close === undefined || close < goal || target[close] !== actual[i]) continue
    segment(i, close)
    if (close !== i) (result.pairs ??= []).push({ open, at: i, target: close })
    pos++
    goal++
    // After an unfilled pair, a matching stretch can anchor another one
    // even though its physical offset has changed, as in "if() {}".
    while (pos < actual.length && actual[pos] === target[goal]) {
      // Let the outer loop register each shifted closer separately. Consuming
      // the second ')' here used to lose the outer pair in f(g()).
      const partner = actualLinks.get(pos)
      if (partner !== undefined && partner < pos) break
      if (partner !== undefined && partner > pos) laterOpeners.set(pos, goal)
      pos++
      goal++
    }
  }
  segment(actual.length, target.length)
  return result
}
