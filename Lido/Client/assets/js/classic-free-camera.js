// Patch the existing classic renderer; do not load a second client instance.
import { N as Nitro } from '../nitro-renderer.edf40803.js';

export function installFreeCamera(engine) {
    if (!engine || engine.__hittyFreeCameraInstalled) return false;
    const update = engine.updateRoomCamera;
    if (typeof update !== 'function') return false;
    engine.__hittyFreeCameraInstalled = true;
    engine.updateRoomCamera = function(roomId, canvasId, position, time) {
        const camera = this.getRoomCamera(roomId);
        // Allow initial room positioning, then leave manual offsets untouched.
        // updateRoomCameras still processes drag deltas outside this method.
        const outdoor=this.getRoomInstanceModelName(roomId)?.startsWith('hitty_stream_');
        if (!outdoor && this._sessionDataManager?.isCameraFollowDisabled && camera?.location) return;
        return update.call(this, roomId, canvasId, position, time);
    };
    return true;
}

const installTimer = setInterval(() => {
    if (installFreeCamera(Nitro.instance?.roomEngine)) clearInterval(installTimer);
}, 100);
