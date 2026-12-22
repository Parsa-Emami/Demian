import { Matrix4 } from 'three/src/math/Matrix4.js';
import { sculptHelia } from './HeliaSculpt.js';
import { HeliaRig, joints } from './HeliaRig.js';

const vertex = `#version 300 es
precision highp float;
in vec3 position;
in vec3 normal;
in vec4 shade;
in vec2 uv;
in vec3 influence;
uniform mat4 bones[${joints.length}];
uniform mat4 view;
uniform vec2 scale;
uniform float edge;
out vec3 N;
out vec4 color;
out vec2 coords;
out float head;
void main(){
    mat4 skin = bones[int(influence.x)] * (1.0-influence.z) + bones[int(influence.y)] * influence.z;
    vec3 local = (skin * vec4(position,1.)).xyz - vec3(0.,198.,0.);
    vec3 p = mat3(view) * local;
    N = normalize(mat3(view * skin) * normal);
    color = shade;
    coords = uv;
    head = float(influence.x==2.);
    gl_Position = vec4((p.xy+N.xy*edge)*scale,-p.z/500.,1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 N;
in vec4 color;
in vec2 coords;
in float head;
uniform sampler2D sheet;
uniform vec3 lamp;
uniform float edge;
out vec4 pixel;
void main(){
    if(edge>0.){pixel=vec4(.072,.046,.069,1.);return;}
    vec3 normal = normalize(N);
    vec3 base = color.rgb;
    if(color.a>.001){
        vec4 tex = texture(sheet,coords,-.36);
        if (head>.5 && color.a>.45) {
            vec2 d = vec2(1.2)/vec2(textureSize(sheet,0));
            vec3 blur = texture(sheet,coords+vec2(d.x,0.)).rgb + texture(sheet,coords-vec2(d.x,0.)).rgb
                + texture(sheet,coords+vec2(0.,d.y)).rgb + texture(sheet,coords-vec2(0.,d.y)).rgb;
            tex.rgb=clamp(tex.rgb+.38*(tex.rgb-blur*.25),0.,1.);
        }
        base=mix(base,tex.rgb,color.a*tex.a);
    }
    vec3 key=normalize(vec3(-.5,.76,.58));
    float warm=max(0.,dot(normal,key));
    float cool=max(0.,dot(normal,vec3(.87,.14,-.38)));
    float shine=pow(max(0.,dot(normal,normalize(key+vec3(0.,0.,1.)))),27.);
    float rim=pow(1.-clamp(normal.z,0.,1.),3.);
    vec3 light=vec3(.73,.71,.77)+vec3(.50,.45,.39)*warm+vec3(.13,.21,.34)*cool;
    float face = head*color.a;
    light=mix(light,vec3(1.025,1.,.998),face*.48);
    vec3 lit=base*light + (.035*cool*vec3(.51,.68,1.)+.052*shine);
    vec3 edgeLight=mix(vec3(1.,.61,.32),vec3(.56,.68,1.),smoothstep(-.4,.85,normal.x));
    lit+=rim*edgeLight*(.08+.31*max(0.,normal.y));
    float gloss=smoothstep(.04,.31,base.r-base.b);
    vec3 fill=vec3(.11,.062,.032)*gloss;
    lit+=fill*(1.-warm)*max(0.,normal.z);
    lit+=vec3(.044,.036,.03)*pow(shine,3.)*gloss;
    lit*=.94+.08*smoothstep(-.8,.3,normal.y);
    lit+=head*vec3(.11,.052,.025)*shine;
    lit+=smoothstep(.59,.82,base.r)*vec3(.12,.06,.02)*max(0.,base.g-base.b);
    float amber = max(0.,dot(normal,normalize(vec3(lamp.x,.63,lamp.y))));
    lit+=lamp.z*vec3(1.,.51,.19)*(.064*amber+.19*amber*rim+.04*shine);
    pixel=vec4(lit,1.);
}`;

function compile(gl, program, type, src) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
}

export class HeliaSurface {
    constructor(canvas, sheet, { detail = true, auto = false, profile = null } = {}) {
        const gl = canvas.getContext('webgl2', { alpha: true, antialias: detail, depth: true,
            stencil: false, preserveDrawingBuffer: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: auto });
        if (!gl) throw Error('WebGL 2 unavailable');
        if (auto) {
            const info = gl.getExtension('WEBGL_debug_renderer_info');
            if (info && /swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) {
                gl.getExtension('WEBGL_lose_context')?.loseContext();
                throw Error('Software renderer');
            }
        }
        this.canvas = canvas;
        this.gl = gl;
        this.models = new Set();
        this.rotation = new Matrix4();
        this.tilt = new Matrix4();
        this.textures = new Map();
        this.detail = detail;
        this.frames = 0;
        try {
            this.upload();
            if (sheet) this.select(this.createModel(sheet, profile, detail));
        } catch (error) {
            this.dispose();
            throw error;
        }
    }

    upload() {
        const gl = this.gl;
        const program = this.program = gl.createProgram();
        compile(gl, program, gl.VERTEX_SHADER, vertex);
        compile(gl, program, gl.FRAGMENT_SHADER, fragment);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        this.uniform = Object.fromEntries(['bones[0]','view','scale','edge','lamp'].map(key => [key, gl.getUniformLocation(program, key)]));
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.CULL_FACE);
    }

    createModel(sheet, profile = null, detail = this.detail) {
        const { gl, program } = this;
        const mesh = sculptHelia(detail, profile);
        const model = { vao: gl.createVertexArray(), buffers: [], rig: new HeliaRig(profile?.skeleton), detail, sheet };
        this.models.add(model);
        gl.bindVertexArray(model.vao);
        const bind = (type, array) => {
            const buffer = gl.createBuffer();
            model.buffers.push(buffer);
            gl.bindBuffer(type, buffer);
            gl.bufferData(type, array, gl.STATIC_DRAW);
        };
        for (const [key, attribute] of Object.entries(mesh.attributes)) {
            const index = gl.getAttribLocation(program, key);
            bind(gl.ARRAY_BUFFER, attribute.array);
            gl.enableVertexAttribArray(index);
            gl.vertexAttribPointer(index, attribute.itemSize, gl.FLOAT, false, 0, 0);
        }
        bind(gl.ELEMENT_ARRAY_BUFFER, mesh.index.array);
        model.count = mesh.index.count;
        model.type = mesh.index.array instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
        mesh.dispose();
        if (!this.textures.has(sheet)) {
            const tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.generateMipmap(gl.TEXTURE_2D);
            this.textures.set(sheet,tex);
        }
        model.texture = this.textures.get(sheet);
        return model;
    }

    select(model) {
        this.model = model;
        this.gl.bindVertexArray(model.vao);
        this.gl.bindTexture(this.gl.TEXTURE_2D,model.texture);
    }

    get count() {
        return this.model?.count ?? 0;
    }

    release(model) {
        if (!this.models.delete(model)) return;
        const gl = this.gl;
        if (model === this.model) this.model = null;
        gl.deleteVertexArray(model.vao);
        for (const buffer of model.buffers) gl.deleteBuffer(buffer);
        for (const other of this.models) if (other.sheet === model.sheet) return;
        this.textures.delete(model.sheet);
        gl.deleteTexture(model.texture);
    }

    render(yaw, pitch, phase, speed, bank, lift = 1, motion = 1, action = null, scale = 1, light = null) {
        const { gl, canvas, rotation, tilt, uniform } = this;
        if (!this.model) return false;
        const { rig, count, type, detail } = this.model;
        if (!gl || gl.isContextLost()) return false;
        this.frames++;
        gl.viewport(0, 0, canvas.width * scale, canvas.height * scale);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        rotation.makeRotationX(pitch).multiply(tilt.makeRotationY(yaw));
        gl.uniform3f(uniform.lamp,light?.x??0,light?.z??0,light?.energy??0);
        gl.uniformMatrix4fv(uniform.view, false, rotation.elements);
        gl.uniformMatrix4fv(uniform['bones[0]'], false, rig.pose(phase, speed, bank, lift, motion, action));
        gl.uniform2f(uniform.scale, canvas.height / (224 * canvas.width), 1 / 224);
        if (detail) {
            gl.cullFace(gl.FRONT);
            gl.uniform1f(uniform.edge, 1.65);
            gl.drawElements(gl.TRIANGLES, count, type, 0);
        }
        gl.cullFace(gl.BACK);
        gl.uniform1f(uniform.edge, 0);
        gl.drawElements(gl.TRIANGLES, count, type, 0);
        return true;
    }

    dispose() {
        const gl = this.gl;
        if (!gl) return;
        for (const model of this.models) this.release(model);
        if (this.program) gl.deleteProgram(this.program);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        this.gl = null;
    }
}
export { headingAngle } from './HeliaRig.js';
export { designs, loadWorldFaces } from './WorldDesigns.js';
