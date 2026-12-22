import {presentedMoving} from './world-local-movement.js?v=16';
export function stationaryAttackTarget(object,aim){
 if(!object||!Array.isArray(aim)||aim.length!==2||!aim.every(Number.isFinite)||object.logic?._locationDelta?.length>0||presentedMoving(object))return null;
 const at=object.getLocation();if(!at||Math.hypot(at.x-aim[0],at.y-aim[1])<.01)return null;
 return aim;
}
