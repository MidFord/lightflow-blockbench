'use strict';

// Reads the user's locally installed Minecraft client JAR on demand. This
// module does not redistribute Minecraft models or textures. It extracts only
// requested JSON model/state definitions from the ZIP stream in memory.
let fs, path, os, zlib;
const MAX_JAR_BYTES = 512 * 1024 * 1024;
const MAX_JAR_RESOURCE_BYTES = 64 * 1024 * 1024;
const MAX_JAR_MODEL_BYTES = 8 * 1024 * 1024;
const validTextureName = name => /^(?:block|entity|item)\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/.test(name);
function loadNativeModules() {
    // Merely loading the Terrain plugin must not request filesystem permission.
    fs ||= require('node:fs');
    path ||= require('node:path');
    os ||= require('node:os');
    zlib ||= require('node:zlib');
}

class MinecraftJarArchive {
    constructor(file) {
        loadNativeModules();
        this.file = file;
        if (fs.statSync(file).size > MAX_JAR_BYTES) throw new Error('Minecraft client JAR size limit exceeded.');
        this.bytes = fs.readFileSync(file);
        if (this.bytes.length > MAX_JAR_BYTES) throw new Error('Minecraft client JAR size limit exceeded.');
        this.entries = new Map();
        this.jsonCache = new Map();
        const bytes = this.bytes;
        let end = -1;
        for (let offset = bytes.length - 22; offset >= Math.max(0,bytes.length-65557); offset--) {
            if (bytes.readUInt32LE(offset) === 0x06054b50 && offset+22+bytes.readUInt16LE(offset+20) === bytes.length) { end = offset; break; }
        }
        if (end < 0) throw new Error('Minecraft client JAR has no ZIP central directory.');
        const directoryOffset = bytes.readUInt32LE(end+16);
        const directorySize = bytes.readUInt32LE(end+12);
        const entries = bytes.readUInt16LE(end+10);
        const directoryEnd = directoryOffset + directorySize;
        if (bytes.readUInt16LE(end+4) || bytes.readUInt16LE(end+6) || bytes.readUInt16LE(end+8) !== entries || directoryEnd > end || entries === 0xffff) throw new Error('Unsupported or invalid ZIP central directory.');
        this.directoryOffset = directoryOffset;
        let cursor = directoryOffset;
        for (let i = 0; i < entries; i++) {
            if (cursor+46 > directoryEnd || bytes.readUInt32LE(cursor) !== 0x02014b50) throw new Error('Invalid ZIP directory entry.');
            const flags = bytes.readUInt16LE(cursor+8);
            const method = bytes.readUInt16LE(cursor+10);
            const packed = bytes.readUInt32LE(cursor+20);
            const unpacked = bytes.readUInt32LE(cursor+24);
            const nameLength = bytes.readUInt16LE(cursor+28);
            const extraLength = bytes.readUInt16LE(cursor+30);
            const commentLength = bytes.readUInt16LE(cursor+32);
            const localOffset = bytes.readUInt32LE(cursor+42);
            const next = cursor+46+nameLength+extraLength+commentLength;
            if (next > directoryEnd) throw new Error('Truncated ZIP directory entry.');
            const name = bytes.toString('utf8',cursor+46,cursor+46+nameLength);
            if (name.startsWith('assets/minecraft/') && (name.endsWith('.json') || name.endsWith('.png') || name.endsWith('.png.mcmeta'))) {
                this.entries.set(name,{method,packed,unpacked,localOffset,flags});
            }
            cursor = next;
        }
    }

    resource(name) {
        const entry = this.entries.get(name);
        if (!entry) return null;
        const header = entry.localOffset;
        const limit = name.endsWith('.png') ? MAX_JAR_RESOURCE_BYTES : MAX_JAR_MODEL_BYTES;
        if (entry.unpacked > limit) throw new Error('Minecraft JAR resource size limit exceeded.');
        if (header+30 > this.directoryOffset || this.bytes.readUInt32LE(header) !== 0x04034b50 || entry.flags & 1 || this.bytes.readUInt16LE(header+6) & 1 || this.bytes.readUInt16LE(header+8) !== entry.method) throw new Error('Invalid ZIP local entry.');
        const nameLength = this.bytes.readUInt16LE(header+26);
        const start = header+30+nameLength+this.bytes.readUInt16LE(header+28);
        if (start+entry.packed > this.directoryOffset) throw new Error('Truncated ZIP resource.');
        if (this.bytes.toString('utf8',header+30,header+30+nameLength)!==name) throw new Error('Mismatched ZIP resource name.');
        const compressed = this.bytes.subarray(start,start+entry.packed);
        const decoded = entry.method === 0 ? compressed : entry.method === 8
            ? zlib.inflateRawSync(compressed,{maxOutputLength:Math.max(1,entry.unpacked)}) : null;
        if (!decoded) throw new Error(`Unsupported ZIP compression method ${entry.method}.`);
        if (decoded.length !== entry.unpacked) throw new Error('Invalid ZIP resource size.');
        return decoded;
    }

    json(name) {
        if (this.jsonCache.has(name)) return this.jsonCache.get(name);
        const decoded = this.resource(name);
        if (!decoded) return null;
        const data = JSON.parse(decoded.toString('utf8'));
        this.jsonCache.set(name,data);
        return data;
    }

    model(identifier, parents = new Set()) {
        const name = String(identifier).replace(/^minecraft:/,'').replace(/^block\//,'');
        const key = `assets/minecraft/models/block/${name}.json`;
        if (parents.has(key)) throw new Error(`Cyclic Java model inheritance for ${key}`);
        if (parents.size >= 128) throw new Error('Java model inheritance depth limit exceeded.');
        const model = this.json(key);
        if (!model) return null;
        if (!model.parent) return model;
        parents.add(key);
        const base = this.model(model.parent,parents);
        parents.delete(key);
        if (!base) return model;
        return {
            ...base,
            ...model,
            textures: {...base.textures,...model.textures},
            elements: model.elements ?? base.elements,
        };
    }

    blockstate(identifier) {
        const name = String(identifier).replace(/^minecraft:/,'');
        return this.json(`assets/minecraft/blockstates/${name}.json`);
    }

    textureFile(identifier) {
        const name = String(identifier || '').replace(/^minecraft:/,'');
        // Reject traversal/empty path segments before joining an archive entry
        // to an on-disk destination. The browser adapter uses this same policy.
        if (!validTextureName(name)) return null;
        const key = `assets/minecraft/textures/${name}.png`;
        if (!this.entries.has(key)) return null;
        // Bind extracted assets to the archive snapshot, not its filename or size.
        // Hash once, lazily: model-only users never pay the hashing cost.
        this.textureCacheIdentity ||= require('node:crypto').createHash('sha256').update(this.bytes).digest('hex');
        const directory = path.join(os.tmpdir(),`lightflow-java-assets-sha256-${this.textureCacheIdentity}`);
        const output = path.join(directory,...name.split('/'))+'.png';
        if (!fs.existsSync(output)) {
            fs.mkdirSync(path.dirname(output),{recursive:true});
            fs.writeFileSync(output,this.resource(key),{flag:'wx'});
        }
        return output;
    }

    textureAnimation(identifier) {
        const name = String(identifier || '').replace(/^minecraft:/,'');
        if (!validTextureName(name)) return null;
        const metadata = this.json(`assets/minecraft/textures/${name}.png.mcmeta`);
        const animation = metadata?.animation;
        if (!animation || typeof animation !== 'object') return null;
        return {
            ticks_per_frame: Math.max(1, Number(animation.frametime) || 1),
            ...(Array.isArray(animation.frames) ? {frames:animation.frames.map(frame =>
                frame && typeof frame === 'object'
                    ? {index:frame.index, time:frame.time ?? animation.frametime ?? 1}
                    : frame)} : {}),
        };
    }
}

let cached;
function getMinecraftJar() {
    if (cached !== undefined) return cached;
    loadNativeModules();
    cached = null;
    for (const version of ['26.3','26.2']) {
        const file = path.join(os.homedir(),'AppData','Roaming','.minecraft','versions',version,`${version}.jar`);
        if (!fs.existsSync(file)) continue;
        try { cached = new MinecraftJarArchive(file); break; }
        catch (error) { /* Ignore damaged/unsupported local installations. */ }
    }
    return cached;
}

module.exports = {MinecraftJarArchive,getMinecraftJar};
