import {it,expect} from 'vitest'
import {createRequire} from 'node:module'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
const {openStore}=createRequire(import.meta.url)('../electron/store.cjs')
const start=()=>openStore(join(mkdtempSync(join(tmpdir(),'typetest-quota-')),'data.db'))
it('实测含目标快照压缩字节，LRU 淘汰、收藏、超限与关闭录制均保留历史',()=>{
  const store=start()
  try{
    store.config('capacity',1)
    const payload={target:randomBytes(400000).toString('base64'),events:[]}
    const save=(id:string,started:number)=>store.saveRun({id,started},payload)
    const bytes=save('first',1)
    expect(bytes).toBeGreaterThan(400000)
    save('second',2)
    expect(store.replay('first')).toEqual(payload)
    save('third',3)
    expect(store.replay('second')).toBeNull()
    store.changeRun('first','star');store.changeRun('third','star')
    expect(save('fourth',4)).toBe(0)
    expect(store.state().runs.reduce((n:number,r:any)=>n+r.bytes,0)).toBe(2*bytes)
    expect(()=>store.config('capacity',0)).toThrow('收藏')
    expect(store.state().capacity).toBe(1)
    store.changeRun('third','star')
    store.changeRun('','clean')
    expect(store.replay('first')).toBeTruthy()
    expect(store.replay('third')).toBeNull()
    store.config('record',false)
    expect(save('fifth',5)).toBe(0)
    expect(store.state().runs).toHaveLength(5)
  }finally{store.close()}
})
it('拒绝同版本异文冲突，不改变本地数据',()=>{
  const {unpack}=createRequire(import.meta.url)('../electron/archive.cjs')
  const a=start(),b=start()
  try{
    const item={name:'A',id:'a',version:1,category:'测试',tags:[],text:'int x;',star:false,updated:1}
    a.saveTemplates([item])
    b.saveTemplates([{...item,text:'int y;'}])
    const pkg=unpack(a.archive.make())
    expect(()=>b.archive.restore(pkg,false)).toThrow('正文不同')
    expect(b.state().templates[0].text).toBe('int y;')
    const partial=unpack(a.archive.make({templates:false,replays:false}))
    expect(partial.meta.versions).toEqual([])
  }finally{a.close();b.close()}
})
