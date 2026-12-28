import MiniMap from './MiniMap.js';
import WorldMap from './WorldMap.js';
import { UI_LAYER, assignUiLayer } from '../../../ui/UiLayer.js';

const countFormat = new Intl.NumberFormat('fa-IR');

function updateText(node, value) {
    if (node && node.textContent !== value) node.textContent = value;
}

export default class OpenWorldHud {
    constructor({ host, overlayHost = host, manifest, discovery, onFastTravel, onMapClosed } = {}) {
        this.host = host;
        this.overlayHost = overlayHost;
        this.manifest = manifest;
        this.discovery = discovery;
        this.root = null;
        this.stats = null;
        this.miniMap = new MiniMap({ host, manifest, discovery, onOpenMap: () => this.openMap() });
        this.worldMap = new WorldMap({ host: overlayHost, manifest, discovery, onFastTravel, onClose: onMapClosed });
        this.lastPosition = { x: 0, z: 0 };
    }

    mount() {
        if (!this.host || this.root) return;
        this.root = document.createElement('aside');
        this.root.className = 'open-world-streaming-hud';
        assignUiLayer(this.root, UI_LAYER.LOCAL_BASE);
        this.root.innerHTML = '<span><small>CHUNKS</small><b data-world-chunks>0</b></span><span><small>AI</small><b data-world-ai>0</b></span><span><small>DISTRICT</small><b data-world-district>—</b></span><span><small>یافته‌ها</small><b data-world-finds>۰</b></span>';
        this.objective = assignUiLayer(document.createElement('aside'), UI_LAYER.LOCAL_BASE);
        this.objective.className = 'world-objective';
        this.objective.innerHTML = '<span aria-hidden="true">◆</span><strong></strong>';
        this.objectiveText = this.objective.querySelector('strong');
        this.host.append(this.root, this.objective);
        this.miniMap.mount();
        this.worldMap.mount();
    }

    update({ position, forward, chunkStats, aiStats, district, activeChunkIds = [], findsCount = 0 } = {}) {
        if (position) this.lastPosition = { x: position.x, z: position.z };
        const chunks = this.root?.querySelector('[data-world-chunks]');
        const ai = this.root?.querySelector('[data-world-ai]');
        const districtLabel = this.root?.querySelector('[data-world-district]');
        updateText(chunks, `${chunkStats?.active ?? 0}/${chunkStats?.loaded ?? 0}`);
        updateText(ai, String(aiStats?.frameUpdates ?? 0));
        updateText(districtLabel, district?.label ?? 'حاشیه کافه');
        const found = this.root?.querySelector('[data-world-finds]');
        const count = countFormat.format(findsCount);
        if (found && found.textContent !== count) found.textContent = count;
        const objective = (district?.label || 'کافه دمیان') + '  ·  ' + count + ' یافته';
        if (this.objectiveText && this.objectiveText.textContent !== objective) this.objectiveText.textContent = objective;
        this.miniMap.update({ position, forward, activeChunkIds });

    }

    openMap() { this.worldMap.open(this.lastPosition); }
    closeMap() { this.worldMap.close(); }
    toggleMap() { this.worldMap.isOpen() ? this.closeMap() : this.openMap(); }
    isMapOpen() { return this.worldMap.isOpen(); }

    dispose() {
        this.miniMap.dispose();
        this.worldMap.dispose();
        this.root?.remove();
        this.objective?.remove();
        this.root = null;
        this.host = null;
        this.overlayHost = null;
    }
}
