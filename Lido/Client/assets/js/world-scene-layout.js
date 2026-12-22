const TERRAIN_TYPES=new Set(['country_grass','xmas11_stonefloor','fantasy_c22_cobblestonefloor','kasja_sghibli_l_dirt','tiki_sand','xmas_c15_snow','country_soil','wildwest_floor2','hween_c22_marblefloor','gothic_carpet','gothic_carpet2']);
/** Reuse layout records while reading current native depth and texture each frame. */
export class WorldSceneLayout {
 constructor(){this.records=new WeakMap();this.planeTextures=new Set();this.terrain=[];this.foreground=[];}
 update(native,sorted=[]){
  this.planeTextures.clear();this.terrain.length=0;this.foreground.length=0;
  for(const item of sorted){const s=item.sprite;if(s?.spriteType===2||TERRAIN_TYPES.has(s?.type))this.planeTextures.add(s.texture);}
  for(let index=0;index<native.length;index++){
   const child=native[index];if(this.planeTextures.has(child.texture)){this.terrain.push(child);continue;}
   const item=sorted[index],asset=item?.sprite?.libraryAssetName;let row=this.records.get(child);
   if(!row){row={child};this.records.set(child,row);}
   if(row.asset!==asset){row.asset=asset;row.unit=asset?.startsWith('avatar_')?Number(asset.slice(7)):undefined;}
   row.depth=item?.z??-Infinity;this.foreground.push(row);
  }
  return this;
 }
}
