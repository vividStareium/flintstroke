import type { Match } from './match'

export type Move = { open: number; at: number; target: number; text: string }

// A move maps a suffix of a physical line to a structural closer and optional
// punctuation in the reference. No edit, undo entry or timing event is generated.
export function project(target: string, real: string, match: Match, loose = false) {
  const moves: Move[] = [],
    holes: number[] = []
  const links = match.pairs ?? []
  const openers = new Set(links.map((link) => link.open))
  const wrong = (at: number) => match.wrong.some((w) => at >= w.start && at < w.end)
  const occupied = new Set<number>()
  for (let i = links.length - 1; i >= 0; i--) {
    const link = links[i]
    const { at, target: to } = link
    if ((!loose && to <= at) || real[at] !== target[to] || wrong(at)) continue
    const newline = real.indexOf('\n', at)
    const end = Math.min(newline < 0 ? real.length : newline, links[i + 1]?.at ?? real.length)
    const text = real.slice(at, end)
    // A second confirmed pair may start in the same aligned suffix, as
    // in "if() {}". Move its opener with that suffix, never a plain word.
    if (
      !target.startsWith(text, to) ||
      text
        .slice(1)
        .split('')
        .some((c, j) => !/[;,. \t]/.test(c) && !openers.has(at + j + 1))
    )
      continue
    if (end < real.length && real[end] !== '\n' && !occupied.has(end)) continue
    moves.push({ ...link, text })
    occupied.add(at)
  }
  moves.reverse()
  for (const gap of match.missing) {
    const {
      at,
      target: { start, end },
    } = gap
    if (at >= real.length || wrong(at) || occupied.has(at) || end - start !== 1) continue
    if (target[start] === '\n' || real[at] === '\n' || target[end] !== real[at]) continue
    holes.push(at)
  }
  return { moves, holes }
}

// In loose mode a physical prefix may have consumed more or fewer columns
// than it occupies. Only compensate for whitespace on an otherwise matching
// prefix. An error never authorizes a jump to a later token or another line.
export function referenceColumn(line: string, prefix: string) {
  if (line.startsWith(prefix)) return prefix.length
  let i = 0
  for (let j = 0; j < prefix.length; j++) {
    if (prefix[j] === line[i]) {
      i++
      continue
    }
    if (prefix[j] === ' ' || prefix[j] === '\t') continue
    while (line[i] === ' ' || line[i] === '\t') i++
    if (prefix[j] !== line[i]) return prefix.length
    i++
  }
  return i
}

export type PlacedMove = Move & { sourceLine: number; start: number; line: number; column: number }

// A projected suffix must leave every real character visible exactly once.
// Resolve a whole source line together. A hidden prefix of a suffix would
// leave the remaining real characters at the wrong columns. Resolve bottom
// up so a closer moving out of a later line can free a destination there.
export function visibleMoves(
  moves: PlacedMove[],
  width: (line: number, cut?: number) => number,
  skips: (line: number) => number,
) {
  const cut = new Map<number, number>()
  for (let end = moves.length; end > 0;) {
    let first = end - 1
    const source = moves[first].sourceLine
    while (first > 0 && moves[first - 1].sourceLine === source) first--
    const prefix = width(source, moves[first].start)
    const free = moves.slice(first, end).every(({ line, column }) => {
      const occupied = line === source ? prefix : (cut.get(line) ?? width(line))
      return line >= source && column >= occupied + skips(line)
    })
    if (free) cut.set(source, prefix)
    end = first
  }
  return moves.filter((move) => cut.has(move.sourceLine))
}
