import {it,expect} from 'vitest'
import {attribution,records,type RecordMeta} from '../src/records'
it('只统计最终存留的手打、编辑器和复用来源',()=>{
  expect(attribution([
    {kind:'edit',t:12,attempt:'(',source:'manual',changes:[{rangeOffset:0,rangeLength:0,text:'()'}]},
    {kind:'edit',t:22,attempt:'x',source:'manual',changes:[{rangeOffset:1,rangeLength:0,text:'x'}]},
    {kind:'edit',t:33,source:'reuse',changes:[{rangeOffset:1,rangeLength:1,text:'abc'}]},
  ])).toEqual({manual:1,auto:1,reuse:3,unknown:0})
})
it('同条件按时间判实战成绩，未通过与不同条件记录独立',()=>{
  const rows=[{complete:true,group:'A',elapsedMs:1400,acc:1,manualCpm:500},
    {complete:true,group:'A',elapsedMs:1250,acc:0.88,manualCpm:480},
    {complete:false,group:'A',elapsedMs:1000,acc:1,manualCpm:600},
    {complete:true,group:'B',elapsedMs:900,acc:1,manualCpm:700}] as RecordMeta[]
  expect(records(rows,'A').best.elapsedMs).toBe(1250)
  expect(records(rows,'A').manual.manualCpm).toBe(500)
})
it('按编辑器的版本还原批量撤销、重做后的字符来源',()=>{
  const events=[
    {kind:'edit',t:0,beforeVersion:1,version:2,source:'manual',attempt:'(',changes:[{rangeOffset:0,rangeLength:0,text:'()'}]},
    {kind:'edit',t:2,beforeVersion:2,version:3,source:'manual',attempt:'i',changes:[{rangeOffset:1,rangeLength:0,text:'i'}]},
    {kind:'edit',t:3,beforeVersion:3,version:1,undo:'undo',source:'undo',changes:[{rangeOffset:0,rangeLength:3,text:''}]},
    {kind:'edit',t:4,beforeVersion:1,version:3,undo:'redo',source:'undo',changes:[{rangeOffset:0,rangeLength:0,text:'(i)'}]}
  ] as import('../src/events').InputEventRecord[]
  expect(attribution(events.slice(0,3))).toEqual({manual:0,auto:0,reuse:0,unknown:0})
  expect(attribution(events)).toEqual({manual:2,auto:1,reuse:0,unknown:0})
})
