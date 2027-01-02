// Game page: the hotel radio over the client (Game.svelte), ported from the Octane client's own radio (useRadio.ts,
// RadioView.tsx). The stations come from Housekeeping > Community > Radio stations. The browser plays the stream itself.
(() => {
    const root = document.querySelector("[data-client-radio]");

    if (!root || root.dataset.ready) {
        return;
    }

    root.dataset.ready = "1";

    const find = (name) => root.querySelector(`[data-radio-${name}]`);
    const toggle = document.querySelector("[data-radio-toggle]");
    const body = find("body");
    const fold = find("fold");
    const pick = find("pick");
    const list = find("stations");
    const slider = find("volume");
    const playButton = find("play");
    const stations = [...root.querySelectorAll("[data-radio-station]")];
    const touch = window.matchMedia("(pointer: coarse)").matches;

    /* ------------------------------------------------------------ what this browser remembers */
    const KEY = "octane.radio";
    const read = () => {
        try {
            return JSON.parse(localStorage.getItem(KEY)) ?? {};
        } catch {
            return {};
        }
    };
    let saved = read();
    const remember = (values) => {
        // Read again: the website's radio writes here too (its volume, and "off" forgotten at a logout).
        saved = { ...read(), ...values };
        try {
            localStorage.setItem(KEY, JSON.stringify(saved));
        } catch {
            // A browser that keeps nothing: the radio starts as new the next time.
        }
    };

    /* ------------------------------------------------------------ playing */
    // A stream that breaks is started again after these waits; one that played this long starts counting afresh.
    const RETRY_MS = [250, 1000, 3000, 8000];
    const STABLE_MS = 10_000;
    // A live MP3 can need long before the browser has enough to start (a minute in some Edges), and starting over would
    // throw away what it has; one that played may pause a while.
    const START_MS = 90_000;
    const STALL_MS = 15_000;
    // After this the player tells that it still loads, or that the sound comes in and this device does not play it.
    const SLOW_MS = 4000;
    const audio = new Audio();
    audio.preload = "none";

    /** In the list now: a DJ's live stream is only there while a show on it runs (askLive below). */
    const listed = () => stations.filter((each) => !each.parentElement.hidden);
    /** The 24/7 station chosen last, else the first. */
    const usual = () => {
        const always = listed().filter((each) => each.dataset.kind !== "live");
        return always.find((each) => each.dataset.radioStation === saved.station) ?? always[0] ?? listed()[0] ?? stations[0];
    };
    /** A live stream is for now; the player's own station stays the 24/7 one. */
    const chosen = (each) => (each.dataset.kind === "live" ? { off: false } : { station: each.dataset.radioStation, off: false });

    let station = usual();
    /** The player wants to hear the radio (it may still be loading, waiting for a click or starting again). */
    let on = false;
    let playing = false;
    let failed = false;
    let tries = 0;
    let retry = null;
    let waiting = null;
    let playingSince = 0;
    let lastTime = 0;
    let moved = 0;
    let trouble = "";

    const draw = () => {
        root.classList.toggle("is-on", on);
        root.classList.toggle("is-playing", playing);
        toggle?.classList.toggle("is-playing", playing);
        playButton.setAttribute("aria-label", on ? root.dataset.textStop : root.dataset.textPlay);
        playButton.title = on ? root.dataset.textStop : root.dataset.textPlay;
        find("name").textContent = station.dataset.name;
        find("genre").textContent = station.dataset.genre;
        find("live").hidden = !playing;
        // Why it is quiet, as the website's booth tells it (RadioBooth.svelte).
        const why = failed ? "failed" : !on ? "" : waiting !== null ? "click" : trouble;
        const problem = find("problem");
        problem.textContent = why ? problem.dataset[`text${why[0].toUpperCase()}${why.slice(1)}`] : "";
        problem.hidden = !why;
        stations.forEach((each) => each.setAttribute("aria-current", each === station ? "true" : "false"));
    };

    const stopWaiting = () => {
        clearInterval(waiting);
        waiting = null;
        window.removeEventListener("pointerdown", clicked, true);
        window.removeEventListener("keydown", clicked, true);
    };

    const silence = () => {
        clearTimeout(retry);
        retry = null;
        stopWaiting();
        playing = false;
        audio.pause();
        // Without an address the browser really stops downloading the stream.
        audio.removeAttribute("src");
        audio.load();
    };

    function clicked(event) {
        // The play button decides itself: started here, its click would stop the radio again.
        if (event && playButton.contains(event.target)) {
            clearInterval(waiting);
            return;
        }

        stopWaiting();
        if (on) {
            start();
        }
    }

    /**
     * The browser allows no sound before the player clicked something. A click in the hotel itself is in the client's
     * frame, where this page does not hear it, but the browser does count it: asked twice a second.
     */
    const waitForClick = () => {
        silence();
        window.addEventListener("pointerdown", clicked, true);
        window.addEventListener("keydown", clicked, true);
        waiting = setInterval(() => navigator.userActivation?.hasBeenActive && clicked(), 500);
        draw();
    };

    /* The website's radio (src/lib/radio.svelte.ts) and this one hand the sound over with a browser lock, so only one
       window plays; the website goes on when this window closes, unless the player stopped the radio here.
       Browsers have locks on https only: without them the windows tell each other who plays, and the last one does. */
    let release = null;
    let claimed = 0;
    const channel = !navigator.locks && window.BroadcastChannel ? new BroadcastChannel("octane.radio") : null;
    const letGo = () => {
        release?.();
        release = null;
    };
    const claim = () => {
        if (release || (!navigator.locks && !channel)) {
            return;
        }

        if (channel) {
            claimed = Date.now() + Math.random();
            release = () => channel.postMessage({ free: true });
            channel.postMessage({ claimed });
            return;
        }

        let mine;
        const held = new Promise((resolve) => (mine = resolve));
        release = mine;
        navigator.locks.request("octane.radio", { steal: true }, () => held).catch(() => {
            if (release === mine) {
                release = null;
                stop();
            }
        });
    };

    if (channel) {
        channel.onmessage = ({ data }) => {
            // Two that start at the same moment: only the earlier one gives way.
            if (data.claimed && release && data.claimed > claimed) {
                release = null;
                stop();
            }
        };
        window.addEventListener("pagehide", letGo);
    }

    const again = () => {
        if (!on || retry !== null || waiting !== null) {
            return;
        }

        if (playingSince && Date.now() - playingSince >= STABLE_MS) {
            tries = 0;
        }

        playingSince = 0;
        playing = false;

        if (tries >= RETRY_MS.length) {
            silence();
            letGo();
            on = false;
            failed = true;
            draw();
            return;
        }

        retry = setTimeout(() => {
            retry = null;
            start();
        }, RETRY_MS[tries++]);
        draw();
    };

    function start() {
        const wanted = station;
        lastTime = 0;
        moved = Date.now();
        audio.src = station.dataset.url;
        audio.play().catch((problem) => {
            // Another station or a stop came in between: that one decides.
            if (!on || station !== wanted || problem.name === "AbortError") {
                return;
            }

            // Already clicked somewhere, and still not allowed: a click on the play button itself is needed.
            if (problem.name === "NotAllowedError" && navigator.userActivation?.hasBeenActive) {
                silence();
                // Not holding the sound: the website's radio would wait for it until this window closes.
                letGo();
                on = false;
                draw();
            } else if (problem.name === "NotAllowedError") {
                waitForClick();
            } else {
                again();
            }
        });
        draw();
    }

    const play = (next) => {
        silence();
        station = next;
        on = true;
        failed = false;
        tries = 0;
        start();
    };

    const stop = () => {
        on = false;
        failed = false;
        silence();
        letGo();
        draw();
    };

    audio.addEventListener("playing", () => {
        if (on) {
            playing = true;
            playingSince = Date.now();
            claim();
            draw();
        }
    });
    audio.addEventListener("ended", again);
    audio.addEventListener("error", again);
    // Paused from outside (headphones out, the media keys): the radio is off.
    audio.addEventListener("pause", () => {
        if (on && playing && retry === null && !audio.ended && !audio.error) {
            stop();
        }
    });

    // The internet was gone for longer than the tries took: on again when it is back.
    window.addEventListener("online", () => failed && !on && listed().length > 0 && play(station));

    // A stream can hang without an error, or never send any sound: the time that stands still for some seconds starts
    // it again. Not when enough of the stream is here: then the device plays no sound, and loading again does not help.
    setInterval(() => {
        const before = trouble;

        if (!on || audio.paused || retry !== null || audio.currentTime !== lastTime) {
            lastTime = audio.currentTime;
            moved = Date.now();
            trouble = on && retry !== null ? "loading" : "";
        } else {
            const still = Date.now() - moved;
            const mute = audio.readyState >= 3;

            if (still >= SLOW_MS) {
                trouble = mute ? "mute" : "loading";
            }

            if (!mute && still >= (lastTime > 0 ? STALL_MS : START_MS)) {
                again();
            }
        }

        if (trouble !== before) {
            draw();
            keepInside();
        }
    }, 1000);

    /* ------------------------------------------------------------ the player */
    const place = (x, y) => {
        const width = root.offsetWidth;
        const height = root.offsetHeight;
        root.style.left = `${Math.max(0, Math.min(x, window.innerWidth - width))}px`;
        root.style.top = `${Math.max(0, Math.min(y, window.innerHeight - height))}px`;
    };
    const keepInside = () => !root.hidden && place(root.offsetLeft, root.offsetTop);

    const show = (visible) => {
        root.hidden = !visible;
        toggle?.setAttribute("aria-expanded", visible ? "true" : "false");
        keepInside();
    };

    const setFolded = (folded) => {
        body.hidden = folded;
        fold.setAttribute("aria-expanded", folded ? "false" : "true");
        keepInside();
    };

    const setListOpen = (open) => {
        list.hidden = !open;
        pick?.setAttribute("aria-expanded", open ? "true" : "false");
        keepInside();
    };

    const setVolume = (percent) => {
        const value = Math.max(0, Math.min(100, Math.round(Number(percent))));
        slider.value = String(value);
        audio.volume = value / 100;
        return value;
    };

    playButton.addEventListener("click", () => {
        if (on && waiting === null) {
            // Remembered first: the website's radio looks at it once this one lets go.
            remember({ off: true });
            stop();
        } else {
            play(station);
            remember({ off: false });
        }
    });

    stations.forEach((each) =>
        each.addEventListener("click", () => {
            play(each);
            setListOpen(false);
            remember(chosen(each));
        })
    );

    pick?.addEventListener("click", () => setListOpen(list.hidden));
    fold.addEventListener("click", () => {
        setFolded(!body.hidden);
        remember({ folded: body.hidden });
    });
    slider.addEventListener("input", () => remember({ volume: setVolume(slider.value) }));

    find("close").addEventListener("click", () => {
        remember({ off: true, hidden: true });
        stop();
        show(false);
        toggle?.focus();
    });

    toggle?.addEventListener("click", () => {
        window.atomClientOverlay?.closeAll?.();
        show(root.hidden);
        remember({ hidden: root.hidden });
    });

    // Moved by its title bar; the pointer is captured, so it goes on over the client's frame.
    const head = find("drag");
    let grip = null;
    head.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || event.target.closest("button")) {
            return;
        }

        grip = { x: event.clientX - root.offsetLeft, y: event.clientY - root.offsetTop };
        head.setPointerCapture(event.pointerId);
    });
    head.addEventListener("pointermove", (event) => grip && place(event.clientX - grip.x, event.clientY - grip.y));
    const drop = () => {
        if (grip) {
            grip = null;
            remember({ x: root.offsetLeft, y: root.offsetTop });
        }
    };
    head.addEventListener("pointerup", drop);
    head.addEventListener("pointercancel", drop);
    window.addEventListener("resize", keepInside);

    /* ------------------------------------------------------------ who is live */
    // A DJ on the air and the streams of this moment (radio.ts): asked twice a minute.
    const liveNow = find("live-now");
    let live = null;
    const drawLive = () => {
        const host = live && stations.find((each) => each.dataset.radioStation === String(live.stationId));
        liveNow.hidden = !host;

        if (host) {
            liveNow.querySelector("strong").textContent = live.title;
            liveNow.querySelector("strong + span").textContent = live.dj ? `DJ ${live.dj}` : host.dataset.name;
            liveNow.querySelector("em").hidden = on && station === host;
            keepInside();
        }
    };
    /** Nothing to play (only live streams, and none on): no radio and no button. */
    const drawList = () => {
        const count = listed().length;

        if (toggle) {
            toggle.hidden = count === 0;
        }

        if (count === 0) {
            root.hidden = true;
        } else if (root.dataset.empty === "1" && !touch && saved.hidden !== true) {
            show(true);
        }

        root.dataset.empty = count === 0 ? "1" : "0";

        if (pick) {
            pick.hidden = count < 2;
        }
    };
    const askLive = async () => {
        try {
            const response = await fetch("/api/radio");
            if (!response.ok) {
                return;
            }

            const now = await response.json();
            live = now.live;
            stations.forEach((each) => {
                const open = now.stations.find((one) => String(one.id) === each.dataset.radioStation);
                each.parentElement.hidden = !open;
                each.dataset.url = open?.url ?? "";
            });
            drawList();

            // A live stream that is over: back to the normal radio.
            if (station.parentElement.hidden) {
                const goOn = on && listed().length > 0;

                if (on && !goOn) {
                    stop();
                }

                station = usual();

                if (goOn) {
                    play(station);
                } else {
                    draw();
                }
            }

            drawLive();
        } catch {
            // Offline for a moment: asked again later.
        }
    };
    liveNow.addEventListener("click", () => {
        const host = live && stations.find((each) => each.dataset.radioStation === String(live.stationId));

        if (host && !(on && station === host && waiting === null)) {
            play(host);
            remember(chosen(host));
        }

        drawLive();
    });
    root.addEventListener("click", () => live && drawLive());
    setInterval(() => (!root.hidden || on || root.dataset.empty === "1") && void askLive(), 30_000);
    toggle?.addEventListener("click", () => !root.hidden && void askLive());
    void askLive();

    /* ------------------------------------------------------------ the start */
    // Quiet (5%), as the client did, until the player chose a volume.
    setVolume(Number.isFinite(saved.volume) ? saved.volume : 5);

    // An iPhone leaves the volume to its own buttons: no slider that does nothing.
    const wantedVolume = audio.volume;
    audio.volume = 0.5;
    find("volume-row").hidden = audio.volume !== 0.5;
    audio.volume = wantedVolume;

    // On a phone the player would lie over the game: there it opens with its button, and starts when asked.
    if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
        root.style.left = `${saved.x}px`;
        root.style.top = `${saved.y}px`;
    }

    setFolded(saved.folded === true);
    show(touch ? false : saved.hidden !== true);
    drawList();

    if (root.dataset.autostart === "1" && !touch && saved.off !== true && listed().length > 0) {
        play(station);
    } else {
        draw();
    }
})();
