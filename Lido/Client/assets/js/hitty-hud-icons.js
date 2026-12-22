const toolbar = '/assets/volt-panels/media/images/toolbar/';
const classic = {
    home: 'air/navigator.png',
    catalog: 'air/shop.png',
    party: 'air/all-friends.png',
    trophy: 'air/progression.png',
    settings: 'icons/me-menu/cog.png'
};

export function hudIcon(name) {
    if (classic[name]) return toolbar + classic[name];
    if (name === 'horse' || name === 'backpack') return '/assets/images/habbo-rpg-v2/icon-' + name + '.png?v=2';
    return null;
}

export function createHudAction(label, icon, activate) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'hitty-room-action';
    control.title = label;
    control.setAttribute('aria-label', label);
    control.addEventListener('click', activate);
    const image = document.createElement('img');
    image.src = hudIcon(icon);
    image.alt = '';
    control.append(image);
    return control;
}
