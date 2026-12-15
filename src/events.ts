import type {Op} from './session'
import type {Match} from './match'
export type Change={rangeOffset:number; rangeLength:number; text:string}
export type InputEventRecord=Op & {
  key?:string; changes?:Change[]; correct?:boolean; attempt?:string; at?:number; manual?:number
  selection?:number[][]; action?:string; over?:string; progress?:number
  beforeVersion?:number; version?:number; undo?:'undo'|'redo'
}

export function classify(changes:Change[],key:string,forced:Op['source']|undefined) {
  const inserted=changes.map(c=>c.text).join('')
  const typed=key==='Enter'?'\n':key.length===1?key:''
  const source=forced??(typed && inserted.includes(typed)?'manual':key==='Tab'?'auto':'unknown')
  const manual=source==='manual'?typed:''
  return {source,manual:manual.length,attempt:manual}
}

export function judgment(target:string,before:string,change:Change,match:Match,attempt:string) {
  if(!attempt)return undefined
  const at=change.rangeOffset
  const gap=match.missing.find(g=>g.at===at)
  if(gap) {
    const expected=target[gap.target.start]
    if(attempt===expected)return true
    // Structural input and a deliberate line jump can leave holes. Ordinary
    // typing is local even if the same key also occurs on a later line.
    if(attempt==='\n'||/^[(){}[\]'"]$/.test(attempt))return undefined
    if((at===0||before[at-1]==='\n')&&target.slice(gap.target.start,gap.target.end)
      .split('\n').slice(1).some(l=>l.trimStart().startsWith(attempt)))return undefined
    if(match.wrong.length||change.rangeLength)return undefined
    return false
  }
  if(target.slice(0,at)===before.slice(0,at))return target[at]===attempt
  return undefined
}

export function accuracy(events:InputEventRecord[]) {
  const sample=events.filter(e=>e.correct!==undefined)
  return sample.length?sample.filter(e=>e.correct).length/sample.length:null
}
