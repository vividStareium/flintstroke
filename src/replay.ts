import type {InputEventRecord as Event} from './events'
import {pauseLimit} from './analysis'
export interface Replay{target:string;events:Event[]}
export type Point={t:number;e:Event;long:number;down?:Event;hold?:number;dt?:number;flight?:number}
export function timeline(events:Event[]):Point[]{
  const origin=events.find(e=>e.kind==='edit')?.t??0
  let pause=0,deduct=0
  const points:Point[]=[],held=new Map<string,Point>()
  let prev:Point|undefined
  for(const e of events){
    if(e.kind==='pause')pause=e.t
    if(e.kind==='resume')deduct+=Math.max(0,e.t-Math.max(pause,origin))
    const p:Point={t:Math.max(0,e.t-origin-deduct),e,long:0,down:prev?.e}
    if(e.kind==='pause'||e.kind==='resume'){held.clear();prev=undefined}
    if(e.kind==='down'&&!e.repeat){
      if(prev){
        p.dt=e.t-prev.e.t
        if(p.dt>=pauseLimit)p.long=p.dt
        if(prev.hold!==undefined)p.flight=p.dt-prev.hold
      }
      p.down=e;prev=p;held.set(e.code!,p)
    }
    if(e.kind==='up'){
      const hit=held.get(e.code!)
      if(hit)hit.hold=e.t-hit.e.t
      held.delete(e.code!)
    }
    points.push(p)
  }
  for(let i=1;i<points.length;i++){
    const p=points[i],q=points[i-1]
    if(p.e.kind!=='down'&&p.down===q.down){p.dt=q.dt;p.hold=q.hold;p.flight=q.flight}
  }
  return points
}
export function reconstruct(events:Event[],index:number){
  let text='',selection=[[0,0]]
  for(let i=0;i<=index&&i<events.length;i++){
    const e=events[i]
    if(e.selection)selection=e.selection
    for(const c of e.changes??[]){
      text=text.slice(0,c.rangeOffset)+c.text+text.slice(c.rangeOffset+c.rangeLength)
      const at=c.rangeOffset+c.text.length
      selection=[[at,at]]
    }
  }
  return {text,selection}
}
