export default class PixelRenderQueue {
    constructor(compare = (a, b) => a.y - b.y) {
        this.items = [];
        this.serial = 0;
        this.compare = (a, b) => (a.layer - b.layer) || compare(a, b) || (a.serial - b.serial);
    }

    add(item) {
        const { layer = 0, y = 0, draw } = item;
        if (typeof draw !== 'function') return false;
        // Invalid body positions must not corrupt stable painter ordering.
        this.items.push({ ...item, layer: Number.isFinite(layer) ? layer : 0,
            y: Number.isFinite(y) ? y : 0, draw, serial: this.serial++ });
        return true;
    }

    flush(context) {
        try {
            this.items.sort(this.compare);
            for (let i = 0; i < this.items.length; i++) {
                const item = this.items[i];
                if (!item.paintSpan || item.draw !== item.drawSection) {
                    item.draw(context);
                    continue;
                }
                let bottom = item.bounds.bottom;
                while (i + 1 < this.items.length) {
                    const next = this.items[i + 1];
                    if (next.paintSpan !== item.paintSpan || next.draw !== next.drawSection || next.bounds.top !== bottom) break;
                    bottom = next.bounds.bottom;
                    i++;
                }
                item.paintSpan(context, item.bounds.top, bottom);
            }
        } finally {
            this.items.length = 0;
            this.serial = 0;
        }
    }
}
