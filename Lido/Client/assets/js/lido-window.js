export function lidoWindowBounds(width,height,tower=false){
 const sceneHeight=tower?558:493;
 const scale=Math.max(.1,Math.min((width-12)/722,(height-44)/sceneHeight,2.5));
 return {width:722*scale+4,height:sceneHeight*scale+36};
}
