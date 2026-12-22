import {windowFromModel} from './world-terrain-window.js?v=8';
// The native parser still owns floor planes, hit testing and global coordinates.
// Only outdoor rectangles use this compact wire representation; ordinary rooms
// continue through the original parser. No changes to the bundled renderer.
export function installStreamHeightmapParser(Parser) {
    if(Parser.prototype.__hittyWindow)return;
    const parse=Parser.prototype.parseExplicitly;
    Parser.prototype.parseExplicitly=function(model,wallHeight,smallScale=true){
        if(typeof model!=='string'||!model.startsWith('hitty-window-v1:'))
            return parse.call(this,model,wallHeight,smallScale);
        const window=windowFromModel(model);
        if(!window)return false;
        const {x:bx,y:by,width,height}=window;
        this._scale=smallScale?32:64;
        this._wallHeight=wallHeight;
        this._model=model;
        this._width=bx+width;
        this._height=by+height+1; // Native heightmaps include a blocked final row.
        this._heightMap=new Array(this._height);
        // Sparse blocked rows avoid allocating the entire continent in this
        // parser. Nitro's getHeight() already treats missing rows as blocked.
        for(let y=by;y<by+height;y++){
            const row=new Array(bx+width).fill(-110);
            row.fill(0,bx);
            this._heightMap[y]=row;
        }
        return true;
    };
    Parser.prototype.__hittyWindow=true;
}

export const WORLD_CAMERA_SCALE=0.85;

export function installWorldMinification(canvas,modes) {
    if(canvas.__hittyMinification)return;
    const render=canvas.render;
    canvas.render=function(...args){
        const result=render.apply(this,args);
        // Nearest sampling at 0.85 discards irregular rows/columns of pixels:
        // detailed grass shimmers and produces grain/moire. Filter only image
        // textures actually used by the outdoor canvas, after new sprites load.
        // Shader palette/data textures must keep their original sampling.
        const mode=this.scale>0&&this.scale<1?modes.LINEAR:modes.NEAREST;
        for(const sprite of this.display?.children||[]){
            const texture=sprite.texture?.baseTexture;
            if(texture&&!texture.destroyed&&texture.scaleMode!==mode)texture.setStyle(mode);
        }
        return result;
    };
    canvas.__hittyMinification=true;
}
