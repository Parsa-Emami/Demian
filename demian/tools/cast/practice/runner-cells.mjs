export class RunnerCells {
    constructor() {
        this.stride=new Map();
        this.actions=new Map();
    }

    get(name,state,still,draw) {
        const stride=/^side_(run|sprint)_/.test(name);
        const pool=stride?this.stride:this.actions;
        const key=name+'/'+state+'/'+Number(still);
        let cell=pool.get(key);
        if (cell) pool.delete(key);
        else {
            let canvas;
            if (pool.size>=(stride?32:56)) {
                const oldest=pool.keys().next().value;
                canvas=pool.get(oldest).canvas;
                pool.delete(oldest);
            }
            cell=draw(canvas);
        }
        pool.set(key,cell);
        return cell;
    }

    clear() {
        for (const pool of [this.stride,this.actions]) {
            for (const {canvas} of pool.values()) canvas.width=canvas.height=0;
            pool.clear();
        }
    }
}
