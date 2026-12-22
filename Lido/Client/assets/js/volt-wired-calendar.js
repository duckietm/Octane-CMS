import {onVoltWiredEditor, roomAvatarBounds, sendWiredFurnitureClick, voltRequest} from './volt-connection.js';
import {N as Nitro} from '../nitro-renderer.edf40803.js';
import {wireAreaPicker} from './volt-wired-area.js?v=4';
import {applyWiredMenu, makeWiredDraggable, mountNativeWiredSkin} from './volt-wired-shell.js?v=6';
import {avatarSources,furnitureSources,neighborhoodBoard,sourceWheel} from './volt-wired-controls.js?v=3';

const days=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
const months=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const directions=['N','NE','E','SE','S','SO','O','NO'];
const comparisons=[[0,'Menor'],[1,'Igual'],[2,'Mayor'],[3,'Como máximo'],[4,'Distinto'],[5,'Como mínimo']];
const avatarActions=['Saludar','Lanzar beso','Reír','Despertar','Descansar','Sentarse','Ponerse de pie','Acostarse','Mostrar cartel','Bailar','Pulgar arriba','Dar respeto'].map((label,index)=>[index+1,label]);
const teamColors=[[1,'Rojo'],[2,'Verde'],[3,'Azul'],[4,'Amarillo']];
const movementTitles={
    set_altitude:'Cambiar la altura del mueble', rel_mov:'Mover el mueble desde su posición',
    furni_to_furni:'Mover muebles hacia muebles', furni_to_user:'Mover muebles hacia avatares',
    user_to_furni:'Mover avatares hacia muebles', move_rotate_user:'Mover o girar avatares',
    freeze:'Inmovilizar avatares', unfreeze:'Liberar avatares',
    move_furni_as_group:'Efecto WIRED: Mover muebles como grupo'
};
const editors={
    'legacy-chase':'Efecto WIRED: Acercar muebles al avatar más cercano',
    'stack-in-order':'Complemento WIRED: Ejecutar en orden',
    'variable-api':'Complemento WIRED: API de variables',
    'group-invite':'Efecto WIRED: Invitar al grupo',
    'group-remove':'Efecto WIRED: Quitar del grupo',
    'group-membership':'Desencadenante WIRED: Cambio de pertenencia a un grupo',
    'context-option':'Complemento WIRED: Opción del menú contextual',
    'context-click':'Desencadenante WIRED: Pulsar opción del menú contextual',
    'temporary-place':'Efecto WIRED: Colocar muebles temporales',
    'temporary-remove':'Efecto WIRED: Quitar muebles temporales',
    'chest-settings':'Ajustes del cofre WIRED',
    'chest-start':'Efecto WIRED: Iniciar transacción',
    'chest-cancel':'Efecto WIRED: Cancelar transacción',
    'chest-give-credits':'Efecto WIRED: Entregar créditos del cofre',
    'chest-give-furni':'Efecto WIRED: Entregar muebles del cofre',
    'chest-has':'Condición WIRED: Cantidad del cofre',
    'chest-has-type':'Condición WIRED: Tipo de mueble del cofre',
    'chest-completed':'Desencadenante WIRED: Transacción completada',
    'chest-failed':'Desencadenante WIRED: Transacción fallida',
    'chest-custom':'Complemento WIRED: Contrato personalizado',
    'chest-scan':'Complemento WIRED: Cuenta muebles por tipo',
    'chest-payment':'Contrato WIRED: Pago',
    'chest-reward':'Contrato WIRED: Recompensa',
    'chest-trade':'Contrato WIRED: Intercambio',
    'visual-clicks':'Efecto WIRED: Comportamiento de los clics',
    'move-duration':'Complemento WIRED: Duración de movimiento',
    'move-curve':'Complemento WIRED: Curva de movimiento',
    'move-physics':'Complemento WIRED: Física de movimiento',
    'move-facing':'Complemento WIRED: Girar en la dirección del movimiento',
    'var-speech':'Complemento WIRED: Leer un número del chat',
    'var-leaderboard':'Complemento WIRED: Clasificación de variable',
    'travel-link':'Conector WIRED entre salas',
    'travel-forward':'Efecto WIRED: Trasladar a otra sala',
    'var-definition-pointer':'Variable WIRED: Puntero',
    'var-definition-reference':'Variable WIRED: Referencia a otra sala',
    'var-share':'Complemento WIRED: Compartir variable',
    'var-import':'Complemento WIRED: Importar etiquetas de variable',
    'selector-remote':'Selector WIRED: Seleccionar desde otras pilas',
    'visual-opacity':'Efecto WIRED: Visibilidad',
    'visual-highlight':'Efecto WIRED: Resaltar objetivos',
    'visual-label':'Etiqueta WIRED',
    'visual-boss':'Complemento WIRED: Indicador de jefe',
    'visual-health':'Complemento WIRED: Salud',
    'visual-level':'Complemento WIRED: Nivel',
    'visual-number':'Complemento WIRED: Número',
    'visual-progress':'Complemento WIRED: Progreso',
    'visual-status':'Complemento WIRED: Estado',
    'rank-users':'Complemento WIRED: Ordenar avatares por variable',
    'rank-furniture':'Complemento WIRED: Ordenar muebles por variable',
    'format-user':'Complemento WIRED: Insertar nombre del avatar',
    'format-furniture':'Complemento WIRED: Insertar nombre del mueble',
    'format-variable':'Complemento WIRED: Insertar valor de variable',
    'var-connector':'Complemento WIRED: Etiquetas de valores',
    'var-level':'Complemento WIRED: Niveles',
    'var-time':'Complemento WIRED: Partes de una fecha',
    'move-no-animation':'Complemento WIRED: Sin animación de movimiento',
    'move-carry-users':'Complemento WIRED: Llevar avatares con el mueble',
    'move-valid':'Condición WIRED: Movimientos válidos',
    'click-user':'Causante WIRED: Clic en otro avatar',
    'link-endpoint':'Enlace WIRED',
    'link-send':'Efecto WIRED: Enviar mensaje por enlace',
    'link-receive':'Causante WIRED: Recibir mensaje del enlace',
    'link-send-frame':'Efecto WIRED: Enviar tabla de datos',
    'link-receive-frame':'Causante WIRED: Recibir tabla de datos',
    'link-speaker':'Complemento WIRED: Anunciar mensajes del enlace',
    'stack-limit':'Complemento WIRED: Límite de ejecuciones',
    'cap-furniture':'Complemento WIRED: Limitar muebles',
    'cap-users':'Complemento WIRED: Limitar avatares',
    'stack-log':'Efecto WIRED: Escribir en el registro',
    'stack-negative-log':'Efecto negativo WIRED: Escribir en el registro',
    'stack-negative-call':'Efecto negativo WIRED: Ejecutar pilas',
    'negative-signal':'Efecto negativo WIRED: Enviar señal',
    'clock-control':'Efecto WIRED: Controlar reloj',
    'clock-adjust':'Efecto WIRED: Ajustar el tiempo',
    'clock-condition':'Condición WIRED: Comparar el tiempo',
    'clock-trigger':'Causante WIRED: El reloj alcanza el tiempo',
    'avatar-action-trigger':'Causante WIRED: El avatar realiza una acción',
    'avatar-action-condition':'Condición WIRED: El avatar realiza una acción',
    'avatar-action-negative':'Condición WIRED: El avatar no realiza una acción',
    'selector-users-byaction':'Selector WIRED: Avatares por acción',
    'selector-users-team':'Selector WIRED: Avatares por equipo',
    'team-rank':'Condición WIRED: Posición del equipo',
    'team-score':'Condición WIRED: Puntuación del equipo',
    'var-definition-room':'Variable WIRED de sala',
    'var-definition-user':'Variable WIRED de usuario',
    'var-definition-furni':'Variable WIRED de mueble',
    'var-definition-context':'Variable WIRED de contexto',
    'var-definition-echo':'Alias WIRED de variable',
    'var-give':'Efecto WIRED: Otorgar variable',
    'var-change':'Efecto WIRED: Cambiar el valor',
    'var-remove':'Efecto WIRED: Quitar variable',
    'var-has':'Condición WIRED: Posee la variable',
    'var-missing':'Condición WIRED: Falta la variable',
    'var-value':'Condición WIRED: Comparar valor',
    'var-age':'Condición WIRED: Antigüedad de variable',
    'var-changed':'Causante WIRED: Cambio de variable',
    'selector-furni-with-var':'Selector WIRED: Muebles con variable',
    'selector-users-with-var':'Selector WIRED: Avatares con variable',
    'send-signal':'Efecto WIRED: Enviar señal',
    'receive-signal':'Causante WIRED: Recibir señal',
    'selector-furni-signal':'Selector WIRED: Muebles de la señal',
    'selector-users-signal':'Selector WIRED: Avatares de la señal',
    date:'Condición WIRED: Comprueba la fecha',
    time:'Condición WIRED: Comprueba la hora',
    'actor-direction':'Condición WIRED: Dirección del avatar',
    'missing-handitem':'Condición WIRED: El avatar no lleva el objeto',
    triggerer:'Condición WIRED: Coincide el causante',
    'not-triggerer':'Condición WIRED: No coincide el causante',
    altitude:'Condición WIRED: Altura del mueble',
    leave:'Causante WIRED: El avatar sale de la sala',
    'repeat-short':'Causante WIRED: Repetición corta',
    initialize:'Causante WIRED: La sala se inicializa',
    'click-tile':'Causante WIRED: Clic en la casilla',
    'click-furniture':'Causante WIRED: Clic en el mueble',
    'item-state':'Causante WIRED: Cambia el estado del mueble',
    'selection-quantity':'Condición WIRED: Cantidad de la selección',
    'selector-furni-picks':'Selector WIRED: Muebles elegidos',
    'selector-furni-type':'Selector WIRED: Muebles por tipo',
    'selector-furni-area':'Selector WIRED: Muebles de una zona',
    'selector-furni-altitude':'Selector WIRED: Muebles por altura',
    'selector-furni-on-furni':'Selector WIRED: Muebles sobre otros muebles',
    'selector-users-area':'Selector WIRED: Avatares de una zona',
    'selector-users-name':'Selector WIRED: Avatares por nombre',
    'selector-users-type':'Selector WIRED: Avatares por tipo',
    'selector-users-handitem':'Selector WIRED: Objeto en la mano',
    'selector-users-on-furni':'Selector WIRED: Avatares sobre muebles',
    'selector-users-group':'Selector WIRED: Miembros de un grupo',
    'selector-furni-neighborhood':'Selector WIRED: Muebles cerca de un punto',
    'selector-users-neighborhood':'Selector WIRED: Avatares cerca de un punto',
};

function node(type,text) {
    const value=document.createElement(type);
    if (text) value.textContent=text;
    return value;
}

function part(title,min,max,p,at) {
    const group=node('fieldset'), label=node('legend',title), select=node('select');
    select.setAttribute('aria-label',title);
    for (const [index,text] of ['Cualquiera','Valor exacto','Intervalo'].entries()) select.add(new Option(text,index));
    select.value=p[at];
    function number(suffix,value) {
        const field=node('input');
        field.type='number';
        field.min=min;
        field.max=max;
        field.required=true;
        field.value=value;
        field.setAttribute('aria-label',title+' '+suffix);
        return field;
    }
    const first=number('Desde',p[at+1]), last=number('Hasta',p[at+2]);
    function sync() {
        first.hidden=first.disabled=select.value==='0';
        last.hidden=last.disabled=select.value!=='2';
    }
    select.onchange=sync;
    sync();
    group.append(label,select,first,last);
    return {group,read:()=>[Number(select.value),first.valueAsNumber,last.valueAsNumber]};
}

function mask(title,items,bits) {
    const group=node('fieldset');
    group.append(node('legend',title));
    const choices=items.map((text,index)=>{
        const label=node('label',text), input=node('input');
        input.type='checkbox';
        input.checked=Boolean(bits & (1<<index));
        label.prepend(input);
        group.append(label);
        return input;
    });
    return {group,read:()=>choices.reduce((value,input,index)=>value|(input.checked?1<<index:0),0)};
}

function field(form,title,value,min,max) {
    const label=node('label'), input=node('input');
    label.append(node('strong',title));
    input.value=value;
    if (min===undefined) input.maxLength=32;
    else Object.assign(input,{type:'number',min,max,required:true});
    label.append(input);
    form.append(label);
    return input;
}

function select(form,title,value,options) {
    const label=node('label'), input=node('select');
    label.append(node('strong',title));
    for (const [id,text] of options) input.add(new Option(text,id));
    input.value=value;
    label.append(input);
    form.append(label);
    return input;
}

function idsField(form,title,ids,limit=20) {
    const group=node('fieldset'), count=node('legend'), items=node('input');
    group.className='volt-wired-furniture';
    items.type='hidden';
    items.value=ids.join(', ');
    items.dataset.pickFurniture=limit;
    group.append(count,node('p','Haz clic o toca un mueble de la sala para seleccionarlo o quitarlo de la selección.'),items);
    form.append(group);
    const update=()=>{ count.textContent=`${title} [${readIds(items).length}/${limit}]`; };
    items.addEventListener('change',update);
    update();
    return items;
}

function readIds(items) { return items.disabled||!items.value?[]:items.value.split(',').map(Number); }

function checkbox(form,title,checked) {
    const label=node('label',title), input=node('input');
    input.type='checkbox';
    input.className='form-check-input';
    input.checked=checked;
    label.prepend(input);
    form.append(label);
    return input;
}

function showPicks(input,visible) {
    input.disabled=!visible;
    input.parentElement.hidden=!visible;
}

function chaseForm(form,settings) {
    const picks=idsField(form,'Seleccionar muebles',settings.items);
    picks.dataset.autoPick='';
    const delay=field(form,'Demora (segundos)',settings.delay/2,0,10);
    delay.step='0.5';
    const delayTools=node('div');
    delayTools.className='volt-chase-delay';
    const track=node('input'), precise=node('button','½');
    track.type='range';
    track.min=0;track.max=20;track.value=settings.delay;
    track.setAttribute('aria-label','Demora');
    const step=amount=>{
        const next=Math.max(0,Math.min(20,amount));
        track.value=next;
        delay.value=next/2;
    };
    precise.type='button';
    precise.className='btn';
    precise.setAttribute('aria-label','Ajuste de medio segundo');
    precise.setAttribute('aria-pressed','false');
    precise.onclick=()=>precise.setAttribute('aria-pressed',String(precise.getAttribute('aria-pressed')!=='true'));
    delay.parentElement.append(precise);
    delay.parentElement.classList.add('volt-chase-delay-label');
    const arrows=[[-1,'◀','Reducir demora'],[1,'▶','Aumentar demora']].map(([direction,icon,label])=>{
        const button=node('button',icon);
        button.type='button';button.className='btn';button.setAttribute('aria-label',label);
        button.onclick=()=>step(Number(track.value)+direction*(precise.getAttribute('aria-pressed')==='true'?1:2));
        return button;
    });
    track.oninput=()=>step(Number(track.value));
    delay.oninput=()=>{if(Number.isFinite(delay.valueAsNumber))track.value=Math.round(delay.valueAsNumber*2);};
    delayTools.append(arrows[0],track,arrows[1]);
    form.append(delayTools);
    const advanced=node('details'), label=node('summary','Mostrar ajustes avanzados');
    advanced.className='volt-wired-native-advanced';
    advanced.open=settings.source!==100;
    advanced.append(label);
    const source=sourceWheel(advanced,'Seleccionar origen de los muebles',settings.source,furnitureSources);
    source.onchange=()=>showPicks(picks,Number(source.value)===100);
    source.onchange();
    advanced.ontoggle=()=>{label.textContent=advanced.open?'Ocultar ajustes avanzados':'Mostrar ajustes avanzados';};
    form.append(advanced);
    return ()=>({source:Number(source.value),delay:Math.round(delay.valueAsNumber*2),items:picks.value? picks.value.split(',').map(Number):[]});
}

function chestCondition(form,settings) {
    const comparison=node('fieldset'), operators=node('div');
    comparison.append(node('legend','Tipo de comparación'),operators);
    operators.className='volt-chest-operators';
    const inputs=[[4,'>','Mayor'],[0,'≥','Mayor o igual'],[1,'=','Igual'],[2,'≤','Menor o igual'],[5,'<','Menor'],[3,'≠','Distinto']].map(([code,symbol,label])=>{
        const option=node('label',symbol), input=node('input');
        input.type='radio';input.name='chest-comparison';input.value=code;input.checked=code===settings.option;
        input.setAttribute('aria-label',label);option.prepend(input);operators.append(option);
        return input;
    });
    form.append(comparison);
    const amount=field(form,'Valor de comparación',settings.amount,0,1000000);
    const advanced=node('details'), summary=node('summary','Usar una variable');
    advanced.className='volt-chest-variable';
    advanced.open=settings.comparisonVariable>0;
    advanced.append(summary);
    const variable=field(advanced,'ID de la variable de comparación',settings.comparisonVariable||1,1,2147483647);
    const target=select(advanced,'Tipo de variable',settings.variableTarget??-10,
        [[-10,'Sala'],[-20,'Contexto'],[1,'Avatar'],[0,'Mueble']]);
    const variablePicks=idsField(advanced,'Muebles de la variable',settings.targets??[]);
    const variableUser=sourceWheel(advanced,'Origen del avatar',settings.variableSource,avatarSources);
    const variableFurni=sourceWheel(advanced,'Origen del mueble',settings.variableSource,furnitureSources);
    const syncVariable=()=>{
        variable.disabled=!advanced.open;
        variableUser.closest('fieldset').hidden=target.value!=='1';
        variableFurni.closest('fieldset').hidden=target.value!=='0';
        showPicks(variablePicks,advanced.open&&target.value==='0'&&Number(variableFurni.value)===100);
    };
    target.onchange=variableFurni.onchange=advanced.ontoggle=syncVariable;
    syncVariable();
    form.append(advanced);
    const itemType=settings.kind==='chest-has-type'?field(form,'ID del tipo de mueble',settings.variable,1,2147483647):null;
    const picks=idsField(form,'Seleccionar muebles',settings.items);
    picks.dataset.autoPick='';
    const source=sourceWheel(form,'Cofres',settings.source??(settings.items.length?100:200),furnitureSources);
    source.onchange=()=>showPicks(picks,Number(source.value)===100);
    source.onchange();
    return ()=>({amount:amount.valueAsNumber,option:Number(inputs.find(input=>input.checked)?.value??4),
        source:Number(source.value),items:readIds(picks),variable:itemType?.valueAsNumber??0,
        comparisonVariable:advanced.open?variable.valueAsNumber:0,variableTarget:Number(target.value),
        variableSource:target.value==='1'?Number(variableUser.value):target.value==='0'?Number(variableFurni.value):0,
        targets:readIds(variablePicks)});
}

function selectorForm(form,settings) {
    const kind=settings.kind.replace('selector-','');
    let read;
    if (kind==='users-team') {
        const team=select(form,'Equipo',settings.option,teamColors);
        read=()=>({option:Number(team.value)});
    } else if (kind==='users-byaction') {
        const action=select(form,'Acción',settings.option,avatarActions);
        const value=field(form,'Número de cartel o baile (-1 para cualquiera)',settings.text,-1,255);
        read=()=>({option:Number(action.value),text:value.valueAsNumber});
    } else if (kind.endsWith('-signal')) {
        form.append(node('p','Usa los objetivos enviados por la antena que activó la pila.'));
        read=()=>({});
    } else if (kind.endsWith('-with-var')) {
        const variable=field(form,'ID de la definición de variable',settings.option,0,2147483647);
        read=()=>({option:variable.valueAsNumber});
    } else if (['furni-picks','furni-type','furni-on-furni','users-on-furni'].includes(kind)) {
        const items=idsField(form,'Selecciona muebles',settings.items);
        const type=kind==='furni-type'?select(form,'Comparar',settings.option,[[0,'Tipo'],[1,'Tipo y estado']]):
            kind==='furni-on-furni'?select(form,'Altura relativa',settings.option,[[0,'Encima'],[1,'Debajo'],[2,'Igual'],[3,'Cualquiera']]):null;
        read=()=>({items:readIds(items),option:Number(type?.value??0)});
    } else if (kind.endsWith('-area')) {
        const area=node('fieldset'), status=node('p'), controls=node('div');
        area.className='hitty-wired-area-controls';
        controls.className='volt-wired-editor-actions';
        const keys=['x','y','width','height'];
        const values=keys.map(key=>{
            const input=node('input'); input.type='hidden'; input.value=settings[key];
            input.dataset.wiredArea=key;
            area.append(input);
            return input;
        });
        const current=()=>values.map(input=>Number(input.value));
        const measure=()=>{
            const [x,y,width,height]=current();
            status.textContent=width&&height?`${width} × ${height} casillas · (${x}, ${y})`:'Sin área seleccionada';
        };
        for (const input of values) input.addEventListener('change',measure);
        const update=next=>{ values.forEach((input,index)=>{input.value=next[index];}); measure(); };
        const pick=wireAreaPicker(area,current,update);
        const selectArea=node('button','Seleccionar área'), clear=node('button','Limpiar');
        for (const button of [selectArea,clear]) {button.type='button';button.className='btn btn-secondary';controls.append(button);}
        selectArea.onclick=()=>pick(true);
        clear.onclick=()=>update([0,0,0,0]);
        area.prepend(node('legend','Selección de área'),node('p','Pulsa Seleccionar área y arrastra sobre el suelo de la sala.'));
        area.append(controls,status);
        form.append(area,node('strong','Opciones del selector'));
        measure();
        requestAnimationFrame(()=>{if(area.isConnected)pick(false);});
        read=()=>Object.fromEntries(keys.map((key,index)=>[key,current()[index]]));
    } else if (kind==='users-name') {
        const names=node('textarea');
        const label=node('label','Un nombre por línea');
        names.value=settings.text.replaceAll('\t','\n');
        names.maxLength=320;
        names.rows=4;
        label.append(names);
        form.append(label);
        read=()=>({text:names.value});
    } else if (kind==='users-type') {
        const type=select(form,'Tipo de avatar',settings.option,[[1,'Jugadores'],[2,'Mascotas'],[4,'Bots']]);
        read=()=>({option:Number(type.value)});
    } else if (kind==='users-handitem'||kind==='users-group') {
        const number=field(form,kind==='users-group'?'ID de grupo (0 para el grupo de la sala)':'ID del objeto en la mano (0 para mano vacía)',settings.option,0,2147483647);
        read=()=>({option:number.valueAsNumber});
    } else if (kind.endsWith('-neighborhood')) {
        const readPattern=neighborhoodBoard(form,settings.text,settings.rootX,settings.rootY);
        const items=idsField(form,'Selecciona muebles de referencia',settings.items);
        items.dataset.autoPick='';
        const filter=checkbox(form,'Filtrar la selección existente',settings.filter);
        const invert=checkbox(form,'Invertir el resultado',settings.invert);
        const footer=node('div');
        footer.className='volt-neighborhood-footer';
        const furniture=[[0,'Usar los muebles elegidos'],[5,'Usar los muebles del selector'],[6,'Usar los muebles de la señal'],[2,'Usar el mueble causante']];
        const avatars=[[1,'Usar el avatar causante'],[3,'Usar los avatares del selector'],[4,'Usar los avatares de la señal'],[7,'Usar el avatar pulsado']];
        const mode=select(footer,'En los alrededores de',avatars.some(([id])=>id===settings.option)?'users':'furni',[['furni','Muebles'],['users','Avatares']]);
        const furniSource=sourceWheel(footer,'Origen de los muebles',settings.option,furniture);
        const userSource=sourceWheel(footer,'Origen de los avatares',settings.option,avatars);
        const sync=()=>{
            const useFurni=mode.value==='furni';
            furniSource.closest('fieldset').hidden=!useFurni;
            userSource.closest('fieldset').hidden=useFurni;
            showPicks(items,useFurni&&Number(furniSource.value)===0);
        };
        mode.onchange=furniSource.onchange=sync;
        form.append(footer);
        sync();
        return ()=>({...readPattern(),option:Number((mode.value==='furni'?furniSource:userSource).value),
            items:readIds(items),filter:filter.checked,invert:invert.checked});
    } else {
        const height=field(form,'Altura',settings.text,-1000,1000);
        height.step='any';
        const comparison=select(form,'Comparación',settings.option,comparisons);
        read=()=>({text:height.value,option:Number(comparison.value)});
    }
    const filter=checkbox(form,'Filtrar la selección existente',settings.filter);
    const invert=checkbox(form,'Invertir el resultado',settings.invert);
    return ()=>({...read(),filter:filter.checked,invert:invert.checked});
}

function buildForm(form,settings) {
    const {kind,values}=settings;
    if (kind==='legacy-chase') return chaseForm(form,settings);
    if (kind==='chest-has'||kind==='chest-has-type') return chestCondition(form,settings);
    if (kind==='stack-in-order') {
        form.append(node('p','Los efectos con la misma espera se ejecutan de abajo hacia arriba. Si están a la misma altura, se ejecutan por ID.'));
        return ()=>({amount:0,variable:0,option:0,text:'',items:[]});
    }
    if (kind==='variable-api') {
        const mode=select(form,'Acceso',settings.option,[[0,'Lectura'],[1,'Lectura y escritura']]);
        const variables=idsField(form,'Variables de esta sala autorizadas',settings.items);
        const token=field(form,'Clave de acceso',settings.text);
        token.readOnly=true;
        token.type='password';
        const show=node('button','Mostrar clave');
        show.type='button';
        show.onclick=()=>{ token.type=token.type==='password'?'text':'password'; show.textContent=token.type==='password'?'Mostrar clave':'Ocultar clave'; };
        const rotate=node('button','Generar clave');
        rotate.type='button';
        rotate.onclick=()=>{ token.value=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join(''); };
        form.append(show,rotate,node('p',`Puerto local 8133 · /wired/<sala>/${settings.item}/<variable>/<usuario o mueble>`));
        return ()=>({amount:0,variable:0,option:Number(mode.value),text:token.value,items:readIds(variables)});
    }
    if (kind.startsWith('group-')) {
        const trigger=kind==='group-membership';
        const group=field(form,trigger?'ID del grupo (0 para usar el grupo de la sala)':'ID de un grupo que administras como fundador',settings.variable,0,2147483647);
        const choice=select(form,trigger?'Cambio de pertenencia':'Usuarios',settings.option,
            trigger?[[0,'Al entrar al grupo'],[1,'Al salir del grupo']]:[[0,'Causante'],[1,'Selectores de la pila']]);
        const cancel=kind==='group-remove'&&checkbox(form,'Cancelar también la invitación pendiente',settings.amount===1);
        return ()=>({amount:Number(!!cancel?.checked),variable:group.valueAsNumber,option:Number(choice.value),text:'',items:[]});
    }
    if (kind==='context-click'||kind==='context-option') {
        const trigger=kind==='context-click';
        const key=field(form,'Identificador del botón',trigger?settings.text:settings.key);
        key.pattern='[A-Za-z0-9_]{0,32}';
        key.maxLength=32;
        if (trigger) return ()=>({amount:0,variable:0,option:0,text:key.value,items:[]});
        const label=field(form,'Texto del botón',settings.label);
        label.maxLength=64;
        const users=select(form,'Avatares',settings.users,[[0,'Ninguno'],[1,'Todos'],[2,'Otros jugadores'],[3,'Mi avatar']]);
        const pets=select(form,'Mascotas',settings.pets,[[0,'Ninguna'],[1,'Todas'],[2,'Mis mascotas']]);
        const bots=checkbox(form,'Mostrar en bots',settings.bots);
        const rules=(title,entries)=>{
            const group=node('fieldset');
            group.append(node('legend',title));
            form.append(group);
            const operators=[[0,'Menor'],[1,'Igual'],[2,'Mayor'],[3,'Como máximo'],[4,'Distinto'],[5,'Como mínimo'],[6,'Existe'],[7,'No existe']];
            const fields=Array.from({length:3},(_,index)=>{
                const current=entries[index];
                const variable=field(group,`Variable de usuario ${index+1} (0 para omitir)`,current?.variable??0,0,2147483647);
                const operation=select(group,'Comparación',current?.operation??6,operators);
                const number=field(group,'Valor',current?.number??0,-2147483648,2147483647);
                return ()=>({variable:variable.valueAsNumber,operation:Number(operation.value),number:number.valueAsNumber});
            });
            return ()=>fields.map(read=>read()).filter(rule=>rule.variable>0);
        };
        const visible=rules('Condiciones para mostrar',settings.visible??[]), enabled=rules('Condiciones para activar',settings.enabled??[]);
        return ()=>({key:key.value,label:label.value,users:Number(users.value),pets:Number(pets.value),bots:bots.checked,visible:visible(),enabled:enabled()});
    }
    if (kind.startsWith('chest-')) {
        const setting=kind==='chest-settings', start=kind==='chest-start', cancel=kind==='chest-cancel';
        const contract=['chest-payment','chest-reward','chest-trade'].includes(kind);
        const custom=kind==='chest-custom', scan=kind==='chest-scan', check=kind.startsWith('chest-has'), give=kind.startsWith('chest-give-');
        const result=kind==='chest-completed'||kind==='chest-failed';
        const deposit=contract&&kind!=='chest-reward', reward=contract&&kind!=='chest-payment';
        const text=(setting||contract)&&field(form,'Nombre',settings.text);
        if (text) text.maxLength=80;
        const number=(title,value,max=2147483647,min=0)=>field(form,title,value??min,min,max);
        const amount=start?number('Tiempo para confirmar (segundos)',settings.amount<10?30:settings.amount,120,10):
            deposit?number('Créditos que se pagan',settings.amount,5000):
            custom?number('Muebles que se entregan',settings.amount,20):
            scan?number('ID de la definición de mueble',settings.amount,864000,1):
            give||check?number('Cantidad',settings.amount,kind==='chest-give-furni'?20:10000):null;
        const reference=start||cancel||result;
        const ref=reference&&idsField(form,start?'Contrato de esta sala':'Contrato (opcional)',settings.variable?[settings.variable]:[],1);
        const variable=reward?number('Créditos de recompensa',settings.variable,5000):
            custom?number('Muebles que se reciben',settings.variable,20):
            scan?number('ID de la variable de destino',settings.variable,2147483647,1):
            ['chest-has-type','chest-give-furni'].includes(kind)?number('ID de la definición de mueble',settings.variable,2147483647,kind==='chest-has-type'?1:0):null;
        const option=setting?select(form,'Acceso',settings.option,[[0,'Cerrado a WIRED'],[1,'Habilitado para WIRED'],[2,'Aceptar depósitos de visitantes']]):
            check?select(form,'Comparación',settings.option,[[0,'Como mínimo'],[1,'Igual'],[2,'Como máximo'],[3,'Distinto']]):
            kind==='chest-failed'?select(form,'Resultado',settings.option,[[0,'Cualquier fallo'],[1,'Cancelación'],[2,'Tiempo agotado'],[3,'Operación rechazada']]):null;
        const offerFurni=deposit&&checkbox(form,'Pedir un mueble como pago',!!(settings.option&1));
        const rewardFurni=reward&&checkbox(form,'Entregar un mueble como recompensa',!!(settings.option&2));
        const type=(custom||contract)&&number('ID de la definición de mueble (0 para cualquiera)',settings.items?.[0]);
        const picks=(start||result||scan||give||check)&&idsField(form,result?'Efectos de origen (opcional)':'Cofres (vacío para usar los selectores)',settings.items);
        return ()=>({amount:amount?.valueAsNumber??0,variable:ref?readIds(ref)[0]??0:variable?.valueAsNumber??0,
            option:contract?Number(!!offerFurni?.checked)+2*Number(!!rewardFurni?.checked):Number(option?.value??0),
            text:text?.value??'',items:picks?readIds(picks):type?.valueAsNumber?[type.valueAsNumber]:[]});
    }
    if (kind==='temporary-place'||kind==='temporary-remove') {
        const place=kind==='temporary-place';
        const source=select(form,'Origen de los muebles',settings.option,[[0,'Muebles elegidos'],[1,'Selectores de la pila'],[2,'Mueble causante']]);
        const items=idsField(form,place?'Plantillas de la sala':'Copias temporales o sus plantillas',settings.items);
        const [x,y]=(settings.text||'0,0').split(',').map(Number);
        const dx=place&&field(form,'Desplazamiento X',x,-99,99), dy=place&&field(form,'Desplazamiento Y',y,-99,99);
        const sync=()=>{items.disabled=items.parentElement.hidden=source.value!=='0';};
        source.onchange=sync;
        sync();
        return ()=>({amount:1,variable:0,option:Number(source.value),items:readIds(items),text:place?`${dx.valueAsNumber},${dy.valueAsNumber}`:''});
    }
    if (kind==='visual-clicks') {
        const user=select(form,'Clic en un avatar',settings.amount,[[0,'Normal'],[1,'Seleccionar y caminar al fondo'],[2,'Atravesar el avatar']]);
        const furni=select(form,'Clic en un mueble',settings.variable,[[0,'Normal'],[1,'Atravesar el mueble']]);
        const source=select(form,'Aplicar a',settings.option,[[0,'Causante'],[1,'Selectores de la pila'],[2,'Toda la sala']]);
        return ()=>({amount:Number(user.value),variable:Number(furni.value),option:Number(source.value),items:[],text:''});
    }
    if (['move-duration','move-curve','move-physics','move-facing'].includes(kind)) {
        let amount,option,items;
        if (kind==='move-duration') amount=field(form,'Duración en milisegundos',settings.amount<50?500:settings.amount,50,2000);
        if (kind==='move-curve') {
            option=select(form,'Curva',settings.option,[[0,'Lineal'],[1,'Acelerar al inicio'],[2,'Frenar al final'],[3,'Arco en altura']]);
            amount=field(form,'Intensidad del arco (-1000 a 1000)',settings.amount<=1?300:settings.amount-1000,-1000,1000);
        }
        if (kind==='move-facing') {
            option=select(form,'Direcciones',settings.option,[[0,'Ocho direcciones'],[1,'Cuatro direcciones']]);
            amount=field(form,'Desplazamiento del giro en octavos de vuelta',Math.min(7,settings.amount),0,7);
            items=idsField(form,'Aplicar a estos muebles (vacío para todos los que mueve la pila)',settings.items);
        }
        const physics=kind==='move-physics';
        const altitude=physics&&checkbox(form,'Mantener la altura original',!!(settings.option&1));
        const avatars=physics&&checkbox(form,'Bloquear si hay avatares en el destino',!!(settings.option&2));
        if (physics) items=idsField(form,'Muebles que bloquean el movimiento',settings.items);
        return ()=>({amount:(amount?.valueAsNumber??0)+(kind==='move-curve'?1000:0),
            option:physics?Number(altitude.checked)+2*Number(avatars.checked):Number(option?.value??0),items:items?readIds(items):[],variable:0,text:''});
    }
    if (kind.startsWith('travel-')) {
        const link=kind==='travel-link';
        const room=field(form,link?'Sala del conector asociado':'Sala de destino si no eliges conectores',settings.variable,link?1:0,2147483647);
        const peer=link&&field(form,'ID del conector asociado',settings.text||0,1,2147483647);
        const items=!link&&idsField(form,'Conectores de esta sala (opcional)',settings.items);
        const targets=!link&&select(form,'Enviar a',settings.option,[[0,'Causante'],[1,'Selectores de la pila'],[2,'Toda la sala']]);
        return ()=>({amount:1,option:Number(targets?.value??0),variable:room.valueAsNumber,
            text:peer?String(peer.valueAsNumber):'',items:items?readIds(items):[]});
    }
    if (kind==='selector-remote') {
        const items=idsField(form,'Muebles que identifican las pilas',settings.items);
        const amount=field(form,'Máximo de pilas al azar (0 para todas)',Math.min(20,settings.amount),0,20);
        const option=select(form,'Combinar',settings.option,[[0,'Unir'],[1,'Intersección'],[2,'Filtrar por unión'],[3,'Filtrar por intersección']]);
        return ()=>({items:readIds(items),amount:amount.valueAsNumber,option:Number(option.value),variable:0,text:''});
    }
    if (kind.startsWith('visual-')) {
        const appearance=['visual-opacity','visual-highlight'].includes(kind), label=kind==='visual-label';
        const caption=!appearance&&field(form,label?'Texto de la etiqueta':'Título del indicador',settings.text);
        if (caption) caption.maxLength=180;
        const audience=appearance&&select(form,'Objetivos y audiencia',settings.option,[
            [0,'Muebles / solo el causante'],[1,'Muebles / toda la sala'],[2,'Avatares / solo el causante'],[3,'Avatares / toda la sala']
        ]);
        const everyone=!appearance&&checkbox(form,label?'Mantener visible para la sala':'Mostrar a toda la sala',settings.option===1);
        const amount=!label&&field(form,kind==='visual-opacity'?'Visibilidad (%)':kind==='visual-highlight'?'Intensidad (%)':'Valor máximo',
            settings.amount,appearance?0:1,appearance?100:864000);
        let ref, color;
        if (kind==='visual-highlight') {
            const wrapper=node('label','Color');
            color=node('input');
            color.type='color';
            color.value='#'+settings.variable.toString(16).padStart(6,'0').slice(-6);
            wrapper.append(color); form.append(wrapper);
        } else if (!appearance&&!label) ref=field(form,'ID de la definición de variable',settings.variable,1,2147483647);
        const items=appearance&&idsField(form,'Muebles elegidos (vacío para usar los selectores)',settings.items);
        return ()=>({amount:amount?.valueAsNumber??1,text:caption?.value??'',option:Number(audience?.value??everyone?.checked??0),
            variable:color?parseInt(color.value.slice(1),16):ref?.valueAsNumber??0,items:items?readIds(items):[]});
    }
    if (kind.startsWith('rank-')||kind.startsWith('format-')||['var-connector','var-level','var-time'].includes(kind)) {
        const rank=kind.startsWith('rank-'), format=kind.startsWith('format-');
        const variable=!['format-user','format-furniture'].includes(kind)&&field(form,'ID de variable',settings.variable,1,2147483647);
        let amount=rank&&field(form,'Máximo de objetivos',settings.amount,0,10000);
        let option=rank&&select(form,'Orden',settings.option,[[0,'Mayor primero'],[1,'Menor primero']]);
        if (kind==='var-level') option=select(form,'Valor disponible bajo el ID de este complemento',settings.option,
            [[0,'Nivel actual'],[1,'Experiencia del nivel actual'],[2,'Experiencia que falta para el siguiente nivel']]);
        if (kind==='var-time') {
            amount=select(form,'Fecha a interpretar',settings.amount,[[0,'Valor Unix en segundos'],[1,'Último cambio de la variable']]);
            option=select(form,'Valor disponible bajo el ID de este complemento',settings.option,
                [[0,'Año'],[1,'Mes'],[2,'Día'],[3,'Hora']]);
        }
        let input;
        if (kind==='var-connector') {
            const label=node('label','Una línea por valor: 42=Nombre del valor, _=Nombre predeterminado');
            input=node('textarea');
            input.rows=5; input.maxLength=600; input.value=settings.text; label.append(input); form.append(label);
        } else if (format||kind==='var-level'||kind==='var-time') {
            input=field(form,format?'Nombre del marcador que se usará como $(nombre)':kind==='var-level'?'Umbrales de experiencia separados por comas':'Zona horaria, por ejemplo America/Lima',settings.text);
            input.maxLength=format?32:250;
        }
        const items=(kind==='format-variable'||kind==='format-furniture')&&idsField(form,'Muebles elegidos (opcional)',settings.items);
        return ()=>({amount:Number(amount?.value??0),option:Number(option?.value??0),variable:variable?.valueAsNumber??0,
            text:input?.value??'',items:items?readIds(items):[]});
    }
    if (kind==='move-valid'||kind==='move-no-animation') {
        form.append(node('p',kind==='move-valid'?'Comprueba los movimientos de los muebles de esta pila.':'Aplica los desplazamientos de muebles de la pila inmediatamente.'));
        return ()=>({amount:1,option:0,variable:0,text:'',items:[]});
    }
    if (kind==='move-carry-users') {
        const everyone=checkbox(form,'Incluir avatares sobre muebles apilados',settings.option===1);
        return ()=>({amount:1,option:Number(everyone.checked),variable:0,text:'',items:[]});
    }
    if (kind==='click-user') {
        const username=field(form,'Nombre exacto (opcional)',settings.username);
        username.maxLength=32;
        return ()=>({username:username.value});
    }
    if (kind.startsWith('link-')) {
        const endpoint=kind==='link-endpoint', frame=kind.endsWith('-frame');
        const items=!endpoint&&idsField(form,'Enlaces de la sala',settings.items);
        const local=endpoint&&checkbox(form,'Recibir mensajes de esta sala',settings.option===1);
        const mode=kind==='link-send'&&select(form,'Origen del mensaje',settings.option,[[0,'Mensaje causante'],[1,'Mensaje escrito aquí']]);
        let input;
        if (frame) {
            const label=node('label',kind==='link-send-frame'?'Una fila por línea: clave=texto, clave=42 o clave=$ID de variable':'Una fila por línea: clave=ID de variable de destino');
            input=node('textarea');
            input.rows=5;
            input.value=settings.text;
            input.maxLength=600;
            label.append(input);
            form.append(label);
        } else if (kind!=='link-speaker') {
            input=field(form,endpoint?'Nombre de la red de enlaces':kind==='link-receive'?'Mensaje exacto (opcional)':'Mensaje',settings.text);
            input.maxLength=endpoint?36:250;
        }
        return ()=>({amount:1,variable:0,option:local?.checked?1:Number(mode?.value??0),text:input?.value??'',items:items?readIds(items):[]});
    }
    if (kind.startsWith('stack-')||kind.startsWith('cap-')) {
        const limit=kind==='stack-limit', cap=kind.startsWith('cap-');
        const amount=(limit||cap)&&field(form,'Cantidad',settings.amount,0,limit?864000:10000);
        const variable=(limit||cap)&&field(form,limit?'Ventana (décimas de segundo)':'ID de variable (0 para usar la cantidad)',
            limit?(settings.variable||1):settings.variable,limit?1:0,limit?864000:2147483647);
        const log=kind.endsWith('-log');
        const option=log&&select(form,'Nivel',settings.option,[[0,'Información'],[1,'Aviso'],[2,'Error'],[3,'Depuración']]);
        const text=log&&field(form,'Mensaje',settings.text);
        if (text) text.maxLength=250;
        const items=kind==='stack-negative-call'&&idsField(form,'Muebles que identifican las pilas de destino',settings.items);
        return ()=>({amount:amount?.valueAsNumber??1,variable:variable?.valueAsNumber??0,
            option:Number(option?.value??0),text:text?.value??'',items:items?readIds(items):[]});
    }
    if (kind.startsWith('clock-')) {
        const source=select(form,'Origen del reloj',settings.source,[[100,'Relojes elegidos'],[200,'Selectores de la pila'],[0,'Reloj causante']]);
        const items=idsField(form,'Relojes de la sala',settings.items);
        const condition=kind==='clock-condition';
        const control=kind==='clock-control';
        const options=control?[[0,'Iniciar'],[1,'Detener'],[2,'Reiniciar'],[3,'Pausar'],[4,'Continuar']]:
            condition?comparisons:[[0,'Aumentar'],[1,'Reducir'],[2,'Fijar']];
        const operation=kind!=='clock-trigger'&&select(form,condition?'Comparación':'Operación',settings.option,options);
        const time=!control&&field(form,'Segundos',settings.halfSeconds/2,0,1073741823.5);
        if (time) time.step='0.5';
        const every=condition&&checkbox(form,'Deben coincidir todos los relojes',settings.every);
        const sync=()=>{items.disabled=items.parentElement.hidden=source.value!=='100';};
        source.onchange=sync;
        sync();
        return ()=>({source:Number(source.value),items:readIds(items),option:Number(operation?.value??0),
            halfSeconds:(time?.valueAsNumber??0)*2,every:every?.checked??false});
    }
    if (kind.startsWith('avatar-action-')) {
        const trigger=kind==='avatar-action-trigger';
        const action=select(form,'Acción',settings.action,avatarActions);
        const value=field(form,'Número de cartel o baile (-1 para cualquiera)',settings.value,-1,255);
        const source=!trigger&&select(form,'Avatares',settings.source,[[0,'Causante'],[200,'Selectores de la pila'],[900,'Toda la sala']]);
        const all=!trigger&&checkbox(form,'Comprobar a todos los avatares seleccionados',settings.all);
        return ()=>({action:Number(action.value),value:value.valueAsNumber,source:Number(source?.value??0),all:all?.checked??false});
    }
    if (kind==='team-rank'||kind==='team-score') {
        const rank=kind==='team-rank';
        const team=select(form,'Equipo',settings.team,[[0,'Equipo del avatar'],...teamColors]);
        const compare=!rank&&select(form,'Comparación',settings.compare,comparisons);
        const amount=field(form,rank?'Posición':'Puntuación',settings.amount,rank?1:0,rank?4:2147483647);
        const source=select(form,'Avatares',settings.source,[[0,'Causante'],[200,'Selectores de la pila'],[900,'Toda la sala']]);
        const all=checkbox(form,'Comprobar a todos los avatares seleccionados',settings.all);
        const sync=()=>{source.parentElement.hidden=all.parentElement.hidden=team.value!=='0';};
        team.onchange=sync;
        sync();
        return ()=>({team:Number(team.value),compare:Number(compare?.value??1),amount:amount.valueAsNumber,
            source:Number(source.value),all:all.checked});
    }
    if (kind.startsWith('var-definition-')) {
        const type=kind.slice(15);
        const name=field(form,'Nombre de la variable',settings.name);
        name.maxLength=40;
        const valued=type!=='echo'&&type!=='room'&&checkbox(form,'Almacenar un valor numérico',settings.valued);
        const persist=['room','user','furni'].includes(type)&&checkbox(form,'Conservar el valor al cerrar la sala',settings.persist);
        const reference=['echo','pointer','reference'].includes(type)&&field(form,type==='pointer'?'ID de variable de contexto que contiene el destino':'ID de la variable enlazada',settings.reference,1,2147483647);
        const room=type==='reference'&&field(form,'ID de la sala que comparte la variable',settings.room,1,2147483647);
        return ()=>({name:name.value,valued:valued?.checked??true,persist:persist?.checked??false,
            reference:reference?.valueAsNumber??0,room:room?.valueAsNumber??0});
    }
    if (kind==='var-share'||kind==='var-import') {
        const share=kind==='var-share';
        const variable=field(form,share?'ID de la variable persistente':'ID de la referencia',settings.variable,1,2147483647);
        const target=share&&field(form,'ID de sala autorizada (0 para las salas del mismo dueño)',settings.amount,0,864000);
        const enabled=checkbox(form,share?'Permitir importar etiquetas de valores':'Usar las etiquetas de valores publicadas',settings.option===1);
        return ()=>({variable:variable.valueAsNumber,amount:target?.valueAsNumber??0,option:Number(enabled.checked),items:[],text:''});
    }
    if (kind==='var-speech'||kind==='var-leaderboard') {
        const speech=kind==='var-speech';
        const text=field(form,speech?'Prefijo antes del número (en una pila con el causante de chat)':'Título de la clasificación',settings.text);
        text.maxLength=90;
        const variable=field(form,speech?'ID de la variable de usuario o sala':'ID de variable persistente de usuario',settings.variable,1,2147483647);
        const amount=!speech&&field(form,'Número de puestos',settings.amount,1,25);
        const option=!speech&&select(form,'Orden',settings.option,[[0,'Mayor primero'],[1,'Menor primero']]);
        return ()=>({text:text.value,variable:variable.valueAsNumber,amount:amount?.valueAsNumber??1,option:Number(option?.value??0),items:[]});
    }
    if (kind.startsWith('var-')) {
        const changed=kind==='var-changed';
        const definition=field(form,'ID de la definición de variable',settings.definition,1,2147483647);
        const source=!changed&&select(form,'Avatares o muebles',settings.source,
            [[0,'Causante'],[100,'Muebles elegidos'],[200,'Selectores de la pila'],[300,'Objetivos de la señal'],[900,'Toda la sala']]);
        const items=!changed&&idsField(form,'Muebles elegidos',settings.items);
        if (source) {
            const update=()=>{items.disabled=items.parentElement.hidden=source.value!=='100';};
            source.onchange=update;
            update();
        }
        const conditions=['var-value','var-age','var-has','var-missing'].includes(kind);
        const every=conditions&&checkbox(form,'Deben cumplirlo todos los objetivos',settings.every);
        let choice;
        if (kind==='var-value'||kind==='var-age') choice=select(form,'Comparación',settings.choice,comparisons);
        else if (kind==='var-change') choice=select(form,'Operación',settings.choice,
            [[0,'Asignar'],[1,'Sumar'],[2,'Restar'],[3,'Multiplicar'],[4,'Dividir'],[5,'Resto'],[6,'Mínimo'],[7,'Máximo'],[8,'Invertir signo'],[9,'Valor absoluto']]);
        else if (changed) choice=select(form,'Activar al',settings.choice,
            [[0,'Detectar cualquier cambio'],[1,'Otorgar'],[2,'Eliminar'],[3,'Modificar valor']]);
        const value=['var-give','var-change','var-value','var-age'].includes(kind)&&field(form,
            kind==='var-age'?'Segundos transcurridos':'Valor',settings.value,kind==='var-age'?0:Number.MIN_SAFE_INTEGER,Number.MAX_SAFE_INTEGER);
        return ()=>({definition:definition.valueAsNumber,source:Number(source?.value??0),choice:Number(choice?.value??0),
            value:value?.valueAsNumber??0,every:every?.checked??false,items:items?readIds(items):[]});
    }
    if (kind==='send-signal'||kind==='negative-signal'||kind==='receive-signal') {
        const items=idsField(form,'Antenas de la sala',settings.items);
        if (kind==='receive-signal') return ()=>({items:readIds(items)});
        const itemSource=select(form,'Muebles que acompañan la señal',settings.itemSource,
            [[100,'Muebles elegidos'],[0,'Mueble causante'],[200,'Selectores de la pila'],[300,'Señal anterior']]);
        const userSource=select(form,'Avatares que acompañan la señal',settings.userSource,
            [[0,'Avatar causante'],[200,'Selectores de la pila'],[300,'Señal anterior']]);
        const targets=idsField(form,'Muebles adjuntos',settings.targets);
        const splitItems=checkbox(form,'Una señal por mueble',settings.splitItems);
        const splitUsers=checkbox(form,'Una señal por avatar',settings.splitUsers);
        const update=()=>{targets.disabled=targets.parentElement.hidden=itemSource.value!=='100';};
        itemSource.onchange=update;
        update();
        return ()=>({items:readIds(items),targets:readIds(targets),itemSource:Number(itemSource.value),userSource:Number(userSource.value),
            splitItems:splitItems.checked,splitUsers:splitUsers.checked});
    }
    if (kind.startsWith('move-')) {
        const mode=kind.slice(5);
        const selectFurni=['set_altitude','rel_mov','furni_to_furni','furni_to_user','move_furni_as_group'].includes(mode);
        const selectUsers=['furni_to_user','user_to_furni','move_rotate_user','freeze','unfreeze'].includes(mode);
        const selectTarget=['furni_to_furni','user_to_furni','move_furni_as_group'].includes(mode);
        const advanced=node('details'), advancedTitle=node('summary','Mostrar ajustes avanzados');
        advanced.className='volt-wired-native-advanced';
        advanced.open=selectFurni&&settings.itemSource!==100||selectUsers&&settings.userSource!==0;
        advanced.append(advancedTitle);
        advanced.ontoggle=()=>{advancedTitle.textContent=advanced.open?'Ocultar ajustes avanzados':'Mostrar ajustes avanzados';};
        const itemSource=selectFurni&&sourceWheel(advanced,'Origen de muebles',settings.itemSource,furnitureSources);
        const userSource=selectUsers&&sourceWheel(advanced,'Origen de avatares',settings.userSource,[...avatarSources,[900,'Toda la sala']]);
        const items=selectFurni&&idsField(form,'Muebles que se moverán',settings.items);
        const targets=selectTarget&&idsField(form,'Muebles de destino',settings.targets);
        if (itemSource) {
            const update=()=>{items.disabled=items.parentElement.hidden=itemSource.value!=='100';};
            itemSource.onchange=update;
            update();
        }
        let first,second;
        if (mode==='set_altitude') {
            first=field(form,'Altura en centésimas de una casilla',settings.first,0,8000);
            second=select(form,'Modo',settings.second,[[0,'Altura absoluta'],[1,'Aumentar la altura']]);
        } else if (mode==='rel_mov') {
            first=field(form,'Desplazamiento horizontal',settings.first,-25,25);
            second=field(form,'Desplazamiento vertical',settings.second,-25,25);
        } else if (mode==='move_rotate_user') {
            const headings=directions.map((direction,index)=>[index,direction]);
            first=select(form,'Paso',settings.first,[[-1,'Sin desplazamiento'],...headings]);
            second=select(form,'Giro',settings.second,[[-1,'Sin giro'],...headings,[8,'90° a la izquierda'],[9,'90° a la derecha']]);
        } else if (mode==='user_to_furni') {
            second=select(form,'Movimiento',settings.second,[[0,'Teletransporte'],[1,'Caminar']]);
        } else if (mode==='freeze') {
            first=field(form,'ID del efecto',settings.first,0,218);
            second=select(form,'Mostrar efecto',settings.second,[[0,'No'],[1,'Sí']]);
        }
        form.append(advanced);
        return ()=>({itemSource:Number(itemSource?.value??100),userSource:Number(userSource?.value??0),
            items:items?readIds(items):[],targets:targets?readIds(targets):[],
            first:Number(first?.value??0),second:Number(second?.value??0)});
    }
    if (kind==='item-state') {
        const items=idsField(form,'IDs de muebles separados por comas',settings.items);
        const exact=checkbox(form,'Solo al pasar al estado que tienen ahora',settings.exact);
        return ()=>({items:readIds(items),exact:exact.checked});
    }
    if (kind.startsWith('selector-')) return selectorForm(form,settings);
    if (kind==='selection-quantity') {
        const target=select(form,'Contar',settings.furniture?1:0,[[0,'Avatares'],[1,'Muebles']]);
        const source=select(form,'Origen',settings.source,[[200,'Selectores de la pila'],[0,'Causante'],[100,'Muebles elegidos']]);
        const comparison=select(form,'Comparación',settings.comparison,comparisons.slice(0,5));
        const amount=field(form,'Cantidad',settings.amount,0,2147483647);
        const items=idsField(form,'IDs de muebles separados por comas',settings.items);
        const sync=()=>{
            source.options[2].disabled=target.value==='0';
            if (source.options[2].disabled&&source.value==='100') source.value='200';
            items.disabled=items.parentElement.hidden=source.value!=='100';
        };
        target.onchange=source.onchange=sync;
        sync();
        return ()=>({furniture:target.value==='1',source:Number(source.value),comparison:Number(comparison.value),amount:amount.valueAsNumber,items:readIds(items)});
    }
    if (kind==='initialize') {
        form.append(node('p','Ejecuta la pila cuando se carga la sala.'));
        return ()=>({});
    }
    if (kind==='leave') {
        const username=field(form,'Usuario (opcional)',settings.username);
        form.append(node('p','Deja el nombre vacío para cualquier usuario.'));
        return ()=>({username:username.value});
    }
    if (kind==='repeat-short') {
        const ticks=field(form,'Intervalo en pasos de 50 ms',settings.ticks,1,10);
        return ()=>({ticks:ticks.valueAsNumber});
    }
    if (kind==='click-tile' || kind==='click-furniture') {
        const items=idsField(form,'IDs de muebles separados por comas',settings.items);
        form.append(node('p',kind==='click-tile'?'Cuenta cualquier clic en las casillas que ocupan los muebles seleccionados.':'Selecciona los muebles que pueden activar la pila.'));
        return ()=>({items:readIds(items)});
    }
    if (kind==='altitude') {
        const height=field(form,'Altura',settings.height,0,80);
        height.step='0.01';
        const comparison=select(form,'Comparación',settings.comparison,[[0,'Menor'],[1,'Igual'],[2,'Mayor'],[3,'Como máximo']]);
        const source=select(form,'Muebles',settings.source,[[100,'Muebles seleccionados'],[0,'Mueble que activó la pila'],[200,'Selectores de la pila']]);
        const quantifier=select(form,'Comprobar',settings.quantifier,[[0,'Todos'],[1,'Al menos uno']]);
        const items=idsField(form,'IDs separados por comas',settings.items);
        const sync=()=>{ items.disabled=items.parentElement.hidden=source.value!=='100'; };
        source.onchange=sync;
        sync();
        return ()=>({height:height.valueAsNumber,comparison:Number(comparison.value),source:Number(source.value),
            quantifier:Number(quantifier.value),items:readIds(items)});
    }
    if (['actor-direction','missing-handitem','triggerer','not-triggerer'].includes(kind)) {
        const subject=select(form,'Avatares',settings.subject,[[0,'Avatar que activó la pila'],[900,'Avatares presentes'],[200,'Selectores de la pila']]);
        const quantifier=select(form,'Comprobar',settings.quantifier,[[0,'Todos'],[1,'Al menos uno']]);
        if (kind==='actor-direction') {
            const rotation=mask('Direcciones',directions,settings.value);
            form.append(rotation.group);
            return ()=>({subject:Number(subject.value),quantifier:Number(quantifier.value),value:rotation.read()});
        }
        if (kind==='missing-handitem') {
            const handitem=field(form,'ID del objeto que lleva en la mano',settings.value,-2147483648,2147483647);
            return ()=>({subject:Number(subject.value),quantifier:Number(quantifier.value),value:handitem.valueAsNumber});
        }
        const types=mask('Tipo de causante',['Jugador','Mascota','Bot'],settings.value);
        form.append(types.group);
        const name=field(form,'Nombre exacto (opcional)',settings.name);
        return ()=>({subject:Number(subject.value),quantifier:Number(quantifier.value),value:types.read(),name:name.value});
    }
    const date=kind==='date';
    if (!Array.isArray(values) || values.length!==(date?8:9)) return;
    const zone=field(form,'Zona horaria',settings.zone);
    zone.maxLength=60;
    zone.placeholder='Zona del hotel';
    let read;
    if (date) {
        const weekday=mask('Días de la semana',days,values[0]);
        const day=part('Día del mes',1,31,values,1);
        const month=mask('Meses',months,values[4]);
        const year=part('Año',0,9999,values,5);
        form.append(weekday.group,day.group,month.group,year.group);
        read=()=>[weekday.read(),...day.read(),month.read(),...year.read()];
    } else {
        const hour=part('Hora',0,23,values,0), minute=part('Minuto',0,59,values,3), second=part('Segundo',0,59,values,6);
        form.append(hour.group,minute.group,second.group);
        read=()=>[...hour.read(),...minute.read(),...second.read()];
    }
    form.append(node('p','Si el inicio es mayor que el final, el intervalo continúa desde cero.'));
    return ()=>({zone:zone.value,values:read()});
}

export function mountVoltCalendarEditor() {
    mountNativeWiredSkin();
    const modal=node('dialog');
    modal.className='volt-wired-calendar volt-wired-editor';
    document.body.append(modal);
    let editorVersion=0, picking=null, canPick=false, openingItem=null;
    let menuVersion=0, contextMenu=null;
    const roomMenuRequest=(action,data)=>voltRequest('wired_room_menu',JSON.stringify({action,...data}));
    function removeContextMenu() {
        menuVersion++;
        contextMenu?.remove();
        contextMenu=null;
    }
    document.addEventListener('pointerdown',event=>{
        if (!contextMenu?.contains(event.target)) removeContextMenu();
    },true);
    async function showContextOptions(room,target) {
        const engine=Nitro.instance.roomEngine;
        if (engine.getRoomInstanceModelName(room)?.startsWith('hitty_')) return;
        removeContextMenu();
        const revision=menuVersion;
        try {
            const result=await roomMenuRequest('menu',{target});
            const bounds=roomAvatarBounds(room,target);
            if (revision!==menuVersion||engine.activeRoomId!==room||!bounds||!result.options?.length) return;
            const menu=node('div');
            menu.className='volt-wired-context-options';
            menu.setAttribute('aria-label','Opciones WIRED del avatar');
            for (const option of result.options) {
                const button=node('button',option.label);
                button.type='button';
                button.disabled=!option.enabled;
                button.onclick=()=>{ roomMenuRequest('click',{target,key:option.key}).catch(()=>{});removeContextMenu(); };
                menu.append(button);
            }
            contextMenu=menu;
            document.body.append(menu);
            menu.style.left=`${Math.min(innerWidth-menu.offsetWidth-8,Math.max(8,bounds.x+bounds.width/2))}px`;
            menu.style.top=`${Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,bounds.y-menu.offsetHeight-6))}px`;
        } catch { }
    }
    function openInvitation(settings) {
        if (modal.open) return;
        const panel=node('section');
        panel.className='nitro-card nitro-wired';
        const header=node('header');
        header.className='nitro-card-header';
        const title=node('span','Invitación de grupo');
        title.className='nitro-card-header-text nitro-card-title';
        header.append(title);
        const body=node('div');
        body.className='nitro-card-content volt-wired-editor-content';
        const actions=node('footer');
        actions.className='volt-wired-editor-actions';
        for (const [label,action,style] of [['Aceptar','join','success'],['Rechazar','decline','secondary']]) {
            const button=node('button',label);
            button.type='button';
            button.className=`btn btn-${style}`;
            button.onclick=()=>{ roomMenuRequest(action,{token:settings.token}).catch(()=>{}); modal.close(); };
            actions.append(button);
        }
        body.append(node('p',`Te invitaron al grupo ${settings.title}.`),actions);
        panel.append(header,body);
        makeWiredDraggable(modal,header);
        modal.setAttribute('aria-label',title.textContent);
        modal.replaceChildren(panel);
        modal.showModal();
    }
    let chestPrompt=null;
    const chestRequest=(action,data)=>voltRequest('wired_chest',JSON.stringify({action,...data}));
    async function openChest(settings) {
        if (settings.kind==='chest-outcome') {
            if (chestPrompt?.token===settings.token) {
                chestPrompt=null;
                modal.close();
            }
            return;
        }
        finishPicking();
        const revision=++editorVersion;
        chestPrompt=settings;
        const proposal=settings.kind==='chest-proposal', credits=settings.kind==='chest-credits';
        const panel=node('section');
        panel.className='nitro-card nitro-wired';
        const header=node('header');
        header.className='nitro-card-header';
        const heading=node('span',settings.title||'Cofre WIRED');
        heading.className='nitro-card-header-text nitro-card-title';
        const close=node('button');
        close.className='nitro-card-header-close position-absolute';
        close.setAttribute('aria-label','Cerrar');
        const dismiss=()=>{
            if (proposal) chestRequest('reject',{token:settings.token}).catch(()=>{});
            chestPrompt=null;
            modal.close();
        };
        close.onclick=dismiss;
        header.append(heading,close);
        const content=node('div');
        content.className='nitro-card-content volt-wired-editor-content';
        const status=node('p');
        status.setAttribute('role','status');
        panel.append(header,content);
        makeWiredDraggable(modal,header);
        modal.setAttribute('aria-label',heading.textContent);
        modal.replaceChildren(panel);
        if (!modal.open) modal.showModal();
        const actions=node('footer');
        actions.className='volt-wired-editor-actions';
        const button=(label,handler)=>{
            const item=node('button',label);
            item.type='button';
            item.className='btn btn-success';
            item.onclick=async ()=>{
                for (const other of actions.querySelectorAll('button')) other.disabled=true;
                status.textContent='';
                try { await handler(); }
                catch (error) { status.textContent=error.message; }
                finally { for (const other of actions.querySelectorAll('button')) other.disabled=false; }
            };
            actions.append(item);
        };
        const selected=new Set();
        const showInventory=(entries,limit)=>{
            if (!entries.length) {
                content.append(node('p','No tienes muebles disponibles para esta operación.'));
                return;
            }
            const list=node('div');
            list.className='volt-chest-inventory';
            list.setAttribute('aria-label','Muebles de tu inventario');
            for (const entry of entries) {
                const label=node('label',entry.name||`Mueble ${entry.id}`);
                const check=node('input');
                check.type='checkbox';
                check.onchange=()=>{
                    if (!check.checked) selected.delete(entry.id);
                    else if (selected.size<limit) selected.add(entry.id);
                    else check.checked=false;
                };
                label.prepend(check);
                list.append(label);
            }
            content.append(list);
        };
        try {
            if (proposal) {
                if (settings.pay>0) content.append(node('p',`Pagas ${settings.pay} créditos.`));
                if (settings.reward>0) content.append(node('p',`Recibes ${settings.reward} créditos.`));
                if (settings.receive>0) content.append(node('p',`Recibes ${settings.receive} muebles.`));
                if (settings.offer>0) {
                    content.append(node('p',`Selecciona ${settings.offer} muebles para entregar.`));
                    const stock=await chestRequest('contractStock',{token:settings.token});
                    showInventory(stock.inventory,settings.offer);
                }
                button('Aceptar',async ()=>{
                    if (selected.size!==settings.offer) throw new Error('Completa la selección de muebles.');
                    await chestRequest('confirm',{token:settings.token,items:[...selected]});
                    if (revision===editorVersion) dismiss();
                });
                button('Rechazar',dismiss);
            } else {
                const stock=await chestRequest('stock',{item:settings.item});
                content.append(node('p',`${stock.amount} de ${stock.capacity} ${credits?'créditos':'muebles'}`));
                const amount=credits||stock.canWithdraw?field(content,credits?'Créditos':'Muebles para retirar',1,1,credits?stock.capacity:20):null;
                if (!credits) showInventory(stock.inventory,20);
                const move=action=>async ()=>{
                    await chestRequest(action,{item:settings.item,amount:credits||action==='withdraw'?amount.valueAsNumber:0,items:[...selected]});
                    if (revision===editorVersion) await openChest(settings);
                };
                button('Depositar',move('deposit'));
                if (stock.canWithdraw) {
                    button('Retirar',move('withdraw'));
                    button('Ajustes',()=>openEditor({...settings,kind:'chest-settings'}));
                }
            }
        } catch (error) { status.textContent=error.message; }
        if (revision===editorVersion) content.append(status,actions);
    }
    modal.addEventListener('cancel',()=>{
        if (chestPrompt?.token) chestRequest('reject',{token:chestPrompt.token}).catch(()=>{});
        chestPrompt=null;
        picking=null;
    });
    function finishPicking() {
        if (!picking) return;
        const {button}=picking;
        picking=null;
        button.textContent='Elegir en sala';
        button.setAttribute('aria-pressed','false');
    }
    function bindFurniturePicks(form) {
        if (!canPick) return;
        for (const items of form.querySelectorAll('[data-pick-furniture]:not([data-auto-pick])')) {
            const button=node('button','Elegir en sala');
            button.type='button';
            button.className='btn btn-secondary volt-wired-pick';
            button.setAttribute('aria-pressed','false');
            items.parentElement.append(button);
            button.onclick=()=>{
                if (picking?.items===items) return finishPicking();
                picking={items,button,room:Nitro.instance.roomEngine.activeRoomId};
                button.textContent='Terminar selección';
                button.setAttribute('aria-pressed','true');
            };
        }
    }
    const engineWait=setInterval(()=>{
        const engine=Nitro.instance?.roomEngine;
        if (!engine?.events || !Nitro.instance?.communication?.connection?.isAuthenticated) return;
        clearInterval(engineWait);
        const isEditing=item=>modal.open&&modal.dataset.wiredItem===String(item)||
            Array.from(document.querySelectorAll('.hitty-wired-native-view')).some(card=>
                card.dataset.hittyWiredItem===String(item)&&card.getClientRects().length>0);
        const furnitureClicked=event=>{
            const {roomId,objectId,category}=event;
            if (engine.activeRoomId!==roomId) return;
            if (category===100&&objectId>=0&&!picking) {
                sendWiredFurnitureClick(roomId,-objectId-1);
                showContextOptions(roomId,objectId);
                return;
            }
            if ((category!==10&&category!==20)||objectId<=0) return;
            const items=modal.open&&((picking?.room===roomId&&!picking.items.disabled?picking.items:null)||
                modal.querySelector('[data-auto-pick]:not(:disabled)'));
            if (items) {
                const ids=new Set(readIds(items).filter(id=>Number.isSafeInteger(id)&&id>0));
                if (ids.has(objectId)) ids.delete(objectId);
                else if (items.dataset.pickFurniture==='1') { ids.clear(); ids.add(objectId); }
                else if (ids.size<Number(items.dataset.pickFurniture)) ids.add(objectId);
                items.value=[...ids].join(', ');
                items.dispatchEvent(new Event('change'));
                return;
            }
            sendWiredFurnitureClick(roomId,objectId,!isEditing(objectId));
        };
        const furnitureUsed=({roomId,objectId,category})=>{
            if (engine.activeRoomId!==roomId||picking||isEditing(objectId)||openingItem===objectId||
                (category!==10&&category!==20)) return;
            const furniture=engine.getRoomObject(roomId,objectId,category);
            if (!/^(?:wf_|wired_)/i.test(furniture?.type??'')) return;
            openingItem=objectId;
            voltRequest('wired_open',objectId).catch(()=>{}).finally(()=>{
                if(openingItem===objectId)openingItem=null;
            });
        };
        canPick=true;
        engine.events.addEventListener('REOE_SELECTED',furnitureClicked);
        engine.events.addEventListener('REOE_DOUBLE_CLICK',furnitureUsed);
        addEventListener('pagehide',()=>{
            engine.events.removeEventListener('REOE_SELECTED',furnitureClicked);
            engine.events.removeEventListener('REOE_DOUBLE_CLICK',furnitureUsed);
        },{once:true});
    },250);
    addEventListener('pagehide',()=>clearInterval(engineWait),{once:true});
    function openEditor(settings) {
        chestPrompt=null;
        const label=editors[settings.kind]??movementTitles[settings.kind.startsWith('move-')?settings.kind.slice(5):''];
        if (!label) return;
        const form=node('form');
        const read=buildForm(form,settings);
        if (!read) return;
        modal.dataset.wiredItem=String(settings.item);
        finishPicking();
        bindFurniturePicks(form);
        const revision=++editorVersion;
        const panel=node('section');
        panel.className='nitro-card nitro-wired';
        const title=node('header');
        title.className='nitro-card-header';
        const heading=node('span','Furni WIRED');
        heading.className='nitro-card-header-text nitro-card-title';
        title.append(heading);
        modal.setAttribute('aria-label',label);
        const close=node('button');
        close.type='button';
        close.className='nitro-card-header-close position-absolute';
        close.setAttribute('aria-label','Cerrar editor WIRED');
        close.onclick=()=>{ picking=null; modal.close(); };
        title.append(close);
        form.className='nitro-card-content volt-wired-editor-content';
        const subtitle=node('div');
        const split=label.indexOf(':');
        subtitle.className='volt-wired-editor-name';
        subtitle.append(node('b',split<0?'WIRED':label.slice(0,split)),node('strong',split<0?label:label.slice(split+1).trim()));
        title.append(subtitle);
        const status=node('p');
        status.setAttribute('role','status');
        const controls=node('footer');
        controls.className='volt-wired-editor-actions';
        const save=node('button','Listo');
        save.setAttribute('aria-label','Guardar');
        save.type='submit';
        save.className='btn btn-success';
        const cancel=node('button','Cancelar');
        cancel.type='button';
        cancel.className='btn btn-secondary';
        cancel.onclick=close.onclick;
        controls.append(save,cancel);
        form.append(status,controls);
        async function persist(keepOpen=false) {
            if (save.disabled || !form.reportValidity()) return;
            save.disabled=true;
            status.textContent='';
            try {
                await voltRequest('save_wired',JSON.stringify({item:settings.item,...read()}));
                if (revision===editorVersion && !keepOpen) { picking=null; modal.close(); }
                else if (revision===editorVersion) status.textContent='Configuración guardada.';
            } catch (error) { status.textContent=error.message; }
            finally { save.disabled=false; }
        }
        form.onsubmit=event=>{event.preventDefault();persist();};
        panel.append(title,form);
        const closeMenu=applyWiredMenu(title,{
            form,key:settings.kind,save:()=>persist(true),close:close.onclick,
            reset:async()=>{
                const defaults=await voltRequest('wired_defaults',settings.item);
                if (revision===editorVersion && modal.open) openEditor(defaults);
            },
            report:message=>{status.textContent=message;}
        });
        modal.addEventListener('close',closeMenu,{once:true});
        makeWiredDraggable(modal,title);
        modal.replaceChildren(panel);
        if (!modal.open) modal.show();
        panel.addEventListener('keydown',event=>{
            if (event.key==='Escape' && !event.defaultPrevented) close.onclick();
        });
    }
    onVoltWiredEditor(settings=>{
        if (picking) return;
        if (['chest-credits','chest-furniture','chest-proposal','chest-outcome'].includes(settings.kind)) openChest(settings);
        else if (settings.kind==='group-invitation') openInvitation(settings);
        else if (!modal.open||modal.dataset.wiredItem!==String(settings.item)) openEditor(settings);
    });
}
