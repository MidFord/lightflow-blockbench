'use strict';

// Check actual streamed output as well as the central-directory declaration.
// JSZip's async() assembles the whole entry before a caller can reject it.
const MAX_JAR_BYTES = 512 * 1024 * 1024;
const MAX_JAR_MODEL_BYTES = 8 * 1024 * 1024;
const MAX_JAR_RESOURCE_BYTES = 64 * 1024 * 1024;
const validTextureName = name => /^(?:block|entity|item)\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/.test(name);
function readBoundedZipEntry(entry, limit) {
    if (Number(entry._data?.uncompressedSize) > limit) return Promise.reject(new Error('ZIP entry size limit exceeded.'));
    return new Promise((resolve, reject) => {
        const stream = entry.internalStream('uint8array');
        let chunks = [], length = 0, failed = false;
        const fail = error => { if (failed) return; failed = true; chunks = []; stream.pause(); reject(error); };
        stream.on('data', chunk => {
            if (failed) return;
            length += chunk.byteLength;
            if (length > limit) { fail(new Error('Expanded ZIP entry size limit exceeded.')); return; }
            chunks.push(chunk);
        }).on('error', fail).on('end', () => {
            if (failed) return;
            try {
                const bytes = new Uint8Array(length);
                let offset = 0;
                for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
                chunks = [];
                resolve(bytes);
            } catch (error) { fail(error); }
        }).resume();
    });
}
function bytesToBase64(bytes) {
    let result = '';
    // Multiples of three avoid padding in the middle of the output.
    for (let i = 0; i < bytes.length; i += 24576) result += btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
    return result;
}

// Browser/Blockbench desktop-webview adapter. Reads the user's *local* Java
// client JAR using Blockbench's supported file bridge + bundled JSZip. No
// models, textures or Minecraft assets are shipped with the plugin.
class BrowserMinecraftJar {
    constructor(zip, definitions) {
        this.zip = zip;
        this.definitions = definitions;
        this.isBrowserJar = true;
        this.requestedDefinitions = new Set();
        this.onModelReady = null;
        this.materials = new Map();
        this.pending = new Set();
        this.onTextureReady = null;
    }

    static async open(bytes, zipModule) {
        if ((bytes.byteLength ?? bytes.size ?? bytes.length) > MAX_JAR_BYTES) throw new Error('Minecraft client JAR size limit exceeded.');
        const zip = await zipModule.loadAsync(bytes);
        // Deflate only assets the structure actually uses, rather than eagerly
        // decompressing several thousand models on the renderer's UI thread.
        return new BrowserMinecraftJar(zip,new Map());
    }

    definition(key) {
        if (this.definitions.has(key)) return this.definitions.get(key);
        if (this.requestedDefinitions.has(key)) return null;
        const entry = this.zip.file(key);
        if (!entry) return null;
        this.requestedDefinitions.add(key);
        readBoundedZipEntry(entry,MAX_JAR_MODEL_BYTES).then(bytes => {
            this.definitions.set(key,JSON.parse(new TextDecoder().decode(bytes)));
            this.onModelReady?.();
        }).catch(()=>{if(!this.definitions.has(key))this.definitions.set(key,null);}).finally(()=>this.requestedDefinitions.delete(key));
        return null;
    }

    blockstate(identifier) {
        return this.definition('assets/minecraft/blockstates/'
            + String(identifier).replace(/^minecraft:/,'') + '.json');
    }

    model(identifier, parents = new Set()) {
        const name = String(identifier).replace(/^minecraft:/,'').replace(/^block\//,'');
        const key = `assets/minecraft/models/block/${name}.json`;
        if (parents.has(key)) throw new Error(`Cyclic Java model parent: ${key}`);
        if (parents.size >= 128) throw new Error('Java model inheritance depth limit exceeded.');
        const model = this.definition(key);
        if (!model) return null;
        if (!model.parent) return model;
        parents.add(key);
        const parent = this.model(model.parent, parents);
        parents.delete(key);
        return parent ? {...parent,...model,textures:{...parent.textures,...model.textures},
            elements:model.elements ?? parent.elements} : model;
    }

    textureDataUrl(identifier) {
        const name = String(identifier||'').replace(/^minecraft:/,'');
        if (!validTextureName(name)) return null;
        const key = `assets/minecraft/textures/${name}.png`;
        if (this.materials.has(key)) return this.materials.get(key);
        if (this.pending.has(key)) return null;
        const entry = this.zip.file(key);
        if (!entry) return null;
        this.pending.add(key);
        readBoundedZipEntry(entry,MAX_JAR_RESOURCE_BYTES).then(bytesToBase64).then(value => {
            this.materials.set(key,`data:image/png;base64,${value}`);
            this.onTextureReady?.();
        }).catch(()=>{if(!this.materials.has(key))this.materials.set(key,null);}).finally(()=>this.pending.delete(key));
        return null;
    }
}

const BedrockBrowserJar = {BrowserMinecraftJar,readBoundedZipEntry};
class IndexedMinecraftJar {
    constructor(index, basePath) {
        if (index.format !== 1 || !index.definitions || !Array.isArray(index.textures)) {
            throw new Error('Unsupported local Java model index.');
        }
        this.definitions = new Map(Object.entries(index.definitions));
        this.textureNames = new Set(index.textures);
        this.basePath = basePath;
        this.isBrowserJar = true;
    }
    blockstate(identifier) {
        return this.definitions.get(`assets/minecraft/blockstates/${String(identifier).replace(/^minecraft:/,'')}.json`) || null;
    }
    model(identifier, parents=new Set()) {
        const name=String(identifier).replace(/^minecraft:/,'').replace(/^block\//,'');
        const key=`assets/minecraft/models/block/${name}.json`;
        if(parents.has(key))throw new Error(`Cyclic model parent: ${key}`);
        if(parents.size>=128)throw new Error('Java model inheritance depth limit exceeded.');
        const model=this.definitions.get(key);
        if(!model)return null;
        if(!model.parent)return model;
        parents.add(key);
        const parent=this.model(model.parent,parents);
        parents.delete(key);
        return parent?{...parent,...model,textures:{...parent.textures,...model.textures},
            elements:model.elements??parent.elements}:model;
    }
    textureFile(identifier) {
        const name=String(identifier||'').replace(/^minecraft:/,'');
        if(!validTextureName(name)||!this.textureNames.has(name))return null;
        return `${this.basePath.replace(/[\\/]$/,'')}/textures/${name}.png`;
    }
}
BedrockBrowserJar.IndexedMinecraftJar=IndexedMinecraftJar;
if (typeof module !== 'undefined' && module.exports) module.exports = BedrockBrowserJar;
