const art='/assets/volt-panels/media/images/';
const svg='http://www.w3.org/2000/svg';
let nextBoard=0;
export const furnitureSources=[
    [100,'Usar los muebles elegidos'],[200,'Usar los muebles del selector'],
    [201,'Usar los muebles de la señal'],[0,'Usar el mueble causante']
];
export const avatarSources=[[0,'Usar el avatar causante'],[200,'Usar los avatares del selector'],[201,'Usar los avatares de la señal']];

export function sourceWheel(form,title,current,options) {
    const section=document.createElement('fieldset'), legend=document.createElement('legend');
    const row=document.createElement('div'), text=document.createElement('span'), value=document.createElement('input');
    legend.textContent=title;
    row.className='volt-source-wheel';
    text.setAttribute('aria-live','polite');
    value.type='hidden';
    for(const [direction,icon,label] of [[-1,'left','Origen anterior'],[1,'right','Origen siguiente']]){
        const button=document.createElement('button');
        button.type='button';
        button.className='btn';
        button.setAttribute('aria-label',title+' · '+label);
        button.append(image('wired/native/arrow-'+icon+'.png'));
        button.onclick=()=>{
            const index=Math.max(0,options.findIndex(([id])=>id===Number(value.value)));
            value.value=options[(index+direction+options.length)%options.length][0];
            value.dispatchEvent(new Event('change'));
        };
        row.append(button);
    }
    row.firstChild.after(text);
    const refresh=()=>{text.textContent=options.find(([id])=>id===Number(value.value))?.[1]??'';};
    value.value=options.some(([id])=>id===current)?current:options[0][0];
    value.addEventListener('change',refresh);
    refresh();
    section.append(legend,row,value);
    form.append(section);
    return value;
}

function image(path) {
    const img=document.createElement('img');
    img.src=art+path;
    img.alt='';
    return img;
}

export function neighborhoodBoard(form, encoded, rootX, rootY) {
    const section=document.createElement('fieldset'), title=document.createElement('legend');
    title.textContent='Seleccionar casillas vecinas';
    const tools=document.createElement('div');
    tools.className='volt-neighborhood-tools';
    const board=document.createElementNS(svg,'svg');
    board.classList.add('volt-neighborhood-board');
    board.setAttribute('aria-label','Cuadrícula isométrica');
    board.setAttribute('tabindex','0');
    const filterId='volt-neighbor-'+ ++nextBoard;
    const filters=document.createElementNS(svg,'defs');
    for(const [suffix,matrix] of [
        ['selected','0 0 0 0 0  0 0.4 0 0 0  0 0 0.8 0 0  0 0 0 1 0'],
        ['empty','0.2 0 0 0 0  0 0.2 0 0 0  0 0 0.2 0 0  0 0 0 1 0']
    ]){
        const filter=document.createElementNS(svg,'filter'), color=document.createElementNS(svg,'feColorMatrix');
        filter.id=filterId+'-'+suffix;
        filter.setAttribute('color-interpolation-filters','sRGB');
        color.setAttribute('type','matrix');color.setAttribute('values',matrix);
        filter.append(color);filters.append(filter);
    }
    const value=document.createElement('input');
    value.type='hidden';
    value.value=encoded;
    const coordinates=document.createElement('div');
    coordinates.className='volt-neighborhood-coordinates';
    const [x,y]=[['X',rootX],['Y',rootY]].map(([name,initial])=>{
        const label=document.createElement('label'), control=document.createElement('input');
        label.textContent=name+':';
        control.type='number';control.min=-64;control.max=64;control.required=true;control.value=initial??0;
        control.addEventListener('input',paint);
        label.append(control);
        coordinates.append(label);
        return control;
    });
    section.append(title,tools,board,coordinates,value);
    form.append(section);
    const bits=new Uint8Array(56);
    let radius=5,mode='add',stroke=null,focus=[0,0];
    const index=(a,b)=>(b+10)*21+a+10;
    const selected=(a,b)=>{const i=index(a,b);return Boolean(bits[i>>3]&(1<<(i%8)));};
    const tool=(name,path,pressed,run)=>{
        const control=document.createElement('button');
        control.type='button';control.className='btn';control.setAttribute('aria-label',name);
        if(pressed!==null)control.setAttribute('aria-pressed',String(pressed));
        control.append(image('wired/native/neighborhood/'+path+'.png'));control.onclick=run;tools.append(control);
        return control;
    };
    const modes=[['add','Añadir casillas'],['remove','Quitar casillas'],['reference','Mover punto de referencia']];
    const buttons=modes.map(([key,label])=>tool(label,key,key===mode,()=>{
        mode=key;
        buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(modes[i][0]===mode)));
    }));
    const zoom=tool('Ampliar tablero','enlarge',null,()=>{
        radius=radius===5?10:5;
        paint();
    });
    function decode(){
        bits.fill(0);
        bits.set(Uint8Array.from(atob(value.value),c=>c.charCodeAt(0)).subarray(0,56));
        paint();
    }
    value.addEventListener('change',decode);
    function paint(){
        const outer=Array.from({length:441},(_,i)=>[i%21-10,Math.floor(i/21)-10]).some(([a,b])=>
            (Math.abs(a)>5||Math.abs(b)>5)&&selected(a,b));
        if(outer) radius=10;
        zoom.disabled=outer;
        zoom.setAttribute('aria-label',radius===5?'Ampliar tablero':'Reducir tablero');
        zoom.firstChild.src=art+'wired/native/neighborhood/'+(radius===5?'enlarge':'reduce')+'.png';
        const width=16*(radius*2+1)+8,height=8*(radius*2+1)+8;
        board.setAttribute('viewBox',`0 0 ${width} ${height}`);
        const tiles=[];
        const texture=(px,py,name)=>{
            const tile=document.createElementNS(svg,'image');
            tile.setAttribute('href',art+'floorplan-editor/air/'+name+'.png');
            tile.setAttribute('x',px-9);tile.setAttribute('y',py-4);
            tile.setAttribute('width','18');tile.setAttribute('height','9');
            return tile;
        };
        for(let b=-radius;b<=radius;b++)for(let a=-radius;a<=radius;a++){
            const px=width/2+(a-b)*8,py=8*radius+8+(a+b)*4;
            const tile=texture(px,py,'tile-base');
            tile.dataset.tile=`${a},${b}`;
            tile.dataset.selected=String(selected(a,b));
            tile.setAttribute('filter',`url(#${filterId}-${selected(a,b)?'selected':'empty'})`);
            tiles.push(tile);
            if(a===x.valueAsNumber&&b===y.valueAsNumber)tiles.push(texture(px,py,'tile-entry'));
            if(a===focus[0]&&b===focus[1]){
                const outline=document.createElementNS(svg,'path');
                outline.classList.add('volt-neighborhood-focus');
                outline.setAttribute('d',`M ${px-8},${py} l 8,-4 8,4 -8,4 z`);
                tiles.push(outline);
            }
        }
        board.replaceChildren(filters,...tiles);
    }
    const cell=event=>{
        const screenTransform=board.getScreenCTM();
        if(!screenTransform)return null;
        const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(screenTransform.inverse());
        const dx=(point.x-board.viewBox.baseVal.width/2)/8;
        const dy=(point.y-8*radius-8)/4;
        const a=Math.round((dy+dx)/2), b=Math.round((dy-dx)/2);
        return Math.abs(a)<=radius&&Math.abs(b)<=radius?[a,b]:null;
    };
    const mark=([a,b])=>{
        if(mode==='reference') {x.value=a;y.value=b;return;}
        const i=index(a,b);
        if(mode==='add')bits[i>>3]|=1<<(i%8);
        else bits[i>>3]&=~(1<<(i%8));
    };
    const draw=point=>{
        if(!point)return;
        if(stroke?.last&&mode!=='reference'){
            const [sx,sy]=stroke.last,[a,b]=point;
            if(stroke.rectangle){
                bits.set(stroke.original);
                for(let i=Math.min(a,stroke.start[0]);i<=Math.max(a,stroke.start[0]);i++){
                    for(let j=Math.min(b,stroke.start[1]);j<=Math.max(b,stroke.start[1]);j++)mark([i,j]);
                }
            }else{
                const steps=Math.max(Math.abs(a-sx),Math.abs(b-sy));
                for(let i=1;i<=steps;i++)mark([Math.round(sx+(a-sx)*i/steps),Math.round(sy+(b-sy)*i/steps)]);
            }
        }
        mark(point);
        stroke.last=point;
        value.value=btoa(String.fromCharCode(...bits));
        paint();
    };
    board.onpointerdown=event=>{
        if(event.button!==0)return;
        const point=cell(event);
        if(!point)return;
        stroke={start:point,original:bits.slice(),rectangle:event.shiftKey,last:null};
        board.setPointerCapture(event.pointerId);
        event.preventDefault();
        draw(point);
    };
    board.onpointermove=event=>{if(stroke)draw(cell(event));};
    board.onlostpointercapture=()=>{stroke=null;};
    board.onkeydown=event=>{
        const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
        if(delta){
            event.preventDefault();
            focus=focus.map((n,i)=>Math.max(-radius,Math.min(radius,n+delta[i])));
            paint();
        }else if(event.key===' '||event.key==='Enter'){
            event.preventDefault();
            mark(focus);
            value.value=btoa(String.fromCharCode(...bits));
            paint();
        }
    };
    decode();
    return ()=>({text:value.value,rootX:x.valueAsNumber,rootY:y.valueAsNumber});
}
