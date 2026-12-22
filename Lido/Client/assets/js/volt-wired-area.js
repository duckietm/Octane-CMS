import {N as Nitro} from '../nitro-renderer.edf40803.js';
import {projectScenePoint} from './world-scene-point.js?v=1';

const svgNS = 'http://www.w3.org/2000/svg';

function makeFurnitureTranslucent(engine, room, canvas) {
    const render=canvas.render;
    const modified=new Map();
    function restore() {
        for (const [sprite,alpha] of modified) if (!sprite.destroyed) sprite.alpha=alpha;
        modified.clear();
    }
    function renderPreview(...args) {
        restore();
        const result=render.apply(this,args);
        if(engine.activeRoomId!==room)return result;
        const furniture=new Set([10,20].flatMap(type=>engine.getRoomObjects(room,type).map(object=>String(object.instanceId))));
        this._sortableSprites.forEach((entry,index)=>{
            if(!furniture.has(entry.name))return;
            const sprite=this.getExtendedSprite(index);
            if(!sprite)return;
            modified.set(sprite,sprite.alpha);
            sprite.alpha*=.2;
        });
        return result;
    }
    canvas.render=renderPreview;
    return ()=>{
        restore();
        if(canvas.render===renderPreview)canvas.render=render;
    };
}

// The old renderer has no area manager. Use its room projection to select
// inclusive tile bounds and leave the room's normal pointer input untouched.
export function wireAreaPicker(section, read, update) {
    const layer = document.createElementNS(svgNS, 'svg');
    const shape = document.createElementNS(svgNS, 'path');
    layer.classList.add('hitty-wired-area-preview');
    layer.setAttribute('aria-hidden', 'true');
    layer.append(shape);
    const input = document.createElement('div');
    input.className = 'hitty-wired-area-input';
    input.hidden = true;
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancelar selección';
    input.append(cancel);
    document.body.append(layer, input);
    const nitro = Nitro.instance, engine = nitro.roomEngine, room = engine.activeRoomId;
    const dialogNode=()=>section.closest('dialog');
    let first, last, frame, levels=[0], fadedCanvas, restoreFurniture;
    const floor=()=>engine.getRoomObject(room,-1,0)?.logic?._planeParser;
    const height=(x,y)=>Math.max(0,floor()?.getTileHeight(x,y)||0);

    function scene() {
        const canvas = engine.getRoomInstanceRenderingCanvas(room, 1);
        const renderer = nitro.application?.renderer;
        const session = nitro.roomSessionManager.getSession(room);
        const avatar = engine.getRoomObject(room, session?.ownRoomIndex, 100);
        const bounds = renderer?.view?.getBoundingClientRect();
        if (!avatar || !canvas?.geometry || !bounds?.width || !bounds.height) return null;
        const Vector = avatar.getLocation().constructor;
        return (x, y, z=0) => {
            const point = projectScenePoint(canvas, canvas.geometry, new Vector(x,y,z));
            return point && [
                bounds.left + (point.x*canvas.scale+canvas.screenOffsetX)*bounds.width/renderer.screen.width,
                bounds.top + (point.y*canvas.scale+canvas.screenOffsetY)*bounds.height/renderer.screen.height
            ];
        };
    }

    function tile(event) {
        const project = scene();
        if (!project) return null;
        const [x,y] = project(0,0), [ax,ay] = project(1,0), [bx,by] = project(0,1);
        const determinant = (ax-x)*(by-y)-(ay-y)*(bx-x);
        if (Math.abs(determinant)<.01) return null;
        const terrain = engine.getLegacyWallGeometry(room);
        const atHeight = height => {
            const [left,top] = project(0,0,height);
            const dx=event.clientX-left, dy=event.clientY-top;
            return [Math.round((dx*(by-y)-dy*(bx-x))/determinant), Math.round((dy*(ax-x)-dx*(ay-y))/determinant)];
        };
        for (const level of levels) {
            const candidate=atHeight(level);
            if (terrain?.isRoomTile(...candidate) && height(...candidate)===level) return candidate;
        }
        return null;
    }

    function area() {
        return [Math.min(first[0],last[0]),Math.min(first[1],last[1]),
            Math.abs(first[0]-last[0])+1,Math.abs(first[1]-last[1])+1];
    }

    function render() {
        if (!section.isConnected || !section.closest('dialog')?.open || engine.activeRoomId!==room) {
            restoreFurniture?.();
            layer.remove(); input.remove();
            dialogNode()?.classList.remove('hitty-wired-selecting');
            document.removeEventListener('keydown', onKey, true);
            return;
        }
        const canvas=engine.getRoomInstanceRenderingCanvas(room,1);
        if(canvas!==fadedCanvas){
            restoreFurniture?.();
            fadedCanvas=canvas;
            restoreFurniture=typeof canvas?.getExtendedSprite==='function'&&canvas._sortableSprites
                ? makeFurnitureTranslucent(engine,room,canvas) : null;
        }
        const [x,y,width,depth] = first ? area() : input.hidden ? read() : [0,0,0,0];
        const project = width>0 && depth>0 ? scene() : null;
        const terrain=engine.getLegacyWallGeometry(room), parser=floor(), spans=[];
        if(project&&terrain&&parser){
            const endX=Math.min(x+width,parser.tileMapWidth), endY=Math.min(y+depth,parser.tileMapHeight);
            for(let row=y;row<endY;row++){
                for(let col=x;col<endX;){
                    if(!terrain.isRoomTile(col,row)){col++;continue;}
                    const start=col, z=height(col,row);
                    do {col++;} while(col<endX&&terrain.isRoomTile(col,row)&&height(col,row)===z);
                    const corners=[[start-.5,row-.5],[col-.5,row-.5],[col-.5,row+.5],[start-.5,row+.5]];
                    const points=corners.map(([px,py])=>project(px,py,z));
                    if(points.every(Boolean))spans.push('M'+points.map(point=>point.join(',')).join('L')+'Z');
                }
            }
        }
        const path=spans.join('');
        if(shape.getAttribute('d')!==path)shape.setAttribute('d',path);
        frame=requestAnimationFrame(render);
    }

    function finish(save=false) {
        if (save && first) update(area());
        first=last=null;
        input.hidden=true;
        dialogNode()?.classList.remove('hitty-wired-selecting');
    }

    function onKey(event) {
        if (input.hidden || event.key!=='Escape') return;
        event.preventDefault(); event.stopImmediatePropagation(); finish();
    }

    input.onpointerdown=event=>{
        if (event.target===cancel || !event.isPrimary || event.button!==0) return;
        first=last=tile(event);
        if (!first) return;
        event.preventDefault();
        input.setPointerCapture(event.pointerId);
    };
    input.onpointermove=event=>{ if (first) last=tile(event)||last; };
    input.onpointerup=()=>{ if (first) finish(true); };
    input.onpointercancel=()=>finish();
    cancel.onclick=()=>finish();
    return function show(select) {
        if (!frame) {
            frame=requestAnimationFrame(render);
            document.addEventListener('keydown',onKey,true);
        }
        if (select) {
            const parser=floor(), terrain=engine.getLegacyWallGeometry(room), available=new Set([0]);
            for (let y=0;y<(parser?.tileMapHeight??0);y++) {
                for (let x=0;x<parser.tileMapWidth;x++) {
                    if (terrain?.isRoomTile(x,y)) available.add(height(x,y));
                }
            }
            levels=[...available].sort((first,second)=>second-first);
            input.hidden=false;
            dialogNode()?.classList.add('hitty-wired-selecting');
        }
    };
}
