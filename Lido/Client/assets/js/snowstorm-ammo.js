export function snowAmmoState(player,now,pendingShots=0,emptyUntil=0,pendingPickup=false){
 const ammo=Math.max(0,Math.min(5,player.ammo-pendingShots));
 const loading=ammo<5&&player.stun<=now&&(player.making>now||pendingPickup);
 return {ammo,loading,slot:4-ammo,warning:ammo===0&&!loading&&emptyUntil>performance.now()};
}

export function drawSnowAmmo(ctx,state,image,time){
 ctx.clearRect(0,0,57,202);
 if(state.loading){
  const frame=Math.floor(time/100)%8+1,sprite=image(`load_${frame}.png`);
  if(sprite)ctx.drawImage(sprite,14,14+state.slot*36,30,30);
 }else if(state.warning){
  const frame=[1,2,3,4,3,2][Math.floor(time/75)%6],sprite=image(`ui_no_balls_${frame}.png`);
  if(sprite)ctx.drawImage(sprite,14,14,29,173);
 }
}
