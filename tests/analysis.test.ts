import {it,expect} from 'vitest'
import {analyze,evidence,rating,score,quantile} from '../src/analysis'
import {timeline,reconstruct} from '../src/replay'
import type {InputEventRecord as E} from '../src/events'
import type {RecordMeta} from '../src/records'
const d=(t:number,code:string,key:string,action=code):E=>({kind:'down',t,code,key,action})
const log:E[]=[
  d(0,'KeyA','a'),{kind:'edit',t:1,changes:[{rangeOffset:0,rangeLength:0,text:'a'}]},
  d(90,'KeyB','b'),{kind:'up',t:135,code:'KeyA'},{kind:'up',t:142,code:'KeyB'},
  {...d(176,'KeyB','b'),repeat:true},{kind:'pause',t:200},{kind:'resume',t:1200},
  d(1400,'ShiftLeft','Shift'),d(1450,'Digit7','&','ShiftLeft+Digit7'),
  {kind:'edit',t:1451,changes:[{rangeOffset:1,rangeLength:0,text:'&'}]},
  d(4200,'ArrowRight','ArrowRight'),d(4300,'Semicolon',';'),
  {kind:'edit',t:4301,changes:[{rangeOffset:1,rangeLength:1,text:';'}],correct:true}
]
it('单键衔接允许负值，暂停切断组合，长停顿不归因，自动连发单列',()=>{
  const s=analyze(log,3300)
  expect(s).toMatchObject({repeat:1,overlaps:1,idle:2750,long:1,active:550})
  expect(s.buckets.find(b=>b.key==='KeyB')).toMatchObject({n:1,flight:-45,hold:52})
  expect(s.buckets.find(b=>b.layer===1)?.key).toBe('ShiftLeft+Digit7')
  expect(s.buckets.find(b=>b.layer===3)?.key).toBe('→ ;')
  expect(s.buckets.find(b=>b.key==='ArrowRight')?.timing).toEqual([])
  expect(s.buckets.some(b=>b.key==='b &')).toBe(false)
  expect(quantile([1,2,3,4],.9)).toBeCloseTo(3.7)
})
it('回放按实际修改还原并扣除暂停',()=>{
  expect(reconstruct(log,9).text).toBe('a')
  expect(reconstruct(log,10).text).toBe('a&')
  expect(reconstruct(log,log.length).text).toBe('a;')
  expect(timeline(log).at(-1)?.t).toBe(3300)
})
it('样本不足不排慢键，累积样本后计算耗时',()=>{
  const summary=analyze(log,3300)
  const rows=Array.from({length:11},(_,i)=>({summary,started:i+1} as RecordMeta))
  expect(evidence(rows.slice(0,1),0).every(x=>!x.enough&&!x.loss)).toBe(true)
  expect(evidence(rows,0).find(x=>x.key==='Semicolon')?.enough).toBe(true)
  const tokens=analyze([...'return'].map((ch,i)=>d(60*i,'Key'+ch.toUpperCase(),ch)),300)
  expect(tokens.buckets.find(x=>x.layer===4)).toMatchObject({key:'return',timing:[300]})
})
it('同条件以时间决定成长分，错误率不二次扣分，短期重复降权',()=>{
  const row={elapsedMs:2000,started:10,group:'A',complete:true,targetSize:10} as RecordMeta
  const fast={...row,elapsedMs:1000,started:10000,acc:.6}
  expect(score(row,[])).toMatchObject({standard:1000,personal:1000,penalty:1})
  expect(score(fast,[row])).toMatchObject({standard:2000,personal:2000,penalty:.5})
  expect(rating([row,fast]).personal).toBe(1333)
  expect(score({...fast,complete:false},[row]).personal).toBeNull()
})
