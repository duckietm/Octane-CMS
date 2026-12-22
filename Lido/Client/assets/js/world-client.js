import {installDungeonDoors} from './world-dungeon-doors.js?v=2';
import {mountSnowStorm} from './snowstorm.js?v=31';
import {SnowStormClient} from './snowstorm-socket.js?v=1';
import {mountBattleBall} from './battleball.js?v=24';
import {mountLido} from './lido.js?v=25';
import {N as Nitro,R as RoomVariables,eW as RoomModelEvent} from '../nitro-renderer.edf40803.js';
import {s as PixiSettings,o as ScaleModes} from '../vendor.1856757d.js';
import {mountRpgHud} from './world-rpg-hud-habbo.js?v=177';
import {mountRoomInterface} from './hitty-room-interface.js?v=20';
import {watchRoomTransitions} from './hitty-room-transition.js?v=6';
import {mountVoltIcons} from './volt-icons.js?v=16';
import {mountVoltRewardTrack} from './volt-reward-track.js?v=9';
import {mountVoltWiredVisuals} from './volt-wired-visual.js';
import {mountVoltCalendarEditor} from './volt-wired-calendar.js?v=room-wired-31';
import {nativeMovementLocation} from './world-local-movement.js?v=16';
import {createWorldCamera,dungeonCameraScale} from './world-camera.js?v=6';
import {installWorldTileMarkers} from './world-pointer-navigation.js?v=14';
import {installWorldGroundSeams} from './world-ground-seams.js?v=4';
import {installStreamHeightmapParser,installWorldMinification,WORLD_CAMERA_SCALE} from './world-stream-view.js?v=3';
import {installPlazaNavigation} from './world-plaza-navigation.js?v=3';
import {installWorldUnitMenus} from './world-unit-menus.js?v=2';
import {installWorldTerrainWindow} from './world-terrain-window.js?v=8';
import {installWorldProjection,installStaticTerrainUpdates} from './world-render-budget.js?v=5';
import {installWorldObjectIndex} from './world-object-index.js?v=3';
import {installWorldFloorCache,translateWorldFloor} from './world-floor-cache.js?v=4';
import {installWorldFurnitureBudget} from './world-furniture-budget.js?v=7';
import {createEntryReadiness} from './world-entry-readiness.js?v=3';
import {installWorldRoomModels} from './world-room-models.js?v=1';

// The world customizes controls and local presentation over the native client.
// Network movement, room admission and gameplay remain authoritative on server.
const standalonePanel = new URLSearchParams(location.search).has('clientAction');
const webClient = !document.documentElement.classList.contains('hitty-mobile-app');
if (webClient && !standalonePanel) {
    mountRoomInterface();
    watchRoomTransitions(() => Nitro.instance);
    mountVoltIcons();
    mountVoltRewardTrack();
    mountVoltWiredVisuals();
    mountVoltCalendarEditor();
}
if(new URLSearchParams(location.search).get('world')==='1') {
    const optimizeWorld=new URLSearchParams(location.search).get('worldOptimization')!=='off';
    const touchLayout=matchMedia('(pointer: coarse)');
    let currentRenderer;
    function useLogicalResolution(nitro){
        const renderer=nitro?.application?.renderer;
        if(!renderer||renderer===currentRenderer)return;
        currentRenderer=renderer;
        Object.defineProperty(renderer,'resolution',{configurable:true,enumerable:true,get:()=>1,set:()=>{}});
        renderer.resize(innerWidth,innerHeight);
        for(const texture of renderer.texture.managedTextures)texture.setStyle(ScaleModes.NEAREST);
    }
    installStreamHeightmapParser(new RoomModelEvent(()=>{}).parserClass);
    PixiSettings.SCALE_MODE=ScaleModes.NEAREST;
    const parentOrigin=document.referrer?new URL(document.referrer).origin:'https://hitty.fun';
    const post=data=>window.parent!==window&&window.parent.postMessage(data,parentOrigin);
    let snowStormClient, snowStormConnection;
    mountSnowStorm(()=>{
        const connection=Nitro.instance?.communication?.connection;
        if(!connection?.isAuthenticated)throw Error('Conéctate al hotel para jugar a SnowStorm.');
        if(connection!==snowStormConnection){
            snowStormClient?.dispose();
            snowStormClient=new SnowStormClient(connection);
            snowStormConnection=connection;
        }
        return snowStormClient;
    });
    mountBattleBall(post,parentOrigin);
    mountLido(post,parentOrigin);
    let loadReady=false,loadStage='';const entryReady=createEntryReadiness({streamingGraceMs:webClient?1800:Infinity});
    const loadingTimer=setInterval(()=>{
        const n=Nitro.instance,e=n?.roomEngine,id=e?.activeRoomId,own=id?e.getRoomObject(id,n.roomSessionManager.getSession(id)?.ownRoomIndex,100):null;
        useLogicalResolution(n);
        const ready=entryReady(n,performance.now());
        const stage=n?.isReady?(own?'terrain':'room'):(n?.avatar?.isReady?'avatar':'connect');
        if(stage!==loadStage){loadStage=stage;const progress={connect:[10,'Conectando con Hitty…'],avatar:[55,'Preparando tu personaje…'],room:[75,'Entrando al continente…'],terrain:[92,'Cargando el terreno cercano…']}[stage];window.dispatchEvent(new CustomEvent('hitty:loading-progress',{detail:{percent:progress[0],label:progress[1]}}));}
        if(ready&&!loadReady){loadReady=true;window.dispatchEvent(new Event('hitty:client-ready'));clearInterval(loadingTimer);}
    },100);
    installPlazaNavigation(()=>Nitro.instance,parentOrigin,post);
    document.addEventListener('hitty:enter-world',()=>post({type:'hitty:plaza'}));
    let portals=[];
    window.addEventListener('message',event=>{
        if(event.source===window.parent&&event.origin===parentOrigin&&event.data?.type==='hitty:portals')portals=event.data.portals||[];
    });
    function releaseTerrain(visual){
        if(!visual)return;
        // This Nitro build repeatedly disposes plane[0] while popping the last plane.
        // Release each actual plane, and every temporary render texture, once.
        for(const plane of visual._planes||[])plane?.dispose();
        visual._planes=[];visual._visiblePlanes=[];visual._visiblePlaneSpriteNumbers=[];visual._isPlaneSet=false;
        const cache=visual._textureCache;
        if(cache){const textures=new Set([...(cache.RENDER_TEXTURE_CACHE||[]),...(cache.RENDER_TEXTURE_POOL?.values()||[])]);for(const texture of textures)if(texture?.baseTexture&&!texture.baseTexture.destroyed)texture.destroy(true);cache.RENDER_TEXTURE_POOL?.clear();cache.RENDER_TEXTURE_CACHE=[];}
        visual._assetUpdateCounter++;visual._data?.clearCache();visual.reset();
        // reset() restores all plane types to visible. Invalidate the cached
        // model counter so Nitro reapplies the outdoor wall/floor flags.
        visual.updateModelCounter=-1;
        const model=visual.object?.model;
        if(model)visual.updatePlaneVisibility(
            model.getValue(RoomVariables.ROOM_FLOOR_VISIBILITY)===1,
            model.getValue(RoomVariables.ROOM_WALL_VISIBILITY)===1,
            model.getValue(RoomVariables.ROOM_LANDSCAPE_VISIBILITY)===1);
    }
    function skipOutdoorWalls(visual){
        if(!visual||visual.__hittyOutdoorPlanes)return;
        if(optimizeWorld)installWorldFloorCache(visual);
        const update=visual.updatePlanes;
        visual.updatePlanes=function(...args){
            // Nitro otherwise rasterizes hidden walls before hiding their sprites.
            // Keep native floor geometry and mouse hit testing, skip only walls
            // and landscape planes that never appear in the outdoor world.
            for(const plane of this._planes||[])if(plane.type!==2)plane.canBeVisible=false;
            return update.apply(this,args);
        };
        visual.__hittyOutdoorPlanes=true;
    }
    const streamTimer=setInterval(()=>{
        const engine=Nitro.instance?.roomEngine;
        if(!engine)return;
        clearInterval(streamTimer);
        if(engine.__hittyStream)return;
        installWorldRoomModels(engine);
        if(optimizeWorld){installWorldTerrainWindow(engine);installWorldObjectIndex(engine);installWorldFurnitureBudget(engine);}
        const create=engine.createRoomInstance;
        engine.createRoomInstance=function(id,mapData){
            const streamed=this.getRoomInstanceModelName(id)?.startsWith('hitty_stream_');
            const roomObject=streamed?this.getRoomOwnObject(id):null;
            if(streamed)skipOutdoorWalls(roomObject?.visualization);
            if(roomObject?.logic&&roomObject.model.getValue(RoomVariables.ROOM_MAP_DATA)) {
                const previous=roomObject.model.getValue(RoomVariables.ROOM_MAP_DATA);
                const translated=optimizeWorld&&translateWorldFloor(roomObject.visualization,previous,mapData);
                if(!translated)releaseTerrain(roomObject.visualization);
                // Refresh only native floor planes. Keep the room, avatar objects,
                // camera, actions and chat session alive across chunk boundaries.
                roomObject.logic.onObjectRoomMapUpdateMessage({mapData});
                // Nitro also marks every map update as a changed floor hole.
                // Translation was accepted only when both maps have no holes.
                if(translated)roomObject.visualization._holeUpdateTime=roomObject.model.getValue(RoomVariables.ROOM_FLOOR_HOLE_UPDATE_TIME);
                const model=this.getRoomInstance(id)?.model,d=mapData.dimensions;
                if(model&&d)for(const axis of ['X','Y']){
                    model.setValue('room_min_'+axis.toLowerCase(),d['min'+axis]);
                    model.setValue('room_max_'+axis.toLowerCase(),d['max'+axis]);
                }
                this.updateRoomInstancePlaneVisibility(id,false,true);
                this.__hittyStreamUpdates=(this.__hittyStreamUpdates||0)+1;
                return;
            }
            const result=create.call(this,id,mapData);
            if(streamed){
                skipOutdoorWalls(this.getRoomOwnObject(id)?.visualization);
                this.updateRoomInstancePlaneVisibility(id,false,true);
            }
            return result;
        };
        engine.__hittyStream=true;
        const updateCamera=engine.updateRoomCamera,followWorld=createWorldCamera(engine);
        engine.updateRoomCamera=function(id,canvasId,position,time){
            if(/^hitty_(stream|dungeon)_/.test(this.getRoomInstanceModelName(id)||'')&&position)
                return followWorld(id,canvasId,position);
            return updateCamera.call(this,id,canvasId,position,time);
        };
        const openPortal=id=>{
            const portal=portals.find(p=>Number(p.item_id)===Number(id)),room=engine.activeRoomId;
            const own=engine.getRoomObject(room,Nitro.instance.roomSessionManager.getSession(room)?.ownRoomIndex,100),p=own?.getLocation();
            if(portal&&p&&engine.getRoomInstanceModelName(room)?.startsWith('hitty_stream_')&&Math.abs(p.x-portal.x)+Math.abs(p.y-portal.y)<=2)post({type:'hitty:map'});
        };
        const handler=engine._roomObjectEventHandler,doubleClick=handler.handleRoomObjectMouseDoubleClickEvent;
        handler.handleRoomObjectMouseDoubleClickEvent=function(event,room){openPortal(event.objectId);return doubleClick.call(this,event,room);};
        // Teleporter logic emits a state change directly on double click.
        const changeState=handler.changeObjectState;
        handler.changeObjectState=function(room,id,...args){openPortal(id);return changeState.call(this,room,id,...args);};
        const use=engine.useRoomObject;
        engine.useRoomObject=function(id,category){if(category===10)openPortal(id);return use.call(this,id,category);};
        const nitro=Nitro.instance;
        installWorldUnitMenus(engine,nitro.roomSessionManager);
        installWorldTileMarkers(engine);
        const link=nitro.createLinkEvent;
        nitro.createLinkEvent=function(url){if(url?.startsWith('avatar-editor/'))return;return link.call(this,url);};
        // Habbo pixel art stays sharp at one device pixel per logical pixel.
        // Avoid allocating a larger framebuffer on fractional/high DPI displays.
        useLogicalResolution(nitro);
        if(nitro.application?.ticker)nitro.application.ticker.maxFPS=60;
        const dispatch=nitro.events.dispatchEvent;
        nitro.events.dispatchEvent=function(event){
            if(event?.type===Nitro.WEBGL_CONTEXT_LOST){post({type:'hitty:webgl-lost'});return;}
            return dispatch.call(this,event);
        };
        document.addEventListener('webglcontextlost',event=>{event.preventDefault();post({type:'hitty:webgl-lost'});},true);
        document.addEventListener('webglcontextrestored',()=>{releaseTerrain(engine.getRoomOwnObject(engine.activeRoomId)?.visualization);post({type:'hitty:webgl-restored'});},true);
        // Native Habbo camera follow normally expires after the entrance.
        // Keep that native follow active while exploring the outdoor continent.
        setInterval(()=>{
            const id=engine.activeRoomId;
            const outdoor=engine.getRoomInstanceModelName(id)?.startsWith('hitty_stream_');
            const dungeon=engine.getRoomInstanceModelName(id)?.startsWith('hitty_dungeon_');
            const canvas=outdoor||dungeon?engine.getRoomInstanceRenderingCanvas(id,1):null;
            if(dungeon)engine.updateRoomInstancePlaneVisibility(id,false,true);
            if(canvas)installWorldMinification(canvas,ScaleModes);
            if(canvas)installWorldGroundSeams(canvas,engine,id);
            // Install the state cache around the ground artwork adapter too,
            // so unchanged floors do not repeat texture work every frame.
            if(canvas&&optimizeWorld){installWorldProjection(canvas.geometry);installStaticTerrainUpdates(canvas);}
            const dungeonScale=dungeon?dungeonCameraScale(innerHeight):null;
            if(canvas&&(!canvas.__hittyWideView||dungeon&&canvas.__hittyDungeonScale!==dungeonScale)){
                engine.setRoomInstanceRenderingCanvasScale(id,1,dungeon?dungeonScale:WORLD_CAMERA_SCALE,null,null,true);
                canvas.__hittyWideView=true;
                canvas.__hittyDungeonScale=dungeonScale;
            }
            useLogicalResolution(nitro);
            const targetFps=webClient&&touchLayout.matches?40:60;
            if(nitro.isReady&&nitro.application?.ticker&&nitro.application.ticker.maxFPS!==targetFps)nitro.application.ticker.maxFPS=targetFps;
            if((outdoor||dungeon)&&!engine._activeRoomIsDragged)
                engine.getRoomCamera(id)?.activateFollowing(1500);
            const unit=engine.getRoomObject(id,nitro.roomSessionManager.getSession(id)?.ownRoomIndex,100),p=nativeMovementLocation(unit);
            if(p)post({type:'hitty:position',position:{roomId:id,x:Math.round(p.x),y:Math.round(p.y)}});
        },500);
    },50);
    const style=document.createElement('link');style.rel='stylesheet';style.href='/assets/css/world-hud-exact.css?v=32';document.head.append(style);document.documentElement.classList.add('hitty-rpg');
    installDungeonDoors(()=>Nitro.instance);
    mountRpgHud(post,parentOrigin);
    const rentalTimer=setInterval(()=>{
        const Logic=Nitro.instance?.roomEngine?._logicFactory?.getLogicType('furniture_rentable_space');
        if(!Logic)return;
        clearInterval(rentalTimer);
        if(Logic.prototype.__hittyRentalData)return;
        const update=Logic.prototype.update;
        Logic.prototype.update=function(time){
            const model=this.object?.model;
            const raw=model?.getValue('furniture_data');
            // This classic build's rental logic expects a getValue accessor,
            // while inventory previews and map stuff-data supply plain values.
            if(model && typeof raw?.getValue!=='function') {
                const data=raw && typeof raw==='object'?{...raw}:{};
                Object.defineProperty(data,'getValue',{value:key=>data[key]});
                model.setValue('furniture_data',data);
            }
            return update.call(this,time);
        };
        Logic.prototype.__hittyRentalData=true;
    },100);
    const update=()=>{
        const rooms=document.querySelector('.nitro-toolbar .icon-rooms');
        if(rooms){rooms.title='Todas las salas';rooms.setAttribute('aria-label','Todas las salas');}
        const toolbar=document.querySelector('.nitro-toolbar .toolbar-navigation-list');
        if(toolbar){
            for(const [className,label,icon,type] of [
                ['hitty-home-button','Home','home','home'],
                ['hitty-plaza-button','Mundo principal Ã‚Â· Plaza','world','plaza'],
                ['hitty-map-button','Mapa del mundo','map','map']
            ])if(!toolbar.querySelector('.'+className)){
                const b=document.createElement('button');b.type='button';b.className=className+' navigation-item hitty-rpg-action';b.title=label;b.setAttribute('aria-label',label);b.innerHTML='<img src="/assets/images/rpg/'+icon+'.svg" alt="">';b.onclick=()=>post({type:'hitty:'+type});toolbar.prepend(b);
            }
            for(const [selector,label] of [['icon-rooms','Todas las salas'],['icon-catalog','CatÃƒÂ¡logo'],['icon-inventory','Mis cosas'],['icon-friendall','Amigos'],['icon-camera','CÃƒÂ¡mara']]){
                const item=toolbar.querySelector('.'+selector);if(item){item.title=label;item.setAttribute('aria-label',label);item.setAttribute('role','button');item.tabIndex=0;if(!item.dataset.rpgKeys){item.dataset.rpgKeys='1';item.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();item.click();}});}}
            }
        }
    };
    // Enemy labels, combat numbers and chat change frequently; only toolbar
    // mounts/unmounts require these toolbar labels and buttons to be refreshed.
    let toolbarUpdatePending=false;
    new MutationObserver(records=>{
        const relevant=records.some(record=>record.target.closest?.('.nitro-toolbar')||[...record.addedNodes].some(node=>node.nodeType===1&&(node.matches?.('.nitro-toolbar')||node.querySelector?.('.nitro-toolbar'))));
        if(relevant&&!toolbarUpdatePending){toolbarUpdatePending=true;requestAnimationFrame(()=>{toolbarUpdatePending=false;update();});}
    }).observe(document.documentElement,{childList:true,subtree:true});update();
    document.addEventListener('click',event=>{
        if(!event.target.closest('.nitro-toolbar .icon-rooms'))return;
        event.preventDefault();event.stopImmediatePropagation();
        Nitro.instance.createLinkEvent('navigator/search/hotel_view');
    },true);
}





/* Hitty build: hitty-world-2026.12.12 */
