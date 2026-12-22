// Keep the last loaded image visible while Nitro prepares another walk frame.
export class LidoAvatarFrames{
 constructor(limit=512){this.limit=limit;this.frames=new Map();this.directions=new Map();this.last=new Map();}
 key(figure,direction,part,action,frame){return `${figure}:${direction}:${part}:${action}:${frame}`;}
 has(key){return this.frames.has(key);}
 get(key,figure,direction,part){return this.frames.get(key)||this.directions.get(`${figure}:${direction}:${part}`)||this.last.get(`${figure}:${part}`)||null;}
 put(key,figure,direction,part,value){
  this.frames.set(key,value);this.directions.set(`${figure}:${direction}:${part}`,value);this.last.set(`${figure}:${part}`,value);
  if(this.frames.size>this.limit)this.frames.delete(this.frames.keys().next().value);
  if(this.directions.size>this.limit)this.directions.delete(this.directions.keys().next().value);
  if(this.last.size>this.limit)this.last.delete(this.last.keys().next().value);
 }
}
