export const WORLD_POWERS=Object.freeze({
 1:{name:'Fireball azul',persistent:false,effect:'fireball_blue_missile_high',effectUrl:'/assets/wow-combat/previews/166127/effect.json',attachment:'projectile',soundUrl:'/assets/wow-combat/audio/568461-fireballimpacta.ogg',sound:'fireball-impact'},
 2:{name:'Poison Cloud · Grobbulus',persistent:false,looping:true,duration:1500,effect:'poison_cloud_grobbulus',effectUrl:'/assets/wow-combat/previews/166642/effect.json',attachment:'combat-area'},
 3:{name:'Immolate',persistent:false,effect:'immolate_impact_chest',effectUrl:'/assets/wow-combat/previews/166401/effect.json',attachment:'target-chest',sound:'immolate',soundUrl:'/assets/wow-combat/audio/569153-immolate.ogg'},
 4:{name:'Círculo rúnico · sin colisión',persistent:true,effect:'creature_scourgerunecirclecrystal_no_coll',attachment:'ground'},
 5:{name:'Tranquilidad · 9 tiles',persistent:false,effect:'tranquility_area',impact:'tranquility_impact_base',attachment:'area',sound:'tranquility'},
 6:{name:'Seal of Crusader · Shadow Strikes',persistent:true,timed:true,duration:60000,effect:'sealofcrusader_impact',state:'shadow_strikes_state_hand',attachment:'base',stateAttachment:'hand',sound:'sealofcrusader_impact',stateSound:'spell_shadowstrike_cast'},
 7:{name:'Blizzard',persistent:false,looping:true,duration:1500,effect:'blizzard_spawn',effectUrl:'/assets/wow-combat/previews/309825/effect.json',attachment:'combat-area',sound:'blizzard',soundUrl:'/assets/wow-combat/audio/568128-blizzardimpact1f.ogg'},
 8:{name:'Bloodlust',persistent:true,timed:true,duration:60000,effect:'bloodlust_player_cast_head',state:'bloodlust_player_state_head',attachment:'head',stateAttachment:'head',visualScale:2.4,sound:'bloodlust_player_cast_head'},
 9:{name:'Shield Wall · azul',persistent:true,timed:true,duration:30000,effect:'shieldwall_impact_base_blue',effectUrl:'/assets/wow-combat/previews/241027/effect.json',attachment:'body',visualScale:2.2},
 10:{name:'Lightning Bolt',persistent:false,effect:'lightningbolt_missile',effectUrl:'/assets/wow-combat/previews/166497/effect.json',attachment:'projectile',basic:true,sound:'lightningbolt-impact',soundUrl:'/assets/wow-combat/audio/568516-lightningboltimpact.ogg'},
 11:{name:'Golpe de espada',persistent:false,effect:'cleave_cast_base',effectUrl:'/assets/wow-combat/previews/165796/effect.json',attachment:'base',basic:true,sound:'cleave-target',soundUrl:'/assets/wow-combat/audio/568227-cleavetarget.ogg'}
});
export function phaseAt(config,elapsed,players){
 const initial=players.get(config.effect);
 if(!initial)return null;
 const length=initial.effect.duration_ms;
 if(config.duration&&elapsed>=(config.state?length:0)+config.duration)return null;
 if(config.state&&elapsed>=length)return {id:config.state,elapsed:elapsed-length,repeat:true,attachment:config.stateAttachment,phase:'state'};
 if(!config.persistent&&!config.looping&&config.attachment!=='projectile'&&elapsed>=length)return null;
 return {id:config.effect,elapsed,repeat:!!config.persistent&&!config.state||!!config.looping||config.attachment==='projectile',attachment:config.attachment,phase:config.state?'cast':'active'};
}
export function inTranquilityTile(x,y,cx,cy){return Math.abs(Math.round(x)-cx)<=1&&Math.abs(Math.round(y)-cy)<=1;}
// Native eight-direction right-hand anchors, in units of the avatar's tile scale.
export const HAND_ANCHORS=[[.16,-.42],[.21,-.42],[.24,-.40],[.20,-.36],[-.16,-.36],[-.24,-.40],[-.21,-.42],[-.16,-.42]];
