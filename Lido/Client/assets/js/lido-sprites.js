import {lidoPoint,lidoPosition} from './lido-geometry.js?v=1';
export function lidoSplashPlacement(room,player,now,image){
 const pos=lidoPosition(player,now),[x,y]=lidoPoint(room,pos.x,pos.y),[cx,cy]=image.surfaceCenter;
 // The swimmer's waterline is 18 pixels above its registered floor point.
 return {x:x+image.reg[0]-cx,y:y-18+image.reg[1]-cy};
}
export function lidoHeadPlacement(images,action,cast,frame,flip,width,height,crop,nativeBody){
 // Director registers the standing head independently of animated body parts.
 // A foot or an outstretched arm changing the bitmap bounds must not move it.
 const body=images[`sh_std_bd_s01_${cast}_0`];
 if(!body||!crop||!nativeBody)return null;
 // Map the native body registration to the preserved Director body at uniform 1/2 scale.
 // Hair and hats retain their own native offset relative to the face and neck.
 const scale=.5;let nativeX=nativeBody.x+(crop.canvasWidth-64)/2,bodyX=10-body.reg[0];
 if(flip){nativeX=crop.canvasWidth+3-nativeX-nativeBody.width;bodyX=52-bodyX-body.width;}
 // Nitro places h-scale parts 16 pixels above the canvas baseline and
 // reflects directions 4–6 around x=67 rather than the 64-pixel canvas.
 const nativeY=crop.canvasHeight-16-nativeBody.y,bodyY=52-body.reg[1];
 return {x:Math.round(bodyX+(crop.x-nativeX)*scale),y:Math.round(bodyY+(crop.y-nativeY)*scale),width:Math.round(width*scale),height:Math.round(height*scale)};
}
