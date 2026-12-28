import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export default class PostProcessingPipeline {
    constructor(renderer, scene, camera, width, height, performanceProfile = null) {
        this.renderer = renderer;
        this.scene = scene;
        this.camera = camera;
        this.performanceProfile = performanceProfile;
        this.enabled =
            performanceProfile?.tier !== 'performance' &&
            !performanceProfile?.reducedMotion;
        this.composer = null;
        this.bloom = null;

        if (!this.enabled) {
            return;
        }

        this.composer = new EffectComposer(renderer);
        this.composer.addPass(new RenderPass(scene, camera));

        const balanced = performanceProfile?.tier === 'balanced';
        this.bloom = new UnrealBloomPass(
            new THREE.Vector2(width, height),
            balanced ? 0.3 : 0.46,
            balanced ? 0.2 : 0.28,
            balanced ? 0.88 : 0.82
        );
        this.composer.addPass(this.bloom);
        this.composer.addPass(new OutputPass());
    }

    render(deltaTime) {
        if (this.composer) {
            this.composer.render(deltaTime);
            return;
        }

        this.renderer.render(this.scene, this.camera);
    }

    resize(width, height, pixelRatio = 1) {
        if (!this.composer) {
            return;
        }

        this.composer.setPixelRatio(pixelRatio);
        this.composer.setSize(width, height);
    }

    dispose() {
        this.composer?.dispose();
    }
}

export function createStage(context, source, palette) {
    const renderer = new THREE.WebGLRenderer({ canvas: context.canvas, context, alpha:false, antialias:false, depth:false });
    renderer.autoClear = false;
    let failed = false;
    renderer.debug.onShaderError = () => { failed = true; };
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    camera.position.z = 1;
    const texture = new THREE.CanvasTexture(source);
    texture.generateMipmaps = false;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    const pitch = new THREE.Vector2();
    const material = new THREE.ShaderMaterial({
        depthTest:false, depthWrite:false, toneMapped:false,
        uniforms: {
            frame: { value:texture }, pitch: { value:pitch },
            light: { value:new THREE.Vector3().fromArray(palette) },
            shade: { value:new THREE.Vector3().fromArray(palette, 3) },
            lamp: { value:new THREE.Vector2().fromArray(palette, 6) },
        },
        vertexShader:`
            varying vec2 coord;
            void main() {
                coord = uv;
                gl_Position = vec4(position.xy, 0., 1.);
            }`,
        fragmentShader:`
            varying vec2 coord;
            uniform sampler2D frame;
            uniform vec2 pitch, lamp;
            uniform vec3 light, shade;
            float inkLuma(vec3 c) { return dot(c, vec3(.213,.715,.072)); }
            vec3 highlight(vec2 d) {
                vec3 rgb = texture2D(frame, coord + d * pitch).rgb;
                return rgb * smoothstep(.56, .96, inkLuma(rgb));
            }
            void main() {
                vec3 center = texture2D(frame, coord).rgb;
                vec3 n = texture2D(frame, coord + vec2(0.,pitch.y)).rgb;
                vec3 s = texture2D(frame, coord - vec2(0.,pitch.y)).rgb;
                vec3 e = texture2D(frame, coord + vec2(pitch.x,0.)).rgb;
                vec3 w = texture2D(frame, coord - vec2(pitch.x,0.)).rgb;
                vec3 lo = min(center, min(min(n,s),min(e,w)));
                vec3 hi = max(center, max(max(n,s),max(e,w)));
                float edge = smoothstep(.08,.58,inkLuma(hi-lo));
                vec3 detail = center - (n+s+e+w)*.25;
                vec3 ink = clamp(center + detail * mix(.46,.13,edge), lo-.014, hi+.014);
                float y = inkLuma(center);
                vec3 color = mix(vec3(y), ink, 1.045);
                color += (y-.5) * y * (1.-y) * .25;
                float field = 1.-smoothstep(.0,.85,length((coord-vec2(lamp.x,1.-lamp.y))*vec2(.91,1.)));
                vec3 glow = (highlight(vec2(-3.5,-1.5))+highlight(vec2(1.5,-3.5))+
                    highlight(vec2(3.5,1.5))+highlight(vec2(-1.5,3.5)))*.25;
                vec3 split = mix(shade, light, smoothstep(.04,.82,y));
                color += (split-vec3(.71)) * .135 * (1.-abs(2.*y-1.));
                color += (1.-color)*light*(glow*.19 + field*y*.078);
                float bounce = (1.-smoothstep(.0,.48,coord.y)) * (1.-field);
                color += (1.-color) * shade * bounce * .056 * smoothstep(.015,.19,y);
                color += (1.-color) * light * field * .043 * (1.-edge);
                vec2 corner = coord - vec2(.5,.56);
                color *= 1. - .105 * smoothstep(.14,.51,dot(corner,corner));
                gl_FragColor = vec4(clamp(color,0.,1.),1.);
            }`,
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    plate.frustumCulled = false;
    scene.add(plate);
    let width, height;
    return {
        render() {
            if (context.isContextLost()) return false;
            if (width !== source.width || height !== source.height) {
                if (width) texture.dispose();
                width = source.width;
                height = source.height;
                if (!width || !height || Math.max(width,height) > renderer.capabilities.maxTextureSize) return false;
                renderer.setSize(width, height, false);
                pitch.set(1 / width, 1 / height);
            }
            texture.needsUpdate = true;
            renderer.render(scene, camera);
            return !failed && !context.isContextLost();
        },
        dispose() {
            scene.remove(plate);
            plate.geometry.dispose();
            material.dispose();
            texture.dispose();
            renderer.dispose();
        },
    };
}
