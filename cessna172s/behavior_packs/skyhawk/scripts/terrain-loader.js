// One temporary area, shared across pilots. This loads map columns beyond the
// player's simulation distance without keeping the whole 825 m view ticking.
export class TerrainLoader {
  constructor(manager,sample){
    this.manager=manager;this.sample=sample;this.jobs=new Map();this.serial=0;this.blocked=false;
  }
  request(dimension,x,z,tick,owner,done){
    const tx=Math.floor(x/128),tz=Math.floor(z/128),key=dimension.id+':'+tx+','+tz;
    let job=this.jobs.get(key);
    if(!job){job={key,dimension,tx,tz,cells:new Map(),retry:0};this.jobs.set(key,job);}
    const point=x+','+z;let cell=job.cells.get(point);
    if(!cell){cell={x,z,clients:new Map()};job.cells.set(point,cell);}
    cell.clients.set(owner,{at:tick,done});
  }
  release(active){
    try{active.manager.removeTickingArea(active.name);}catch{}
  }
  tick(tick){
    this.now=tick;
    // Cancel stale requests on dismount, zoom, or movement out of the view.
    for(const [key,job] of this.jobs){
      for(const [point,cell] of job.cells){
        for(const [owner,client] of cell.clients)if(tick-client.at>60)cell.clients.delete(owner);
        if(!cell.clients.size)job.cells.delete(point);
      }
      if(!job.cells.size){this.jobs.delete(key);if(this.active?.job===job){this.release(this.active);this.active=undefined;}}
    }
    const active=this.active;
    if(active){
      if(tick-active.started>200){
        this.release(active);this.active=undefined;active.job.retry=tick+40;this.blocked=true;return;
      }
      if(!active.ready||tick%4!==0)return;
      let failed=false;
      for(const [point,cell] of active.job.cells){
        if(cell.x<active.options.from.x||cell.x>active.options.to.x||cell.z<active.options.from.z||cell.z>active.options.to.z)continue;
        const result=this.sample(active.job.dimension,cell.x,cell.z,tick);
        if(result.deferred)return;
        if(result.color!=='0'){
          for(const client of cell.clients.values())client.done(result.color,tick);
          active.job.cells.delete(point);
        }else failed=true;
      }
      // A resolved loading promise normally makes every column readable. If
      // it doesn't, release and back off rather than holding chunks forever.
      this.release(active);this.active=undefined;
      if(failed)active.job.retry=tick+40;
      else if(!active.job.cells.size)this.jobs.delete(active.job.key);
      return;
    }
    const job=[...this.jobs.values()].find(job=>job.retry<=tick);
    if(!job)return;
    let manager;
    try{
      manager=this.manager();
      const heights=job.dimension.heightRange;
      const seed=job.cells.values().next().value;let options;
      for(const chunks of [8,4,2,1]){
        const size=chunks*16,x=Math.floor(seed.x/size)*size,z=Math.floor(seed.z/size)*size;
        const candidate={dimension:job.dimension,from:{x,y:heights.min,z},to:{x:x+size-1,y:heights.max-1,z:z+size-1}};
        if(manager?.hasCapacity(candidate)){options=candidate;break;}
      }
      if(!options)throw Error('No temporary terrain loading capacity');
      const next={job,manager,options,name:'skyhawk:gtn_map_'+(++this.serial),started:tick,ready:false};
      this.active=next;
      Promise.resolve(manager.createTickingArea(next.name,options)).then(()=>{
        if(this.active===next){next.ready=true;this.blocked=false;}
        else this.release(next); // Late completion after cancellation/timeout.
      }).catch(()=>{
        this.release(next);
        if(this.active!==next)return;
        this.active=undefined;
        job.retry=this.now+100;this.blocked=true;
      });
    }catch{
      // Capacity can be temporarily occupied by another task in this pack.
      if(this.active?.job===job){this.release(this.active);this.active=undefined;}
      job.retry=tick+100;this.blocked=true;
    }
  }
}
