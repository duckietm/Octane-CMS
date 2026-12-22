/** Fixed purple ritual circle; a clockwise fill replaces the text label. */
export function drawSummonWarning(ctx,progress){
 const fill=Math.max(0,Math.min(1,progress));
 ctx.clearRect(0,0,192,192);ctx.save();ctx.translate(96,96);ctx.scale(1,.5);
 ctx.beginPath();ctx.arc(0,0,86,0,Math.PI*2);ctx.fillStyle='rgba(151,58,210,.1)';ctx.fill();
 if(fill>0){ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,86,-Math.PI/2,-Math.PI/2+Math.PI*2*fill);ctx.closePath();ctx.fillStyle='rgba(170,66,230,.6)';ctx.fill();}
 ctx.beginPath();ctx.arc(0,0,86,0,Math.PI*2);ctx.strokeStyle='#dd8eff';ctx.lineWidth=3;ctx.stroke();ctx.restore();return fill;
}
