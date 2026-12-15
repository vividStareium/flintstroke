import {expect,it} from 'vitest'
import {baseline,recommend,advance,expired,redistribute,due,type Config,type Group} from '../src/schedule'
import {revision,defaults,extract,lineCount} from '../src/templates'
import type {AppState,RecordMeta} from '../src/records'
import {analyze} from '../src/analysis'
const source=(text:string)=>revision({text,name:text.slice(0,6),category:'A'})
const db=(...texts:string[]):AppState=>({templates:texts.map(source),runs:[],options:defaults,auto:{},capacity:32,record:true})
const full:Config={...baseline,scope:'full',unit:'count',amount:4}
it('空库不伪造，完整限定不切分，重复模板先去重，固定种子可复现',()=>{
  expect(recommend(db(),full).jobs).toEqual([])
  const data=db('ab','ab','\tvoid main(){\n\t\treturn;\n\t}')
  const jobs=recommend(data,full,undefined,()=>.25).jobs
  expect(jobs).toEqual(recommend(data,full,undefined,()=>.25).jobs)
  expect(jobs).toHaveLength(4)
  expect(jobs.every(t=>t.from===1&&t.to===lineCount(t.item.text))).toBe(true)
  expect(jobs.every((t,i)=>!i||t.item.text!==jobs[i-1].item.text)).toBe(true)
})
it('右键越过闭合符的操作习惯改变专项选题且跟打与默写隔离',()=>{
  const data=db('a[i];','b[i]+1;')
  const focus={key:'→ ;',layer:2}
  expect(recommend(data,full,focus).jobs).toHaveLength(0)
  data.runs=[{options:defaults,summary:{skips:{']':[11,1]},buckets:[]}} as unknown as RecordMeta]
  expect(recommend(data,full,focus).jobs[0].item.text).toBe('a[i];')
  expect(recommend({...data,options:{...defaults,mode:'recall'}},full,focus).jobs).toHaveLength(0)
})
it('片段按原始行区间追溯，时限不切断题目，持续训练能补充队列',()=>{
  const data=db('abc\nxyz\nreturn;')
  const cfg:Config={...baseline,scope:'part',minutes:1}
  const jobs=recommend(data,cfg).jobs
  for(const j of jobs)expect(data.templates[0].text).toContain(extract(j.item.text,j.from,j.to))
  const g:Group={jobs,index:jobs.length-1,spent:60001,cfg}
  expect(expired(g)).toBe(true)
  g.cfg={...cfg,unit:'forever'}
  expect(expired(g)).toBe(false);expect(advance(g,data)).toBe(true)
  expect(g.jobs[g.index+1]).toBeTruthy()
  expect(recommend(db('one'),cfg).jobs).toHaveLength(0)
})
it('配比始终总和100，模板与组合按不同天数安排复习',()=>{
  for(const index of [0,1,2,3]){
    const v=redistribute([100,0,0,0],index,37)
    expect(v[index]).toBe(37)
    expect(v.reduce((a,b)=>a+b)).toBe(100)
  }
  expect(due(1,0,86400000)).toBe(true)
  expect(due(2,0,86400000)).toBe(false)
})
it('学习左右 Shift 分工与无法直接从正文推断的编辑动作',()=>{
  const data=db('x&y;', 'a + b;')
  data.runs=[{itemId:data.templates[0].id,version:1,from:1,to:1,started:1,complete:true,options:defaults,
    elapsedMs:600,targetSize:4,summary:{skips:{},buckets:[
      {layer:1,key:'ShiftRight+Digit7',n:1,timing:[36]},
      {layer:3,key:'LCtrl+← Delete',n:1,timing:[115]}
    ]}} as unknown as RecordMeta]
  expect(recommend(data,full,{key:'ShiftLeft+Digit7',layer:1}).jobs.length).toBe(0)
  expect(recommend(data,full,{key:'ShiftRight+Digit7',layer:1}).jobs[0].item.text).toBe('x&y;')
  expect(recommend(data,full,{key:'LCtrl+← Delete',layer:3}).jobs[0].item.text).toBe('x&y;')
})
it('手动记录里频繁且偏慢的键改变自动选题，未达标时不会虚构弱点',()=>{
  const data=db('aaaaa;', 'bbbbb;')
  const config={...full,amount:1,goal:1,mix:[100,0,0,0]}
  function select(slow:string,n:number){
    let t=0
    const events=[...'abcdef'.repeat(n)].map(key=>({kind:'down' as const,key,t:t+=key===slow?450:80,code:'Key'+key.toUpperCase()}))
    data.runs=[{options:defaults,started:1000,summary:analyze(events,t)} as RecordMeta]
    return recommend(data,config,undefined,()=>.5,2000).jobs[0]
  }
  expect(select('a',4).type).not.toBe(0)
  expect(select('a',14)).toMatchObject({type:0,item:{text:'aaaaa;'}})
  expect(select('b',14)).toMatchObject({type:0,item:{text:'bbbbb;'}})
})
