import {g as Container,h as Sprite} from '../nitro-renderer.edf40803.js';
import {c as RenderTexture,G as Graphics,T as Texture,M as Matrix,f as BlendModes,o as ScaleModes} from '../vendor.1856757d.js';
import {createWorldClock,lightStrength,LIGHT_EXTENT} from './world-day-cycle.js?v=2';

/** Render only a half-resolution darkness mask; the native world stays untouched. */
export function createWorldLighting(nitro,{updateInterval=0,maskResolution=.5}={}){
 const clock=createWorldClock(),scene=new Container(),background=new Graphics(),lights=new Map();
 scene.interactive=scene.interactiveChildren=false;scene.addChild(background);
 let texture=null,target=null,overlay=null,app=null,disposed=false,width=0,height=0,lastAlpha=-1,lastRoom=null,lastRenderAt=-Infinity;
 const stats={renders:0,visibleLights:0,cpuMs:0,maskPixels:0};
 function lightTexture(){
  if(texture)return texture;
  const size=128,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=(y*size+x)*4;image.data[i]=image.data[i+1]=image.data[i+2]=255;
   image.data[i+3]=Math.round(255*lightStrength(((x+.5)/size*2-1)*LIGHT_EXTENT,((y+.5)/size*2-1)*LIGHT_EXTENT));
  }
  ctx.putImageData(image,0,0);texture=Texture.from(canvas);texture.baseTexture.setStyle(ScaleModes.LINEAR);return texture;
 }
 function hide(){if(overlay)overlay.visible=false;}
 function clearLights(){for(const light of lights.values()){scene.removeChild(light);light.destroy({texture:false,baseTexture:false});}lights.clear();lastRoom=null;}
 function resize(renderer){
  const w=renderer.screen.width,h=renderer.screen.height;if(w===width&&h===height)return false;
  width=w;height=h;target?.destroy(true);
  target=RenderTexture.create({width:w,height:h,resolution:maskResolution,scaleMode:ScaleModes.LINEAR});
  if(!overlay){overlay=new Sprite(target);overlay.name='hitty-world-night';overlay.interactive=false;app.stage.addChild(overlay);}else overlay.texture=target;
  background.clear().beginFill(0x0d1932).drawRect(0,0,w,h).endFill();stats.maskPixels=Math.round(w*maskResolution)*Math.round(h*maskResolution);return true;
 }
 function update(){
  if(disposed||document.hidden)return;
  const started=performance.now(),n=nitro(),engine=n?.roomEngine,room=engine?.activeRoomId,s=n?.roomSessionManager?.getSession(room),renderer=n?.application?.renderer;
  const state=clock.sample(started);
  if(!renderer||!s||!state.ready||state.night<.001||document.documentElement.classList.contains('hitty-landing')||!engine.getRoomInstanceModelName(room)?.startsWith('hitty_stream_')){hide();return;}
  if(room===lastRoom&&overlay?.visible&&renderer.screen.width===width&&renderer.screen.height===height&&started-lastRenderAt<updateInterval)return;
  lastRenderAt=started;
  if(!app){app=n.application;app.ticker.add(update,null,-20);}
  const canvas=engine.getRoomInstanceRenderingCanvas(room,1),geometry=engine.getRoomInstanceGeometry(room,1),own=engine.getRoomObject(room,s.ownRoomIndex,100),loc=own?.getLocation();
  if(!canvas||!geometry||!loc){hide();return;}
  if(lastRoom!==room){clearLights();lastRoom=room;}
  let dirty=resize(renderer)||!overlay.visible;overlay.visible=true;
  if(overlay.parent!==app.stage)app.stage.addChild(overlay);
  if(app.stage.children[app.stage.children.length-1]!==overlay)app.stage.setChildIndex(overlay,app.stage.children.length-1);
  const at=geometry.getScreenPoint(loc),a=geometry.getScreenPoint(new loc.constructor(loc.x+1,loc.y,loc.z)),b=geometry.getScreenPoint(new loc.constructor(loc.x,loc.y+1,loc.z));
  if(!at||!a||!b){hide();return;}
  const scale=canvas.scale,ax=(a.x-at.x)*scale,ay=(a.y-at.y)*scale,bx=(b.x-at.x)*scale,by=(b.y-at.y)*scale;
  // A screen-space circle avoids shearing the halo into an isometric square.
  const radius=LIGHT_EXTENT*Math.max(Math.hypot(ax,ay),Math.hypot(bx,by)),extent=radius*2/128,padX=radius,padY=radius;
  const active=new Set();
  for(const user of s.userDataManager._userDataByRoomIndex.values()){
   if(user.type!==1)continue;
   const point=engine.getRoomObjectScreenLocation(room,user.roomIndex,100,1);if(!point)continue;
   const x=point.x,y=point.y-12*geometry.scale/64*scale;
   if(x+padX<0||x-padX>width||y+padY<0||y-padY>height)continue;
   active.add(user.roomIndex);let light=lights.get(user.roomIndex);
   if(!light){light=new Sprite(lightTexture());light.anchor.set(.5);light.blendMode=BlendModes.ERASE;light.interactive=false;scene.addChild(light);lights.set(user.roomIndex,light);dirty=true;}
   const signature=[Math.round(x*10),Math.round(y*10),radius].join(':');
   if(light.__position!==signature){light.transform.setFromMatrix(new Matrix(extent,0,0,extent,x,y));light.__position=signature;dirty=true;}
  }
  for(const [id,light] of lights)if(!active.has(id)){scene.removeChild(light);light.destroy({texture:false,baseTexture:false});lights.delete(id);dirty=true;}
  const alpha=state.night*.72;if(Math.abs(alpha-lastAlpha)>.0005){background.alpha=alpha;lastAlpha=alpha;dirty=true;}
  stats.visibleLights=lights.size;
  if(dirty){renderer.render(scene,{renderTexture:target,clear:true});stats.renders++;}
  stats.cpuMs=performance.now()-started;
 }
 // Start with the HUD even during daytime so dusk never needs another login.
 function attach(){const application=nitro()?.application;if(application&&!app){app=application;app.ticker.add(update,null,-20);}update();}
 return {clock,stats,ingest(data){clock.ingest(data);attach();},sample:time=>clock.sample(time),setPreviewHour(hour){clock.setPreviewHour(hour);attach();},
  dispose(){disposed=true;app?.ticker.remove(update,null);clearLights();overlay?.parent?.removeChild(overlay);overlay?.destroy({texture:false,baseTexture:false});target?.destroy(true);texture?.destroy(true);background.destroy();scene.destroy();}
 };
}
