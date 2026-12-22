(() => {
    const ensureHotelProfileButton = () => {
        if (!document.documentElement.classList.contains('hitty-mobile-app')) return;
        if (document.querySelector('.hitty-hotel-profile-button')) return;

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'hitty-hotel-profile-button';
        button.setAttribute('aria-label', 'Ir a Perfil');
        button.title = 'Perfil';

        const icon = document.createElement('i');
        icon.className = 'icon icon-habhub';
        button.append(icon);

        button.addEventListener('click', () => {
            if (window.ReactNativeWebView?.postMessage) {
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'hitty:open-profile' }));
                return;
            }
            window.location.href = '/';
        });

        document.body.append(button);
    };

    const ensureStoryCameraButton = () => {
        if (!document.documentElement.classList.contains('hitty-mobile-app')) return;
        if (document.querySelector('.hitty-story-camera-button')) return;
        const nativeCamera = document.querySelector('.nitro-toolbar .icon-camera');
        if (!nativeCamera) return;

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'hitty-story-camera-button';
        button.setAttribute('aria-label', 'Tomar foto');
        button.title = 'Cámara';
        const icon = document.createElement('i');
        icon.className = 'icon icon-camera';
        button.append(icon);
        button.addEventListener('click', () => {
            const currentCamera = document.querySelector('.nitro-toolbar .icon-camera');
            const control = currentCamera?.closest('.navigation-item, button, a, [role="button"]') || currentCamera;
            control?.click();
        });
        document.body.append(button);
    };

    new MutationObserver(() => { ensureHotelProfileButton(); ensureStoryCameraButton(); }).observe(document.documentElement, {
        childList: true,
        subtree: true,
    });

    ensureHotelProfileButton();
    ensureStoryCameraButton();
})();

(() => {
    const hiddenTabs = new Set(['events', 'eventos', 'événements', 'public', 'público']);

    const simplifyNavigator = () => {
        // The RPG navigator owns its four controls; retain its native + button.
        if (document.documentElement.classList.contains('hitty-rpg')) return;
        const navigator = document.querySelector('.nitro-navigator');
        if (!navigator) return;

        navigator.querySelectorAll('*').forEach(element => {
            const label = element.textContent.trim().toLocaleLowerCase();
            if (hiddenTabs.has(label)) {
                const tab = element.closest('.nav-item, .nav-link, li, button, a, [role="button"], .cursor-pointer') || element;
                tab.classList.add('local-hidden-nav-tab');
                tab.style.setProperty('display', 'none', 'important');
            }
        });

        const roomLabels = new Set(['tous les apparts', 'todas las salas', 'all rooms']);
        const roomLabel = Array.from(navigator.querySelectorAll('*')).find(element =>
            roomLabels.has(element.textContent.trim().toLocaleLowerCase()) &&
            element.children.length === 0
        );
        const roomControl = roomLabel?.closest('.nav-link, .nav-item, button, a, [role="button"], .cursor-pointer') || roomLabel;
        const controlsRow = roomControl?.closest('.nitro-card-tabs') || roomControl?.parentElement?.parentElement;
        const createControl = controlsRow?.lastElementChild;
        if (createControl && !createControl.classList.contains('local-create-room-button')) {
            createControl.classList.add('local-create-room-button');
            createControl.replaceChildren();
            const createLabel = document.createElement('span');
            createLabel.className = 'local-create-room-label';
            createLabel.textContent = 'Crear sala';
            createControl.append(createLabel);
            createControl.title = 'Crear sala';
            createControl.style.setProperty('min-width', '108px', 'important');
            createControl.style.setProperty('padding', '5px 12px', 'important');
            createControl.style.setProperty('border', '1px solid #154f2d', 'important');
            createControl.style.setProperty('border-radius', '5px', 'important');
            createControl.style.setProperty('background', 'linear-gradient(#42c979, #21894e)', 'important');
            createControl.style.setProperty('box-shadow', 'inset 0 0 0 2px rgba(255,255,255,.3), 0 2px rgba(0,0,0,.35)', 'important');
            createControl.style.setProperty('color', '#fff', 'important');
            createControl.style.setProperty('font-weight', '700', 'important');
        }
    };

    new MutationObserver(simplifyNavigator).observe(document.documentElement, {
        childList: true,
        subtree: true,
    });

    simplifyNavigator();
})();

(() => {
    const simplifyToolbar = () => {
        const toolbar = document.querySelector('.nitro-toolbar');
        if (!toolbar) return;

        toolbar.classList.add('local-toolbar-top');

        const navigationList = toolbar.querySelector('.toolbar-navigation-list');
        if (navigationList) {
            let navigationBranch = navigationList;
            while (navigationBranch.parentElement && navigationBranch.parentElement !== toolbar) {
                navigationBranch = navigationBranch.parentElement;
            }

            navigationBranch.classList.add('local-toolbar-navigation-branch');

            Array.from(toolbar.children).forEach(child => {
                if (child !== navigationBranch) child.classList.add('local-hidden-toolbar-control');
            });
        }

        const homeButton = toolbar.querySelector('.navigation-item.icon-habhub, .icon-habhub');
        if (homeButton) {
            const control = homeButton.closest('.navigation-item, button, a, [role="button"]') || homeButton;
            control.style.setProperty('display', 'none', 'important');
            control.setAttribute('aria-hidden', 'true');
        }

        document.querySelector('.hitty-toolbar-toggle')?.remove();
    };

    new MutationObserver(simplifyToolbar).observe(document.documentElement, {
        childList: true,
        subtree: true,
    });

    simplifyToolbar();
})();

(() => {
    const simplifyPurse = () => {
        const purse = document.querySelector('.nitro-purse-container');
        if (!purse || document.querySelector('.hitty-purse-toggle')) return;

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'hitty-purse-toggle';
        toggle.setAttribute('aria-label', 'Ocultar saldos');
        toggle.setAttribute('aria-expanded', 'true');
        const icon = document.createElement('i');
        icon.className = 'icon icon-arrow-reverse hitty-purse-toggle-icon';
        toggle.append(icon);
        toggle.addEventListener('click', () => {
            const collapsed = document.documentElement.classList.toggle('hitty-purse-collapsed');
            toggle.setAttribute('aria-expanded', String(!collapsed));
            toggle.setAttribute('aria-label', collapsed ? 'Mostrar saldos' : 'Ocultar saldos');
            icon.className = `icon ${collapsed ? 'icon-arrow' : 'icon-arrow-reverse'} hitty-purse-toggle-icon`;
        });
        document.body.append(toggle);
    };

    new MutationObserver(simplifyPurse).observe(document.documentElement, {
        childList: true,
        subtree: true,
    });

    simplifyPurse();
})();

(() => {
    const actions = [
        { label: 'Salas', image: '/assets/images/mobile-hud/rooms.png', target: '.nitro-toolbar .navigation-item.icon-rooms' },
        { label: 'Mis cosas', image: '/assets/images/mobile-hud/inventory.png', target: '.nitro-toolbar .navigation-item.icon-inventory' },
        { label: 'Catálogo', image: '/assets/images/mobile-hud/catalog.png', target: '.nitro-toolbar .navigation-item.icon-catalog' },
        { label: 'Amigos', image: '/assets/images/mobile-hud/friends.png', target: '.nitro-toolbar .navigation-item.icon-friendall' },
    ];

    const getCmsOrigin = () => {
        const host = window.location.hostname.replace(/^nitro\./i, '');
        const local = window.location.port === '8081' || /^(localhost|127\.0\.0\.1|\d+\.\d+\.\d+\.\d+)$/.test(host);
        return local ? `${window.location.protocol}//${host}:8080` : `${window.location.protocol}//${host}`;
    };

    const avatarUrl = direction =>
        `${getCmsOrigin()}/mobile/avatar-head?direction=${direction}`;

    const syncChatIndicator = () => {
        const source = document.querySelector('.nitro-toolbar .navigation-item.icon-message');
        const indicator = document.querySelector('.hitty-avatar-chat');
        if (!indicator) return;

        indicator.classList.toggle('is-visible', Boolean(source?.classList.contains('is-unseen')));
        const dock = document.querySelector('.hitty-avatar-dock');
        const parent = dock?.classList.contains('is-open') ? dock.querySelector('[aria-label="Amigos"]') : dock?.querySelector('.hitty-avatar-toggle');
        if (parent && indicator.parentElement !== parent) parent.append(indicator);
        indicator.classList.toggle('is-unread', Boolean(source?.classList.contains('is-unseen')));
        indicator.setAttribute('aria-hidden', String(!source));
        indicator.setAttribute(
            'aria-label',
            source?.classList.contains('is-unseen') ? 'Abrir chat nuevo' : 'Abrir chats'
        );
    };

    const ensureAvatarDock = () => {
        if (!document.documentElement.classList.contains('hitty-mobile-app')) return;
        if (!document.querySelector('.nitro-toolbar')) return;

        let dock = document.querySelector('.hitty-avatar-dock');
        if (dock) return;

        dock = document.createElement('div');
        dock.className = 'hitty-avatar-dock';

        const menu = document.createElement('div');
        menu.className = 'hitty-avatar-menu';
        menu.setAttribute('aria-hidden', 'true');

        const chat = document.createElement('button');
        chat.type = 'button';
        chat.className = 'hitty-avatar-chat';
        chat.setAttribute('aria-label', 'Abrir chats');
        chat.setAttribute('aria-hidden', 'true');

        const chatIcon = document.createElement('i');
        chatIcon.className = 'icon icon-message';
        chat.append(chatIcon);
        chat.addEventListener('click', event => {
            event.stopPropagation();
            window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'hitty:open-friends' }));
        });

        actions.forEach(action => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'hitty-avatar-action';
            button.setAttribute('aria-label', action.label);

            const icon = document.createElement('img');
            icon.className = 'hitty-avatar-action-icon';
            icon.src = action.image;
            icon.alt = '';
            button.append(icon);

            button.addEventListener('click', event => {
                event.stopPropagation();
                if (action.label === 'Amigos' && window.ReactNativeWebView?.postMessage) {
                    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'hitty:open-friends' }));
                } else document.querySelector(action.target)?.click();
                dock.classList.remove('is-open');
                menu.setAttribute('aria-hidden', 'true');
                head.style.backgroundImage = `url("${avatarUrl(4)}")`;
                toggle.setAttribute('aria-expanded', 'false');
            });

            menu.append(button);
        });

        // Proxy the original React controls instead of moving their owned DOM nodes.
        [
            { label: 'Alejar', icon: 'icon-zoom-less' },
            { label: 'Acercar', icon: 'icon-zoom-more' },
            { label: 'Historial de chat', icon: 'icon-mod-chatlog' },
            { label: 'Información de la sala', icon: 'icon-cog' },
        ].forEach(action => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'hitty-avatar-action hitty-avatar-room-action';
            button.setAttribute('aria-label', action.label);
            button.title = action.label;
            button.dataset.roomIcon = action.icon;
            const icon = document.createElement('i');
            icon.className = `icon ${action.icon}`;
            button.append(icon);
            button.addEventListener('click', event => {
                event.stopPropagation();
                document.querySelector(`.nitro-room-tools-container .${action.icon}`)?.click();
            });
            menu.append(button);
        });

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'hitty-avatar-toggle';
        toggle.setAttribute('aria-label', 'Abrir accesos del avatar');
        toggle.setAttribute('aria-expanded', 'false');

        const head = document.createElement('span');
        head.className = 'hitty-avatar-head';
        head.style.backgroundImage = `url("${avatarUrl(4)}")`;
        toggle.append(head);

        toggle.addEventListener('click', event => {
            event.stopPropagation();
            const open = dock.classList.toggle('is-open');
            menu.setAttribute('aria-hidden', String(!open));
            toggle.setAttribute('aria-expanded', String(open));
            toggle.setAttribute('aria-label', open ? 'Cerrar accesos del avatar' : 'Abrir accesos del avatar');
            head.style.backgroundImage = `url("${avatarUrl(open ? 3 : 4)}")`;
        });

        document.addEventListener('click', event => {
            if (!dock.contains(event.target)) {
                dock.classList.remove('is-open');
                menu.setAttribute('aria-hidden', 'true');
                toggle.setAttribute('aria-expanded', 'false');
                head.style.backgroundImage = `url("${avatarUrl(4)}")`;
            }
        });

        dock.append(chat, menu, toggle);
        document.body.append(dock);
        syncChatIndicator();
    };

    const syncAvatarHud = () => {
        ensureAvatarDock();
        syncChatIndicator();
        document.querySelectorAll('.hitty-avatar-room-action').forEach(button => {
            button.disabled = !document.querySelector(`.nitro-room-tools-container .${button.dataset.roomIcon}`);
        });
    };

    new MutationObserver(syncAvatarHud).observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class'],
    });

    syncAvatarHud();
})();

(() => {
    let wantsFriendsOpen = new URLSearchParams(window.location.search).get('openFriends') === '1';
    let openingFriends = false;
    let pendingNativeFriendAction = null;
    const completedNativeFriendActions = new Set();

    const clickToolbarAction = selector => {
        const target = document.querySelector(selector);
        if (!target) return false;
        (target.closest('.navigation-item, button, a, [role="button"]') || target).click();
        return true;
    };

    const requestFriendsOpen = () => {
        wantsFriendsOpen = true;
        openFriendsWhenReady();
    };

    const runNativeFriendAction = card => {
        const action = pendingNativeFriendAction;
        if (!action || !card) return;
        const signature = `${action.action}:${action.friendId || action.friendName || ''}:${action.actionId || ''}`;
        if (completedNativeFriendActions.has(signature)) {
            pendingNativeFriendAction = null;
            return;
        }

        const selector = action.action === 'follow-friend' ? '.icon-follow' : '.icon-chat';
        const normalizedName = String(action.friendName || '').trim().toLocaleLowerCase();
        const candidates = Array.from(card.querySelectorAll(`.nitro-friends-spritesheet${selector}`));
        const icon = candidates.find(candidate => {
            let current = candidate.parentElement;
            while (current && current !== card) {
                const text = current.textContent?.trim().toLocaleLowerCase() || '';
                if (normalizedName && text.includes(normalizedName)) return true;
                current = current.parentElement;
            }
            return false;
        });
        if (!icon) return;

        completedNativeFriendActions.add(signature);
        pendingNativeFriendAction = null;
        icon.click();
        if (action.action === 'follow-friend') card.querySelector('.nitro-card-header-close')?.click();
    };

    const openFriendsWhenReady = () => {
        if (!wantsFriendsOpen) return;
        if (document.querySelector('.nitro-friends')) {
            wantsFriendsOpen = false;
            openingFriends = false;
            return;
        }
        if (openingFriends) return;
        if (!clickToolbarAction('.nitro-toolbar .navigation-item.icon-friendall')) return;
        openingFriends = true;
        window.setTimeout(() => {
            openingFriends = false;
            openFriendsWhenReady();
        }, 1200);
    };

    const makeControl = (label, symbol, onClick) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'hitty-friends-control';
        button.setAttribute('aria-label', label);
        button.title = label;
        button.textContent = symbol;
        button.addEventListener('click', event => {
            event.stopPropagation();
            onClick();
        });
        return button;
    };

    const enhanceFriendsWindow = () => {
        const card = document.querySelector('.nitro-friends');
        if (!card) {
            openFriendsWhenReady();
            return;
        }

        wantsFriendsOpen = false;
        openingFriends = false;
        card.classList.add('hitty-classic-friends');
        runNativeFriendAction(card);

        const title = card.querySelector('.nitro-card-title');
        if (title && title.textContent !== 'Amigos') title.textContent = 'Amigos';

        const header = card.querySelector('.nitro-card-header-shell, .nitro-card-header')
            || title?.closest('.drag-handler')
            || title?.parentElement?.parentElement;
        const app = document.documentElement.classList.contains('hitty-mobile-app');
        if (header && app) {
            header.style.setProperty('background', 'linear-gradient(#ffd900, #efb800)', 'important');
        }
        if (header && app && !header.querySelector('.hitty-friends-tabbar')) {
            const tabbar = document.createElement('div');
            tabbar.className = 'hitty-friends-tabbar';
            tabbar.innerHTML = '<span>Amigos</span><span aria-hidden="true">⌄</span>';
            header.append(tabbar);
        }

        card.querySelectorAll('.nitro-card-accordion-set').forEach(section => {
            const text = section.querySelector('.nitro-card-accordion-set-header')?.textContent
                ?.trim().toLocaleLowerCase() || '';
            section.classList.toggle('hitty-friends-search-section', /buscar|search|recherche/.test(text));
        });

        if (app && !card.querySelector('.hitty-friends-footer')) {
            const footer = document.createElement('div');
            footer.className = 'hitty-friends-footer';

            const controls = document.createElement('div');
            controls.className = 'hitty-friends-controls';
            controls.append(
                makeControl('Abrir chats', '✉', () => clickToolbarAction('.nitro-toolbar .navigation-item.icon-message')),
                makeControl('Invitar a una sala', '◆', () => {
                    const invite = Array.from(card.querySelectorAll('button')).find(button =>
                        /invitar|invite/.test(button.textContent.trim().toLocaleLowerCase())
                    );
                    invite?.click();
                }),
                makeControl('Abrir salas', '⌂', () => clickToolbarAction('.nitro-toolbar .navigation-item.icon-rooms')),
                makeControl('Cerrar', '×', () => card.querySelector('.nitro-card-close-button, .nitro-card-header-close')?.click())
            );

            const settings = document.createElement('button');
            settings.type = 'button';
            settings.className = 'hitty-friends-settings';
            settings.innerHTML = '<span aria-hidden="true">⚙</span><span>Ajustes</span>';
            settings.addEventListener('click', () => clickToolbarAction('.nitro-toolbar .navigation-item.icon-settings'));

            footer.append(controls, settings);
            card.append(footer);
        }
    };

    let standalonePanelAction = null;
    const openStandaloneClientPanel = action => {
        if (standalonePanelAction === action) return;
        standalonePanelAction = action;
        const selector = action === 'wardrobe' ? '.nitro-avatar-editor' : '.nitro-achievements';
        let wasVisible = false;
        let closed = false;

        document.documentElement.classList.add('hitty-standalone-client-panel');
        if (!document.getElementById('hitty-standalone-client-panel-style')) {
            const style = document.createElement('style');
            style.id = 'hitty-standalone-client-panel-style';
            style.textContent = `
                html.hitty-standalone-client-panel,
                html.hitty-standalone-client-panel body,
                html.hitty-standalone-client-panel .nitro-app { background: #d8d8d8 !important; }
                html.hitty-standalone-client-panel .nitro-app * { visibility: hidden !important; }
                html.hitty-standalone-client-panel .hitty-standalone-keep,
                html.hitty-standalone-client-panel .hitty-standalone-target,
                html.hitty-standalone-client-panel .hitty-standalone-target * { visibility: visible !important; }
                html.hitty-standalone-client-panel .hitty-hotel-profile-button,
                html.hitty-standalone-client-panel .hitty-avatar-dock,
                html.hitty-standalone-client-panel .hitty-purse-toggle,
                html.hitty-standalone-client-panel .nitro-purse-container,
                html.hitty-standalone-client-panel .nitro-toolbar,
                html.hitty-standalone-client-panel .nitro-chat-input-container { display: none !important; }
            `;
            (document.head || document.documentElement).appendChild(style);
        }

        const notifyHost = type => {
            window.ReactNativeWebView?.postMessage(JSON.stringify({ type }));
            if (window.parent !== window) window.parent.postMessage({ type }, '*');
        };
        const sync = () => {
            if (closed) return;
            const target = document.querySelector(selector);
            if (target) {
                target.classList.add('hitty-standalone-target');
                const app = target.closest('.nitro-app');
                let node = target;
                while (node && node !== app) {
                    node.classList?.add('hitty-standalone-keep');
                    node = node.parentElement;
                }
                if (!wasVisible) {
                    wasVisible = true;
                    notifyHost('hitty:client-panel-ready');
                }
            } else if (wasVisible) {
                closed = true;
                observer.disconnect();
                notifyHost('hitty:client-panel-closed');
            }
        };
        const observer = new MutationObserver(sync);
        observer.observe(document.documentElement, { childList: true, subtree: true });
        sync();
    };

    const requestStandaloneClientPanel = action => {
        openStandaloneClientPanel(action);
        if (typeof window.__hittyCreateLinkEvent === 'function') {
            window.__hittyCreateLinkEvent(action === 'wardrobe' ? 'avatar-editor/show' : 'achievements/show');
            return;
        }
        clickToolbarAction(action === 'wardrobe'
            ? '.navigation-item.icon-me-clothing, .navigation-item.icon-wardrobe, .navigation-item.icon-avatar-editor'
            : '.navigation-item.icon-me-achievements, .navigation-item.icon-achievements');
    };

    window.addEventListener('message', event => {
        if (event.data?.type !== 'hitty:native-client-action') return;
        if (event.data.action === 'friends') return requestFriendsOpen();
        if (event.data.action === 'wardrobe') {
            return requestStandaloneClientPanel('wardrobe');
        }
        if (event.data.action === 'achievements') {
            return requestStandaloneClientPanel('achievements');
        }
        if (event.data.action === 'rooms') {
            return clickToolbarAction('.nitro-toolbar .navigation-item.icon-navigator, .nitro-toolbar .navigation-item.icon-rooms');
        }
        if (!['chat-friend', 'follow-friend'].includes(event.data.action)) return;
        const signature = `${event.data.action}:${event.data.friendId || event.data.friendName || ''}:${event.data.actionId || ''}`;
        if (completedNativeFriendActions.has(signature)) return;
        pendingNativeFriendAction = {
            action: event.data.action,
            friendId: Number(event.data.friendId) || 0,
            friendName: String(event.data.friendName || ''),
            actionId: event.data.actionId,
        };
        requestFriendsOpen();
    });

    const enhanceClientWindows = () => {
        // Inventario
        const inventory = document.querySelector('.nitro-inventory');
        if (inventory) {
            const invTitle = inventory.querySelector('.nitro-card-title');
            if (invTitle && (!invTitle.textContent || /inventaire|inventory/i.test(invTitle.textContent))) {
                invTitle.textContent = 'Inventario';
            }
        }

        // Catálogo / Tienda
        const catalog = document.querySelector('.nitro-catalog');
        if (catalog) {
            const catTitle = catalog.querySelector('.nitro-card-title');
            if (catTitle && (!catTitle.textContent || /catalogue|catalog|shop/i.test(catTitle.textContent))) {
                catTitle.textContent = 'Catálogo';
            }
        }

        // Navegador / Salas
        const navigatorCard = document.querySelector('.nitro-navigator');
        if (navigatorCard) {
            const navTitle = navigatorCard.querySelector('.nitro-card-title');
            if (navTitle && (!navTitle.textContent || /navigateur|navigator/i.test(navTitle.textContent))) {
                navTitle.textContent = 'Salas';
            }
        }
    };

    new MutationObserver(() => {
        enhanceFriendsWindow();
        enhanceClientWindows();
    }).observe(document.documentElement, {
        childList: true,
        subtree: true,
    });

    const initialStandaloneAction = new URLSearchParams(window.location.search).get('clientAction');
    if (['wardrobe', 'achievements'].includes(initialStandaloneAction)) {
        const targetSelector = initialStandaloneAction === 'wardrobe' ? '.nitro-avatar-editor' : '.nitro-achievements';
        requestStandaloneClientPanel(initialStandaloneAction);
        let attempts = 0;
        const retry = window.setInterval(() => {
            attempts += 1;
            if (document.querySelector(targetSelector) || attempts >= 80) return window.clearInterval(retry);
            requestStandaloneClientPanel(initialStandaloneAction);
        }, 500);
    }

    enhanceFriendsWindow();
    enhanceClientWindows();
})();
