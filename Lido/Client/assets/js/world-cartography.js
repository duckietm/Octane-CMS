// Cartography comes from the procedural plan, never a live screenshot of the room.
export class WorldCartography {
 constructor(url,{maxScale=2}={}){
  this.maxScale=maxScale;
  this.width=1280;this.height=800;this.scale=2;this.cells=[];this.key='';this.data=null;
  this.base=document.createElement('canvas');this.mask=document.createElement('canvas');this.stamps={};
  const sprites=Promise.all(['forest','pine','snow','oasis','house','mountain','ruins','pond'].map(name=>new Promise(resolve=>{const image=new Image();image.onload=()=>{this.stamps[name]=image;resolve();};image.onerror=resolve;image.src='/assets/images/habbo-rpg-v2/map-'+name+'.png';})));
  this.ready=fetch(url,{cache:'force-cache'}).then(r=>{if(!r.ok)throw Error('Carta no disponible');return r.json();}).then(async data=>{this.data=data;this.width=data.width;this.height=data.height;this.resize();await sprites;this.paint();return data;}).catch(e=>{this.error=e;return null;});
 }
 resize(){
  this.scale=Math.min(this.maxScale,this.width>2048?1:2);
  this.base.width=Math.round(this.width*this.scale);this.base.height=Math.round(this.height*this.scale);
 }
 biome(x,y){for(const r of this.data?.regionBounds||[])if(x>=r.x&&y>=r.y&&x<r.x+r.width&&y<r.y+r.height)return r.biome;const w=this.data?.legacy?.width||this.width,h=this.data?.legacy?.height||this.height;if(y<h/5)return 'snow';if(x>=w*.8)return 'desert';if(x<w*.2)return 'woodland';if(x>=w*.6&&y<h*.5)return 'ruins';if(x>=w*.4&&x<w*.6&&y>=h*.4&&y<h*.6)return 'park';if(x<w*.5&&y<h*.5)return 'forest';return 'meadow';}
 paint(){
  const g=this.base.getContext('2d'),s=this.scale,colors={snow:'#d3e9f2',desert:'#edc66b',woodland:'#4d8a36',forest:'#83b74c',ruins:'#c9b889',park:'#9dd65e',meadow:'#b7cc65',kingdom:'#a9bd6b',highlands:'#aab6b1',volcanic:'#796658',swamp:'#607b67',farmland:'#ceb969',autumn:'#c0914c',graveyard:'#8b8791',coast:'#e0cc98'};
  g.save();g.scale(s,s);g.imageSmoothingEnabled=false;
  for(let y=0;y<this.height;y+=4)for(let x=0;x<this.width;x+=4){g.fillStyle=colors[this.biome(x,y)];g.fillRect(x,y,4,4);const n=((x*73856093)^(y*19349663))>>>0;g.fillStyle=n%2?'#fff1b810':'#24321c0b';g.fillRect(x,y,4,4);if(n%5===0){g.fillStyle='#faf0bf28';g.fillRect(x+n%3,y+(n>>5)%3,1,1);}}
  for(const [x,y] of this.data.paths){const b=this.biome(x,y);g.fillStyle=['park','snow'].includes(b)?'#b9b7a3':b==='desert'?'#c49643':b==='ruins'?'#a3a193':'#c19c53';g.fillRect(x,y,2,2);g.fillStyle='#ffdfa180';g.fillRect(x,y,2,.35);}
  for(const [x,y,type,b] of this.data.symbols)this.stamp(g,x,y,type,b);
  for(const [x,y] of this.data.homes)this.stamp(g,x,y,2,'park');
  const [px,py]=this.data.plaza;g.fillStyle='#c5c1a6';g.fillRect(px-8,py-8,16,16);g.strokeStyle='#817855';g.lineWidth=1;g.strokeRect(px-7,py-7,14,14);
  for(const p of this.data.landmarks||[]){
   g.fillStyle=p.kind==='cemetery'?'#77717c':p.kind==='farm'?'#d4ba60':'#c7bd9b';g.fillRect(p.x,p.y,p.width,p.height);g.strokeStyle='#4f493b';g.lineWidth=2;g.strokeRect(p.x,p.y,p.width,p.height);
   this.stamp(g,p.x+p.width/2,p.y+p.height/2,2,p.kind==='cemetery'?'ruins':'park');
   g.font='bold 9px sans-serif';g.textAlign='center';g.lineWidth=3;g.strokeStyle='#f3e5bc';g.strokeText(p.name,p.x+p.width/2,p.y-5);g.fillStyle='#352b26';g.fillText(p.name,p.x+p.width/2,p.y-5);
  }
  g.restore();
 }
 stamp(g,x,y,type,b){
  const name=type===0?(b==='snow'?'snow':b==='woodland'?'pine':b==='desert'?'oasis':'forest'):type===2?'house':type===3?'pond':type===4?'mountain':type===5&&b==='ruins'?'ruins':null;
  const image=name&&this.stamps[name];if(image){const w=type===0?7:type===2?9:11,h=w*image.height/image.width;g.drawImage(image,x-w/2,y-h+3,w,h);return;}
  g.save();g.translate(x,y);g.fillStyle='#3b392526';g.fillRect(-1,1,5,2);
  if(type===0){
   g.fillStyle='#64553a';g.fillRect(0,1,1,2);
   if(b==='desert'){g.fillStyle='#617444';g.fillRect(0,-3,1,5);g.fillRect(-2,-2,2,1);g.fillRect(1,-1,2,1);}
   else if(b==='snow'||b==='woodland'){g.fillStyle='#25482b';g.beginPath();g.moveTo(.5,-5);g.lineTo(3,1);g.lineTo(-2,1);g.closePath();g.fill();g.fillStyle=b==='snow'?'#eefbff':'#6caf48';g.beginPath();g.moveTo(.5,-5);g.lineTo(1.5,-1);g.lineTo(-1.5,-1);g.closePath();g.fill();g.fillStyle=b==='snow'?'#9dd1df':'#438b31';g.fillRect(-1,0,2,1);}
   else {g.fillStyle='#23562b';g.fillRect(-2,-3,5,3);g.fillRect(-1,-4,3,5);g.fillStyle=b==='forest'?'#55a538':'#6bb344';g.fillRect(-2,-3,4,2);g.fillRect(-1,-4,2,4);g.fillStyle='#a9e25d';g.fillRect(-1,-3,2,1);g.fillStyle='#2f6a2c';g.fillRect(1,-1,2,1);}
  }else if(type===1){g.fillStyle=b==='snow'?'#9aada8':'#8d8770';g.fillRect(0,-1,3,2);g.fillStyle='#cbc3a0';g.fillRect(0,-1,2,1);}
  else if(type===2){g.fillStyle='#48352b';g.fillRect(-3,-2,7,6);g.fillStyle='#f3dd99';g.fillRect(-2,-1,5,4);g.fillStyle='#c54732';g.beginPath();g.moveTo(-4,-1);g.lineTo(.5,-5);g.lineTo(5,-1);g.closePath();g.fill();g.fillStyle='#f07542';g.beginPath();g.moveTo(-3,-1);g.lineTo(.5,-4);g.lineTo(.5,-1);g.fill();g.fillStyle='#734326';g.fillRect(0,1,1,2);g.fillStyle='#56cbf4';g.fillRect(-2,0,1,1);g.fillRect(2,0,1,1);}
  else if(type===3){g.fillStyle='#17768e';g.beginPath();g.ellipse(1,1,5,3.5,0,0,Math.PI*2);g.fill();g.fillStyle='#45c5e8';g.fillRect(-2,0,4,1);g.fillStyle='#9eefff80';g.fillRect(-1,2,4,1);}
  else if(type===4){g.fillStyle='#736448';g.beginPath();g.moveTo(-4,3);g.lineTo(0,-4);g.lineTo(4,3);g.closePath();g.fill();g.fillStyle='#d6b783';g.beginPath();g.moveTo(-3,2);g.lineTo(0,-3);g.lineTo(0,2);g.fill();}
  else if(b==='ruins'){g.fillStyle='#726c5c';g.fillRect(-3,-2,2,5);g.fillRect(2,-2,2,5);g.fillStyle='#d0c4a4';g.fillRect(-3,-3,7,2);}
  else if(b==='park'){g.fillStyle='#687f80';g.fillRect(-3,-2,6,5);g.fillStyle='#bac8b8';g.fillRect(-1,-1,2,3);}
  else {g.fillStyle='#33523c';g.fillRect(-4,-5,9,6);g.fillStyle='#748c46';g.fillRect(-2,-6,5,2);}
  g.restore();
 }
 update(cells=[]){
  const key=cells.map(c=>c.cx+','+c.cy).sort().join(';');
  if(key!==this.key){this.key=key;this.cells=cells;}
 }
 draw(g,x=0,y=0,w=this.width,h=this.height){
  const width=g.canvas.width,height=g.canvas.height;
  g.fillStyle='#d0bd8e';g.fillRect(0,0,width,height);
  if(!this.data)return;
  const left=Math.max(0,x),top=Math.max(0,y),right=Math.min(this.width,x+w),bottom=Math.min(this.height,y+h);
  if(right<=left||bottom<=top)return;
  const sx=width/w,sy=height/h,destX=(left-x)*sx,destY=(top-y)*sy,destWidth=(right-left)*sx,destHeight=(bottom-top)*sy;
  g.imageSmoothingEnabled=true;
  g.drawImage(this.base,left*this.scale,top*this.scale,(right-left)*this.scale,(bottom-top)*this.scale,destX,destY,destWidth,destHeight);
  // Shade only this minimap-sized view. Exploration never repaints the continent.
  if(this.mask.width!==width||this.mask.height!==height){this.mask.width=width;this.mask.height=height;}
  const shade=this.mask.getContext('2d'),chunk=this.data.chunkSize||32;
  shade.clearRect(0,0,width,height);
  shade.fillStyle='rgba(224,211,175,.18)';shade.fillRect(destX,destY,destWidth,destHeight);
  shade.globalCompositeOperation='destination-out';shade.fillStyle='#000';shade.filter='blur(3px)';
  for(const cell of this.cells){
   const cx=cell.cx*chunk,cy=cell.cy*chunk;
   if(cx+chunk<x||cy+chunk<y||cx>x+w||cy>y+h)continue;
   shade.fillRect((cx-x)*sx,(cy-y)*sy,chunk*sx,chunk*sy);
  }
  shade.filter='none';shade.globalCompositeOperation='source-over';
  g.drawImage(this.mask,0,0);
 }
}
export function drawHeading(g,x,y,heading=0,size=10){g.save();g.translate(x,y);g.rotate(heading);g.beginPath();g.moveTo(0,-size);g.lineTo(size*.65,size*.65);g.lineTo(0,size*.3);g.lineTo(-size*.65,size*.65);g.closePath();g.fillStyle='#ffe783';g.strokeStyle='#3b2816';g.lineWidth=2;g.shadowColor='#0008';g.shadowBlur=3;g.fill();g.stroke();g.restore();}
