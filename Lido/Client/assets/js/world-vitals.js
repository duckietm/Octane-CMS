export function predictedMana(v,elapsed){
 const dt=Math.max(0,Math.min(3,elapsed)),drain=(v.manaPowers?.length??v.activePowers?.filter(k=>k===4).length??0)*(v.drainPerPower??1.3);
 if(v.manaRegenStep>0){
  const interval=v.manaRegenInterval||.5,carry=v.manaRegenElapsed||0,ticks=Math.floor((carry+dt+1e-8)/interval);let mana=v.mana,rate=drain;
  const spend=seconds=>{mana=Math.max(0,mana-seconds*rate);if(mana<=.00001)rate=0;};
  if(ticks){spend(interval-carry);mana=Math.min(v.max_mana,mana+v.manaRegenStep);mana=Math.min(v.max_mana,mana+(ticks-1)*(v.manaRegenStep-rate*interval));spend(Math.max(0,carry+dt-ticks*interval));}else spend(dt);
  return mana;
 }
 return Math.max(0,Math.min(v.max_mana,v.mana+dt*((v.regen??.3)-drain)));
}
