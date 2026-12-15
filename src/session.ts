export type Op = {
  t: number
  kind: 'down' | 'up' | 'edit' | 'move' | 'pause' | 'resume'
  code?: string
  repeat?: boolean
  source?: 'manual' | 'auto' | 'reuse' | 'undo' | 'unknown'
  done?: boolean
}

/** All timestamps belong to the same monotonic clock. Create a new instance on retry. */
export class SessionClock {
  private last = 0
  private started = false
  private paused = false
  private elapsedMs = 0
  private physicalDowns = 0
  private complete = false

  accept(op: Op) {
    if (this.complete) return
    const t = Math.max(this.last, op.t)
    if (this.started && !this.paused) this.elapsedMs += t - this.last
    this.last = t
    if (op.kind === 'pause' || op.kind === 'resume') {
      this.paused = op.kind === 'pause'
      return
    }
    if (this.paused) return
    if (op.kind === 'down' && !op.repeat) this.physicalDowns++
    if (op.kind === 'edit') {
      this.started = true
      this.complete = op.done === true
    }
  }

  snapshot(now = this.last) {
    const running = this.started && !this.paused && !this.complete
    return {
      elapsedMs: this.elapsedMs + (running ? Math.max(0, now - this.last) : 0),
      physicalDowns: this.physicalDowns,
      complete: this.complete,
    }
  }
}

export function summarize(ops: readonly Op[]) {
  const clock = new SessionClock()
  for (const op of ops) clock.accept(op)
  return clock.snapshot()
}
