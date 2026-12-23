/* Lightflow Scene Links: shared scene data and Desktop Blockbench integration. */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.LightflowSceneLinksCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : null, function () {
    'use strict';

    const VERSION = 1;
    const POSE_MODES = new Set(['additive', 'absolute']);
    const SCENE_TEXT_TYPE = 'lightflow_scene_text';
    const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
    const vector = (value, fallback) => fallback.map((defaultValue, index) => finite(value?.[index], defaultValue));
    const plain = value => value && typeof value === 'object' && !Array.isArray(value);

    // Resolve base-map samples for shaders without their own atlas resolver.
    // Shader Architect keeps its resolved material/neighbor UVs intact below.
    function patchTerrainMapSamples(source) {
        const samples = /\b(texture2D|texture)\s*\(\s*map\s*,/g;
        const edits = [];
        let match;
        while ((match = samples.exec(source))) {
            const start = samples.lastIndex;
            let depth = 1, end = start;
            for (; end < source.length; end++) {
                if (source[end] === '(') depth++;
                else if (source[end] === ')' && --depth === 0) break;
            }
            if (depth !== 0) continue;
            const argument = source.slice(start, end);
            if (!argument.trim().startsWith('lightflowTerrainUv(')) edits.push({start, end, argument});
            samples.lastIndex = end + 1;
        }
        for (const {start, end, argument} of edits.reverse()) source = source.slice(0, start) + 'lightflowTerrainUv(' + argument.trim() + ')' + source.slice(end);
        return source;
    }

    function terrainGridOffset(model, receiverCentered) {
        // Snapshots use source scene-local coordinates. Preserve the source's
        // block-grid origin when the receiver uses a different centered grid.
        const sourceOffset = model?.lightflow_terrain?.centered_grid === true ? 0 : -8;
        return sourceOffset - (receiverCentered ? 0 : -8);
    }

    function parseBBModel(input) {
        let model = input;
        if (typeof model === 'string') {
            try { model = JSON.parse(model); }
            catch (_) { throw new Error('The source is not valid JSON.'); }
        }
        if (!plain(model) || !plain(model.meta) || (!(model.meta.model_format === 'skin' && typeof model.skin_model === 'string') && (!Array.isArray(model.elements) || !Array.isArray(model.outliner)))) {
            throw new Error('The source is not a supported .bbmodel project.');
        }
        if (model.meta.format_version && Number.parseInt(model.meta.format_version, 10) > 5) {
            throw new Error('This .bbmodel uses a newer format version.');
        }
        return model;
    }

    // Find a material group containing a range without scanning every group
    // for every face run (large imported terrain can have thousands of both).
    function terrainGroupLookup(groups) {
        if(groups.length<=1)return (start,end,materialIndex)=>{
            const group=groups[0];return !!group&&group.materialIndex===materialIndex&&group.start<=start&&group.start+group.count>=end;
        };
        const byMaterial=new Map();
        for(const group of groups){
            if(!byMaterial.has(group.materialIndex))byMaterial.set(group.materialIndex,[]);
            byMaterial.get(group.materialIndex).push({start:group.start,end:group.start+group.count});
        }
        for(const ranges of byMaterial.values()){
            ranges.sort((a,b)=>a.start-b.start);let max=-Infinity;
            for(const range of ranges){max=Math.max(max,range.end);range.end=max;}
        }
        return (start,end,materialIndex)=>{
            const ranges=byMaterial.get(materialIndex);if(!ranges)return false;
            let lo=0,hi=ranges.length;
            while(lo<hi){const mid=lo+Math.floor((hi-lo)/2);if(ranges[mid].start<=start)lo=mid+1;else hi=mid;}
            return lo>0&&ranges[lo-1].end>=end;
        };
    }

    function terrainFlipbookLayout(data,width,height){
        if(!data||!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0)return null;
        const {columns,rows,frames}=data,count=columns*rows;
        if(!Number.isSafeInteger(columns)||!Number.isSafeInteger(rows)||columns<1||rows<1||count<2||count>1024||
            width%columns||height%rows||!Array.isArray(frames)||!frames.length||frames.length>4096)return null;
        let total=0;
        const windows=[];
        for(const frame of frames){
            if(!Number.isSafeInteger(frame?.index)||frame.index<0||frame.index>=count||
                !Number.isFinite(frame.ticks)||frame.ticks<1||frame.ticks>65536)return null;
            total+=frame.ticks;windows.push({index:frame.index,end:total});
        }
        return {columns,rows,width:width/columns,height:height/rows,total,windows};
    }
    // Blockbench keeps ordinary frame strips as PNGs and saves timing on
    // the texture record, not in the Terrain snapshot's explicit metadata.
    function modelFlipbookLayout(record,width,height,uvWidth,uvHeight,format){
        if(!format?.animated_textures||!(uvWidth>0&&uvHeight>0&&width>0&&height>0))return null;
        const rows=Math.ceil(uvWidth*height/(uvHeight*width)-.05);
        if(!Number.isSafeInteger(rows)||rows<2||rows>1024||height%rows)return null;
        const order=Array.from({length:rows},(_,index)=>index);
        if(record.frame_order_type==='backwards')order.reverse();
        if(record.frame_order_type==='back_and_forth')order.push(...order.slice(1,-1).reverse());
        if(record.frame_order_type==='custom'&&typeof record.frame_order==='string'&&record.frame_order.trim()){
            const custom=record.frame_order.trim().split(/\s+/,4097).map(token=>parseInt(token,10));
            if(custom.length<=4096&&custom.every(index=>Number.isSafeInteger(index)&&index>=0&&index<rows))order.splice(0,rows,...custom);
        }
        const layout=terrainFlipbookLayout({columns:1,rows,frames:order.map(index=>({index,ticks:1}))},width,height);
        if(!layout)return null;
        // Match Blockbench's preview clock: Java uses game ticks, other
        // formats use their saved FPS. Use the source format, not the receiver.
        layout.frameMs=format.texture_mcmeta?Math.max(16.66,50*finite(record.frame_time,1)):
            1000/Math.max(1,finite(record.fps,7));
        return layout;
    }
    function terrainFlipbookFrame(layout,elapsed){
        const tick=((Math.floor(elapsed/(layout.frameMs||50))%layout.total)+layout.total)%layout.total;
        let low=0,high=layout.windows.length-1;
        while(low<high){const mid=(low+high)>>1;if(tick<layout.windows[mid].end)high=mid;else low=mid+1;}
        const index=layout.windows[low].index;
        return {index,x:(index%layout.columns)*layout.width,y:Math.floor(index/layout.columns)*layout.height};
    }

    function unpackTerrainMer(pixels,width,height,subsurface) {
        const rows=subsurface?height/2:height;
        if(!Number.isInteger(rows)||rows<1||width<1||width*rows>16777216||pixels.length!==width*height*4)return null;
        const data=new Uint8Array(width*rows*4);
        for(let i=0;i<data.length;i+=4){
            data[i]=pixels[i];
            data[i+1]=pixels[i+1];
            data[i+2]=pixels[i+2];
            data[i+3]=subsurface?pixels[data.length+i]:0;
        }
        return {data,width,height:rows};
    }

    function copyTerrainMerFrame(strip,frame,target) {
        const stride=target.width*4;
        for(let row=0;row<target.height;row++){
            const offset=((frame.y+row)*strip.width+frame.x)*4;
            target.data.set(strip.data.subarray(offset,offset+stride),row*stride);
        }
    }

    function expandTerrainSections(terrain) {
        // The desktop writer compresses large sections independently. Bound
        // both the individual allocation and the whole model before inflate.
        let remaining = 768 * 1048576;
        const sections = terrain.sections.map(section => {
            const packed = section?.terrain_geometry;
            if (!packed?.codec) return section;
            if (packed.codec !== 'deflate' || !Number.isSafeInteger(packed.bytes) ||
                packed.bytes <= 0 || packed.bytes > Math.min(remaining, 64 * 1048576) ||
                typeof packed.data !== 'string' || packed.data.length > packed.bytes) {
                throw new Error('Invalid compressed terrain section.');
            }
            remaining -= packed.bytes;
            const bytes = require('node:zlib').inflateSync(Buffer.from(packed.data,'base64'), {maxOutputLength:packed.bytes});
            if (bytes.length !== packed.bytes) throw new Error('Invalid terrain section length.');
            return {...section, terrain_geometry:JSON.parse(bytes.toString('utf8'))};
        });
        // Commit only once all sections have passed the ordinary v1 checks.
        terrainSections({lightflow_terrain:{...terrain,version:1,sections}});
        terrain.sections = sections;
        terrain.version = 1;
        return sections;
    }

    function terrainSections(model) {
        const terrain=model?.lightflow_terrain;
        if(!terrain)return [];
        if(terrain.version===2 && Array.isArray(terrain.sections))return expandTerrainSections(terrain);
        if(terrain.version!==1||!Array.isArray(terrain.sections)||!Array.isArray(terrain.textures))throw new Error('Unsupported terrain render snapshot. Save the terrain with the current Lightflow Terrain Render.');
        const types={Float32Array:4,Uint8Array:1,Uint16Array:2,Uint32Array:4,Int8Array:1,Int16Array:2,Int32Array:4};
        const sizes=new Map([['position',[3]],['normal',[3]],['uv',[2]],['color',[3,4]],['bedrockTileUv',[2]],['bedrockAtlasRect',[4]],['bedrockGreedyRepeat',[1]],['bedrockBlockAo',[1]]]);
        const bufferLength=descriptor=>{
            if(!descriptor||!Object.prototype.hasOwnProperty.call(types,descriptor.type)||typeof descriptor.data!=='string'||descriptor.data.length>700000000||descriptor.data.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(descriptor.data))throw new Error('Invalid terrain vertex data.');
            const bytes=descriptor.data.length/4*3-(descriptor.data.endsWith('==')?2:descriptor.data.endsWith('=')?1:0);
            if(bytes%types[descriptor.type])throw new Error('Misaligned terrain buffer.');
            return bytes/types[descriptor.type];
        };
        for(const section of terrain.sections){
            const geometry=section?.terrain_geometry,position=geometry?.attributes?.position;
            if(typeof section?.uuid!=='string'||!section.uuid||!position||position.itemSize!==3||!Array.isArray(section.matrix)||section.matrix.length!==16||!section.matrix.every(Number.isFinite)||!Array.isArray(section.terrain_materials))throw new Error('Invalid terrain section.');
            const vertices=bufferLength(position)/3;
            if(position.type!=='Float32Array'||!Number.isInteger(vertices)||vertices<3||!section.terrain_materials.length)throw new Error('Invalid terrain positions or materials.');
            for(const [name,attribute] of Object.entries(geometry.attributes)){
                if(!sizes.get(name)?.includes(attribute?.itemSize)||bufferLength(attribute)/attribute.itemSize!==vertices)throw new Error('Invalid terrain attribute layout.');
            }
            if(geometry.index&&!['Uint16Array','Uint32Array'].includes(geometry.index.type))throw new Error('Invalid terrain index type.');
            const drawCount=geometry.index?bufferLength(geometry.index):vertices;
            if(drawCount%3)throw new Error('Invalid terrain triangle count.');
            if(!Array.isArray(geometry.groups)||geometry.groups.some(group=>!group||!Number.isInteger(group.start)||!Number.isInteger(group.count)||group.start<0||group.count<0||group.start%3||group.count%3||group.start+group.count>drawCount||!Number.isInteger(group.materialIndex)||group.materialIndex<0||group.materialIndex>=section.terrain_materials.length))throw new Error('Invalid terrain material groups.');
            if(geometry.face_runs!==undefined){
                if(!Array.isArray(geometry.face_runs)||!geometry.face_runs.length)throw new Error('Invalid terrain face runs.');
                const containsRange=terrainGroupLookup(geometry.groups);
                let cursor=0;
                for(const run of geometry.face_runs){
                    if(!run||run.start!==cursor||![3,6].includes(run.faceSize)||!Number.isInteger(run.count)||run.count<run.faceSize||run.count%run.faceSize||
                        !containsRange(run.start,run.start+run.count,run.materialIndex)||
                        (run.uvTextureSize!==undefined&&(!Array.isArray(run.uvTextureSize)||run.uvTextureSize.length!==2||!run.uvTextureSize.every(value=>Number.isFinite(value)&&value>0))))throw new Error('Invalid terrain face run layout.');
                    cursor+=run.count;
                }
                if(cursor!==drawCount)throw new Error('Incomplete terrain face runs.');
            }
            if(geometry.attributes.bedrockGreedyRepeat&&(!geometry.attributes.bedrockTileUv||!geometry.attributes.bedrockAtlasRect))throw new Error('Missing terrain atlas attributes.');
            const clip=geometry.connected_clip;
            if(clip){
                const box=value=>Array.isArray(value)&&value.length===6&&value.every(Number.isFinite)&&value.slice(0,3).every((v,i)=>v<=value[i+3]);
                if(clip.version!==1||!Number.isInteger(clip.resolution)||clip.resolution<64||clip.resolution>512||!Array.isArray(clip.faces)||clip.faces.length>drawCount/3||
                    bufferLength({type:'Uint8Array',data:clip.data})!==clip.faces.length*clip.resolution*4||clip.faces.some(face=>
                        !face||!Array.isArray(face.vertices)||face.vertices.length<3||face.vertices.length>6||face.vertices.some(v=>!Number.isInteger(v)||v<0||v>=vertices)||
                        !Number.isInteger(face.materialIndex)||face.materialIndex<0||face.materialIndex>=section.terrain_materials.length||!box(face.bounds)||!box(face.ramp)))throw new Error('Invalid terrain connected clip bake.');
            }
        }
        return terrain.sections;
    }

    function terrainFaceRanges(data, drawCount) {
        const ranges=[];
        // Legacy snapshots have only groups. Each triangle is a safe UV domain
        // there; new snapshots retain exact quads with far fewer serialized runs.
        for(const run of data.face_runs||(data.groups?.length?data.groups:[{start:0,count:drawCount,materialIndex:0}])){
            const size=run.faceSize||3;
            const {faceSize,...range}=run;
            for(let start=run.start;start<run.start+run.count;start+=size){
                ranges.push({...range,start,count:size});
            }
        }
        return ranges;
    }

    function createTerrainInstanceGeometry(source, THREE) {
        const geometry=new THREE.BufferGeometry();
        // Only derived shader streams depend on an instance's transform. Source
        // positions, atlas UVs, AO and indices are immutable and share GPU buffers.
        const privatePacked = new Map();
        const packedSources = new Set(['saSurfaceFlags','saFaceMetrics'].map(name=>source.attributes[name]?.data).filter(Boolean));
        for(const [name,attribute] of Object.entries(source.attributes)) {
            if (attribute.isInterleavedBufferAttribute && packedSources.has(attribute.data)) {
                // If a prepared template is supplied, derived metrics remain
                // instance-local; all component views still share one buffer.
                if (!privatePacked.has(attribute.data)) privatePacked.set(attribute.data,
                    new THREE.InterleavedBuffer(attribute.data.array.slice(), attribute.data.stride));
                geometry.setAttribute(name,new THREE.InterleavedBufferAttribute(privatePacked.get(attribute.data),
                    attribute.itemSize,attribute.offset,attribute.normalized));
            } else geometry.setAttribute(name,attribute);
        }
        if(source.index)geometry.setIndex(source.index);
        geometry.groups=source.groups.map(group=>({...group}));
        geometry.boundingBox=source.boundingBox?.clone()||null;
        geometry.boundingSphere=source.boundingSphere?.clone()||null;
        geometry.userData={...source.userData};
        const dispose=geometry.dispose;
        geometry.dispose=function(){
            // Three r129 retires attributes by identity on geometry.dispose().
            // A shell may only retire its own streams; the source owns shared ones.
            const shared=[];
            for(const [name,attribute] of Object.entries(this.attributes))if(source.attributes[name]===attribute){shared.push([name,attribute]);this.deleteAttribute(name);}
            const index=this.index===source.index?this.index:null;
            if(index)this.setIndex(null);
            try{dispose.call(this);}finally{
                for(const [name,attribute] of shared)this.setAttribute(name,attribute);
                if(index)this.setIndex(index);
            }
        };
        return geometry;
    }

    function selectionEdgeMeshes(meshes, isTerrain, maxTerrainVertices = 30000) {
        // Large Terrain Scene Links already have a world-space bounding box.
        // Creating EdgesGeometry for every section on the first click can stall
        // the editor for hundreds of milliseconds, even though it is only an
        // overlay and does not affect the rendered geometry.
        let terrainVertices = 0;
        for (const mesh of meshes) if (isTerrain(mesh)) {
            terrainVertices += mesh.geometry?.getAttribute('position')?.count || 0;
            if (terrainVertices > maxTerrainVertices) {
                return meshes.filter(mesh => !isTerrain(mesh));
            }
        }
        return meshes;
    }

    function materialRequiresSortedTerrain(shader) {
        if (!shader) return false;
        if (shader.id === 'shadow_catcher' || shader.baseMaterialId === 'shadow_catcher') return true;
        const uniforms = shader.uniforms || {};
        const alphaMode = Number(uniforms.uSAAlphaMode?.value ?? 0);
        const opacity = Number(uniforms.uSAOpacity?.value ?? 1);
        return alphaMode === 3 || alphaMode === 4 ||
            (Number.isFinite(opacity) && opacity < 0.999) ||
            shader.transparent === true || shader.depthWrite === false ||
            (shader.blending !== undefined && shader.blending !== 1); // non-normal blending
    }

    function createStaticTerrainBatchTemplates(templates, manifest, THREE, options = {}) {
        // World snapshots already contain greedy, immutable geometry. Their
        // spatial sections are useful for culling, but every material in every
        // section is still a separate draw (including shadow/depth passes).
        // Combine nearby sections once per source revision, retaining all
        // native atlas/AO streams and exact logical face domains.
        const minimumSections = options.minimumSections ?? 32;
        const cellSize = options.cellSize ?? 1024;
        const minimumSavedDraws = options.minimumSavedDraws ?? 20;
        const maxAdditionalBytes = options.maxAdditionalBytes ?? Infinity;
        const keepsClipBoundsAxisAligned = matrix => {
            const entries = matrix.elements;
            for (let column = 0; column < 3; column++) {
                const values = [entries[column * 4], entries[column * 4 + 1], entries[column * 4 + 2]];
                const strongest = Math.max(...values.map(Math.abs));
                if (strongest <= 1e-8 || values.filter(value => Math.abs(value) > strongest * 1e-6).length !== 1)
                    return false;
            }
            return true;
        };
        const groupsByElement = new Map();
        for (const group of manifest.groups || []) {
            for (const id of group.elementIds || []) groupsByElement.set(id, group.id);
        }
        const buckets = new Map(), selected = new Set();
        for (const [id, holder] of templates) {
            if (!holder.visible || holder.userData.lightflowKind !== 'geometry') continue;
            const mesh = holder.children?.length === 1 ? holder.children[0] : null;
            if (!mesh?.isMesh || !mesh.visible || !mesh.userData.lightflowTerrainSection) continue;
            const geometry = mesh.geometry;
            // Indexed groups address draw cursors, but connected clips address
            // vertices. Keep the entire vertex domain intact for a single group.
            // Multiple groups may share vertices across material boundaries.
            const indices = geometry.index;
            if (indices && (geometry.groups.length !== 1 || indices.itemSize !== 1 ||
                indices.normalized || !(indices.array instanceof Uint16Array || indices.array instanceof Uint32Array))) continue;
            const attributes = Object.entries(geometry.attributes);
            const positions = geometry.getAttribute('position'), normals = geometry.getAttribute('normal');
            if (!attributes.length || !(positions?.array instanceof Float32Array) || positions.itemSize !== 3 ||
                !(normals?.array instanceof Float32Array) || normals.itemSize !== 3 ||
                !geometry.groups.length || !geometry.boundingBox) continue;
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            if (materials.some(material => !material?.visible || material.transparent ||
                material.opacity !== 1 || material.depthWrite === false || material.depthTest === false ||
                material.blending !== THREE.NormalBlending)) continue;
            holder.updateMatrixWorld(true);
            // Reflection reverses winding; a baked identity matrix would change
            // front-face culling. Rotated precomputed clip AABBs are also not
            // equivalent to an AABB transformed again by a rotated receiver.
            if (mesh.matrixWorld.determinant() <= 0) continue;
            const count = indices ? indices.count : positions.count;
            if (indices && indices.array.some(vertex => vertex >= positions.count)) continue;
            if (geometry.groups.reduce((sum, group) => sum + group.count, 0) !== count ||
                geometry.drawRange.start > 0 || geometry.drawRange.count < count) continue;
            const orderedGroups=geometry.groups.slice().sort((a,b)=>a.start-b.start);
            let covered=0;
            if(orderedGroups.some(group=>{if(group.start!==covered)return true;covered+=group.count;return false;})||covered!==count)continue;
            const clip = geometry.userData.lightflowTerrainConnectedClip;
            if (clip && !keepsClipBoundsAxisAligned(mesh.matrixWorld)) continue;
            const containsRange=clip&&!indices?terrainGroupLookup(geometry.groups):null;
            if (clip && (!Number.isInteger(clip.resolution) || !Array.isArray(clip.faces) ||
                !(clip.data instanceof Uint8Array) ||
                clip.data.length !== clip.faces.length * clip.resolution * 4 ||
                clip.faces.some(face => indices
                    ? face.materialIndex!==geometry.groups[0].materialIndex ||
                      face.vertices.some(vertex=>!Number.isInteger(vertex)||vertex<0||vertex>=positions.count)
                    : !containsRange(Math.min(...face.vertices),Math.max(...face.vertices)+1,face.materialIndex))))
                continue;
            const runs = geometry.userData.lightflowTerrainFaceData?.face_runs;
            if(runs){
                let index=0;
                const invalid=orderedGroups.some(group=>{
                    const end=group.start+group.count;let cursor=group.start;
                    while(index<runs.length&&runs[index].start<end){
                        const run=runs[index++];if(run.start!==cursor||run.materialIndex!==group.materialIndex)return true;
                        cursor+=run.count;
                    }
                    return cursor!==end;
                });
                if(invalid||index!==runs.length)continue;
            }
            const center = geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
            // Dense indexed snapshots contain many more sections than legacy
            // triangle lists. Bound their culling granularity on close shots.
            const span = indices ? (options.cellSize ?? 512) : cellSize;
            const cell = [center.x, center.y, center.z].map(value => Math.floor(value / span)).join(',');
            const layout = attributes.map(([name, attribute]) =>
                [name, attribute.itemSize, attribute.normalized ? 1 : 0, attribute.array.constructor.name, attribute.data?.stride || 0, attribute.offset || 0].join(':')).join('|');
            const sourceGroupId = groupsByElement.get(id) || '';
            const members = [];
            for (const group of geometry.groups) {
                const material = materials[group.materialIndex];
                if (!material || group.count < 3 || group.count % 3 || group.start < 0 ||
                    group.start + group.count > count) { members.length = 0; break; }
                const key = JSON.stringify([
                    sourceGroupId, cell, layout, !!indices, material.uuid, clip?.resolution || 0,
                    mesh.userData.bedrockRenderLayer || '', mesh.userData.bedrockChunkLayer || 0,
                    holder.userData.lightflowTerrainLayer || '',
                    mesh.castShadow ? 1 : 0, mesh.receiveShadow ? 1 : 0, mesh.renderOrder
                ]);
                const clipFaceRows = [];
                if (clip) for (let row = 0; row < clip.faces.length; row++) {
                    const face = clip.faces[row];
                    if (indices || (face.materialIndex === group.materialIndex && face.vertices[0] >= group.start &&
                        face.vertices[0] < group.start + group.count)) clipFaceRows.push(row);
                }
                const vertexCount = indices ? positions.count : group.count;
                members.push({key, id, mesh, group, material, holder, attributes, runs, sourceGroupId, clip, clipFaceRows, indices, vertexCount});
            }
            if (members.length !== geometry.groups.length) continue;
            selected.add(id);
            for (const member of members) {
                if (!buckets.has(member.key)) buckets.set(member.key, []);
                buckets.get(member.key).push(member);
            }
        }
        // A section with a one-off material cannot be removed partially without
        // duplicating its other faces. Keep those original sections intact.
        let previousSize;
        do {
            previousSize = selected.size;
            for (const members of buckets.values()) {
                const live = members.filter(member => selected.has(member.id));
                if (live.length === 1) selected.delete(live[0].id);
            }
        } while (selected.size !== previousSize);
        const candidates = [...buckets.values()]
            .map(members => members.filter(member => selected.has(member.id)))
            .filter(members => members.length > 1);
        const memberBytes = member => {
            let bytes = 0;
            const storage = new Set();
            for (const [, attribute] of member.attributes) {
                const buffer = attribute.data || attribute;
                if (storage.has(buffer)) continue;
                storage.add(buffer);
                bytes += member.vertexCount * (buffer.stride || attribute.itemSize) * buffer.array.BYTES_PER_ELEMENT;
            }
            if (member.clip) bytes += member.clipFaceRows.length * member.clip.resolution * 4;
            return bytes;
        };
        // Reserve the pre-existing multi-material batches atomically. Indexed
        // buckets are independent, so a tight budget can keep the best savings.
        const retainedBuckets = candidates.filter(members => !members[0].indices);
        let anticipatedBytes = 0;
        for (const members of retainedBuckets) for (const member of members) anticipatedBytes += memberBytes(member);
        const indexed = candidates.filter(members => members[0].indices).map(members => {
            const vertices = members.reduce((sum, member) => sum + member.vertexCount, 0);
            const IndexArray = vertices <= 65535 ? Uint16Array : Uint32Array;
            const bytes = members.reduce((sum, member) =>
                sum + memberBytes(member) + member.group.count * IndexArray.BYTES_PER_ELEMENT, 0);
            return {members, bytes, cost:bytes/(members.length-1)};
        });
        if (Number.isFinite(maxAdditionalBytes)) indexed.sort((a,b) => a.cost-b.cost);
        for (const {members, bytes} of indexed) {
            if (anticipatedBytes + bytes > maxAdditionalBytes) {
                for (const member of members) selected.delete(member.id);
                continue;
            }
            anticipatedBytes += bytes;
            retainedBuckets.push(members);
        }
        const oldDraws = retainedBuckets.reduce((sum, members) => sum + members.length, 0);
        if (selected.size < minimumSections || oldDraws - retainedBuckets.length < minimumSavedDraws ||
            retainedBuckets.length > oldDraws * 0.7 || anticipatedBytes > maxAdditionalBytes) return null;

        const combined = new Map(), geometries = [];
        let index = 0, bakedBytes = 0, bakedClipBytes = 0;
        for (const members of retainedBuckets) {
            const first = members[0], geometry = new THREE.BufferGeometry();
            // Keep each batch's vertex streams near zero. Baking enormous world
            // coordinates straight into Float32 positions collapses 1-block or
            // sub-block faces when the source is far from the origin.
            const batchOrigin = new THREE.Vector3().setFromMatrixPosition(first.mesh.matrixWorld);
            const total = members.reduce((sum, member) => sum + member.group.count, 0);
            const vertexTotal = members.reduce((sum, member) => sum + member.vertexCount, 0);
            const mergedIndex = first.indices ? (vertexTotal <= 65535 ? new Uint16Array(total) : new Uint32Array(total)) : null;
            if (mergedIndex) {
                geometry.setIndex(new THREE.BufferAttribute(mergedIndex, 1));
                bakedBytes += mergedIndex.byteLength;
            }
            const storage = new Map();
            for (const [name, original] of first.attributes) {
                const buffer = original.data || original;
                const stride = buffer.stride || original.itemSize;
                if (!storage.has(buffer)) {
                    const array = new buffer.array.constructor(vertexTotal * stride);
                    let start = 0;
                    for (const member of members) {
                        const attribute = member.mesh.geometry.getAttribute(name);
                        array.set(attribute.array.subarray(
                            member.group.start * stride,
                            (member.group.start + member.vertexCount) * stride
                        ), start * stride);
                        start += member.vertexCount;
                    }
                    storage.set(buffer, original.isInterleavedBufferAttribute
                        ? new THREE.InterleavedBuffer(array, stride)
                        : new THREE.BufferAttribute(array, stride, original.normalized));
                    bakedBytes += array.byteLength;
                }
                const copy = storage.get(buffer);
                geometry.setAttribute(name, original.isInterleavedBufferAttribute
                    ? new THREE.InterleavedBufferAttribute(copy, original.itemSize, original.offset, original.normalized)
                    : copy);
            }
            const positions = geometry.getAttribute('position');
            const normals = geometry.getAttribute('normal');
            const point = new THREE.Vector3(), normal = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
            const faceRuns = [], sourceRanges = [], clipFaces = [];
            const clipResolution = first.clip?.resolution || 0;
            const clipData = clipResolution ? new Uint8Array(
                members.reduce((sum, member) => sum + member.clipFaceRows.length, 0) * clipResolution * 4
            ) : null;
            bakedClipBytes += clipData?.byteLength || 0;
            let clipCursor = 0;
            const transformBounds = (values, transform) => {
                const box = new THREE.Box3(
                    new THREE.Vector3().fromArray(values, 0),
                    new THREE.Vector3().fromArray(values, 3)
                ).applyMatrix4(transform);
                box.min.sub(batchOrigin);box.max.sub(batchOrigin);
                return [...box.min.toArray(), ...box.max.toArray()];
            };
            let start = 0, vertexStart = 0;
            for (const member of members) {
                const transform = member.mesh.matrixWorld;
                normalMatrix.getNormalMatrix(transform);
                if (mergedIndex) {
                    for (let i = 0; i < member.group.count; i++)
                        mergedIndex[start+i] = vertexStart + member.indices.array[i];
                }
                for (let vertex = vertexStart; vertex < vertexStart + member.vertexCount; vertex++) {
                    point.fromBufferAttribute(positions, vertex).applyMatrix4(transform).sub(batchOrigin);
                    positions.setXYZ(vertex, point.x, point.y, point.z);
                    normal.fromBufferAttribute(normals, vertex).applyNormalMatrix(normalMatrix);
                    normals.setXYZ(vertex, normal.x, normal.y, normal.z);
                }
                const localRuns = member.runs?.filter(run =>
                    run.start >= member.group.start && run.start < member.group.start + member.group.count) ||
                    [{start:member.group.start, count:member.group.count, faceSize:3, materialIndex:member.group.materialIndex}];
                for (const run of localRuns) faceRuns.push({
                    ...run, start:start + run.start - member.group.start, materialIndex:0
                });
                if (clipData) for (const row of member.clipFaceRows) {
                    const record = member.clip.faces[row];
                    const offset = row * clipResolution * 4;
                    clipData.set(member.clip.data.subarray(offset, offset + clipResolution * 4),
                        clipCursor * clipResolution * 4);
                    clipFaces.push({
                        ...record,
                        vertices:record.vertices.map(vertex => vertexStart + vertex - member.group.start),
                        materialIndex:0,
                        bounds:transformBounds(record.bounds, transform),
                        ramp:transformBounds(record.ramp, transform)
                    });
                    clipCursor++;
                }
                sourceRanges.push({source:member.id, start, count:member.group.count});
                start += member.group.count;
                vertexStart += member.vertexCount;
            }
            geometry.addGroup(0, total, 0);
            geometry.userData.lightflowLinkedTerrain = true;
            geometry.userData.lightflowTerrainFaceData = {
                groups:geometry.groups, face_runs:faceRuns
            };
            if (clipData) geometry.userData.lightflowTerrainConnectedClip = {
                version:1, resolution:clipResolution, faces:clipFaces, data:clipData
            };
            geometry.computeBoundingBox();
            geometry.computeBoundingSphere();
            geometries.push(geometry);
            const mesh = new THREE.Mesh(geometry, first.material);
            mesh.castShadow = first.mesh.castShadow;
            mesh.receiveShadow = first.mesh.receiveShadow;
            mesh.renderOrder = first.mesh.renderOrder;
            mesh.matrixAutoUpdate = false;
            mesh.userData.lightflowTerrainSection = true;
            mesh.userData.bedrockStructurePrebatched = true;
            mesh.userData.bedrockChunkLayer = first.mesh.userData.bedrockChunkLayer;
            mesh.userData.bedrockRenderLayer = first.mesh.userData.bedrockRenderLayer;
            mesh.userData.lightflowTerrainLayer = first.holder.userData.lightflowTerrainLayer;
            mesh.userData.lightflowSourceRanges = sourceRanges;
            const holder = new THREE.Group();
            holder.userData.lightflowKind = 'geometry';
            holder.userData.lightflowTerrainCoordinates = true;
            holder.userData.lightflowTerrainSourceGroupId = first.sourceGroupId;
            holder.userData.lightflowTerrainLayer = first.holder.userData.lightflowTerrainLayer;
            holder.position.copy(batchOrigin);
            holder.add(mesh);
            // Source UUIDs are arbitrary strings, including this prefix. Never
            // replace an unbatched source section with a generated template.
            let batchId;
            do {batchId='lightflow-terrain-batch-'+index++;}
            while(templates.has(batchId)||combined.has(batchId));
            combined.set(batchId, holder);
        }
        return {removedIds:selected, templates:combined, geometries,
            stats:{sourceSections:selected.size, sourceDraws:oldDraws, bakedDraws:retainedBuckets.length,
                bakedGeometryBytes:bakedBytes, bakedClipBytes}};
    }

    function createTerrainBufferOwnerGeometry(sources, THREE) {
        // An empty, zero-draw mesh registers this owner in every renderer used
        // by the scene. Source templates themselves are never rendered. Without
        // this owner their dispose events cannot retire shared WebGL buffers.
        const owner=new THREE.BufferGeometry(),dispose=owner.dispose;
        owner.setAttribute('position',new THREE.BufferAttribute(new Float32Array(0),3));
        owner.dispose=function(){
            const attributes=new Set();
            for(const geometry of sources){
                for(const attribute of Object.values(geometry.attributes))attributes.add(attribute);
                if(geometry.index)attributes.add(geometry.index);
            }
            let index=0;
            for(const attribute of attributes)this.setAttribute('terrain_owned_'+index++,attribute);
            try{dispose.call(this);}finally{for(const name of Object.keys(this.attributes))this.deleteAttribute(name);}
        };
        return owner;
    }

    function inspectBBModel(input) {
        const model = parseBBModel(input);
        if(!Array.isArray(model.elements)||!Array.isArray(model.outliner))throw new Error('Skin sources require the native skin geometry adapter.');
        const warnings = [];
        const elementsById = new Map();
        const duplicateIds = new Set();
        const sections=terrainSections(model);
        for (const element of [...model.elements,...sections]) {
            if (!plain(element) || typeof element.uuid !== 'string' || !element.uuid) continue;
            if (elementsById.has(element.uuid)) duplicateIds.add(element.uuid);
            else elementsById.set(element.uuid, element);
        }
        if (duplicateIds.size) warnings.push({code:'duplicate_element_ids',ids:[...duplicateIds]});
        const groups = [];
        const groupsById = new Map();
        // Since .bbmodel v5, group properties live outside the hierarchy.
        const groupDefinitions=new Map((Array.isArray(model.groups)?model.groups:[]).filter(plain).map(group=>[group.uuid,group]));
        const groupIds = new Set();
        const referencedElements = new Set();
        const visit = (nodes, parentId, ancestors) => {
            if(ancestors.length>256)throw new Error('Scene Link outliner nesting limit exceeded.');
            for (const node of nodes) {
                if (typeof node === 'string') {
                    if (elementsById.has(node)) referencedElements.add(node);
                    else warnings.push({code:'missing_element',id:node});
                    continue;
                }
                if (!plain(node)) continue;
                const id = String(node.uuid || '');
                if (!id) { warnings.push({code:'group_without_uuid',name:String(node.name || '')}); continue; }
                if (groupIds.has(id)) { warnings.push({code:'duplicate_group_id',id}); continue; }
                groupIds.add(id);
                const definition={...groupDefinitions.get(id),...node};
                const ancestry = [...ancestors,id];
                const record = {
                    id,
                    name:String(definition.name || 'Group'),
                    parentId,
                    path:ancestry,
                    origin:vector(definition.origin,[0,0,0]),
                    rotation:vector(definition.rotation,[0,0,0]),
                    scale:vector(definition.scale,[1,1,1]),
                    visible:definition.visibility !== false,
                    ...(definition.texture!==undefined?{texture:definition.texture}:{}),
                    childGroupIds:[],
                    elementIds:[]
                };
                groups.push(record);
                groupsById.set(id,record);
                if (parentId) groupsById.get(parentId)?.childGroupIds.push(id);
                for (const child of Array.isArray(node.children) ? node.children : []) {
                    if (typeof child === 'string') {
                        record.elementIds.push(child);
                        if (elementsById.has(child)) referencedElements.add(child);
                        else warnings.push({code:'missing_element',id:child});
                    } else if (plain(child)) visit([child],id,ancestry);
                }
            }
        };
        visit(model.outliner,null,[]);
        if(sections.length)visit([{uuid:model.lightflow_terrain.uuid||'lightflow-terrain-root',name:model.lightflow_terrain.name||'Terrain',children:sections.map(section=>section.uuid)}],null,[]);
        const ungroupedElementIds=[...elementsById.keys()].filter(id=>!referencedElements.has(id));
        const materialDefinitions=(() => {
            try { const result=JSON.parse(model.sa_material_instances_json || '[]');return Array.isArray(result)?result:[]; }
            catch (_) {warnings.push({code:'invalid_material_registry'});return [];}
        })();
        const textures=(Array.isArray(model.textures)?model.textures:[]).filter(plain);
        const counts=new Map();
        for(const element of elementsById.values()){
            const type=String(element.type||'cube');
            counts.set(type,(counts.get(type)||0)+1);
        }
        const elementTypes=Object.fromEntries(counts);
        const visualCount=(elementTypes.cube||0)+(elementTypes.mesh||0)+(elementTypes.billboard||0)+(elementTypes.texture_mesh||0)+(elementTypes[SCENE_TEXT_TYPE]||0);
        const ignoredTypes=Object.fromEntries(Object.entries(elementTypes).filter(([type])=>!['cube','mesh','billboard','texture_mesh',SCENE_TEXT_TYPE].includes(type)));
        // Names are presentation text; the canonical file path identifies a source.
        const sourceId=String(model.model_identifier || model.meta?.model_identifier || '');
        const blockingCodes=new Set(['duplicate_element_ids','duplicate_group_id','group_without_uuid']);
        return {
            version:VERSION,
            name:String(model.name || sourceId || 'Untitled source'),
            sourceId,
            format:String(model.meta.model_format || ''),
            groups,
            rootGroupIds:groups.filter(group=>!group.parentId).map(group=>group.id),
            ungroupedElementIds,
            elements:[...elementsById.values()].map(element=>({id:element.uuid,type:String(element.type||'cube'),name:String(element.name||'')})),
            elementTypes,visualCount,ignoredTypes,
            ...(elementTypes[SCENE_TEXT_TYPE] ? {
                sceneTextIds:[...referencedElements,...ungroupedElementIds].filter(id=>elementsById.get(id)?.type===SCENE_TEXT_TYPE)
            } : {}),
            animations:(Array.isArray(model.animations)?model.animations:[]).filter(plain).map(animation=>({id:String(animation.uuid||animation.name||''),name:String(animation.name||'Animation'),length:Math.max(0,finite(animation.length)),loop:String(animation.loop||'once'),supported:animationSupported(animation)})),
            textures:textures.map(texture=>({id:String(texture.uuid||''),name:String(texture.name||''),embedded:typeof texture.source==='string'&&texture.source.startsWith('data:'),path:String(texture.path||'')})),
            materials:materialDefinitions.filter(plain).map(material=>({id:String(material.id||''),name:String(material.name||'')})),
            canLink:!warnings.some(warning=>blockingCodes.has(warning.code)),
            warnings
        };
    }

    function readSceneTextOverrides(serialized) {
        try {
            return new Map(Object.entries(JSON.parse(serialized)).filter(([, value])=>plain(value)));
        } catch (_) {
            return new Map();
        }
    }

    function sceneTextEntriesForPose(records, pose) {
        return records ? [...records].filter(([,record])=>(record.pose ?? null)===(pose ?? null)) : [];
    }

    function sceneTextOverride(source, edited) {
        return Object.fromEntries(Object.entries(edited).filter(([key,value])=>
            key!=='id' && JSON.stringify(value)!==JSON.stringify(source[key])));
    }

    function sourceMaterialDefinitions(model) {
        try {
            const raw = model.sa_material_instances_json || [];
            const records = typeof raw === 'string' ? JSON.parse(raw) : raw;
            return new Map((Array.isArray(records) ? records : []).filter(record=>plain(record)&&record.id).map(record=>[String(record.id),record]));
        } catch (_) { return new Map(); }
    }

    function linkedMaterialDefinition(element, faceName, definitions) {
        let faces = element?.sa_face_material_instance_ids || {};
        try { if(typeof faces==='string')faces=JSON.parse(faces); } catch (_) { faces={}; }
        const id = faces?.[faceName] || element?.sa_material_instance_id;
        if(id && definitions.has(String(id)))return definitions.get(String(id));
        return element?.sa_material_id ? {id:String(element.sa_material_id),baseMaterialId:String(element.sa_material_id),uniforms:{}} : null;
    }

    // Mirror Light Manager's per-element texture_name assignment resolver.
    // Only unassigned/missing references fall back to the source default;
    // the receiver's selected texture must never influence linked geometry.
    function textureMeshTexture(model, element) {
        const records=model.textures||[];
        const reference=element?.texture_name?String(element.texture_name):'';
        let record=reference?['uuid','id','name','path'].map(key=>records.find(texture=>texture[key]===reference)).find(Boolean):null;
        record||=records.find(texture=>texture.use_as_default);
        if(!record)record=records.some(texture=>texture.render_mode==='layered')
            ? [...records].reverse().find(texture=>texture.visible!==false):records[0];
        if(record&&record.pbr_channel&&record.pbr_channel!=='color'&&record.group)
            record=records.find(texture=>texture.group===record.group&&texture.pbr_channel==='color')||record;
        return record||null;
    }

    function updateTextureMeshGeometry(geometry, record, model, textureRecord, pixels, THREE) {
        const width=Number(textureRecord?.uv_width||model.resolution?.width)||16;
        const height=Number(textureRecord?.uv_height||model.resolution?.height)||16;
        const positions=[],uvs=[],normals=[],indices=[],ranges=[];
        const scale=vector(record.scale,[1,1,1]),pivot=vector(record.local_pivot,[0,0,0]);
        const quad=(points,coords,normal,reverse=false)=>{
            const start=positions.length/3,indexStart=indices.length;
            for(let i=0;i<4;i++){
                positions.push(...points[i].map((value,axis)=>value*scale[axis]+pivot[axis]));
                uvs.push(...coords[i]);normals.push(...normal);
            }
            indices.push(...(reverse?[0,2,1,0,3,2]:[0,1,2,0,2,3]).map(i=>start+i));
            ranges.push({start:indexStart,count:6,faceKey:String(ranges.length),materialIndex:0,textureSize:[width,height]});
        };
        const corners=[[-width,0,0],[-width,0,height],[0,0,height],[0,0,0]];
        const frontUv=[[1,1],[1,0],[0,0],[0,1]];
        quad(corners,frontUv,[0,1,0]);
        quad(corners.map(([x,y,z])=>[x,-1,z]),frontUv,[0,-1,0],true);
        if(pixels?.width&&pixels?.height){
            const w=pixels.width,h=pixels.height;
            const solid=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&pixels.data[(y*w+x)*4+3]>140;
            const edge=(sx,sy,ex,ey,dir)=>{
                const points=[[-sx*width/w,0,sy*height/h],[-sx*width/w,-1,sy*height/h],[-ex*width/w,-1,ey*height/h],[-ex*width/w,0,ey*height/h]];
                const vertical=sx===ex;
                if(vertical){sx-=.1*dir;ex-=.4*dir;sy+=.1;ey-=.1;}
                else{sy+=.1*dir;ey+=.4*dir;sx+=.1;ex-=.1;}
                quad(points,[[ex/w,1-sy/h],[ex/w,1-ey/h],[sx/w,1-ey/h],[sx/w,1-sy/h]],vertical?[-dir,0,0]:[0,0,-dir],dir!==1);
            };
            for(let y=0;y<h;y++)for(let x=0;x<=w;x++)if(solid(x-1,y)!==solid(x,y))edge(x,y,x,y+1,solid(x-1,y)?1:-1);
            for(let x=0;x<w;x++)for(let y=0;y<=h;y++)if(solid(x,y-1)!==solid(x,y))edge(x,y,x+1,y,solid(x,y-1)?-1:1);
        }
        geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
        geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
        geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
        geometry.setIndex(indices);
        geometry.userData.saLogicalFaceRanges=ranges;
        geometry.computeBoundingBox();geometry.computeBoundingSphere();
        return geometry;
    }

    function linkedTextureReferences(model, defaultTextureKey, extraTextureKeys=[]) {
        const records=[...(model.textures||[]),...(model.lightflow_terrain?.textures||[])];
        const references=new Set();
        for(const section of terrainSections(model))for(const material of section.terrain_materials){
            if(material.map!=null&&material.map!=='')references.add(String(material.map));
            if(typeof material.mer==='string'&&material.mer)references.add(material.mer);
        }
        if(defaultTextureKey!==undefined)references.add(defaultTextureKey);
        for(const key of extraTextureKeys)references.add(String(key));
        for(const element of model.elements||[])if(['cube','mesh','billboard'].includes(element.type||'cube'))for(const face of Object.values(element.faces||{})){
            if(face?.texture!==null&&face?.texture!==false&&face?.texture!==undefined)references.add(String(face.texture));
        }
        for(const element of model.elements||[])if(element.type==='texture_mesh'){
            const texture=textureMeshTexture(model,element);
            if(texture)references.add(String(records.indexOf(texture)));
        }
        const definitions=sourceMaterialDefinitions(model),usedDefinitions=new Set();
        for(const element of model.elements||[]){
            for(const face of [null,...Object.keys(element.faces||{})]){
                const definition=linkedMaterialDefinition(element,face,definitions);
                if(definition)usedDefinitions.add(definition);
            }
        }
        for(const definition of usedDefinitions)for(const uniform of Object.values(definition.uniforms||definition.uniformOverrides||{})){
            const id=uniform?.texture_uuid||uniform?.textureUuid;
            if(id)references.add(String(id));
        }
        const usedGroups=new Set();
        records.forEach((record,index)=>{
            if(references.has(String(index))||references.has(String(record.uuid||record.id))){
                if(record.group)usedGroups.add(String(record.group));
            }
        });
        const materialGroups=new Set((model.texture_groups||[]).filter(group=>group.is_material&&usedGroups.has(String(group.uuid))).map(group=>String(group.uuid)));
        records.forEach((record,index)=>{if(materialGroups.has(String(record.group)))references.add(String(index));});
        return references;
    }

    // Detached adapters reuse the native PBR bridge without adding source
    // textures/groups to the receiver's project-wide Blockbench registries.
    function linkedTextureBindings(model, textureInfos) {
        const bindings=new Map(),groups=new Map(),members=new Map(),byInfo=new Map();
        for(const record of model.texture_groups||[]){
            const id=String(record.uuid);
            members.set(id,[]);
            groups.set(id,{...record,getTextures:()=>members.get(id)});
        }
        for(const info of new Set(textureInfos.values())){
            // Native Texture.getOwnMaterial() starts with alphaTest=0. Keep
            // that metadata on detached textures so Shader Architect derives
            // the same coverage floor instead of its missing-value fallback.
            const record=info.record,ownMaterial={map:info.texture,alphaTest:0};
            // Detached bindings are not native Texture instances, so the host
            // Canvas.getRenderSide() cannot read their explicit side override.
            if(record.render_sides==='front')ownMaterial.side=0;
            else if(record.render_sides==='back')ownMaterial.side=1;
            else if(record.render_sides==='double')ownMaterial.side=2;
            const binding={...record,texture:info.texture,sa_source_format:String(model.meta?.model_format||''),
                uv_width:Number(record.uv_width||model.resolution?.width||16),
                uv_height:Number(record.uv_height||model.resolution?.height||16),
                getOwnMaterial:()=>ownMaterial,
                getGroup:()=>groups.get(String(record.group))||null};
            const groupMembers=members.get(String(record.group));
            if(groupMembers)groupMembers.push(binding);
            byInfo.set(info,binding);
        }
        for(const [key,info] of textureInfos)bindings.set(key,byInfo.get(info));
        return bindings;
    }

    function normalizePose(input) {
        const pose=plain(input)?input:{};
        const mode=POSE_MODES.has(pose.mode)?pose.mode:'additive';
        return {
            mode,
            position:vector(pose.position,[0,0,0]),
            rotation:vector(pose.rotation,[0,0,0]),
            scale:vector(pose.scale,[1,1,1])
        };
    }

    function portablePathAPI() {
        const splitRoot = input => {
            const path=String(input||'').replace(/\\/g,'/');
            const drive=/^[A-Za-z]:\//.exec(path);
            const unc=/^\/\/[^/]+\/[^/]+(?:\/|$)/.exec(path);
            const root=drive?.[0]||unc?.[0]||(path.startsWith('/')?'/':'');
            return {root:unc&&!root.endsWith('/')?root+'/':root,parts:path.slice(root.length).split('/').filter(Boolean)};
        };
        const normalize=input=>{
            const {root,parts}=splitRoot(input),stack=[];
            for(const part of parts){if(part==='.')continue;if(part==='..'&&stack.length&&stack.at(-1)!=='..')stack.pop();else if(part==='..'&&!root)stack.push(part);else if(part!=='..')stack.push(part);}
            return root+stack.join('/')||'.';
        };
        const resolve=(...items)=>{
            let current='';
            for(const item of items){const value=String(item||'').replace(/\\/g,'/');if(!value)continue;current=splitRoot(value).root||!current?value:(current.replace(/\/$/,'')+'/'+value);}
            if(!splitRoot(current).root)throw new Error('An absolute .bbmodel path is required.');
            return normalize(current);
        };
        const dirname=input=>{const value=normalize(input),{root}=splitRoot(value);if(value===root)return root;const index=value.lastIndexOf('/');return index<root.length-1?root:value.slice(0,index)||root;};
        const parse=input=>({root:splitRoot(input).root});
        const relative=(from,to)=>{
            const a=splitRoot(resolve(from)),b=splitRoot(resolve(to));
            if(a.root.toLowerCase()!==b.root.toLowerCase())return resolve(to);
            const equal=(x,y)=>a.root==='/'?x===y:x.toLowerCase()===y.toLowerCase();
            let shared=0;while(shared<a.parts.length&&shared<b.parts.length&&equal(a.parts[shared],b.parts[shared]))shared++;
            return [...a.parts.slice(shared).map(()=>'..'),...b.parts.slice(shared)].join('/');
        };
        return {normalize,resolve,dirname,parse,relative};
    }

    const multiplyQuat = (a,b) => [
        a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],
        a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
        a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],
        a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]
    ];
    function quaternionFromDegrees(degrees, order='XYZ') {
        const angles=vector(degrees,[0,0,0]).map(value=>value*Math.PI/360);
        const axis={X:[Math.sin(angles[0]),0,0,Math.cos(angles[0])],Y:[0,Math.sin(angles[1]),0,Math.cos(angles[1])],Z:[0,0,Math.sin(angles[2]),Math.cos(angles[2])]};
        let result=[0,0,0,1];
        for(const letter of /^[XYZ]{3}$/.test(order)&&new Set(order).size===3?order:'XYZ') result=multiplyQuat(result,axis[letter]);
        return result;
    }
    function resolveGroupPose(sourceGroup, poseInput, eulerOrder='XYZ') {
        if (!plain(sourceGroup)) throw new Error('A source group is required.');
        const pose=normalizePose(poseInput);
        const pivot=vector(sourceGroup.origin,[0,0,0]);
        const baseRotation=vector(sourceGroup.rotation,[0,0,0]);
        const baseScale=vector(sourceGroup.scale,[1,1,1]);
        if (pose.mode==='absolute') return {
            pivot,
            position:pose.position,
            quaternion:quaternionFromDegrees(pose.rotation,eulerOrder),
            scale:pose.scale,
            mode:pose.mode
        };
        return {
            pivot,
            position:pivot.map((value,index)=>value+pose.position[index]),
            quaternion:multiplyQuat(quaternionFromDegrees(baseRotation,eulerOrder),quaternionFromDegrees(pose.rotation,eulerOrder)),
            scale:baseScale.map((value,index)=>value*pose.scale[index]),
            mode:pose.mode
        };
    }

    function normalizePoseSnapshot(value) {
        if(!plain(value)||value.version!==1||!plain(value.groups)||Object.keys(value.groups).length>512)throw new Error('Invalid linked pose snapshot');
        const groups={};
        for(const[id,pose]of Object.entries(value.groups)){
            if(!id||id.length>128||['__proto__','constructor','prototype'].includes(id)||!plain(pose))throw new Error('Invalid pose bone');
            const entry={};
            for(const channel of ['position','rotation','scale']){
                const data=pose[channel];
                if(!Array.isArray(data)||data.length!==3||!data.every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e9))throw new Error('Invalid pose transform');
                entry[channel]=data.slice();
            }
            groups[id]=entry;
        }
        return {version:1,groups};
    }
    function groupLocalOrigin(group,byId) {
        const parent=byId.get(group.parentId);
        return group.origin.map((value,i)=>value-(parent?.origin[i]||0));
    }
    function uniquePoseIndex(items,keyFor) {
        const index=new Map();
        for(const item of items){
            const key=keyFor(item);
            index.set(key,index.has(key)?null:item);
        }
        return index;
    }
    function rigPosePaths(groups) {
        const paths=new Map();
        for(const group of groups)paths.set(group.id,[...(paths.get(group.parentId)||[]),group.name]);
        return paths;
    }
    function retargetRigPose(groups,pose,rotationFor) {
        const byId=new Map(groups.map(group=>[group.id,group])),paths=rigPosePaths(groups);
        const pathKey=path=>JSON.stringify(path),boneName=bone=>bone.path.at(-1);
        const targetPaths=uniquePoseIndex(groups,group=>pathKey(paths.get(group.id)));
        const targetNames=uniquePoseIndex(groups,group=>group.name);
        const posePaths=uniquePoseIndex(pose.bones,bone=>pathKey(bone.path));
        const poseNames=uniquePoseIndex(pose.bones,boneName);
        const matched=new Map(),used=new Set();
        for(const [path,group] of targetPaths){
            const bone=posePaths.get(path);
            if(group&&bone){matched.set(group,bone);used.add(bone);}
        }
        for(const [name,group] of targetNames){
            const bone=poseNames.get(name);
            if(group&&bone&&!matched.has(group)&&!used.has(bone))matched.set(group,bone);
        }
        const snapshot=Object.create(null);
        for(const [group,bone] of matched)snapshot[group.id]={
            position:groupLocalOrigin(group,byId).map((value,i)=>value+bone.offset[i]),
            rotation:rotationFor(bone.rotation),scale:bone.scale
        };
        return normalizePoseSnapshot({version:1,groups:snapshot});
    }
    function retargetLegacyPose(groups,data) {
        const byId=new Map(groups.map(group=>[group.id,group]));
        const names=uniquePoseIndex(groups,group=>group.name),compact=uniquePoseIndex(groups,group=>group.name.replace(/\s/g,''));
        const entries=new Map();
        for(const group of groups){
            const name=group.name,short=name.replace(/\s/g,'');
            if(names.get(name)===group&&Object.hasOwn(data,name))entries.set(group.id,data[name]);
            else if(compact.get(short)===group&&Object.hasOwn(data,short))entries.set(group.id,data[short]);
        }
        const snapshot=Object.create(null);
        for(const [id,entry] of entries){
            const group=byId.get(id),parentOffset=entries.get(group.parentId)?.offset;
            snapshot[id]={position:groupLocalOrigin(group,byId).map((value,i)=>value+(entry.offset?.[i]||0)-(parentOffset?.[i]||0)),
                rotation:Array.isArray(entry)?entry:entry.rotation,scale:group.scale};
        }
        return normalizePoseSnapshot({version:1,groups:snapshot});
    }
    const animationSupport=new WeakMap();
    function animationSupported(animation) {
        if(!plain(animation))return false;
        if(animationSupport.has(animation))return animationSupport.get(animation);
        let hasTransforms=false;
        for(const [id,animator] of Object.entries(animation?.animators||{})){
            if(id==='effects'||animator?.type&&animator.type!=='bone')continue;
            if(animator.rotation_global||animator.quaternion_interpolation)return false;
            for(const key of animator.keyframes||[]){
                if(!['position','rotation','scale'].includes(key.channel))continue;
                hasTransforms=true;
                if(!['linear','step','catmullrom','bezier'].includes(key.interpolation||'linear'))return false;
                if(!key.data_points?.length||key.data_points.some(point=>['x','y','z'].some(axis=>point[axis]!==undefined&&typeof point[axis]!=='string'&&!Number.isFinite(Number(point[axis])))))return false;
            }
        }
        animationSupport.set(animation,hasTransforms);return hasTransforms;
    }
    const legacyAnimationModels=new WeakMap();
    function normalizeLinkedAnimations(model,invertExpression) {
        const animations=Array.isArray(model?.animations)?model.animations:[];
        const version=Number.parseInt(model?.meta?.format_version??model?.meta?.format,10);
        if(!Number.isFinite(version)||version>=5)return animations;
        if(legacyAnimationModels.has(model))return legacyAnimationModels.get(model);
        const invert=value=>{
            if(typeof value==='number')return -value;
            if(value===''||value==='0')return value;
            if(Number.isFinite(Number(value)))return String(-Number(value));
            if(typeof invertExpression!=='function')throw new Error('Native Molang inversion is required for legacy linked animations.');
            return invertExpression(value);
        };
        const normalized=animations.map(animation=>({...animation,animators:Object.fromEntries(
            Object.entries(animation.animators||{}).map(([id,animator])=>[id,{...animator,keyframes:(animator.keyframes||[]).map(key=>{
                const axes=key.channel==='rotation'?['x','y']:key.channel==='position'?['x']:[];
                if(!axes.length)return key;
                const converted={...key,data_points:(key.data_points||[]).map(point=>{
                    const copy={...point};for(const axis of axes)if(copy[axis])copy[axis]=invert(copy[axis]);return copy;
                })};
                if(key.interpolation==='bezier')for(const field of ['bezier_left_value','bezier_right_value']){
                    if(Array.isArray(key[field]))converted[field]=key[field].map((value,index)=>axes.includes(['x','y','z'][index])?-value:value);
                }
                return converted;
            })}])
        )}));
        legacyAnimationModels.set(model,normalized);return normalized;
    }
    const animationTracks=new WeakMap();
    function linkedAnimationTime(state,animation,timelineTime=0){
        const clock=state.animation_locked?finite(state.animation_time):finite(timelineTime);
        const time=Math.max(0,clock+finite(state.animation_offset));
        const length=Math.max(0,finite(animation?.length));
        return length>0?(state.animation_loop&&time>length?time%length:Math.min(time,length)):time;
    }
    function sampleAnimationChannel(animation, groupId, channel, time) {
        const animator=animation?.animators?.[groupId];
        if(!animator || animator.type && animator.type!=='bone')return null;
        const defaultValue=channel==='scale'?[1,1,1]:[0,0,0];
        let tracks=animationTracks.get(animation);if(!tracks){tracks=new Map();animationTracks.set(animation,tracks);}
        const trackId=groupId+'\0'+channel;
        let keys=tracks.get(trackId);
        if(!keys){keys=(Array.isArray(animator.keyframes)?animator.keyframes:[])
            .filter(key=>key?.channel===channel&&Number.isFinite(Number(key.time))&&key.data_points?.length)
            .map(key=>({time:Number(key.time),single:key.data_points.length===1,value:['x','y','z'].map((axis,index)=>finite(key.data_points.at(-1)?.[axis],defaultValue[index])),incoming:['x','y','z'].map((axis,index)=>finite(key.data_points[0]?.[axis],defaultValue[index])),interpolation:key.interpolation||'linear'}))
            .sort((a,b)=>a.time-b.time);tracks.set(trackId,keys);}
        if(!keys.length)return null;
        if(time<keys[0].time)return keys[0].incoming;
        // Keep the first matching incoming key, including duplicates or near-exact
        // sampling, without scanning the same sorted track twice.
        let lo=0,hi=keys.length;
        while(lo<hi){const mid=(lo+hi)>>>1;if(time-keys[mid].time>=1e-9)lo=mid+1;else hi=mid;}
        const next=keys[lo];if(next&&Math.abs(next.time-time)<1e-9)return next.incoming;
        if(time>=keys.at(-1).time)return keys.at(-1).value;
        const nextIndex=lo,left=keys[nextIndex-1],right=keys[nextIndex];
        if(left.interpolation==='step')return left.value;
        const fraction=(time-left.time)/Math.max(1e-6,right.time-left.time);
        if(left.interpolation==='catmullrom'||right.interpolation==='catmullrom'){
            let before=keys[nextIndex-2],after=keys[nextIndex+1];
            if(animation.loop==='loop'&&keys.length>=3){before||=keys.at(-2);after||=keys[1];}
            const previous=before&&left.single?before.value:left.value,following=after&&right.single?after.incoming:right.incoming;
            return left.value.map((value,i)=>{
                const t=fraction,t2=t*t,t3=t2*t;
                return .5*((2*value)+(-previous[i]+right.incoming[i])*t+(2*previous[i]-5*value+4*right.incoming[i]-following[i])*t2+(-previous[i]+3*value-3*right.incoming[i]+following[i])*t3);
            });
        }
        return left.value.map((value,i)=>value+(right.incoming[i]-value)*fraction);
    }

    function reconcilePoses(manifest, poses) {
        const sourceGroups=new Set(manifest.groups.map(group=>group.id));
        const active={};
        const conflicts={};
        for(const [id,input] of Object.entries(plain(poses)?poses:{})) {
            const normalized=normalizePose(input);
            if(sourceGroups.has(id)) active[id]=normalized;
            else conflicts[id]={...normalized,reason:'group_removed'};
        }
        return {active,conflicts};
    }


    // Java resources are relative to the selected local pack, never downloaded
    // or taken from the receiver's texture selection.
    const JAVA_SIDES=['north','south','west','east','up','down'];
    const JAVA_GENERATED=new Set(['item/generated','item/handheld','item/handheld_rod','builtin/generated']);
    const javaSource=path=>/\.json$/i.test(path);
    const javaUUID=(type,index)=>`4c464a00-0000-4000-${type}-${String(index).padStart(12,'0')}`;
    const javaVector=(value,length)=>Array.isArray(value)&&value.length===length&&value.every(Number.isFinite);
    const javaText=bytes=>typeof bytes==='string'?bytes:new TextDecoder().decode(bytes);
    const javaSegment=value=>/^[-a-z0-9_.]+$/.test(value)&&!/^\.+$/.test(value)&&
        !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/.test(value);
    function javaResource(value,extension) {
        const parts=String(value||'').split(':');
        const [namespace,resource]=parts.length===1?['minecraft',parts[0]]:parts;
        if(parts.length>2||!javaSegment(namespace)||!resource||!resource.split('/').every(javaSegment))
            throw new Error(`Invalid Minecraft Java resource: ${value}`);
        return {namespace,resource:resource.replace(extension,'')};
    }
    function javaDefaultUV(side,[x,y,z],[X,Y,Z]) {
        return {north:[16-X,16-Y,16-x,16-y],south:[x,16-Y,X,16-y],west:[z,16-Y,Z,16-y],
            east:[16-Z,16-Y,16-z,16-y],up:[x,z,X,Z],down:[x,16-Z,X,16-z]}[side];
    }
    async function convertJavaModel(text,path,paths,{readFile,readAsset,hash}) {
        const normalized=paths.normalize(path).replace(/\\/g,'/');
        const pack=normalized.match(/^(.*\/assets)\/[^/]+\/models\//i)?.[1];
        const modelRoot=normalized.match(/^(.*)\/models\//i)?.[1];
        const looseDir=paths.dirname(path), revisions=[];
        const dependencies=new Set([canonicalPathKey(path,paths)]);
        const readResource=async(type,id,extension,reader)=>{
            const {namespace,resource}=javaResource(id,type==='models'?/\.json$/:/\.png$/);
            const relative=resource+extension;
            const candidates=pack?[paths.resolve(pack,namespace,type,relative)]:[
                ...(modelRoot?[paths.resolve(modelRoot,type,relative)]:[]),
                paths.resolve(looseDir,relative),paths.resolve(looseDir,type,relative),
                paths.resolve(looseDir,relative.split('/').pop())
            ];
            for(const candidate of new Set(candidates)){
                try{return {path:candidate,bytes:await reader(candidate)};}
                catch(error){if(error?.code&&!['ENOENT','ENOTDIR','ETIMEDOUT'].includes(error.code))throw error;}
            }
            throw Object.assign(new Error(`Missing Minecraft Java ${type==='models'?'parent':'texture'}: ${id}`),{code:'LF_JAVA_MISSING_RESOURCE'});
        };
        let raw=javaText(text), resolvedElements=null, generated=false;
        const textureLayers=[];
        for(let depth=0;;depth++){
            let current;
            try{current=JSON.parse(raw);}catch(_){throw new Error('The Minecraft Java model is not valid JSON.');}
            if(!plain(current)||(depth===0&&!('elements' in current||'parent' in current)))
                throw new Error('Choose a Minecraft Java model JSON (assets/.../models), not an item definition or blockstate.');
            if(Array.isArray(current.elements)&&resolvedElements===null)resolvedElements=current.elements;
            if(plain(current.textures))textureLayers.unshift(current.textures);
            if(!current.parent)break;
            const parent=javaResource(current.parent,/\.json$/);
            if(parent.namespace==='minecraft'&&JAVA_GENERATED.has(parent.resource)){generated=true;break;}
            if(parent.namespace==='minecraft'&&parent.resource==='builtin/entity')
                throw new Error('Minecraft Java built-in entity rendering is not supported by Scene Links.');
            if(depth>=31)throw new Error('Minecraft Java model parent chain is too deep.');
            let file;
            try{file=await readResource('models',current.parent,'.json',readFile);}
            catch(error){
                // When no local copy is supplied, the vanilla block/block
                // terminal supplies only display transforms, not geometry.
                if(error.code==='LF_JAVA_MISSING_RESOURCE'&&parent.namespace==='minecraft'&&parent.resource==='block/block')break;
                throw error;
            }
            const key=canonicalPathKey(file.path,paths);
            if(dependencies.has(key))throw new Error('Minecraft Java model parent cycle.');
            dependencies.add(key);
            raw=javaText(file.bytes);revisions.push([file.path,raw]);
        }
        const aliases=Object.assign(Object.create(null),...textureLayers);
        const textures=[], textureIndex=new Map(), elements=[];
        const getTexture=async value=>{
            const seen=new Set();
            while(typeof value==='string'&&value.startsWith('#')){
                if(seen.has(value))throw new Error(`Minecraft Java texture alias cycle: ${value}`);
                seen.add(value);
                const next=aliases[value.slice(1)];
                if(typeof next!=='string')throw new Error(`Missing Minecraft Java texture alias: ${value}`);
                value=next;
            }
            const {namespace,resource}=javaResource(value,/\.png$/);
            const key=`${namespace}:${resource}`;
            if(textureIndex.has(key))return textureIndex.get(key);
            const file=await readResource('textures',key,'.png',readAsset||readFile);
            if(readAsset){
                const bytes=new Uint8Array(file.bytes);
                if(bytes.length<24||![137,80,78,71,13,10,26,10].every((byte,i)=>bytes[i]===byte))
                    throw new Error(`Invalid Minecraft Java PNG texture: ${value}`);
                // Binary revisions detect texture-only edits on explicit refresh.
                if(hash)revisions.push([file.path,await hash(bytes)]);
            }
            const index=textures.length;
            const relative_path=paths.relative(looseDir,file.path).replace(/\\/g,'/');
            textures.push({uuid:javaUUID('8002',index),id:String(index),name:resource.split('/').pop()+'.png',path:file.path,
                relative_path,uv_width:16,uv_height:16});
            textureIndex.set(key,index);
            return index;
        };
        for(const [index,element] of (resolvedElements||[]).entries()){
            if(!plain(element)||!javaVector(element.from,3)||!javaVector(element.to,3)||!plain(element.faces))
                throw new Error(`Invalid Minecraft Java cube at element ${index+1}.`);
            const {from,to}=element, faces={}, rotation=[0,0,0];
            const origin=javaVector(element.rotation?.origin,3)?element.rotation.origin:[8,8,8];
            let rescale=false;
            if(plain(element.rotation)){
                const axis=['x','y','z'].indexOf(element.rotation.axis);
                if(axis>=0&&Number.isFinite(element.rotation.angle)){
                    rotation[axis]=element.rotation.angle;
                    rescale=element.rotation.rescale===true;
                }else if(!element.rotation.axis&&['x','y','z'].every(axis=>element.rotation[axis]===undefined||Number.isFinite(element.rotation[axis]))){
                    for(const [i,axis] of ['x','y','z'].entries())rotation[i]=element.rotation[axis]||0;
                    if(element.rotation.rescale)throw new Error('Multi-axis Minecraft Java cube rescale is not supported.');
                }else throw new Error(`Invalid Minecraft Java cube rotation at element ${index+1}.`);
            }
            for(const side of JAVA_SIDES){
                const face=element.faces[side];
                if(!plain(face))continue;
                const uv=javaVector(face.uv,4)?face.uv:javaDefaultUV(side,from,to);
                faces[side]={uv,rotation:face.rotation||0,texture:await getTexture(face.texture)};
            }
            if(Object.keys(faces).length)elements.push({type:'cube',name:element.name||`Cube ${index+1}`,
                uuid:javaUUID('8000',index),box_uv:false,from,to,origin,rotation,rescale,faces});
        }
        if(!resolvedElements&&generated){
            for(let i=0;i<5&&typeof aliases['layer'+i]==='string';i++){
                const index=await getTexture(aliases['layer'+i]);
                const thickness=1+i*0.002;
                elements.push({type:'texture_mesh',name:`Layer ${i}`,uuid:javaUUID('8001',i),texture_name:textures[index].uuid,
                    origin:[0,0,0],rotation:[90,180,0],scale:[1,thickness,1],local_pivot:[0,-8+thickness/2,-16],export:false});
            }
        }
        if(!elements.length)throw new Error('The Minecraft Java model has no supported cubes or generated item layers.');
        return {model:{meta:{format_version:'5.0',model_format:'java_block',box_uv:false},
            name:normalized.split('/').pop().replace(/\.json$/i,''),resolution:{width:16,height:16},textures,elements,outliner:elements.map(element=>element.uuid)},revisions};
    }

    function makeLinkReference(sourcePath, receiverPath, pathAPI) {
        if (!pathAPI?.resolve || !pathAPI?.relative || !pathAPI?.dirname || !pathAPI?.parse) throw new Error('A native path adapter is required.');
        const source=String(sourcePath||'');
        if (!/\.(?:bbmodel|json)$/i.test(source)) throw new Error('Choose a saved .bbmodel project or Minecraft Java model .json.');
        const receiver=String(receiverPath||'');
        if(!pathAPI.parse(source).root&&!receiver)throw new Error('Save the receiving project before using a relative source path.');
        const absolute=receiver?pathAPI.resolve(pathAPI.dirname(pathAPI.resolve(receiver)),source):pathAPI.resolve(source);
        const sameRoot=receiver&&pathAPI.parse(absolute).root.toLowerCase()===pathAPI.parse(pathAPI.resolve(receiver)).root.toLowerCase();
        const relative=sameRoot?pathAPI.relative(pathAPI.dirname(pathAPI.resolve(receiver)),absolute):'';
        return {version:VERSION,sourcePath:relative&&relative!==absolute?relative.replace(/\\/g,'/'):null,absoluteFallback:absolute,portable:!!relative};
    }
    function resolveLinkReference(link, receiverPath, pathAPI) {
        if (!plain(link)) throw new Error('A link reference is required.');
        const receiver=String(receiverPath||'');
        if(link.sourcePath&&receiver) return pathAPI.resolve(pathAPI.dirname(pathAPI.resolve(receiver)),link.sourcePath);
        return link.absoluteFallback || null;
    }

    function canonicalPathKey(resolved, pathAPI) {
        if(!resolved)return null;
        const normalized=pathAPI.normalize(resolved).replace(/\\/g,'/');
        return /^[A-Za-z]:\//.test(normalized)||normalized.startsWith('//')?normalized.toLowerCase():normalized;
    }
    function sourceCacheKey(link, receiverPath, pathAPI) {
        return canonicalPathKey(resolveLinkReference(link,receiverPath,pathAPI),pathAPI);
    }

    function rebaseLinkReference(link, receiverPath, destination, pathAPI, confirmedPath) {
        if(!destination)return link;
        const directoryKey=file=>file&&canonicalPathKey(pathAPI.dirname(file),pathAPI);
        if(link.sourcePath&&directoryKey(receiverPath)===directoryKey(destination))return link;
        const source=confirmedPath||resolveLinkReference(link,receiverPath,pathAPI);
        if(!source)return link;
        const rebased=makeLinkReference(source,destination,pathAPI);
        if(!confirmedPath&&rebased.sourcePath&&link.absoluteFallback)rebased.absoluteFallback=link.absoluteFallback;
        return {...link,...rebased};
    }

    async function readLinkedFile(link, receiverPath, pathAPI, readFile) {
        const resolved=resolveLinkReference(link,receiverPath,pathAPI);
        if(!resolved)return {status:'missing',path:null};
        let readError;
        const candidates=[resolved];
        if(link.absoluteFallback&&canonicalPathKey(link.absoluteFallback,pathAPI)!==canonicalPathKey(resolved,pathAPI))candidates.push(link.absoluteFallback);
        for(const candidate of candidates){
            try{return {status:'ready',path:candidate,bytes:await readFile(candidate),usedFallback:candidate!==resolved};}
            catch(error){
                // A stale relative path may be a directory or inaccessible while
                // the original absolute source remains readable. Try both paths.
                if(!readError||['ENOENT','ENOTDIR'].includes(readError.error?.code))readError={error,path:candidate};
            }
        }
        const error=readError?.error;
        if(['ENOENT','ENOTDIR'].includes(error?.code))return {status:'missing',path:resolved};
        return {status:'read_error',path:readError?.path||resolved,message:String(error?.message||error)};
    }

    async function readLinkedSource(link, receiverPath, pathAPI, io, hash) {
        if(typeof io?.readFile!=='function'||typeof hash!=='function') throw new Error('File and revision adapters are required.');
        const file=await readLinkedFile(link,receiverPath,pathAPI,io.readFile);
        if(file.status!=='ready')return file;
        const {bytes,path:actualPath,usedFallback}=file;
        const text=typeof bytes==='string'?bytes:new TextDecoder().decode(bytes);
        try {
            const java=javaSource(actualPath)?await convertJavaModel(text,actualPath,pathAPI,{...io,hash}):null;
            let model=java?.model||parseBBModel(text);
            if (io.prepareModel) model=await io.prepareModel(model);
            const manifest=inspectBBModel(model);
            if(!manifest.canLink)return {status:'incompatible',path:actualPath,manifest,message:'Source group or element identifiers are ambiguous.'};
            return {status:'ready',path:actualPath,cacheKey:canonicalPathKey(actualPath,pathAPI),usedFallback,revision:await hash(java?JSON.stringify([text,...java.revisions]):text),manifest,model};
        } catch(error) {
            return {status:'incompatible',path:actualPath,message:String(error?.message||error)};
        }
    }

    function bundleFileName(name) {
        let clean=String(name||'').split(/[\\/]/).pop().replace(/[<>:"|?*\x00-\x1f]/g,'_')
            .trim().replace(/[. ]+$/g,'');
        if(clean.length>120){
            const extension=clean.match(/\.[a-z0-9]{1,12}$/i)?.[0]||'';
            clean=clean.slice(0,120-extension.length)+extension;
        }
        return !clean||/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(clean)
            ? '_'+(clean||'Scene') : clean;
    }

    async function buildSceneBundle(rootModel, rootPath, rootName, paths, {readProject,readAsset,prepareModel,digest,checkActive=()=>{}}) {
        checkActive();
        const entries=new Map(),projects=new Map(),assets=new Map(),issues=[],external=[];
        const root={model:parseBBModel(JSON.parse(JSON.stringify(rootModel))),source:rootPath,
            path:bundleFileName(String(rootName||'Scene').replace(/\.bbmodel$/i,''))+'.bbmodel'};
        const queue=[root];
        if(rootPath)projects.set(canonicalPathKey(rootPath,paths),root);
        const archivePaths=portablePathAPI();
        const relative=(from,to)=>archivePaths.relative(archivePaths.dirname('/'+from),'/'+to);
        const read=async path=>{
            checkActive();
            return projects.get(canonicalPathKey(path,paths))||{text:await readProject(path)};
        };
        for(const project of queue){
            checkActive();
            const packStack=project.model.mcstructure_resource_pack_stack_json;
            let packs=[];
            try{packs=JSON.parse(packStack||'[]');}catch(_){/* Preserve the original stack for native recovery. */}
            if(Array.isArray(packs))for(const id of new Set(packs)){
                if(typeof id==='string'&&/^[\w.-]+$/.test(id))external.push({kind:'pack',project:project.path,id});
            }
            if(project.model.mcstructure_resource_pack_path){
                if(!external.some(item=>item.kind==='pack'&&item.project===project.path)){
                    external.push({kind:'pack',project:project.path,id:bundleFileName(project.model.mcstructure_resource_pack_path)});
                }
                delete project.model.mcstructure_resource_pack_path;
            }
            for(const node of project.model.elements||[]){
                if(node.type===SCENE_TEXT_TYPE&&/^local-[a-f\d]{40}$/.test(node.scene_text?.font)){
                    const name=typeof node.scene_text.fontName==='string'&&node.scene_text.fontName.trim();
                    external.push({kind:'font',project:project.path,owner:node.name||node.uuid,id:node.scene_text.font,
                        ...(name?{name:bundleFileName(name)}:{})});
                }
                if(node.type!=='lightflow_scene_instance'||!node.source_link)continue;
                try{
                    const reference=JSON.parse(node.source_link);
                    const snapshot=node.source_revision_snapshot&&JSON.parse(node.source_revision_snapshot);
                    const pinned=snapshot?.revision===node.source_revision_pin?snapshot:null;
                    const result=pinned?{status:'ready',path:resolveLinkReference(reference,project.source,paths)}:
                        await readLinkedFile(reference,project.source,paths,read);
                    checkActive();
                    if(result.status!=='ready'||!result.path)throw new Error(result.path||node.name||node.uuid);
                    const key=canonicalPathKey(result.path,paths)+(pinned?'#'+pinned.revision:'');
                    let target=projects.get(key);
                    if(!target){
                        const java=javaSource(result.path);
                        const converted=java&&!pinned?await convertJavaModel(result.bytes.text,result.path,paths,{readFile:readProject,readAsset}):null;
                        if(!pinned&&node.source_revision_pin&&digest){
                            const sourceText=converted?JSON.stringify([result.bytes.text,...converted.revisions]):result.bytes.text;
                            if(await digest(new TextEncoder().encode(sourceText))!==node.source_revision_pin)throw Error('Pinned source revision unavailable.');
                        }
                        const model=pinned?parseBBModel(pinned.model):converted?.model||parseBBModel(result.bytes.text);
                        // Skin presets need reconstructed geometry for validation.
                        // Archive the native source so Blockbench can still edit it as a Skin.
                        const inspectionModel=prepareModel?await prepareModel(model):model;
                        checkActive();
                        if(!inspectBBModel(inspectionModel).canLink)throw new Error(result.path);
                        target={model,source:result.path,path:`scene-links/${queue.length}-${bundleFileName(java?result.path.replace(/\.json$/i,'.bbmodel'):result.path)}`};
                        projects.set(key,target);
                        queue.push(target);
                    }
                    node.source_link=JSON.stringify({version:VERSION,sourcePath:relative(project.path,target.path),absoluteFallback:null,portable:true});
                    if(pinned){delete node.source_revision_snapshot;delete node.source_revision_pin;}
                }catch(error){
                    checkActive();
                    issues.push({kind:'link',project:project.path,owner:node.name||node.uuid||'Scene Link',detail:error.message});
                }
            }
            const textures=project.model.textures||[],textureNames=new Set(),texturePaths=new Map();
            for(const texture of textures){
                for(const key of ['uuid','id','name'])if(texture[key])textureNames.add(texture[key]);
                if(texture.path&&!texturePaths.has(texture.path))texturePaths.set(texture.path,texture.uuid||texture.id||texture.name);
            }
            for(const node of project.model.elements||[]){
                const name=node.texture_name;
                if(node.type==='texture_mesh'&&!textureNames.has(name)&&texturePaths.get(name))node.texture_name=texturePaths.get(name);
            }
            for(const texture of [...textures,...(project.model.lightflow_terrain?.textures||[])]){
                const pathsToTry=[texture.relative_path,texture.path,texture.source]
                    .filter(value=>typeof value==='string'&&value&&!/^(?:data:|blob:|https?:)/i.test(value));
                const embedded=typeof texture.source==='string'&&texture.source.startsWith('data:');
                if(!embedded&&pathsToTry.length){
                    let packed;
                    for(const candidate of pathsToTry){
                        checkActive();
                        try{
                            const file=project.source?paths.resolve(paths.dirname(project.source),candidate):paths.resolve(candidate);
                            const key=canonicalPathKey(file,paths);
                            packed=assets.get(key);
                            if(!packed){
                                const bytes=await readAsset(file);
                                checkActive();
                                packed=`textures/${assets.size+1}-${bundleFileName(file)}`;
                                assets.set(key,packed);entries.set(packed,bytes);
                            }
                            break;
                        }catch(_){checkActive();/* Try the original absolute texture path. */}
                    }
                    checkActive();
                    if(!packed){
                        issues.push({kind:'texture',project:project.path,owner:texture.name||bundleFileName(pathsToTry[0])});
                        continue;
                    }
                    texture.relative_path=relative(project.path,packed);
                    delete texture.source;
                }else if(!embedded&&texture.source){
                    issues.push({kind:'texture',project:project.path,owner:texture.name||'Texture'});
                    continue;
                }else delete texture.relative_path;
                delete texture.path;
            }
            entries.set(project.path,JSON.stringify(project.model));
        }
        checkActive();
        if(issues.length){
            const detail=issues.map(issue=>[issue.project,issue.owner].join(' → ')+(issue.detail?'\n'+issue.detail:''));
            throw Object.assign(new Error(detail.join('\n\n')),{code:'LF_SCENE_BUNDLE_DEPENDENCIES',issues,external});
        }
        if(digest){
            const files=[];
            for(const [path,content] of entries){
                const bytes=typeof content==='string'?new TextEncoder().encode(content):content;
                const sha256=await digest(bytes);
                checkActive();
                files.push({path,byteLength:bytes.byteLength,sha256});
            }
            entries.set('scene-bundle.json',JSON.stringify({version:1,root:root.path,files,external},null,2));
        }
        return {entries,root:root.path,projectCount:queue.length,external};
    }

    function sourceDisplayStatus(previousRevision, readResult) {
        if(readResult?.status!=='ready')return readResult?.status||'missing';
        if(previousRevision&&previousRevision!==readResult.revision)return 'changed';
        return 'ready';
    }

    async function snapshotPinnedScene(result, paths, readAsset, encode) {
        const model=JSON.parse(JSON.stringify(result.model));
        const packed=new Map();
        const pathsToIds=new Map((model.textures||[]).filter(texture=>texture.path).map(texture=>[texture.path,texture.uuid||texture.id||texture.name]));
        for(const node of model.elements||[])if(node.type==='texture_mesh'&&pathsToIds.has(node.texture_name))node.texture_name=pathsToIds.get(node.texture_name);
        let bytes=0;
        for(const texture of [...(model.textures||[]),...(model.lightflow_terrain?.textures||[])]){
            if(typeof texture.source==='string'&&texture.source.startsWith('data:')){
                delete texture.path;delete texture.relative_path;continue;
            }
            const candidates=[texture.relative_path,texture.path,texture.source].filter(value=>typeof value==='string'&&value&&!/^(?:https?:|blob:|data:)/i.test(value));
            let embedded;
            for(const candidate of candidates){
                const file=paths.resolve(paths.dirname(result.path),candidate);
                if(packed.has(file)){embedded=packed.get(file);break;}
                let data;
                try{data=await readAsset(file);}catch(_){continue;}
                bytes+=data.byteLength;
                if(bytes>16*1024*1024)throw Error('The pinned texture data exceeds 16 MiB.');
                embedded=await encode(data,file);packed.set(file,embedded);break;
            }
            if(!embedded&&(candidates.length||texture.source))throw Error(texture.name||'A texture could not be pinned.');
            if(embedded)texture.source=embedded;
            delete texture.path;delete texture.relative_path;
        }
        const snapshot=JSON.stringify({revision:result.revision,model});
        if(snapshot.length>32*1024*1024)throw Error('The pinned Scene Link exceeds 32 MiB.');
        return snapshot;
    }

    function compareDesignerRevisions(previous,next){
        const before=sceneDefinition(previous),after=sceneDefinition(next);
        const canonical=value=>JSON.stringify(value,(_,entry)=>plain(entry)
            ?Object.fromEntries(Object.keys(entry).sort().map(key=>[key,entry[key]])):entry);
        const compare=(oldItems=[],newItems=[],key,display,signature)=>{
            const old=new Map(oldItems.map(item=>[key(item),item]));
            const current=new Map(newItems.map(item=>[key(item),item]));
            return {
                added:[...current].filter(([id])=>!old.has(id)).map(([,item])=>display(item)),
                removed:[...old].filter(([id])=>!current.has(id)).map(([,item])=>display(item)),
                changed:[...current].filter(([id,item])=>old.has(id)&&signature(old.get(id))!==signature(item)).map(([,item])=>display(item))
            };
        };
        return {
            controls:compare(before?.properties,after?.properties,p=>p.id,p=>p.name||p.id,canonical),
            bindings:compare(before?.bindings,after?.bindings,b=>b.target+'|'+b.channel,b=>b,b=>b.expr)
        };
    }
    function compareSourceRevisions(previous, next) {
        const afterGroups=new Map(next.manifest.groups.map(group=>[group.id,group]));
        const beforeGroups=previous?.manifest.groups||[];
        const elements=new Set((next.model.elements||[]).map(node=>node.uuid));
        const textureState=model=>[model?.textures,model?.lightflow_terrain?.textures].map(list=>(list||[]).map(texture=>
            [texture.uuid||texture.id||texture.name,texture.path,texture.source,texture.flipbook,texture.frame_time,texture.frame_order]));
        return {
            missingGroups:beforeGroups.filter(group=>!afterGroups.has(group.id)).map(group=>group.name),
            renamedGroups:beforeGroups.filter(group=>afterGroups.has(group.id)&&afterGroups.get(group.id).name!==group.name)
                .map(group=>`${group.name} → ${afterGroups.get(group.id).name}`),
            missingSlots:(previous?.model.elements||[]).filter(node=>node.type==='locator'&&!elements.has(node.uuid)).map(node=>node.name),
            materialsChanged:!!previous&&(previous.model.sa_material_instances_json!==next.model.sa_material_instances_json||
                JSON.stringify((previous.model.elements||[]).map(node=>[node.uuid,node.sa_material_instance_id]).filter(([,id])=>id))!==
                JSON.stringify((next.model.elements||[]).map(node=>[node.uuid,node.sa_material_instance_id]).filter(([,id])=>id))),
            texturesChanged:!!previous&&JSON.stringify(textureState(previous.model))!==JSON.stringify(textureState(next.model)),
            designer:previous?compareDesignerRevisions(previous.model,next.model):null
        };
    }

    // The passport keeps the exact font ID for relinking. People need a file
    // name, not one opaque 40-character fingerprint per text layer.
    function sceneBundleResources(external, es) {
        if (!Array.isArray(external)) return [];
        const names = new Map(), resources = new Map();
        const clean = value => value.split(/[\\/]/).pop().replace(/[^\p{L}\p{M}\p{N} ._()+-]/gu,'').trim().slice(0,120);
        for (const item of external) {
            if (!item || typeof item.id !== 'string') continue;
            const {kind,id} = item;
            if (kind === 'font' ? !/^local-[a-f\d]{40}$/.test(id) : kind !== 'pack') continue;
            const key = kind + ':' + id;
            if (resources.has(key)) continue;
            const name = kind === 'font' && typeof item.name === 'string' ? clean(item.name) : '';
            if (name) names.set(name, (names.get(name)||0) + 1);
            resources.set(key, {kind,id,name});
        }
        if (!resources.size) return [];
        const items = [...resources.values()];
        const rows = items.slice(0,8).map(({kind,id,name})=>{
            if (kind !== 'font') return 'Pack: ' + clean(id);
            const tag = id.slice(6,14);
            return (es ? 'Fuente: ' : 'Font: ') + (name ? name + (names.get(name)>1 ? ' · ' + tag : '') : tag);
        });
        if (items.length > rows.length) rows.push('+' + (items.length - rows.length) + ' · scene-bundle.json');
        if (items.some(item=>item.kind==='font')) rows.push(es
            ? 'Importa los archivos originales desde «Biblioteca de fuentes». Sin ellos, el texto se verá en Sans Serif.'
            : 'Import the original files in Font Library. Otherwise, the text uses Sans Serif.');
        return rows;
    }

    async function verifySceneBundle(zip, digest) {
        const index=zip.file('scene-bundle.json');
        if(!index)throw Error('scene-bundle.json');
        const passport=JSON.parse(await index.async('string'));
        if(passport.version!==1||!Array.isArray(passport.files))throw Error('scene-bundle.json');
        const verified=new Set();
        for(const record of passport.files){
            const path=record?.path;
            if(typeof path!=='string'||path==='scene-bundle.json'||/[\\:\x00-\x1f]/.test(path)||
                path.split('/').some(part=>!part||part==='.'||part==='..')||verified.has(path))throw Error('scene-bundle.json');
            const entry=zip.file(path);
            if(!entry||(entry.unsafeOriginalName&&entry.unsafeOriginalName!==path))throw Error(path);
            const bytes=await entry.async('uint8array');
            if(bytes.byteLength!==record.byteLength||await digest(bytes)!==record.sha256)throw Error(path);
            verified.add(path);
        }
        if(typeof passport.root!=='string'||!passport.root.endsWith('.bbmodel')||!verified.has(passport.root)||
            Object.values(zip.files).some(entry=>!entry.dir&&entry.name!=='scene-bundle.json'&&!verified.has(entry.name)))throw Error('scene-bundle.json');
        return passport;
    }

    function detectReferenceCycle(edges, start) {
        const visiting=new Set(),visited=new Set(),path=[];
        const walk=id=>{
            if(visiting.has(id)) return [...path.slice(path.indexOf(id)),id];
            if(visited.has(id)) return null;
            visiting.add(id);path.push(id);
            for(const child of edges[id]||[]) {const cycle=walk(child);if(cycle)return cycle;}
            path.pop();visiting.delete(id);visited.add(id);return null;
        };
        return walk(start);
    }


    // Small expression grammar. No host object access or dynamic code evaluation.
    const sceneFunctions = new Map(Object.entries({
        min:Math.min,max:Math.max,abs:Math.abs,floor:Math.floor,ceil:Math.ceil,round:Math.round,
        sin:x=>Math.sin(x*Math.PI/180),cos:x=>Math.cos(x*Math.PI/180),
        clamp:(x,a,b)=>Math.max(a,Math.min(x,b)),lerp:(a,b,t)=>a+(b-a)*t
    }));
    const sceneTextureEnvironment=Symbol('Scene Link texture lookup');
    function sceneTextureCatalog(textures=[]){
        const byId=new Map(),byName=new Map(),byStem=new Map();
        const key=value=>String(value??'').trim().toLowerCase();
        const stem=value=>key(value).replace(/\.(?:png|jpe?g|webp|gif|tga|bmp)$/, '');
        const add=(map,id,entry)=>{if(id){if(!map.has(id))map.set(id,[]);map.get(id).push(entry);}};
        const entries=[];
        for(const [index,texture] of (Array.isArray(textures)?textures:[]).entries()){
            if(!texture)continue;
            const id=String(texture.uuid||texture.id||index),name=String(texture.name||id);
            if(!id||/['"\r\n]/.test(id))continue;
            const entry={id,name,reference:'source:'+id,texture,duplicate:false};
            entries.push(entry);
            add(byId,key(id),entry);add(byName,key(name),entry);add(byStem,stem(name),entry);
        }
        for(const entry of entries)entry.duplicate=byName.get(key(entry.name))?.length>1;
        return {entries,resolve(value){
            if(typeof value!=='string'||!value.trim())throw Error('Enter a texture name or UUID.');
            const id=key(value),exactId=byId.get(id.replace(/^source:/,''));
            const matches=exactId||byName.get(id)||(!id.includes('.')?byStem.get(id):null)||[];
            if(matches.length>1)throw Error('Duplicate texture name or ID: '+value+' — choose a texture by UUID.');
            if(!matches.length)throw Error('Texture not found in the source project: '+value);
            return matches[0].reference;
        }};
    }
    function sceneTextureArgument(source,position){
        const before=String(source).slice(0,position),after=String(source).slice(position);
        const argument=before.match(/(?:^|[^\w.])texture\s*\(\s*(?:'([^']*)|"([^"]*)|())$/);
        if(!argument)return null;
        const begin=argument.index+argument[0].indexOf('texture');
        let activeQuote='';
        for(const char of before.slice(0,begin)){
            if(activeQuote===char)activeQuote='';
            else if(!activeQuote&&(char==="'"||char==='"'))activeQuote=char;
        }
        if(activeQuote)return null;
        const [,single,double,empty]=argument;
        const quote=double!==undefined?'"':"'",fragment=single??double??empty??'';
        const existingQuote=empty===undefined&&after.startsWith(quote);
        const suffix=existingQuote?'':quote+(/^\s*\)/.test(after)?'':')');
        return {fragment,overlap:fragment.length,insert:id=>(empty!==undefined?quote:'')+id+suffix};
    }
    function sceneExpressionSuggestions(def,source,position,axis=false,catalog){
        const before=String(source).slice(0,position);
        const argument=catalog&&sceneTextureArgument(source,position);
        if(argument){
            const needle=argument.fragment.trim().toLowerCase();
            return catalog.entries.filter(entry=>entry.name.toLowerCase().includes(needle)||entry.id.toLowerCase().includes(needle)).slice(0,80)
                .map(entry=>({text:argument.insert(entry.id),overlap:argument.overlap,label:entry.name,
                    textureId:entry.id,detail:entry.duplicate?entry.id:'',tooltip:entry.name+' · '+entry.id}));
        }
        let quote='';
        for(const char of before){
            if(quote===char)quote='';
            else if(!quote&&(char==="'"||char==='"'))quote=char;
        }
        if(quote)return [];
        const token=before.match(/(?:^|[^\w.])([a-zA-Z_]\w*)(?:\.([a-zA-Z_0-9]*))?$/);
        if(!token)return [];
        const [,space,prefix]=token;
        const axes=axis?['position','rotation','scale'].flatMap(key=>[...'xyz'].map(a=>key+'_'+a)):[];
        const groups={
            v:(def?.properties||[]).map(({id,name})=>({text:id,label:name&&name!==id?id+' · '+name:id})),
            q:[{text:'time'}],math:[...sceneFunctions.keys()].map(id=>({text:id+'()'})),
            ...(axis?{this:axes.map(text=>({text})),pose:axes.map(text=>({text}))}:{})
        };
        const list=prefix===undefined?[...Object.keys(groups).map(name=>({text:name+'.'})),{text:'true'},{text:'false'},
            ...(catalog?[{text:'texture(',label:'texture(…)'}]:[])]:Object.hasOwn(groups,space)?groups[space]:[];
        const fragment=prefix??space;
        return list.filter(({text})=>text!==fragment&&text.toLowerCase().startsWith(fragment.toLowerCase()))
            .map(entry=>({...entry,overlap:fragment.length}));
    }
    // Detached folders occupy a separate namespace from Blockbench node UUIDs.
    const unassignedBindingTarget=id=>typeof id==='string'&&id.startsWith('unassigned:');
    function changeSceneBindingFolder(bindings, {from, to, label, destinationLabel, copies}){
        const source=copies||bindings.filter(binding=>binding.target===from);
        if(!source.length||(!copies&&(!from||from===to))||(copies&&!to))return {bindings,count:0,parked:null};
        const occupied=new Set(bindings.map(binding=>binding.target));
        const reserve=id=>{
            const base='unassigned:'+id;
            let key=base,index=1;
            while(occupied.has(key))key=base+':'+(++index);
            occupied.add(key);
            return key;
        };
        const channels=copies&&new Set(source.map(binding=>binding.channel));
        const displaced=!!to&&bindings.some(binding=>binding.target===to&&(!copies||channels.has(binding.channel)));
        const parked=displaced?reserve(to):!to?reserve(from):null;
        const move=(binding,target,name)=>({...binding,target,targetLabel:name||binding.targetLabel||''});
        const next=bindings.map(binding=>{
            if(!copies&&binding.target===from)return move(binding,to||parked,to?destinationLabel:label);
            if(displaced&&binding.target===to&&(!copies||channels.has(binding.channel)))
                return move(binding,parked,destinationLabel);
            return binding;
        });
        if(copies)for(const binding of copies)next.push(move(binding,to,destinationLabel));
        return {bindings:next,count:source.length,parked};
    }
    const expressionCache=new Map();
    function sceneExpression(source) {
        if(typeof source!=='string'||source.length>512)throw Error('Invalid expression');
        if(expressionCache.has(source))return expressionCache.get(source);
        const tokens=source.match(/(?:\d+\.?\d*|\.\d+)|[a-zA-Z_]\w*(?:\.\w+)?|'[^']*'|"[^"]*"|&&|\|\||==|!=|<=|>=|\S/g)||[];
        if(tokens.length>150)throw Error('Expression too long');
        const ops={'||':1,'&&':2,'==':3,'!=':3,'<':4,'>':4,'<=':4,'>=':4,'+':5,'-':5,'*':6,'/':6,'%':6};
        let i=0,usesTexture=false,usesLocal=false;
        const textureReferences=[];
        const take=t=>tokens[i]===t&&!!++i;
        const expect=t=>{if(!take(t))throw Error('Expected '+t);};
        function parse(priority=0){
            const t=tokens[i++];
            let left;
            if(t==='('){left=parse();expect(')');}
            else if(t==='!'||t==='-'||t==='+'){
                const arg=parse(7);
                left=c=>t==='!'?!arg(c):t==='-'?-arg(c):+arg(c);
            }else if(t==='texture'){
                usesTexture=true;
                expect('(');const start=i,arg=parse();
                if(i===start+1&&/^['"]/.test(tokens[start]))textureReferences.push(tokens[start].slice(1,-1));
                expect(')');
                left=c=>{
                    const catalog=c[sceneTextureEnvironment];
                    if(!catalog)throw Error('texture() is only available on Texture bindings.');
                    return catalog.resolve(arg(c));
                };
            }else if(t?.startsWith('math.')&&sceneFunctions.has(t.slice(5))){
                const fn=sceneFunctions.get(t.slice(5)),args=[];
                expect('(');do{args.push(parse());}while(take(','));expect(')');
                left=c=>fn(...args.map(a=>a(c)));
            }else if(/^(v|q|pose|this)\.[a-zA-Z_]\w*$/.test(t)){
                if(t.startsWith('pose.')||t.startsWith('this.'))usesLocal=true;
                left=c=>{if(!Object.hasOwn(c,t))throw Error('? '+t);return c[t];};
            }else if(t==='true'||t==='false')left=()=>t==='true';
            else if(/^['"]/.test(t)&&t.length>1)left=()=>t.slice(1,-1);
            else if(Number.isFinite(Number(t)))left=()=>Number(t);
            else throw Error('? '+(t||'…'));
            while(Object.hasOwn(ops,tokens[i])&&ops[tokens[i]]>priority){
                const op=tokens[i++],a=left,b=parse(ops[op]);
                left=c=>{
                    const x=a(c);
                    if(op==='&&')return x&&b(c);
                    if(op==='||')return x||b(c);
                    const y=b(c);
                    switch(op){
                        case '==':return x===y;case '!=':return x!==y;
                        case '<':return x<y;case '>':return x>y;case '<=':return x<=y;case '>=':return x>=y;
                        case '+':return Number(x)+Number(y);case '-':return x-y;
                        case '*':return x*y;case '/':return x/y;case '%':return x%y;
                    }
                };
            }
            if(!priority&&take('?')){
                const condition=left,yes=parse();expect(':');const no=parse();
                left=c=>condition(c)?yes(c):no(c);
            }
            return left;
        }
        const run=parse();
        if(i!==tokens.length)throw Error('? '+tokens[i]);
        const evaluate=c=>{
            const value=run(c);
            if(typeof value==='number'&&!Number.isFinite(value))throw Error('Invalid number');
            return value;
        };
        if(expressionCache.size>=512)expressionCache.clear();
        evaluate.usesTexture=usesTexture;
        evaluate.usesLocal=usesLocal;
        evaluate.textureReferences=Object.freeze(textureReferences);
        expressionCache.set(source,evaluate);
        return evaluate;
    }
    function sceneDefinition(model){
        let d=model?.lightflow_scene_definition;
        if(typeof d==='string')try{d=JSON.parse(d);}catch{return null;}
        if(d?.version!==1||!Array.isArray(d.properties)||!Array.isArray(d.bindings)||
            d.properties.length>256||d.bindings.length>2048)return null;
        if(!d.properties.every(p=>plain(p)&&typeof p.id==='string'&&/^[a-zA-Z_]\w*$/.test(p.id)&&
            !Object.hasOwn(Object.prototype,p.id)&&typeof p.name==='string'&&typeof p.type==='string'&&
            (!p.options||Array.isArray(p.options)&&p.options.every(x=>typeof x==='string'))))return null;
        if(!d.bindings.every(b=>plain(b)&&typeof b.target==='string'&&typeof b.channel==='string'&&
            (b.targetLabel===undefined||typeof b.targetLabel==='string')&&typeof b.expr==='string'&&/^(visible|texture|text|color|pose|position_[xyz]|rotation_[xyz]|scale_[xyz]|uniform\.[a-zA-Z_]\w*)$/.test(b.channel)))return null;
        return d;
    }
    const sceneSectionIcon=/^(?:(?:fas|far|fab)\.fa-[a-z0-9-]+|(?:lightflow:)?[a-z][a-z0-9_-]{0,60})$/i;
    const normalizeSceneSectionIcon=value=>typeof value==='string'&&sceneSectionIcon.test(value)?value:'';
    // No icon is a valid section value, not an empty Material Icons glyph.
    const sceneControlSection=(id,name,icon)=>({id,name,icon:normalizeSceneSectionIcon(icon)});
    function sceneControlSections(def){
        const sections=new Map(),byControl=new Map();
        const authored=Array.isArray(def?.control_sections)?def.control_sections.slice(0,256):[];
        for(const item of authored){
            if(!plain(item)||typeof item.id!=='string'||!item.id||item.id.length>4096||
                typeof item.name!=='string'||!item.name.trim()||sections.has(item.id))continue;
            sections.set(item.id,sceneControlSection(item.id,item.name,item.icon));
        }
        for(const p of def?.properties||[]){
            const category=typeof p.category==='string'?p.category:'';
            const id=sections.has(p.section_id)?p.section_id:category?'legacy:'+category:'';
            if(!sections.has(id))sections.set(id,sceneControlSection(id,category));
            byControl.set(p.id,id);
        }
        return {sections:[...sections.values()],byControl};
    }
    function setSceneControlSection(p,section){
        if(section?.id){p.section_id=section.id;p.category=section.name;}
        else{delete p.section_id;delete p.category;}
        return p;
    }
    function moveSceneControlLayout(def,source,target,after=false){
        if(!def||!source||!target||source.kind===target.kind&&source.id===target.id)return null;
        const layout=sceneControlSections(def),sections=layout.sections.filter(section=>section.id);
        if(source.kind==='section'){
            if(target.kind!=='section'||!target.id)return null;
            const from=sections.findIndex(section=>section.id===source.id);
            const to=sections.findIndex(section=>section.id===target.id);
            if(from<0||to<0)return null;
            const next=sections.slice(),[entry]=next.splice(from,1);
            next.splice(to-(from<to?1:0)+(after?1:0),0,entry);
            if(next.every((entry,index)=>entry===sections[index]))return null;
            return {...def,control_sections:next};
        }
        if(source.kind!=='control'||!['section','control'].includes(target.kind))return null;
        const properties=def.properties.slice(),from=properties.findIndex(p=>p.id===source.id);
        if(from<0)return null;
        const [control]=properties.splice(from,1);
        const targetIndex=target.kind==='control'?properties.findIndex(p=>p.id===target.id):-1;
        if(target.kind==='control'&&targetIndex<0)return null;
        const sectionId=target.kind==='control'?layout.byControl.get(target.id):target.id;
        const section=sections.find(item=>item.id===sectionId);
        if(sectionId&&!section)return null;
        const lastChild=properties.findLastIndex(p=>layout.byControl.get(p.id)===sectionId);
        const to=targetIndex>=0?targetIndex+(after?1:0):lastChild>=0?lastChild+1:properties.length;
        if(to===from&&layout.byControl.get(control.id)===sectionId)return null;
        properties.splice(to,0,setSceneControlSection({...control},section));
        return {...def,properties,control_sections:sections};
    }
    function suggestSceneControlId(label,properties=[]){
        let base=String(label??'').normalize('NFKD').replace(/\p{M}+/gu,'').toLowerCase()
            .replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
        if(!base)base='control';
        else if(/^\d/.test(base)||Object.hasOwn(Object.prototype,base))base='control_'+base;
        const taken=new Set(properties.map(p=>String(p?.id??'').toLowerCase()));
        let id=base;
        for(let suffix=2;taken.has(id);suffix++)id=base+'_'+suffix;
        return id;
    }
    function normalizeSceneControlValue(p,v){
        if(p.type==='checkbox')v=!!v;
        else if(['number','slider'].includes(p.type)){
            v=finite(v);
            if(p.type==='slider')v=Math.min(finite(p.max,1),Math.max(finite(p.min),v));
        }else{
            v=String(v??'');
            if(p.type==='text')v=v.replace(/\r\n?/g,'\n');
            v=v.slice(0,4096);
        }
        if(p.type==='select'&&!p.options?.includes(v))v=p.options?.includes(p.value)?p.value:p.options?.[0]||'';
        return v;
    }
    function sceneValues(def,overrides={},time=0,tracks={},hasTarget,animated,textureCatalog){
        const ctx=Object.create(null),values=Object.create(null),errors=[];
        ctx['q.time']=time;
        for(const p of def.properties){
            let v=Object.hasOwn(overrides,p.id)?overrides[p.id]:p.value;
            const keys=tracks?.[p.id];
            if(Array.isArray(keys)&&keys.length&&keys.every(k=>Number.isFinite(k?.time))){
                const i=keys.findIndex(k=>k.time>time),a=keys[i<0?keys.length-1:Math.max(0,i-1)],b=keys[i];
                v=i>0&&typeof a.value==='number'&&typeof b.value==='number'
                    ?a.value+(b.value-a.value)*(time-a.time)/(b.time-a.time):a.value;
            }
            v=normalizeSceneControlValue(p,animated&&Object.hasOwn(animated,p.id)?animated[p.id]:v);
            ctx['v.'+p.id]=values[p.id]=v;
        }
        const test=(s,fallback=true)=>{
            if(!s)return true;
            try{return !!sceneExpression(s)(ctx);}catch(e){errors.push(e.message);return fallback;}
        };
        const controls=def.properties.map(p=>({p,show:test(p.show),enabled:test(p.enabled,false)}));
        const targets=new Map();
        let textureContext;
        for(const b of def.bindings){
            if(unassignedBindingTarget(b.target)||(hasTarget&&!hasTarget(b.target)))continue;
            try{
                const evaluate=sceneExpression(b.expr);
                const bindingContext=evaluate.usesTexture&&b.channel==='texture'&&textureCatalog
                    ?(textureContext||={...ctx,[sceneTextureEnvironment]:textureCatalog}):ctx;
                const value=evaluate.usesLocal?local=>evaluate({...bindingContext,...local}):evaluate(bindingContext);
                if(!targets.has(b.target))targets.set(b.target,Object.create(null));
                targets.get(b.target)[b.channel]=value;
            }catch(e){errors.push(b.channel+' · '+e.message);}
        }
        return {values,controls,targets,errors};
    }
    return {sceneExpression,sceneExpressionSuggestions,sceneTextureCatalog,sceneTextureArgument,changeSceneBindingFolder,unassignedBindingTarget,sceneValues,sceneDefinition,sceneControlSection,sceneControlSections,setSceneControlSection,moveSceneControlLayout,normalizeSceneSectionIcon,suggestSceneControlId,normalizeSceneControlValue,VERSION,SCENE_TEXT_TYPE,readSceneTextOverrides,sceneTextEntriesForPose,sceneTextOverride,textureMeshTexture,updateTextureMeshGeometry,patchTerrainMapSamples,terrainGridOffset,terrainFlipbookLayout,modelFlipbookLayout,terrainFlipbookFrame,unpackTerrainMer,copyTerrainMerFrame,terrainFaceRanges,createTerrainInstanceGeometry,selectionEdgeMeshes,materialRequiresSortedTerrain,createStaticTerrainBatchTemplates,createTerrainBufferOwnerGeometry,parseBBModel,convertJavaModel,terrainSections,inspectBBModel,sourceMaterialDefinitions,linkedMaterialDefinition,linkedTextureReferences,linkedTextureBindings,normalizePose,portablePathAPI,quaternionFromDegrees,resolveGroupPose,normalizePoseSnapshot,groupLocalOrigin,rigPosePaths,retargetRigPose,retargetLegacyPose,animationSupported,normalizeLinkedAnimations,sampleAnimationChannel,linkedAnimationTime,reconcilePoses,makeLinkReference,resolveLinkReference,rebaseLinkReference,canonicalPathKey,sourceCacheKey,readLinkedFile,readLinkedSource,buildSceneBundle,snapshotPinnedScene,compareSourceRevisions,verifySceneBundle,sceneBundleResources,sourceDisplayStatus,detectReferenceCycle};
});

if (typeof Plugin !== 'undefined' && typeof Blockbench !== 'undefined' &&
    !globalThis.LightflowLifecycle?.reuseStartupFile?.('lightflow_scene_links')) {
    const PROJECT_ICON = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABYAAAAWCAYAAADEtGw7AAABj0lEQVR4AbSULUtEURCGzzVYNCgW0WIQBFksi0a3CAqCwbrBH2Cxa91u8B/IVhHBIFg0CjZZsIkgGFw0KNjO8lx4D8P52GXDLjy8M2dm3rPDvdwpN6FfYrx97j1wHwo2jnNbIxaJ8eNJVQENKNg4zm2NWCTG+kfN62Mv2ve/fhiYaY4YEmMOxfr8nAPylcUZl4NajsRYq+aah53Fc4lxvJLMDpedg1IezyXG8c0yGqXxXGIc3yzDqw/noJTHc8E4LshgXJVPMNYqUgx73z8OiN8+/1wOaqA5aTDWTVutfb970PZ7qxcONv6P3PRXz/Vfn2slBpufvngPXCCfYMxhjqXGpoOFtWatxGDz3Fww1gpPD7fV3U236jSqmvf+mYPcsHqk9MgnGLMCUESBeBT0AX0oEAdjbgIOpcQ8PCC2D49cqB8FzoMxiUUNfCuAGt8KqWL1cW4pGmsl25yLS31F45zJOGdFY6142epU0N2Zrd8SKW8CF6mP2FI01oooMGTVxtRiisb6JygwaNXG1GIGAAAA///FfmBCAAAABklEQVQDANhsHDzdV+mGAAAAAElFTkSuQmCC';


    Plugin.register('lightflow_scene_links', {
        title:'Lightflow Scene Links', 
        icon: PROJECT_ICON, 
        author:'MidFord327',
        description:'Compose scenes with linked Blockbench projects and independent group poses.',
        tags:['Lightflow','Scenes','Composition'], version:'3.4.1', min_version:'4.9.0', variant:'desktop',
        about:'Linked Blockbench projects with independent transforms, poses and source animations.',
        onload() {
            // Local development files have no catalog folder/about.md to fetch.
            if(this.source==='file')this.new_repository_format=false;
            const core=window.LightflowSceneLinksCore, paths=core.portablePathAPI();
            const owned=[];
            const assetCache=new Map();
            const receiverBaseKey=Symbol.for('lightflow.sceneLinks.receiverBase'),confirmedSources=new WeakMap();
            // Save As changes Project.save_path before compile. Keep live
            // references (including Undo snapshots) in their original frame.
            const receiverBase=project=>{
                if(!project)return '';
                return project[receiverBaseKey]??=(project.save_path||'');
            };
            const confirmedSource=element=>{
                const confirmed=confirmedSources.get(element);
                return confirmed&&confirmed.reference===element.source_link?confirmed.path:null;
            };
            const poseTrackFrames=new WeakMap();
            const mountedCubes=new WeakMap();
            const mountedSceneTexts=new WeakMap();
            // Migrated poses can rebuild their preview controllers during plugin load.
            const designs=new WeakMap();
            const selectedSceneTexts=new WeakMap();
            const sourceForPose=new WeakMap();
            let disposed=false;
            let updatingAnimatedTree=false;
            let syncPanel=()=>{},arrangeInspector=()=>{},updateOutline=()=>{},applyPoseAnimation=()=>{},scheduleAnimation=()=>{};
            let instanceController=null, poseController=null, inspector=null, motionPanel=null, animationLibrary=null;
            let pickerDialog=null,importDialog=null;
            if(['lightflow_scene_link_picker','lightflow_scene_link_import'].includes(Dialog.open?.id))Dialog.open.delete();
            document.querySelectorAll('#lightflow_scene_link_picker,#lightflow_scene_link_import').forEach(node=>node.remove());
            owned.push({delete(){pickerDialog?.delete?.();importDialog?.delete?.();}});
            // UI copy stays local so this plugin can load independently.
            const SCENE_LINK_UI_TEXT = {
                "scene_text": ["Scene text","Texto de escena"],
                "link_scene_text": ["Text elements from the source project","Elementos de texto del proyecto de origen"],
                "edit_scene_text": ["Edit linked text","Editar texto vinculado"],
                "reset_scene_text": ["Restore source text settings","Restaurar los ajustes del texto de origen"],
                "show_scene_text": ["Show linked text","Mostrar texto vinculado"],
                "hide_scene_text": ["Hide linked text","Ocultar texto vinculado"],
                "scene_text_requires_studio": ["Enable Studio Render to display and edit linked text.","Activa Studio Render para mostrar y editar texto vinculado."],
                "select_link_content": ["Select geometry, billboards, or scene text.","Selecciona geometría, billboards o texto de escena."],
                "scene_animation": ["Scene animation","Animación de escena"],
                "pose_keyframes": ["Pose → bone keyframes…","Pose → keyframes de huesos…"],
                "pose_keyframe": ["Add pose keyframe…","Añadir keyframe de pose…"],
                "choose_key_pose": ["Choose pose for keyframe…","Elegir pose del keyframe…"],
                "pose_channel": ["Pose","Pose"],
                "select_local_animation": ["Select or create a local animation first.","Selecciona o crea primero una animación local."],
                "choose_linked_model": ["Choose linked model","Elegir modelo vinculado"],
                "linked_model_file": ["Blockbench Project or Minecraft Java Model","Proyecto de Blockbench o modelo de Minecraft Java"],
                "pose_source_changed": ["The linked source changed. Select the pose again.","El origen vinculado cambió. Selecciona la pose de nuevo."],
                "pose_no_matching_bones": ["This pose has no matching bones in the linked source.","Esta pose no tiene huesos que coincidan con el origen vinculado."],
                "pose_zero_scale": ["This bone has a zero-scale base. Use the Pose channel instead.","Este hueso tiene una escala base cero. Usa el canal Pose."],
                "pose_current": ["Current pose","Pose actual"],
                "multiple_poses": ["Multiple poses","Varias poses"],
                "connected": ["Connected","Conectada"],
                "changes_available": ["Changes available","Hay cambios"],
                "updating": ["Updating…","Actualizando…"],
                "source_missing": ["Source missing","Origen no encontrado"],
                "incompatible_source": ["Incompatible source","Origen incompatible"],
                "could_not_read_source": ["Could not read source","No se pudo leer el origen"],
                "edit_these_keyframes_in_the_source_project": ["Edit these keyframes in the source project","Edita estos keyframes en el proyecto de origen"],
                "open_source_project": ["Open source project","Abrir proyecto de origen"],
                "source_animation_read_only": ["Source animation · read-only","Animación de origen · solo lectura"],
                "source_keyframes_are_read_only": ["Source keyframes are read-only","Los keyframes del origen son de solo lectura"],
                "linked_scene_timeline": ["Linked scene timeline","Timeline de escena vinculada"],
                "choose_linked_animations": ["Choose linked animations","Elegir animaciones vinculadas"],
                "select_linked_clip": ["Select linked clip","Seleccionar clip vinculado"],
                "change_linked_playback_state": ["Change linked playback state","Cambiar estado de reproducción vinculada"],
                "lock_linked_animation_pose": ["Lock linked animation pose","Fijar pose de animación vinculada"],
                "original_pose": ["Original pose","Pose original"],
                "unsupported": ["unsupported","incompatible"],
                "offset_linked_clip": ["Offset linked clip","Desfasar clip vinculado"],
                "start_at_timeline_cursor": ["Start at timeline cursor","Comenzar en el cursor del timeline"],
                "edit_time_offset": ["Edit time offset…","Editar desfase de tiempo…"],
                "time_offset_seconds": ["Time offset (seconds)","Desfase de tiempo (segundos)"],
                "clip_time_timeline_offset_a_negative_offset_delays_its_start": ["Clip time = timeline + offset. A negative offset delays its start.","Tiempo del clip = timeline + desfase. Un valor negativo retrasa su inicio."],
                "reset_offset": ["Reset offset","Restablecer desfase"],
                "loop_animation": ["Loop animation","Repetir animación"],
                "change_clip_loop": ["Change clip loop","Cambiar bucle del clip"],
                "playback_state": ["Playback state","Estado de reproducción"],
                "play": ["Play","Reproducir"],
                "lock_current_pose": ["Lock current pose","Bloquear pose actual"],
                "source_recovery_help": ["The linked project could not be read. Choose its current file, leave this instance empty, or keep the link to retry later.","No se pudo leer el proyecto vinculado. Elige su archivo actual, deja la instancia vacía o conserva el vínculo para intentarlo más tarde."],
                "find_source_file": ["Find source…","Buscar origen…"],
                "leave_source_empty": ["Leave empty","Dejar vacío"],
                "retry_source_later": ["Later","Más tarde"],
                "empty_linked_scene": ["Empty linked scene","Vaciar escena vinculada"],
                "empty_source": ["Empty source","Origen vacío"],
                "could_not_open_source_project": ["Could not open source project","No se pudo abrir el proyecto origen"],
                "choose_another_project": ["Choose another project","Elige otro proyecto"],
                "a_project_cannot_contain_a_linked_instance_of_itself": ["A project cannot contain a linked instance of itself.","Un proyecto no puede contener una instancia vinculada de sí mismo."],
                "cannot_link_this_scene": ["Cannot link this scene","No se puede vincular esta escena"],
                "no_supported_geometry": ["No supported geometry","Sin geometría compatible"],
                "choose_a_project_with_cubes_meshes_or_billboards_effects_and_loc": ["Choose a project with cubes, meshes, texture meshes or billboards. Effects and locators are not imported.","Elige un proyecto con cubos, mallas, Texture Meshes o billboards. Los efectos y localizadores no se importan."],
                "add_linked_scene": ["Add linked scene","Añadir escena vinculada"],
                "link_a_scene": ["Link a scene","Vincular una escena"],
                "choose_what_this_instance_includes_textures_follow_the_selected": ["Choose what this instance includes. Textures follow the selected geometry.","Elige qué incluye esta instancia. Las texturas acompañan a la geometría elegida."],
                "instance_name": ["Instance name","Nombre de instancia"],
                "geometry": ["Geometry","Geometría"],
                "cubes_and_meshes_from_the_source_project": ["Cubes, meshes and texture meshes from the source project.","Cubos, mallas y Texture Meshes del proyecto de origen."],
                "sprite_elements_from_the_source_project": ["Sprite elements from the source project.","Elementos sprite del proyecto de origen."],
                "excluded_from_this_version": ["Excluded from this version: ","Se excluyen en esta versión: "],
                "source_animations_available_in_the_instance_inspector_group_tran": ["source animations available in the instance inspector. Group transforms only; effect tracks are excluded.","animaciones del origen disponibles en el inspector de la instancia. Solo transformaciones de grupos; las pistas de efectos se excluyen."],
                "source_material_overrides_are_preserved_receiver_overrides_take": ["Source material overrides are preserved. Receiver overrides take priority.","Se conservan los overrides del origen. Los overrides de esta instancia tienen prioridad."],
                "select_geometry_or_billboards": ["Select geometry or billboards","Selecciona geometría o billboards"],
                "blockbench_project": ["Blockbench project","Proyecto de Blockbench"],
                "relink_scene": ["Relink scene","Revincular escena"],
                "choose_a_3d_skin_model": ["Choose a 3D skin model.","Elige un modelo de skin 3D."],
                "choose_a_skin_texture": ["Choose a skin texture.","Elige una textura de skin."],
                "load_a_skin_texture_before_saving_this_project": ["Load a skin texture before saving this project.","Carga una textura de skin antes de guardar este proyecto."],
                "save_the_skin_separately_from_the_current_scene": ["Save the skin separately from the current scene.","Guarda la skin en un archivo distinto de la escena actual."],
                "linked_scene": ["Linked scene","Escena vinculada"],
                "compose_with_a_linked_project": ["Compose with a linked project","Compón con un proyecto vinculado"],
                "choose_a_blockbench_project_each_instance_has_its_own_position_a": ["Choose a Blockbench project or Minecraft Java model. Each instance has its own position and pose; the model stays connected to its source.","Elige un proyecto de Blockbench o un modelo de Minecraft Java. Cada instancia tiene posición y pose propias; el modelo sigue conectado a su origen."],
                "choose_bbmodel": ["Choose .bbmodel…","Elegir .bbmodel…"],
                "create_skin": ["Create skin…","Crear skin…"],
                "find_a_project": ["Find a project","Buscar proyecto"],
                "project": ["project","proyecto"],
                "projects": ["projects","proyectos"],
                "current_scene": ["Current scene","Escena actual"],
                "open": ["Open","Abierto"],
                "recent": ["Recent","Reciente"],
                "no_matching_projects_choose_a_bbmodel_file_to_continue": ["No matching projects. Browse for a model file to continue.","No hay proyectos coincidentes. Busca un archivo de modelo para continuar."],
                "no_linkable_projects": ["Open another project to link it here, or choose a model file.","Abre otro proyecto para vincularlo aquí o elige un archivo de modelo."],
                "scene_cost": ["Scene Cost","Coste de escena"],
                "the_source_remains_editable_in_its_own_tab": ["The source remains editable in its own tab.","El origen se puede seguir editando en su propia pestaña."],
                "close": ["Close","Cerrar"],
                "apply_skin_pose": ["Apply pose","Aplicar pose"],
                "linked_pose": ["Poses","Poses"],
                "skin_pose": ["Skin pose","Pose de skin"],
                "cannot_apply_pose": ["Cannot apply pose","No se puede aplicar la pose"],
                "saved_poses": ["Saved poses","Poses guardadas"],
                "project_skin_poses": ["Project poses","Poses del proyecto"],
                "source_skin_poses": ["Source file poses…","Poses del archivo de origen…"],
                "import_source_poses": ["Import source poses into this project…","Importar poses del origen a este proyecto…"],
                "source_skin_poses_empty": ["The source has no saved poses","El origen no tiene poses guardadas"],
                "no_saved_poses": ["Save or import a pose first.","Guarda o importa una pose primero."],
                "restore_source_pose": ["Restore source pose","Restaurar pose del origen"],
                "reset_local_pose": ["Reset local pose","Restablecer pose local"],
                "instance_settings": ["Instance settings","Ajustes de instancia"],
                "material_override": ["Material override","Sobrescribir material"],
                "terrain_layers": ["Terrain layers","Capas de terreno"],
                "all_terrain_layers": ["All layers","Todas las capas"],
                "primary_terrain_layer": ["Primary blocks","Bloques principales"],
                "secondary_terrain_layer": ["Secondary blocks","Bloques secundarios"],
                "show_terrain_layer": ["Show layer","Mostrar capa"],
                "hide_terrain_layer": ["Hide layer","Ocultar capa"],
                "override_linked_material": ["Override linked material","Sobrescribir material vinculado"],
                "inherit_material": ["Inherit material","Heredar material"],
                "position": ["Position","Posición"],
                "offset": ["Offset","Desplazamiento"],
                "rotation": ["Rotation","Rotación"],
                "scale": ["Scale","Escala"],
                "scene_links": ["Scene Links","Escenas vinculadas"],
                "source_unavailable": ["Source unavailable","Origen no disponible"],
                "change_linked_animation_loop": ["Change linked animation loop","Cambiar repetición de animación vinculada"],
                "edit_linked_transform": ["Edit linked transform","Editar transformación vinculada"],
                "reset_linked_transform": ["Reset linked transform","Restablecer transformación vinculada"],
                "change_pose_mode": ["Change pose mode","Cambiar modo de pose"],
                "build_a_scene_with_linked_projects": ["Build a scene with linked projects","Compón una escena con proyectos vinculados"],
                "choose_an_instance_in_the_outliner_to_place_it_or_open_a_group_t": ["Choose an instance in the Outliner to place it, or open a group to pose it.","Selecciona una instancia en el Outliner para colocarla, o abre un grupo para posarlo."],
                "select_instance": ["Select instance","Seleccionar instancia"],
                "reset_group_pose": ["Reset group pose","Restablecer pose del grupo"],
                "groups": ["groups","grupos"],
                "elements": ["elements","elementos"],
                "textures": ["textures","texturas"],
                "instance_texture": ["Instance texture","Textura de la instancia"],
                "secondary_skin_layer": ["Secondary skin layer","Segunda capa de la skin"],
                "animate_linked_textures": ["Animate textures","Animar texturas"],
                "animate_linked_textures_desc": ["Show the first frame when disabled for this Scene Link.","Muestra el primer fotograma al desactivar la animación en este enlace."],
                "toggle_skin_layer": ["Toggle linked skin layer","Cambiar segunda capa de la skin vinculada"],
                "source_default_texture": ["Source default","Predeterminada del origen"],
                "inherit_instance_texture": ["Inherit Scene Link texture","Heredar textura del vínculo"],
                "bone_texture": ["Bone texture","Textura del hueso"],
                "change_bone_texture": ["Change linked bone texture","Cambiar textura del hueso vinculado"],
                "linked_project_textures": ["Linked project","Proyecto vinculado"],
                "current_project_textures": ["Current project","Proyecto actual"],
                "missing_instance_texture": ["Texture missing · using source","Textura ausente · usando origen"],
                "change_instance_texture": ["Change linked instance texture","Cambiar textura de la instancia vinculada"],
                "source_material_overrides_are_not_linked_yet": ["Source material overrides are not linked yet","Los materiales personalizados del origen aún no se vinculan"],
                "textures_only": ["Textures only","Solo texturas"],
                "read_the_latest_saved_source": ["Read the latest saved source","Leer la última versión guardada del origen"],
                "update": ["Update","Actualizar"],
                "edit_the_source_project": ["Edit the source project","Editar el proyecto origen"],
                "open_2": ["Open","Abrir"],
                "find_a_moved_source": ["Find a moved source","Buscar un origen movido"],
                "find": ["Find","Buscar"],
                "source_actions": ["Source project actions","Acciones del proyecto de origen"],
                "pose_this_group": ["Pose this group","Posar este grupo"],
                "place_the_instance": ["Place the instance","Colocar la instancia"],
                "posed": ["posed","con pose"],
                "pose_mode": ["Pose mode","Modo de pose"],
                "adds_to_the_source_pose_follows_later_source_edits": ["Adds to the source pose; follows later source edits.","Se suma a la pose original y sigue sus cambios."],
                "additive": ["Additive","Aditiva"],
                "keeps_fixed_values_if_the_source_pose_changes": ["Keeps fixed values if the source pose changes.","Conserva valores fijos si cambia la pose original."],
                "absolute": ["Absolute","Absoluta"],
                "reset": ["Reset","Restablecer"],
                "linked_animation": ["Linked animation","Animación vinculada"],
                "animations": ["animations","animaciones"],
                "change_linked_clock": ["Change linked clock","Cambiar reloj vinculado"],
                "offset_linked_animation": ["Offset linked animation","Desfasar animación vinculada"],
                "change_linked_loop": ["Change linked loop","Cambiar repetición vinculada"],
                "evaluated_clip_time": ["Evaluated clip time","Tiempo evaluado del clip"],
                "animation_clock": ["Animation clock","Reloj de animación"],
                "linked_clips": ["Linked clips","Clips vinculados"],
                "time_offset": ["Time offset","Desfase temporal"],
                "offset_all_linked_clips": ["Time offset for all linked clips (seconds)","Desfase temporal para todos los clips vinculados (segundos)"],
                "default_clip_loop": ["Default loop for clips without an individual override","Repetición predeterminada de clips sin ajuste individual"],
                "follow_the_native_timeline_plus_offset": ["Follow the native timeline plus Offset","Seguir el timeline nativo más Offset"],
                "keep_the_pose_at_the_current_timeline_time": ["Keep the pose at the current timeline time","Conservar la pose en el instante actual del timeline"],
                "clip_time_offset": ["Clip time offset","Desfase de tiempo del clip"],
                "locked_pose": ["Locked pose","Pose bloqueada"],
                "playing_click_to_lock": ["Playing — click to lock","Reproduciendo — clic para bloquear"],
                "off_click_to_play": ["Off — click to play","Apagada — clic para reproducir"],
                "links": ["Links","Vínculo"]
            };
            const t = key => {
                const [en, es] = SCENE_LINK_UI_TEXT[key];
                return String(window.Language?.code||window.settings?.language?.value||'en').startsWith('es') ? es : en;
            };
            Language.addTranslations('en',{
                'lightflow_links.name':'Scene instance', 'lightflow_links.pose':'Local pose',
                'lightflow_links.add':'Link a scene…','lightflow_links.inspector':'Scene Links',
                'lightflow_links.open':'Open source','lightflow_links.refresh':'Update from source','lightflow_links.refresh_all':'Update All Scene Links',
                'lightflow_links.relocate':'Find source…','lightflow_links.reset':'Reset local pose',
                'lightflow_links.export_bundle':'Export project with Scene Links…', 'lightflow_links.verify_bundle':'Verify Scene Bundle ZIP…'
            });
            Language.addTranslations('es',{
                'lightflow_links.name':'Instancia de escena', 'lightflow_links.pose':'Pose local',
                'lightflow_links.add':'Vincular una escena…','lightflow_links.inspector':'Escenas vinculadas',
                'lightflow_links.open':'Abrir origen','lightflow_links.refresh':'Actualizar desde origen','lightflow_links.refresh_all':'Actualizar todos los Scene Links',
                'lightflow_links.relocate':'Buscar origen…','lightflow_links.reset':'Restablecer pose local',
                'lightflow_links.export_bundle':'Exportar proyecto con escenas vinculadas…', 'lightflow_links.verify_bundle':'Verificar ZIP de escena…'
            });
            const hash=async value=>{
                const bytes=typeof value==='string'?new TextEncoder().encode(value):value;
                const digest=await crypto.subtle.digest('SHA-256',bytes);
                return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
            };
            // A bare require('fs') triggers Blockbench's broad filesystem
            // permission dialog. In an automated or unattended import that
            // synchronous prompt freezes the renderer/DevTools indefinitely.
            // Attempt only previously granted, *file-scoped* silent access;
            // otherwise use Blockbench's own path reader, bounded because it
            // does not guarantee a callback for failed reads.
            const readFile=async(path,readtype='text')=>{
                if(disposed)throw new Error('Scene Links unloaded');
                const files=require('node:fs',{scope:path,optional:true,show_permission_dialog:false});
                if(files?.promises?.readFile)return files.promises.readFile(path,readtype==='text'?'utf8':undefined);
                return new Promise((resolve,reject)=>{
                    let settled=false;
                    const finish=(error,content)=>{
                        if(settled)return;
                        settled=true;clearTimeout(timer);
                        if(error)reject(error);else resolve(content);
                    };
                    const timer=setTimeout(()=>{
                        const error=new Error('The source read did not complete. Choose the saved model file again.');
                        error.code='ETIMEDOUT';finish(error);
                    },4000);
                    try{
                        // The host reports failed reads with console.error and
                        // can omit the callback; its default errorbox would
                        // also obscure Scene Links' own recovery UI.
                        Blockbench.read([path],{readtype,errorbox:false},entries=>{
                            const content=entries?.[0]?.content;
                            if(readtype==='text'?typeof content==='string':content instanceof ArrayBuffer)finish(null,content);
                            else finish(new Error('Blockbench did not return the requested file contents.'));
                        });
                    }catch(error){finish(error);}
                });
            };
            // Read the installed native preset without creating or selecting a project.
            let skinReadQueue=Promise.resolve();
            const skinSnapshots=new Map();
            const rebuildSkinModel=async(model,defaultPose)=>{
                if(model.meta.model_format!=='skin'||!model.skin_model)return model;
                const snapshotKey=await hash(JSON.stringify(model)+(defaultPose||''));
                if(disposed)throw new Error('Scene Links unloaded');
                if(skinSnapshots.has(snapshotKey))return skinSnapshots.get(snapshotKey);
                const seed=await hash(model.skin_model),codec=Codecs.skin_model,parse=codec.parse,stop={};
                let preset;
                try{
                    codec.parse=data=>{preset=JSON.parse(JSON.stringify(data));throw stop;};
                    try{codec.rebuild(model.skin_model);}catch(error){if(error!==stop)throw error;}
                }finally{codec.parse=parse;}
                if(!preset?.bones)throw new Error('Unknown skin model');
                const id=index=>{const suffix=index.toString(16).padStart(8,'0');return seed.slice(0,8)+'-'+seed.slice(8,12)+'-'+seed.slice(12,16)+'-'+seed.slice(16,20)+'-'+seed.slice(20,24)+suffix;};
                const groups=preset.bones.map((bone,index)=>{
                    const origin=(bone.pivot||[0,0,0]).slice();origin[0]*=-1;
                    const rotation=((!model.skin_pose_data&&model.skin_pose&&model.skin_pose!=='none'?bone.pose:undefined)||bone.rotation||[0,0,0]).slice();rotation[0]*=-1;rotation[1]*=-1;
                    return {uuid:id(index),name:bone.name,origin,rotation,children:[],skin_original_origin:origin.slice(),extend(data){this.rotation=data.rotation.slice();}};
                });
                const byName=new Map(groups.map(group=>[group.name,group]));
                if(defaultPose||(!model.skin_pose_data&&model.skin_pose&&!['none','natural'].includes(model.skin_pose))){
                    // Native pose math runs against detached data; no project events, tabs or rendering.
                    const receiver=Blockbench.Project,updateView=Canvas.updateView,panelPose=Panels.skin_pose.inside_vue.pose;
                    try{
                        Blockbench.Project={groups,elements:[],skin_pose:''};Canvas.updateView=()=>{};
                        Panels.skin_pose.inside_vue.setPose(defaultPose||model.skin_pose);
                    }finally{Blockbench.Project=receiver;Canvas.updateView=updateView;Panels.skin_pose.inside_vue.pose=panelPose;}
                }else if(model.skin_pose_data){
                    for(const group of groups){const entry=model.skin_pose_data[group.name]||model.skin_pose_data[group.name.replace(/\s/g,'')];const rotation=Array.isArray(entry)?entry:entry?.rotation;const offset=Array.isArray(entry)?[0,0,0]:entry?.offset;group.rotation=core.normalizePose({rotation}).rotation;group.origin=group.origin.map((value,i)=>value+(Number(offset?.[i])||0));}
                }
                const elements=[];let index=groups.length;
                const textureIndex=model.textures?.some(texture=>texture.render_mode==='layered')?Math.max(0,model.textures.findLastIndex(texture=>texture.visible!==false)):0;
                for(const bone of preset.bones){
                    const group=byName.get(bone.name),offset=group.origin.map((value,i)=>value-group.skin_original_origin[i]);
                    for(const cube of bone.cubes||[]){
                        const size=(cube.size||[0,0,0]).slice(),from=(cube.origin||[0,0,0]).slice();from[0]=-(from[0]+size[0]);
                        const to=from.map((value,i)=>value+size[i]);const pivot=(cube.pivot||[0,0,0]).slice();pivot[0]*=-1;
                        const rotation=(cube.rotation||[0,0,0]).slice();rotation[0]*=-1;rotation[1]*=-1;
                        const mirror=cube.mirror===undefined?bone.mirror===true:cube.mirror===true,faces={};
                        if(Array.isArray(cube.uv)){
                            // Same face domains and mirror permutation as native Cube.updateUV.
                            const [x,y,z]=size.map(value=>Math.floor(value+0.0000001)),[u,v]=cube.uv;
                            const domains=[['east',0,z,z,y],['west',z+x,z,z,y],['up',z+x,z,-x,-z],['down',z+2*x,0,-x,z],['south',2*z+x,z,x,y],['north',z,z,x,y]];
                            if(mirror){for(const face of domains){face[1]+=face[3];face[3]*=-1;}const east=domains[0].slice(1);domains[0].splice(1,4,...domains[1].slice(1));domains[1].splice(1,4,...east);}
                            for(const [side,du,dv,w,h] of domains)faces[side]={uv:[u+du,v+dv,u+du+w,v+dv+h],texture:textureIndex};
                        }else{
                            for(const side of ['east','west','up','down','south','north']){
                                const face=cube.uv?.[side];if(!face){faces[side]={texture:null,uv:[0,0,0,0]};continue;}
                                const [u,v]=face.uv,[w,h]=face.uv_size||(['up','down'].includes(side)?[size[0],size[2]]:['east','west'].includes(side)?[size[2],size[1]]:[size[0],size[1]]);
                                faces[side]={texture:textureIndex,rotation:face.uv_rotation||0,uv:['up','down'].includes(side)?[u+w,v+h,u,v]:[u,v,u+w,v+h]};
                            }
                        }
                        const element={uuid:id(index++),type:'cube',name:cube.name||bone.name,from:from.map((value,i)=>value+offset[i]),to:to.map((value,i)=>value+offset[i]),origin:pivot.map((value,i)=>value+offset[i]),rotation,inflate:cube.inflate||0,visibility:cube.visibility!==false,faces};
                        if(cube.layer===true)element.layer=true;
                        elements.push(element);group.children.push(element.uuid);
                    }
                    const parent=byName.get(bone.parent);if(parent)parent.children.push(group);
                }
                const outliner=groups.filter((group,index)=>!byName.has(preset.bones[index].parent));
                const serialize=group=>({uuid:group.uuid,children:group.children.map(child=>typeof child==='string'?child:serialize(child))});
                const snapshot={...model,elements,groups:groups.map(group=>({uuid:group.uuid,name:group.name,origin:group.origin,rotation:group.rotation})),outliner:outliner.map(serialize),resolution:{width:preset.texturewidth||64,height:preset.textureheight||64}};
                skinSnapshots.set(snapshotKey,snapshot);if(skinSnapshots.size>16)skinSnapshots.delete(skinSnapshots.keys().next().value);
                return snapshot;
            };
            const prepareSourceModel=(model,defaultPose)=>{
                if(model.meta.model_format!=='skin'||!model.skin_model)return model;
                const result=skinReadQueue.then(()=>rebuildSkinModel(model,defaultPose));
                skinReadQueue=result.catch(()=>{});return result;
            };
            owned.push({delete(){skinSnapshots.clear();}});
            const readSource=async(element,force=false)=>{
                const receiver=receiverBase(element._lightflowProject||window.Project);
                if(!element.source_link)return {status:'empty',path:null};
                let link;
                try{link=JSON.parse(element.source_link);if(!link||typeof link!=='object'||Array.isArray(link))return {status:'incompatible'};}catch(_){return {status:'incompatible'};}
                const key=core.sourceCacheKey(link,receiver,paths);
                if(!force&&element.source_revision_pin&&element.source_revision_snapshot){
                    try{
                        const snapshot=JSON.parse(element.source_revision_snapshot);
                        if(snapshot.revision===element.source_revision_pin){
                            const model=core.parseBBModel(snapshot.model),manifest=core.inspectBBModel(model);
                            const path=core.resolveLinkReference(link,receiver,paths),cacheKey=key+'#'+snapshot.revision;
                            if(manifest.canLink)return {status:'ready',path,cacheKey,key:cacheKey,revision:snapshot.revision,manifest,model};
                        }
                    }catch(_){/* Read the exact pinned revision from disk when possible. */}
                }
                if(!force&&key&&assetCache.has(key))return assetCache.get(key);
                const result=await core.readLinkedSource(link,receiver,paths,{readFile,readAsset:path=>readFile(path,'buffer'),prepareModel:prepareSourceModel},hash);
                if(result.status==='ready'){
                    result.key=result.cacheKey;
                    if(result.manifest.groups.length>0&&result.manifest.warnings.some(item=>item.code==='missing_element')){
                        result.warnings=result.manifest.warnings;
                    }
                    assetCache.set(result.key,result);
                }
                return result;
            };
            const ensureReloadPlaceholder=(element,project)=>{
                if(!project?.nodes_3d||project.nodes_3d[element.uuid])return;
                const mesh=new THREE.Object3D();
                mesh.name=element.uuid;mesh.type=element.type;mesh.isElement=true;mesh.visible=element.visibility!==false;
                mesh.geometry=new THREE.BufferGeometry();mesh.geometry.boundingBox=new THREE.Box3().makeEmpty();
                mesh.fix_position=new THREE.Vector3();mesh.fix_rotation=new THREE.Euler();
                mesh.userData.lightflowSceneLinkPlaceholder=true;
                project.nodes_3d[element.uuid]=mesh;
                project.model_3d?.add(mesh);
            };

            const scenePropertySchemas=new Map();
            const sceneProperties=Type=>{
                const current=Object.values(Type.properties||{});
                if(!disposed){scenePropertySchemas.set(Type,current);return current;}
                return [...new Map([...(scenePropertySchemas.get(Type)||[]),...current].map(prop=>[prop.name,prop])).values()];
            };
            const sceneChildTypes=['lightflow_pose_group','group','cube'];
            // Blockbench's recursive OutlinerElement.duplicate() appends every copied
            // child to Outliner.selected, including bones with relative transforms.
            // Retain the complete undo payload, but restore the intended actor-only
            // selection before Blockbench captures the selection for Redo.
            const pendingDuplicateActors=new WeakMap();
            function settleDuplicateActors({aspects,message}){
                const save=Undo.current_save,actors=save&&pendingDuplicateActors.get(save);
                if(!actors)return;
                pendingDuplicateActors.delete(save);
                if(!aspects?.selection||!['Duplicate elements','Duplicate selection'].includes(message))return;
                const selection=Outliner.selected;
                const copiedRoots=new Set([...actors].filter(actor=>selection.includes(actor)));
                if(!copiedRoots.size)return;
                const nested=node=>{
                    for(let parent=node?.parent;parent&&parent!=='root';parent=parent.parent){
                        if(copiedRoots.has(parent))return true;
                    }
                    return false;
                };
                const inherited=selection.filter(nested);
                if(!inherited.length)return;
                // Alt-drag can pass the live selection AS the undo element list.
                if(aspects.elements===selection)aspects.elements=selection.slice();
                const drop=new Set(inherited);
                for(let i=selection.length-1;i>=0;i--)if(drop.has(selection[i])){
                    selection[i].selected=false;
                    selection.splice(i,1);
                }
                window.updateSelection?.();
            }
            owned.push(Blockbench.on('finish_edit',settleDuplicateActors));
            class SceneInstanceElement extends OutlinerElement {
                constructor(data,uuid){super(data,uuid);this.children=[];this.isOpen=false;for(const prop of sceneProperties(SceneInstanceElement))prop.reset(this);if(data)this.extend(data);}
                duplicate(){
                    const copy=super.duplicate();copy._lightflowProject=this._lightflowProject||Project;
                    const save=Undo.current_save;
                    if(save){
                        let actors=pendingDuplicateActors.get(save);
                        if(!actors)pendingDuplicateActors.set(save,actors=new Set());
                        actors.add(copy);
                    }
                    refreshInstance(copy);return copy;
                }
                get icon(){
                    // Read the saved reactive source format, not the receiver or the display name.
                    switch(this.source_model_format||this._lightflowManifest?.format){
                        case 'skin':return 'icon-player';
                        case 'bedrock_structure':return 'lightflow:grassblock';
                        default:return 'kid_star';
                    }
                }
                set icon(value){
                    // Keep explicit per-instance icons from extensions ahead of the automatic fallback.
                    Object.defineProperty(this,'icon',{value,writable:true,configurable:true,enumerable:true});
                }
                get origin(){return this.position;}
                getWorldCenter(){return this.mesh?.getWorldPosition(new THREE.Vector3())||new THREE.Vector3().fromArray(this.position);}
                extend(data){for(const prop of sceneProperties(SceneInstanceElement))prop.merge(this,data);this.sanitizeName();return this;}
                getUndoCopy(){const copy=new SceneInstanceElement(this,this.uuid);delete copy.parent;return copy;}
                getSaveCopy(meta){
                    const copy={type:'lightflow_scene_instance',uuid:this.uuid};
                    for(const prop of sceneProperties(SceneInstanceElement))prop.copy(this,copy);
                    const project=this._lightflowProject||window.Project,destination=project?.save_path;
                    if(copy.source_link&&destination&&(meta?.model_format||Blockbench.hasFlag?.('compiling_bbmodel'))){
                        try{
                            const link=JSON.parse(copy.source_link);
                            const rebased=core.rebaseLinkReference(link,receiverBase(project),destination,paths,confirmedSource(this));
                            if(rebased!==link)copy.source_link=JSON.stringify(rebased);
                        }catch(_){/* Preserve malformed legacy references for manual recovery. */}
                    }
                    return copy;
                }
                setColor(index){
                    this.color=index;
                    const row=document.getElementById(this.uuid)?.querySelector('.outliner_object');
                    if(row){for(const name of [...row.classList])if(name.startsWith('lightflow_scene_link_color_'))row.classList.remove(name);if(index>=0)row.classList.add(`lightflow_scene_link_color_${index%markerColors.length}`);}
                    window.updateSelection?.();
                    return this;
                }
                forEachChild(callback,type,includeSelf=false){if(includeSelf)callback(this);const visit=child=>{if(!type||(Array.isArray(type)?type.some(nodeType=>child instanceof nodeType):child instanceof type))callback(child);for(const nested of child.children||[])visit(nested);};this.children.forEach(visit);}
                openUp(){this.isOpen=true;this.parent?.openUp?.();return this;}
                select(...args){super.select(...args);syncPanel();if(Modes.animate){ensureTimeline();Animation.selected?.getBoneAnimator(this)?.select(true);}return this;}
                unselect(...args){super.unselect(...args);syncPanel();}
                static behavior={parent:true,child_types:sceneChildTypes,select_children:'self_first',unique_name:true,movable:true,rotatable:true,scalable:true,use_absolute_position:true,marker_color:true,parent_types:['root','group','armature_bone']};
            }
            Object.assign(SceneInstanceElement.prototype,{type:'lightflow_scene_instance',title:'Scene instance',movable:true,rotatable:true,scalable:true,needsUniqueName:true});
            SceneInstanceElement.prototype.buttons=[Outliner.buttons.locked,Outliner.buttons.visibility];
            owned.push(new Property(SceneInstanceElement,'string','scene_parameters',{default:''}));
            owned.push(new Property(SceneInstanceElement,'string','texture_override',{default:''}));
            owned.push(new Property(SceneInstanceElement,'string','terrain_layer_overrides',{default:''}));
            owned.push(new Property(SceneInstanceElement,'string','scene_text_overrides',{default:''}));
            owned.push(new Property(SceneInstanceElement,'boolean','include_scene_text',{default:true}));
            owned.push(new Property(SceneInstanceElement,'boolean','secondary_skin_layer',{default:false}));
            owned.push(new Property(SceneInstanceElement,'boolean','animate_flipbooks',{default:true}));
            owned.push(new Property(SceneInstanceElement,'string','source_revision_pin',{default:''}));
            owned.push(new Property(SceneInstanceElement,'string','source_revision_snapshot',{default:''}));
            for(const[key,type,value]of[['name','string','Scene instance'],['source_link','string',''],['source_revision','string',''],['include_geometry','boolean',true],['include_billboards','boolean',true],['animation_id','string',''],['animation_ids','array',[]],['animation_layers','array',[]],['animation_locked','boolean',false],['animation_offset','number',0],['animation_time','number',0],['animation_loop','boolean',true],['animation_loop_override','boolean',false],['position','vector',[0,0,0]],['rotation','vector',[0,0,0]],['scale','vector',[1,1,1]],['color','number',-1],['visibility','boolean',true],['locked','boolean',false]])owned.push(new Property(SceneInstanceElement,type,key,{default:value}));
            owned.push(new Property(SceneInstanceElement,'string','source_model_format',{default:''}));
            const migratedRoots=[];
            for(const project of window.ModelProject?.all||[]){for(const element of project.elements||[]){
                if(element?.type!=='lightflow_scene_instance'||element instanceof SceneInstanceElement)continue;
                Object.setPrototypeOf(element,SceneInstanceElement.prototype);
                if(!Number.isInteger(element.color))element.color=-1;
                ensureReloadPlaceholder(element,project);
                migratedRoots.push(element);
            }}
            if(migratedRoots.length)SceneInstanceElement.preview_controller={setup(){},updateAll(){},updateTransform(){},updateVisibility(){},updateSelection(){},updateRenderOrder(){},remove(){}};
            window.LightflowSceneInstanceElement=SceneInstanceElement;

            class ScenePoseElement extends OutlinerElement {
                constructor(data,uuid){super(data,uuid);this.children=[];this.isOpen=false;for(const prop of sceneProperties(ScenePoseElement))prop.reset(this);if(data)this.extend(data);}
                duplicate(){
                    const copy=super.duplicate();
                    // Blockbench increments numeric suffixes and makes names unique across the outliner.
                    // Linked bones are addressed by source_group_id within their own instance.
                    copy.name=this.name;
                    return copy;
                }
                get origin(){return this.position;}
                getWorldCenter(){return this.mesh?.getWorldPosition(new THREE.Vector3())||new THREE.Vector3().fromArray(this.position);}
                extend(data){for(const prop of sceneProperties(ScenePoseElement))prop.merge(this,data);this.sanitizeName();return this;}
                getUndoCopy(){const copy=new ScenePoseElement(this,this.uuid);delete copy.parent;return copy;}
                getSaveCopy(){const copy={type:'lightflow_pose_group',uuid:this.uuid};for(const prop of sceneProperties(ScenePoseElement))prop.copy(this,copy);return copy;}
                forEachChild(callback,type,includeSelf=false){if(includeSelf)callback(this);const visit=child=>{if(!type||(Array.isArray(type)?type.some(nodeType=>child instanceof nodeType):child instanceof type))callback(child);for(const nested of child.children||[])visit(nested);};this.children.forEach(visit);}
                openUp(){this.isOpen=true;this.parent?.openUp?.();return this;}
                select(...args){super.select(...args);syncPanel();if(Modes.animate){ensureTimeline();Animation.selected?.getBoneAnimator(this)?.select(true);}return this;}
                unselect(...args){super.unselect(...args);syncPanel();}
                static behavior={parent:true,child_types:sceneChildTypes,select_children:'self_first',unique_name:true,movable:true,rotatable:true,scalable:true,use_absolute_position:true,parent_types:['lightflow_scene_instance','lightflow_pose_group']};
            }
            Object.assign(ScenePoseElement.prototype,{type:'lightflow_pose_group',title:'Local pose',icon:'accessibility_new',movable:true,rotatable:true,scalable:true,needsUniqueName:true});
            ScenePoseElement.prototype.buttons=[Outliner.buttons.locked,Outliner.buttons.visibility];
            owned.push(new Property(ScenePoseElement,'string','texture_override',{default:''}));
            for(const[key,type,value]of[['name','string','Group'],['source_group_id','string',''],['pose_mode','string','additive'],['position','vector',[0,0,0]],['rotation','vector',[0,0,0]],['scale','vector',[1,1,1]],['visibility','boolean',true],['locked','boolean',false]])owned.push(new Property(ScenePoseElement,type,key,{default:value}));
            const migratedPoses=[];
            for(const project of window.ModelProject?.all||[]){for(const element of project.elements||[]){
                if(element?.type!=='lightflow_pose_group'||element instanceof ScenePoseElement)continue;
                Object.setPrototypeOf(element,ScenePoseElement.prototype);
                ensureReloadPlaceholder(element,project);
                migratedPoses.push(element);
            }}
            if(migratedPoses.length)ScenePoseElement.preview_controller={setup(){},updateAll(){},updateTransform(){},updateVisibility(){},updateSelection(){},updateRenderOrder(){},remove(){}};
            OutlinerElement.registerType(SceneInstanceElement,'lightflow_scene_instance');
            OutlinerElement.registerType(ScenePoseElement,'lightflow_pose_group');
            window.LightflowScenePoseElement=ScenePoseElement;
            const rootOf=element=>{let node=element;while(node&&node!=='root'){if(node.type==='lightflow_scene_instance')return node;node=node.parent;}return null;};
            const isSkinRoot=root=>root?.type==='lightflow_scene_instance'&&(root._lightflowManifest?.format||root.source_model_format)==='skin';
            const hasPoseRig=root=>root?.type==='lightflow_scene_instance'&&
                (root._lightflowManifest?root._lightflowManifest.groups.length>0:isSkinRoot(root)||root.children.some(child=>child.type==='lightflow_pose_group'));
            const recordFor=element=>sourceForPose.get(element)||null;
            const setupNode=(element,controller)=>{
                const node=new THREE.Group();node.name=element.uuid;node.type=element.type;node.isElement=true;
                Project.nodes_3d[element.uuid]=node;
                node.rotation.order=window.Format?.euler_order||'ZYX';
                controller.updateTransform(element);
                controller.dispatchEvent('setup',{element});
            };
            class LinkedNodeAnimator extends BoneAnimator {
                select(...args){const result=super.select(...args);showSourceKeyframes(this.getGroup());return result;}
                createKeyframe(...args){
                    if(this.animation._lightflowSceneLinkClock){
                        delete this.animation._lightflowSceneLinkClock;
                        this.animation.name=t("scene_animation");
                        this.animation.add(false);timelineCarriers.delete(Project);
                    }
                    return super.createKeyframe(...args);
                }
            }
            LinkedNodeAnimator.prototype.type='lightflow_scene_pose_animation';
            const poseChannel='lightflow_pose';
            const controlChannelPrefix='lightflow_control:';
            const controlId=channel=>typeof channel==='string'&&/^lightflow_control:[a-zA-Z_]\w*$/.test(channel)?channel.slice(controlChannelPrefix.length):null;
            const controlNumeric=p=>p.type==='slider'||p.type==='number';
            const controlDefinition=(root,id)=>designs.get(root)?.def.properties.find(p=>p.id===id);
            function controlKeyData(p,value){
                const normalized=core.normalizeSceneControlValue(p,value);
                return controlNumeric(p)?{data_points:[{x:normalized}]}:{
                    data_points:[{x:0}],interpolation:'step',lightflow_control_value:JSON.stringify(normalized)
                };
            }
            function discreteControlKeyValue(p,key){
                try{return core.normalizeSceneControlValue(p,JSON.parse(key.lightflow_control_value));}
                catch{return core.normalizeSceneControlValue(p,p.value);}
            }
            const poseChannels={...BoneAnimator.prototype.channels,[poseChannel]:{name:t('pose_channel'),mutable:true,transform:true,max_data_points:1}};
            class LinkedInstanceAnimator extends LinkedNodeAnimator {
                constructor(...args){super(...args);this[poseChannel]||=[];this.muted[poseChannel]??=false;}
                get channels(){
                    if(this._scenePropertyChannels)return this._scenePropertyChannels;
                    return hasPoseRig(OutlinerNode.uuids[this.uuid])?poseChannels:BoneAnimator.prototype.channels;
                }
                prepareKeyframeChannel(channel){
                    const id=controlId(channel);
                    if(!id)return Object.hasOwn(this.channels,channel);
                    const p=controlDefinition(this.getGroup(),id);
                    if(!this._scenePropertyChannels)Vue.set(this,'_scenePropertyChannels',{...this.channels});
                    if(hasPoseRig(this.getGroup())&&!this._scenePropertyChannels[poseChannel])Vue.set(this._scenePropertyChannels,poseChannel,poseChannels[poseChannel]);
                    if(this.channels[channel]){
                        if(p&&this.channels[channel].name!==p.name)this.channels[channel].name=p.name;
                        return true;
                    }
                    Vue.set(this,channel,[]);
                    Vue.set(this.muted,channel,false);
                    Vue.set(this._scenePropertyChannels,channel,{
                        name:p?.name||id,mutable:true,transform:true,max_data_points:2,lightflowScalar:true,
                        defaultValue:()=>{const prop=controlDefinition(this.getGroup(),id);return prop&&controlNumeric(prop)?core.normalizeSceneControlValue(prop,prop.value):0;}
                    });
                    return true;
                }
                select(...args){
                    for(const channel of Object.keys(this._scenePropertyChannels||{}))if(controlId(channel))this.prepareKeyframeChannel(channel);
                    return super.select(...args);
                }
                addKeyframe(data,uuid){
                    if(controlId(data.channel))this.prepareKeyframeChannel(data.channel);
                    if(data.channel===poseChannel&&this._scenePropertyChannels&&!this._scenePropertyChannels[poseChannel])
                        Vue.set(this._scenePropertyChannels,poseChannel,poseChannels[poseChannel]);
                    return super.addKeyframe(data,uuid);
                }
                displayFrame(multiplier=1){if(disposed)return;this._lightflowPoseWeight=multiplier;return super.displayFrame(multiplier);}
                createKeyframe(value,time,channel,undo,select){
                    const id=controlId(channel);
                    if(id){
                        const p=controlDefinition(this.getGroup(),id);
                        if(!this.prepareKeyframeChannel(channel)||(!p&&!value))return;
                        if(!value&&p)value=controlKeyData(p,designs.get(this.getGroup())?.values[id]??p.value);
                    }
                    if(channel===poseChannel){
                        if(!hasPoseRig(this.getGroup()))return;
                        if(!value?.lightflow_pose_snapshot){
                            if(!activeMounts.has(this.getGroup())){Blockbench.showQuickMessage(t('source_unavailable'));return;}
                            value={lightflow_pose_snapshot:captureLinkedPose(this.getGroup()),lightflow_pose_label:t('pose_current')};
                        }
                    }
                    return super.createKeyframe(value,time,channel,undo,select);
                }
                getUndoCopy(options={}){
                    const copy=super.getUndoCopy(options),keys=this[poseChannel]||[];
                    // Keep authored snapshots serializable even after owned global Property definitions unload.
                    copy.keyframes||=[];
                    for(const key of keys){let saved=copy.keyframes.find(item=>item.uuid===key.uuid);if(!saved){saved=key.getUndoCopy(true);copy.keyframes.push(saved);}
                        for(const field of ['lightflow_pose_snapshot','lightflow_pose_label'])if(key[field]!==undefined)saved[field]=JSON.parse(JSON.stringify(key[field]));}
                    for(const key of this.keyframes)if(controlId(key.channel)&&key.lightflow_control_value!==undefined){
                        const saved=copy.keyframes.find(item=>item.uuid===key.uuid);
                        if(saved)saved.lightflow_control_value=key.lightflow_control_value;
                    }
                    return copy;
                }
            }
            LinkedInstanceAnimator.prototype.type='lightflow_scene_instance_animation';
            for(const [type,key,value]of [['object','lightflow_pose_snapshot',{}],['string','lightflow_pose_label','']])owned.push(new Property(Keyframe,type,key,{default:value,exposed:false,condition:key=>key.channel===poseChannel}));
            owned.push(new Property(Keyframe,'string','lightflow_control_value',{default:'',exposed:false,condition:key=>!!controlId(key.channel)}));
            SceneInstanceElement.animator=LinkedInstanceAnimator;
            ScenePoseElement.animator=LinkedNodeAnimator;
            const upgradeLinkedAnimators=()=>{
                for(const project of window.ModelProject?.all||[])for(const animation of project.animations||[])for(const[id,animator]of Object.entries(animation.animators||{})){
                    const element=(project.elements||[]).find(node=>node.uuid===id);
                    if(!element||!['lightflow_scene_instance','lightflow_pose_group'].includes(element.type))continue;
                    Object.setPrototypeOf(animator,element.type==='lightflow_scene_instance'?LinkedInstanceAnimator.prototype:LinkedNodeAnimator.prototype);
                    if(element.type==='lightflow_scene_instance'){animator[poseChannel]||=[];animator.muted[poseChannel]??=false;for(const key of animator[poseChannel])key.transform=true;}
                }
            };
            upgradeLinkedAnimators();
            function captureLinkedPose(root){
                const groups={};
                for(const pose of treeFor(root).values())if(pose.mesh)groups[pose.source_group_id]=pose.mesh.userData.lightflowPoseBase||{position:pose.mesh.position.toArray(),rotation:[pose.mesh.rotation.x,pose.mesh.rotation.y,pose.mesh.rotation.z].map(Math.radToDeg),scale:pose.mesh.scale.toArray()};
                return core.normalizePoseSnapshot({version:1,groups});
            }
            for(const Type of [SceneInstanceElement,ScenePoseElement]){
                Type.behavior.has_pivot=true;Type.behavior.resizable=true;
                Type.prototype.size=function(axis){
                    if(!this.mesh)return axis===undefined?[1,1,1]:1;
                    this.mesh.updateWorldMatrix(true,true);const inverse=new THREE.Matrix4().copy(this.mesh.matrixWorld).invert(),box=new THREE.Box3();
                    this.mesh.traverseVisible(mesh=>{if(!mesh.isMesh||!mesh.geometry||mesh.userData.lightflowTerrainBufferOwner)return;if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();box.union(mesh.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().copy(inverse).multiply(mesh.matrixWorld)));});
                    const size=box.isEmpty()?new THREE.Vector3(1,1,1):box.getSize(new THREE.Vector3());const values=size.toArray().map((value,index)=>Math.max(.001,value*Math.abs(this.scale[index])));
                    return axis===undefined?values:values[axis];
                };
                Type.prototype.resize=function(value,axis,negative,_allowNegative,bidirectional){
                    // Native Size sliders read scale[] for scalable elements and
                    // pass a modifier callback. Gizmo handles pass a numeric
                    // geometry delta with a saved old_size. Keep those contracts
                    // separate so typing 2 writes scale 2, not 2 / mesh width.
                    if(typeof value==='function'){
                        const next=Number(value(this.scale[axis]));
                        if(!Number.isFinite(next))return this;
                        this.scale[axis]=next;
                        delete this.temp_data.lightflowResize;
                    }else{
                        const change=Number(value);if(!Number.isFinite(change))return this;
                        const old=this.temp_data.old_size??this.size();
                        if(this.temp_data.lightflowResize?.old!==old)this.temp_data.lightflowResize={old,scale:this.scale.slice()};
                        const baseline=this.temp_data.lightflowResize.scale,before=Array.isArray(old)?old[axis]:old;
                        if(!Number.isFinite(before))return this;
                        const delta=change*(negative?-1:1)*(bidirectional?2:1);
                        this.scale[axis]=baseline[axis]*Math.max(.001,before+delta)/Math.max(.001,before);
                    }
                    this.preview_controller.updateTransform(this);TickUpdates.selection=true;
                    return this;
                };
            }
            instanceController=new NodePreviewController(SceneInstanceElement,{
                setup(element){setupNode(element,this);},
                updateTransform(element){if(!element.mesh)return;NodePreviewController.prototype.updateTransform.call(this,element);element.mesh.scale.fromArray(element.scale);element.mesh.visible=element.visibility!==false;element.mesh.fix_position=element.mesh.position.clone();element.mesh.fix_rotation=element.mesh.rotation.clone();if(!updatingAnimatedTree)window.ShaderEngine?.refreshExternalMeshTransforms?.(element.mesh);updateOutline();},
                updateVisibility(element){NodePreviewController.prototype.updateVisibility.call(this,element);if(mountedSceneTexts.has(element))window.LightflowSceneText?.refresh();},
                remove(element){clearMounted(element);NodePreviewController.prototype.remove.call(this,element);}
            });
            poseController=new NodePreviewController(ScenePoseElement,{
                setup(element){setupNode(element,this);},
                updateTransform(element){if(!element.mesh)return;const source=recordFor(element),parent=element.parent;
                    const owner=rootOf(element);const parentMesh=parent?.mesh||owner?.mesh||Project.model_3d;
                    if(element.mesh.parent!==parentMesh)parentMesh.add(element.mesh);
                    element.mesh.rotation.order=owner?._lightflowEulerOrder||'ZYX';
                    const base=source?core.resolveGroupPose(source,{mode:element.pose_mode,position:element.position,rotation:element.rotation,scale:element.scale},element.mesh.rotation.order):null;
                    const parentSource=parent?.type==='lightflow_pose_group'?recordFor(parent):null;
                    element.mesh.position.fromArray(base?base.position.map((value,i)=>value-(parentSource?.origin?.[i]||0)):element.position);
                    if(base)element.mesh.quaternion.fromArray(base.quaternion);else element.mesh.rotation.fromArray(element.rotation.map(Math.degToRad));
                    element.mesh.scale.fromArray(base?.scale||element.scale);
                    const frames=poseTrackFrames.get(owner)||[];
                    if(frames.length){const position=element.mesh.position.clone(),rotation=element.mesh.quaternion.clone(),scale=element.mesh.scale.clone();
                        for(const frame of frames){const target=frame.groups[element.source_group_id];if(!target)continue;
                            if(frame.override){element.mesh.position.copy(position);element.mesh.quaternion.copy(rotation);element.mesh.scale.copy(scale);}
                            element.mesh.position.lerp(new THREE.Vector3().fromArray(target.position),frame.weight);
                            element.mesh.quaternion.slerp(new THREE.Quaternion().fromArray(target.quaternion),frame.weight);
                            element.mesh.scale.lerp(new THREE.Vector3().fromArray(target.scale),frame.weight);
                        }
                    }
                    element.mesh.userData.lightflowPoseBase={position:element.mesh.position.toArray(),rotation:[element.mesh.rotation.x,element.mesh.rotation.y,element.mesh.rotation.z].map(Math.radToDeg),scale:element.mesh.scale.toArray()};
                    element.mesh.visible=element.visibility!==false&&source?.visible!==false;
                    applyPoseAnimation(element);
                    applyDesignTransform(element.mesh,designs.get(owner)?.targets.get(element.source_group_id),source);
                    if(element.visibility===false)element.mesh.visible=false;
                    element.mesh.fix_position=element.mesh.position.clone();element.mesh.fix_rotation=element.mesh.rotation.clone();
                    element.mesh.fix_scale=element.mesh.scale.clone();
                    this.dispatchEvent('update_transform',{element});
                    if(!updatingAnimatedTree)window.ShaderEngine?.refreshExternalMeshTransforms?.(element.mesh);
                    if(!updatingAnimatedTree)updateOutline();
                }
            });
            const nativeEdit=window.TransformerModule?.modules.edit;
            if(nativeEdit){
                const module=new TransformerModule('lightflow_link_rotate',{
                    priority:2,condition:()=>!!(Modes.edit||Modes.render)&&Toolbox.selected.id==='rotate_tool'&&Outliner.selected.length>0&&Outliner.selected.every(node=>['lightflow_scene_instance','lightflow_pose_group'].includes(node.type)),
                    updateGizmo:nativeEdit.updateGizmo,calculateOffset:nativeEdit.calculateOffset,onStart(context){this.lightflowRotationFrame=null;nativeEdit.onStart.call(this,context);},
                    onMove(context){
                        const difference=context.value-(this.initial_value||0),space=getEditTransformSpace();
                        this.lightflowRotationFrame||=new Map();
                        const nodes=Outliner.selected.filter(node=>{for(let parent=node.parent;parent instanceof OutlinerNode;parent=parent.parent)if(Outliner.selected.includes(parent))return false;return true;});
                        for(const node of nodes){
                            node.mesh.updateWorldMatrix(true,false);
                            if(!this.lightflowRotationFrame.has(node))this.lightflowRotationFrame.set(node,{rotation:node.rotation.slice(),quaternion:node.mesh.quaternion.clone(),euler:node.mesh.rotation.clone(),parent:node.mesh.parent.getWorldQuaternion(new THREE.Quaternion())});
                            const frame=this.lightflowRotationFrame.get(node);
                            const axis=context.axis_number===undefined?context.rotate_normal:context.axis_number;
                            const normal=axis instanceof THREE.Vector3?axis.clone():new THREE.Vector3().setComponent(axis,1);
                            let target;
                            if(space>=2)target=frame.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(normal,Math.degToRad(difference)));
                            else{
                                if(space===0)normal.applyQuaternion(frame.parent.clone().invert());
                                else if(space instanceof OutlinerNode)normal.applyQuaternion(space.mesh.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(frame.parent.clone().invert());
                                target=new THREE.Quaternion().setFromAxisAngle(normal,Math.degToRad(difference)).multiply(frame.quaternion);
                            }
                            const source=node.type==='lightflow_pose_group'?recordFor(node):null,order=node.mesh.rotation.order;
                            if(source){
                                const resolved=core.resolveGroupPose(source,{mode:node.pose_mode,position:node.position,rotation:frame.rotation,scale:node.scale},order),baseEuler=new THREE.Euler().setFromQuaternion(new THREE.Quaternion().fromArray(resolved.quaternion),order),desired=new THREE.Euler().setFromQuaternion(target,order);
                                desired.x-=frame.euler.x-baseEuler.x;desired.y-=frame.euler.y-baseEuler.y;desired.z-=frame.euler.z-baseEuler.z;target.setFromEuler(desired);
                                if(node.pose_mode!=='absolute')target.premultiply(new THREE.Quaternion().fromArray(core.resolveGroupPose(source,{mode:'additive',rotation:[0,0,0],position:[0,0,0],scale:[1,1,1]},order).quaternion).invert());
                            }
                            const euler=new THREE.Euler().setFromQuaternion(target,order);node.rotation=difference===0?frame.rotation.slice():[euler.x,euler.y,euler.z].map(Math.radToDeg);node.preview_controller.updateTransform(node);
                        }
                        window.updateSelection?.();updateOutline();
                    },onEnd(context){nativeEdit.onEnd.call(this,context);this.lightflowRotationFrame=null;updateOutline();}
                });
                owned.push({delete(){if(TransformerModule.modules[module.id]===module)delete TransformerModule.modules[module.id];}});
            }
            for(const element of [...migratedRoots,...migratedPoses].filter(element=>Project?.elements?.includes(element))){
                const oldMesh=element.mesh;
                oldMesh?.parent?.remove(oldMesh);
                if(oldMesh?.userData?.lightflowSceneLinkPlaceholder)oldMesh.geometry?.dispose?.();
                if(Project.nodes_3d?.[element.uuid]===oldMesh)delete Project.nodes_3d[element.uuid];
                element.preview_controller?.setup?.(element);
            }
            function getSemanticAlphaTest(material) {
                const semantic=material?.userData?.saSemanticAlphaTest;
                return material?.isShaderMaterial&&material.alphaTest===0&&Number.isFinite(semantic)
                    ? semantic : material?.alphaTest;
            }
            const renderResources=new Map();
            let linkedFlipbookTimer=null;
            const updateLinkedFlipbooks=(now,cinematic=null)=>{
                let active=false,changed=false;
                const studio=window.StudioRender;
                for(const resources of renderResources.values()){
                    if(!resources.flipbooks?.size||![...resources.users].some(root=>root._lightflowProject===Project&&(root.include_geometry!==false||root.include_billboards!==false)&&root.animate_flipbooks!==false))continue;
                    active=true;
                    if(studio?.textureAnimationsPaused)continue;
                    const time=studio?.textureAnimationTime?.(now)??now;
                    const elapsed=cinematic?.deterministic&&Number.isFinite(cinematic.timeSeconds)?cinematic.timeSeconds*1000:time-resources.flipbookStart;
                    resources.flipbookElapsed=elapsed;
                    for(const flipbook of resources.flipbooks){
                        changed=flipbook.draw(elapsed)||changed;
                    }
                }
                if(changed){
                    window.LightManagerMarkShadowsDirty?.({scene:true});
                    window.LightflowAnimationRuntime?.markSceneMotion?.();
                }
                return {active,changed};
            };
            const ensureLinkedFlipbookTimer=()=>{
                if(linkedFlipbookTimer!==null)return;
                linkedFlipbookTimer=setInterval(()=>{
                    const cinematic=window.LightflowCinematicFrameContext;
                    const {active,changed}=updateLinkedFlipbooks(performance.now(),cinematic);
                    if(!active){clearInterval(linkedFlipbookTimer);linkedFlipbookTimer=null;return;}
                    if(changed&&cinematic?.source!=='lightflow_cinematic_render'){
                        if(window.ShaderEngine?.requestPreviewRender)window.ShaderEngine.requestPreviewRender({cause:'scene_link_flipbook'});
                        else window.Preview?.selected?.render?.();
                    }
                },16);
            };
            owned.push(Blockbench.on('lightflow_cinematic_frame_evaluated',context=>{
                if(context?.source==='lightflow_cinematic_render')updateLinkedFlipbooks(performance.now(),context);
            }),{delete(){if(linkedFlipbookTimer!==null)clearInterval(linkedFlipbookTimer);linkedFlipbookTimer=null;}});
            const activeMounts=new WeakMap();
            const fallbackMaterials=[0xb8c2cf,0x9eaab9,0xd6dce5,0x818d9e,0xadb9c8,0xa4b0bf]
                .map(color=>new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));
            const hiddenFaceMaterial=new THREE.MeshBasicMaterial({visible:false});
            const getTextureSource=(texture,sourcePath)=>{
                const source=String(texture?.source||'');
                if(source.startsWith('data:')||source.startsWith('blob:'))return source;
                const file=String(texture?.path||texture?.relative_path||source||'');
                if(!file)return '';
                try{
                    const absolute=paths.resolve(paths.dirname(sourcePath),file);
                    const url=absolute.split('/').map((part,i)=>i===0&&/^[a-z]:$/i.test(part)?part:encodeURIComponent(part)).join('/');
                    return new URL((absolute.startsWith('//')?'file:':absolute.startsWith('/')?'file://':'file:///')+url).href;
                }
                catch(_){return '';}
            };
            const decodeTerrainArray=descriptor=>{
                const constructors={Float32Array,Uint8Array,Uint16Array,Uint32Array,Int8Array,Int16Array,Int32Array};
                if(!Object.prototype.hasOwnProperty.call(constructors,descriptor.type))throw new Error('Unsupported terrain buffer type');
                const Type=constructors[descriptor.type];
                const binary=atob(descriptor.data),bytes=new Uint8Array(binary.length);
                for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
                if(bytes.byteLength%Type.BYTES_PER_ELEMENT)throw new Error('Misaligned terrain buffer');
                return new Type(bytes.buffer);
            };
            const terrainMaterialPrograms=new WeakMap();
            // Only the loader can certify the entire RGBA image (including
            // every flipbook frame). Never inherit this proof via userData.
            const terrainBlendImages=new WeakMap();
            const rememberTerrainBlendImage=texture=>{
                terrainBlendImages.set(texture,{image:texture.image,version:texture.version});
            };
            const terrainCoverageIsEmpty=material=>{
                const map=material?.map,proof=terrainBlendImages.get(map);
                if(!proof||proof.image!==map.image||proof.version!==map.version||
                    map.format!==THREE.RGBAFormat||map.type!==THREE.UnsignedByteType||
                    map.generateMipmaps||map.mipmaps?.length||!material.is_sa_cloned||
                    material.sa_material_instance_id||material.sa_source_render_mode!=='default'||
                    material.sa_alpha_mode!=='blend'||material.sa_source_alpha_class!=='translucent')return false;
                const u=material.uniforms;
                if(u?.map?.value!==map||u.EMISSIVE?.value!==false||u.uSAAlphaMode?.value!==0||
                    u.saLayeredTextureEnabled?.value||u.lfRcSolid?.value||
                    material.defines?.SA_RENDERCRAFT_RIM_GLOW!=null||
                    material.defines?.SA_RENDERCRAFT_GLOW_BLOOM!=null||
                    material.defines?.SA_RENDERCRAFT_STUDIO_BLOOM!=null)return false;
                // Classic and RenderCraft beauty use sampled alpha times
                // clamped opacity. Optical density changes RGB only.
                const program=terrainMaterialPrograms.get(material);
                return !!program&&program.blendFragment===material.fragmentShader&&
                    program.blendShader===material.sa_shader_id&&canShareTerrainCoverageProgram(material,true);
            };
            // Three r129 decodes an sRGB albedo even when Blockbench's ordinary
            // canvas uses LinearEncoding (display bytes). Convert it back only
            // on the unmanaged native terrain path, never into a render target.
            const terrainDisplayTransfer={value:0};
            const isLegacyTerrainAlbedo=material=>!!material?.isMeshBasicMaterial&&!material.is_sa_cloned&&
                THREE.sRGBEncoding!=null&&material.map?.encoding===THREE.sRGBEncoding&&
                THREE.ShaderChunk?.encodings_pars_fragment?.includes('LinearTosRGB');
            const setTerrainDisplayTransfer=(renderer,material)=>{
                if(!material?.isMeshBasicMaterial)return;
                terrainDisplayTransfer.value=renderer.outputEncoding===THREE.LinearEncoding&&!renderer.getRenderTarget()&&
                    window.Preview?.all?.some(preview=>preview.renderer===renderer)?1:0;
            };
            // Only certify the actual closures installed here, not public
            // signature strings (which other plugins can copy or mutate).
            // The camera manager has its own identity registry; allow one
            // registered camera decorator on either side of the terrain hook.
            const canShareTerrainCoverageProgram=(material,allowSkin=false)=>{
                const terrain=terrainMaterialPrograms.get(material);
                const native=THREE.Material.prototype;
                // null means this material was never registered; false means
                // a formerly registered chain is no longer certified.
                if(!terrain)return null;
                if(material.onBuild!==native.onBuild||material.saRenderBatchAtlasTrackCompiledUniforms||
                    terrain.hook.lightflowPreviousOnBeforeCompile!==terrain.previous||
                    terrain.hook.lightflowTerrainSignature!==terrain.signature)return false;
                const manager=window.LightManagerCameraShadows;
                const camera=manager?.materials?.get(material);
                const knownCamera=(hook,key,previous,previousKey)=>{
                    const origin=manager?.materialHookOrigins?.get(hook);
                    return !!camera&&!!origin&&camera.hook===hook&&camera.key===key&&
                        camera.original===previous&&camera.originalKey===previousKey&&
                        origin.original===previous&&origin.originalKey===previousKey&&origin.key===key&&
                        hook.lightflowPreviousOnBeforeCompile===previous;
                };
                const skin=allowSkin&&window.ShaderEngine?.rcSkinHooks?.get(terrain.previous)===native.onBeforeCompile&&
                    terrain.previous.lightflowPreviousOnBeforeCompile===native.onBeforeCompile;
                const defaultPair=(terrain.previous===native.onBeforeCompile||skin)&&terrain.previousKey===native.customProgramCacheKey;
                if(material.onBeforeCompile===terrain.hook&&material.customProgramCacheKey===terrain.key){
                    return defaultPair||knownCamera(terrain.previous,terrain.previousKey,native.onBeforeCompile,native.customProgramCacheKey);
                }
                return defaultPair&&knownCamera(material.onBeforeCompile,material.customProgramCacheKey,terrain.hook,terrain.key);
            };
            const installTerrainMaterialSupport=(material,geometry)=>{
                if(!material)return;
                const atlas=!!geometry.getAttribute('bedrockGreedyRepeat'),ao=!!geometry.getAttribute('bedrockBlockAo');
                const legacyAlbedo=isLegacyTerrainAlbedo(material);
                if(!atlas&&!ao&&!legacyAlbedo)return;
                const native=THREE.Material.prototype;
                const camera=window.LightManagerCameraShadows?.materials?.get(material);
                const knownSurfaceHook=material.onBeforeCompile===native.onBeforeCompile&&
                    material.customProgramCacheKey===native.customProgramCacheKey||camera&&
                    material.onBeforeCompile===camera.hook&&material.customProgramCacheKey===camera.key&&
                    camera.original===native.onBeforeCompile&&camera.originalKey===native.customProgramCacheKey;
                // An installed managed surface already owns its atlas lookup and
                // AO. Leave auxiliary and unfamiliar material chains untouched.
                if(!terrainMaterialPrograms.has(material)&&material.is_sa_cloned&&
                    material.sa_shader_id==='cinematic_craft'&&material.onBuild===native.onBuild&&knownSurfaceHook&&
                    geometry.getAttribute('lightflowSurfaceAo')&&material.vertexShader?.includes('vLightflowTerrainAo=lightflowSurfaceAo;')&&
                    material.fragmentShader?.includes('lfResolveMaterialUvWithJacobian')&&
                    !material.fragmentShader.includes('#include <color_fragment>'))return;
                const installed=terrainMaterialPrograms.get(material);
                if(installed?.hook===material.onBeforeCompile&&installed.signature===`${atlas}:${ao}`)return;
                // Camera shadows and cloned coverage materials can retain this
                // hook below another decorator. Do not wrap that chain again.
                const seen=new Set();
                for(let hook=material.onBeforeCompile;typeof hook==='function'&&!seen.has(hook);hook=hook.lightflowPreviousOnBeforeCompile){
                    if(hook.lightflowTerrainSignature===`${atlas}:${ao}`)return;
                    seen.add(hook);
                }
                material.userData.lightflowTerrainProgram=true;
                const previous=material.onBeforeCompile,previousKey=material.customProgramCacheKey,key=previousKey?.bind(material);
                material.onBeforeCompile=function(shader,renderer){
                    previous?.call(this,shader,renderer);
                    // Defend shader sources as well: inherited hooks from older
                    // material chains must not duplicate declarations or AO.
                    const needsAtlas=atlas&&!shader.vertexShader.includes('varying vec2 vLinkTile;');
                    const needsAo=ao&&!shader.vertexShader.includes('SA_TERRAIN_VERTEX_AO')&&!shader.vertexShader.includes('varying float vLinkAo;');
                    const inject=(source,code)=>source.replace(/^(#version[^\n]*\n)?/,match=>match+code+'\n');
                    let vertex='',fragment='',assign='';
                    if(needsAtlas){
                        vertex+='attribute vec2 bedrockTileUv;\nattribute vec4 bedrockAtlasRect;\nattribute float bedrockGreedyRepeat;\nvarying vec2 vLinkTile;\nvarying vec4 vLinkRect;\nvarying float vLinkRepeat;\n';
                        fragment+='varying vec2 vLinkTile;\nvarying vec4 vLinkRect;\nvarying float vLinkRepeat;\nvec2 lightflowTerrainUv(vec2 uv){return vLinkRepeat<0.5?uv:vLinkRect.xy+(vLinkRect.zw-vLinkRect.xy)*fract(vLinkTile);}\n';
                        assign+='vLinkTile=bedrockTileUv;vLinkRect=bedrockAtlasRect;vLinkRepeat=bedrockGreedyRepeat;';
                    }
                    if(needsAo){vertex+='attribute float bedrockBlockAo;\nvarying float vLinkAo;\n';fragment+='varying float vLinkAo;\n';assign+='vLinkAo=bedrockBlockAo;';}
                    shader.vertexShader=inject(shader.vertexShader,vertex).replace(/void\s+main\s*\(\s*\)\s*\{/,match=>match+assign);
                    if(legacyAlbedo&&this.isMeshBasicMaterial&&shader.fragmentShader.includes('#include <encodings_fragment>')){
                        fragment+='uniform float lfTerrainDisplayTransfer;\n';
                        shader.uniforms.lfTerrainDisplayTransfer=terrainDisplayTransfer;
                        shader.fragmentShader=shader.fragmentShader.replace('#include <encodings_fragment>',
                            '#include <encodings_fragment>\nif(lfTerrainDisplayTransfer>0.5) gl_FragColor.rgb=LinearTosRGB(gl_FragColor).rgb;');
                    }
                    shader.fragmentShader=inject(shader.fragmentShader,fragment);
                    // Shader Architect resolves material UVs and neighbor offsets
                    // itself. Replacing those samples with the interpolated tile
                    // coordinate discards relief/alpha-bevel neighbor lookups.
                    if(atlas&&!shader.fragmentShader.includes('lfResolveMaterialUvWithJacobian')){
                        if(shader.fragmentShader.includes('#include <map_fragment>'))shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',THREE.ShaderChunk.map_fragment);
                        shader.fragmentShader=core.patchTerrainMapSamples(shader.fragmentShader);
                    }
                    if(ao&&!shader.fragmentShader.includes('diffuseColor.rgb *= vLinkAo;')&&shader.fragmentShader.includes('#include <color_fragment>'))shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb *= vLinkAo;');
                };
                material.onBeforeCompile.lightflowPreviousOnBeforeCompile=previous;
                material.onBeforeCompile.lightflowTerrainSignature=`${atlas}:${ao}`;
                material.customProgramCacheKey=()=>`${key?.()||''}|lightflow-terrain-${atlas}-${ao}`;
                const program={hook:material.onBeforeCompile,key:material.customProgramCacheKey,previous,previousKey,signature:`${atlas}:${ao}`};
                if(material.is_sa_cloned&&(material.sa_shader_id==='classic'||material.sa_shader_id==='cinematic_craft')&&
                    material.fragmentShader?.includes('#define SA_TEXTURE_ALPHA_OPAQUE 0')){
                    program.blendFragment=material.fragmentShader;
                    program.blendShader=material.sa_shader_id;
                }
                terrainMaterialPrograms.set(material,program);
                material.needsUpdate=true;
            };

            const createRenderResources=result=>{
                const existing=renderResources.get(result.cacheKey);
                if(existing?.revision===result.revision){result.model=existing.result.model;result.manifest=existing.result.manifest;return existing;}
                const resources={result,revision:result.revision,textures:new Map(),materials:new Map(),cubes:new Map(),owned:new Set(),users:new Set(),retired:false,batchVersion:0,batchCache:null,textureMeshes:[],stillFrames:new Map(),stillMaterials:new Map()};
                try{
                const terrain=core.terrainSections(result.model);
                const format=window.Formats?.[result.manifest.format];
                // Generic (and other per-texture UV formats) store face UVs
                // in the logical pixel domain of the assigned texture.
                resources.perTextureUvSize=result.manifest.format==='free'||!!format?.per_texture_uv_size;
                const groupTextureForElement=new Map();
                if(format?.per_group_texture)for(const group of result.manifest.groups){
                    if(group.texture===undefined||group.texture===null||group.texture===false||group.texture==='')continue;
                    for(const id of group.elementIds)groupTextureForElement.set(id,String(group.texture));
                }
                const usesDefaultTexture=(face,element)=>face&&face.texture!==null&&!groupTextureForElement.has(element?.uuid)&&
                    (format?.single_texture||format?.single_texture_default&&!face.texture&&face.texture!==0);
                const hasDefaultTextureFaces=(result.model.elements||[]).some(element=>
                    ['cube','mesh','billboard'].includes(element.type||'cube')&&Object.values(element.faces||{}).some(face=>usesDefaultTexture(face,element)));
                const defaultRecord=hasDefaultTextureFaces?core.textureMeshTexture(result.model,null):null;
                const defaultTextureKey=defaultRecord?String(result.model.textures.indexOf(defaultRecord)):undefined;
                const faceTextureKey=(face,element,implicit)=>groupTextureForElement.get(element?.uuid)??(implicit?defaultTextureKey:String(face?.texture??''));
                const referencedTextures=core.linkedTextureReferences(result.model,defaultTextureKey,groupTextureForElement.values());
                const sourceTextures=[...(result.model.textures||[]),...(result.model.lightflow_terrain?.textures||[])];
                const modelLayout=(record,width,height)=>core.modelFlipbookLayout(record,width,height,
                    Number((resources.perTextureUvSize&&record.uv_width)||result.model.resolution?.width||16),
                    Number((resources.perTextureUvSize&&record.uv_height)||result.model.resolution?.height||16),format);
                const registerFlipbook=draw=>{
                    // Independently decoded albedo and MER strips share the source clock.
                    const now=performance.now(),studio=window.StudioRender;
                    const time=studio?.textureAnimationTime?.(now)??now;
                    resources.flipbookStart??=time;
                    const cinematic=window.LightflowCinematicFrameContext;
                    const elapsed=studio?.textureAnimationsPaused ? resources.flipbookElapsed??0
                        : cinematic?.deterministic&&Number.isFinite(cinematic.timeSeconds)
                            ? cinematic.timeSeconds*1000 : time-resources.flipbookStart;
                    resources.flipbookElapsed=elapsed;
                    draw(elapsed);
                    (resources.flipbooks??=new Set()).add({draw});
                    ensureLinkedFlipbookTimer();
                };
                const setStillImage=(texture,makeImage)=>{
                    const entry=resources.stillFrames.get(texture);
                    if(!entry)return;
                    entry.makeImage=makeImage;
                    if(entry.texture){
                        entry.texture.image=makeImage();
                        entry.texture.userData={...texture.userData};
                        entry.texture.needsUpdate=true;
                    }
                };
                const loadPackedMer=(record,url)=>{
                    const texture=new THREE.DataTexture(Uint8Array.of(0,0,255,0),1,1,THREE.RGBAFormat);
                    texture.name=record.name||'Bedrock MER';
                    texture.flipY=true;
                    texture.magFilter=texture.minFilter=THREE.NearestFilter;
                    texture.needsUpdate=true;
                    new THREE.ImageLoader().load(url,image=>{
                        if(disposed||resources.retired)return;
                        const subsurface=record.terrain_mer==='mers';
                        const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
                        if(width*height>(subsurface?33554432:16777216))return;
                        try{
                            const canvas=document.createElement('canvas');
                            canvas.width=width;canvas.height=height;
                            const ctx=canvas.getContext('2d',{willReadFrequently:true});
                            ctx.drawImage(image,0,0);
                            const strip=core.unpackTerrainMer(ctx.getImageData(0,0,width,height).data,width,height,subsurface);
                            if(!strip)return;
                            const layout=core.terrainFlipbookLayout(record.terrain_flipbook,strip.width,strip.height);
                            if(record.terrain_flipbook&&!layout)return;
                            if(layout){
                                const frame={data:new Uint8Array(layout.width*layout.height*4),width:layout.width,height:layout.height};
                                setStillImage(texture,()=>{
                                    const still={...frame,data:new Uint8Array(frame.data.length)};
                                    core.copyTerrainMerFrame(strip,core.terrainFlipbookFrame(layout,0),still);
                                    return still;
                                });
                                texture.image=frame;
                                let previous=-1;
                                registerFlipbook(elapsed=>{
                                    const next=core.terrainFlipbookFrame(layout,elapsed);
                                    if(previous===next.index)return false;
                                    core.copyTerrainMerFrame(strip,next,frame);
                                    texture.needsUpdate=true;
                                    previous=next.index;
                                    return true;
                                });
                            }else{
                                texture.image=strip;
                                texture.needsUpdate=true;
                            }
                            if(resources.users.size)window.ShaderEngine?.requestPreviewRender?.({cause:'scene_link_terrain_mer'});
                        }catch(_){/* The neutral data texture remains available. */}
                    });
                    return texture;
                };
                const loadTexture=(record,index,usedByTemplate)=>{
                    if(resources.textures.has(String(index)))return;
                    const url=getTextureSource(record,result.path);
                    if(!url)return;
                    if(record.terrain_mer==='mer'||record.terrain_mer==='mers'){
                        const texture=loadPackedMer(record,url),info={record,texture};
                        if(record.terrain_flipbook)resources.stillFrames.set(texture,{});
                        resources.textures.set(String(record.uuid||record.id||''),info);
                        resources.textures.set(String(index),info);
                        resources.owned.add(texture);
                        return;
                    }
                    const texture=new THREE.TextureLoader().load(url,()=>{
                        if(disposed||resources.retired)return;
                        texture.userData||={};
                        try{
                            const image=texture.image,canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
                            const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);
                            const imageData=context.getImageData(0,0,canvas.width,canvas.height),pixels=imageData.data;
                            const layout=record.terrain_flipbook?core.terrainFlipbookLayout(record.terrain_flipbook,image.width,image.height):
                                (index<(result.model.textures?.length||0)?modelLayout(record,image.width,image.height):null);
                            for(const entry of resources.textureMeshes)if(entry.textureRecord===record){
                                // Like native Texture Mesh, build the contours
                                // once in the first physical frame's domain.
                                const contours=layout?context.getImageData(0,0,layout.width,layout.height):imageData;
                                core.updateTextureMeshGeometry(entry.geometry,entry.record,result.model,record,contours,THREE);
                            }
                            let opaque=true,cutout=true,maxAlpha=0;
                            for(let i=3;i<pixels.length;i+=4){
                                const alpha=pixels[i];
                                if(alpha!==255)opaque=false;
                                if(alpha>1&&alpha<254)cutout=false;
                                if(alpha>maxAlpha)maxAlpha=alpha;
                            }
                            texture.userData.lightflowOpaque=opaque;texture.userData.lightflowCutout=cutout;
                            // Keep a byte of margin below the 0.999 coverage
                            // threshold. Canvas failures retain the full pass.
                            const blendOnly=index>=(result.model.textures?.length||0)&&!cutout&&maxAlpha<254;
                            if(blendOnly&&!layout)rememberTerrainBlendImage(texture);
                            if(layout){
                                if(!resources.stillFrames.has(texture))resources.stillFrames.set(texture,{});
                                const frameCanvas=document.createElement('canvas');
                                frameCanvas.width=layout.width;frameCanvas.height=layout.height;
                                const ctx=frameCanvas.getContext('2d');
                                if(ctx){
                                    ctx.imageSmoothingEnabled=false;
                                    // Transparent texels must replace, not accumulate over, the previous frame.
                                    ctx.globalCompositeOperation='copy';
                                    setStillImage(texture,()=>{
                                        const still=document.createElement('canvas');
                                        still.width=layout.width;still.height=layout.height;
                                        const frame=core.terrainFlipbookFrame(layout,0);
                                        still.getContext('2d').drawImage(image,frame.x,frame.y,layout.width,layout.height,0,0,layout.width,layout.height);
                                        return still;
                                    });
                                    let previous=-1;
                                    texture.image=frameCanvas;
                                    registerFlipbook(elapsed=>{
                                        const frame=core.terrainFlipbookFrame(layout,elapsed);
                                        if(previous===frame.index)return false;
                                        ctx.drawImage(image,frame.x,frame.y,layout.width,layout.height,0,0,layout.width,layout.height);
                                        texture.needsUpdate=true;previous=frame.index;
                                        if(blendOnly)rememberTerrainBlendImage(texture);
                                        return true;
                                    });
                                }
                            }
                        }catch(_){texture.userData.lightflowOpaque=false;}
                        if(usedByTemplate){
                            resources.batchVersion++;
                            // Decode and topology changes remain native. Share only a synchronous global preflight.
                            const owners=[...resources.users],project=Project;
                            let batch=project&&owners.length>=4&&!resources.retired&&resources.result===result&&
                                resources.terrainVertexCount===0&&!resources.textureMeshes?.length&&!resources.flipbooks?.size&&
                                !record.terrain_flipbook&&!record.terrain_atlas&&!record.terrain_mer&&
                                (!record.render_mode||record.render_mode==='default')&&
                                (texture.userData.lightflowOpaque===true||texture.userData.lightflowCutout===true)&&
                                window.ShaderEngine&&window.MaterialManager?
                                {project,epoch:actorHydrateEpoch,resources,version:resources.batchVersion,members:new Set(owners),
                                 mode:project.view_mode,engine:window.ShaderEngine,manager:window.MaterialManager,
                                 renderMode:window.ShaderEngine.globalRenderMode,recipe:window.ShaderEngine.materialRecipeRevision,pending:false}:null;
                            if(batch){
                                // The project may contain other skins/sources. No foreign source is remounted;
                                // capture its exact owner, resource and decode generation to detect reentrant edits.
                                const world=new Map(),versions=new Map();
                                const roots=SceneInstanceElement.all;
                                for(const root of roots){
                                    const resource=activeMounts.get(root);
                                    if(root._lightflowProject!==project||!resource||resource.retired||
                                        !resource.users?.has(root)||resource.terrainVertexCount!==0||
                                        resource.terrainLayers?.size||mountedTerrainLayers.get(root)?.size||
                                        resource.textureMeshes?.length||resource.flipbooks?.size){batch=null;break;}
                                    world.set(root,resource);versions.set(resource,resource.batchVersion);
                                }
                                if(batch&&(world.size!==roots.length||!owners.every(root=>world.get(root)===resources)))batch=null;
                                if(batch){batch.world=world;batch.versions=versions;}
                            }
                            try{
                                for(const owner of owners){
                                    if(disposed||resources.retired||Project!==project)break;
                                    if(!resources.users.has(owner)||owner._lightflowProject!==project||activeMounts.get(owner)!==resources)continue;
                                    mountResult(owner,result,null,batch);
                                }
                            }finally{
                                if(batch?.pending&&!disposed&&Project===project)refreshLinkedMaterials();
                            }
                        }else{
                            // Shader Architect chooses its alpha mode when the
                            // mesh is integrated. Rebind only current users of
                            // this lazy texture or its linked PBR group.
                            for(const owner of [...resources.users]){
                                if(owner._lightflowProject!==Project||activeMounts.get(owner)!==resources)continue;
                                const choices=mountedInstanceStates.get(owner)?.textures;
                                if(choices&&[...choices.values()].some(({id,texture})=>id.startsWith('source:')&&
                                    texture&&(texture===record||record.group&&record.group===texture.group)))syncInstanceTexture(owner,true);
                            }
                        }
                        for(const owner of resources.users)window.ShaderEngine?.requestPreviewRender?.({cause:'scene_link_texture'});
                    });
                    texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.NearestFilter;
                    texture.generateMipmaps=false;
                    texture.wrapS=record.wrapS??(record.terrain_atlas?THREE.ClampToEdgeWrapping:THREE.RepeatWrapping);
                    texture.wrapT=record.wrapT??(record.terrain_atlas?THREE.ClampToEdgeWrapping:THREE.RepeatWrapping);
                    if(typeof record.flipY==='boolean')texture.flipY=record.flipY;
                    if(Array.isArray(record.repeat))texture.repeat.fromArray(record.repeat);
                    if(Array.isArray(record.offset))texture.offset.fromArray(record.offset);
                    if(Array.isArray(record.center))texture.center.fromArray(record.center);
                    if(Number.isFinite(record.rotation))texture.rotation=record.rotation;
                    if(record.encoding!==undefined)texture.encoding=record.encoding;
                    texture.userData||={};texture.userData.bedrockAtlas=record.terrain_atlas===true;
                    if(record.terrain_flipbook)resources.stillFrames.set(texture,{});
                    const colorChannel=['color','emissive','emission','emit'].includes(String(record.pbr_channel||'color').toLowerCase());
                    if('colorSpace'in texture&&THREE.SRGBColorSpace)texture.colorSpace=colorChannel?THREE.SRGBColorSpace:(THREE.NoColorSpace||'');
                    const info={record,texture};
                    resources.textures.set(String(record.uuid||record.id||''),info);
                    resources.textures.set(String(index),info);
                    resources.owned.add(texture);
                };
                for(const [index,record] of sourceTextures.entries()){
                    if(referencedTextures.has(String(index))||referencedTextures.has(String(record.uuid||record.id)))loadTexture(record,index,true);
                }
                resources.loadTextureChoice=index=>{
                    const references=core.linkedTextureReferences(result.model,String(index));
                    sourceTextures.forEach((record,i)=>{if(references.has(String(i)))loadTexture(record,i,false);});
                    return core.linkedTextureBindings(result.model,resources.textures).get(String(index));
                };
                const textureBindings=core.linkedTextureBindings(result.model,resources.textures);
                const definitions=core.sourceMaterialDefinitions(result.model);
                const materialFor=(face,index=0,element=null,faceName=null,implicit=false,allowOverride=true)=>{
                    if(!face||face.texture===null)return hiddenFaceMaterial;
                    const definition=core.linkedMaterialDefinition(element,faceName,definitions);
                    const textureKey=allowOverride?faceTextureKey(face,element,implicit):String(face.texture??'');
                    const info=resources.textures.get(textureKey);
                    // A missing assigned image can still be replaced; blank
                    // generic faces must keep their original fallback color.
                    const replaceable=allowOverride&&(implicit||groupTextureForElement.has(element?.uuid)||face.texture!==false&&face.texture!==undefined&&face.texture!=='');
                    const prefix=replaceable?'source-override|':'';
                    if(!info){
                        if(!definition&&!replaceable)return fallbackMaterials[index%fallbackMaterials.length];
                        const key=prefix+'fallback-'+index+'|'+(definition?.id||'');
                        if(!resources.materials.has(key)){
                            const material=fallbackMaterials[index%fallbackMaterials.length].clone();
                            material.sa_linked_material_definition=definition;
                            material.sa_linked_texture_override=replaceable;
                            resources.materials.set(key,material);resources.owned.add(material);
                        }
                        return resources.materials.get(key);
                    }
                    const key=prefix+info.texture.uuid+'|'+(definition?.id||'');
                    if(!resources.materials.has(key)){
                        const material=new THREE.MeshBasicMaterial({map:info.texture,transparent:true,alphaTest:.05,side:THREE.DoubleSide});
                        material.sa_source_render_mode=info.record.render_mode||'default';
                        material.sa_source_blockbench_texture=textureBindings.get(textureKey);
                        material.sa_linked_material_definition=definition;
                        material.sa_linked_texture_override=replaceable;
                        resources.materials.set(key,material);resources.owned.add(material);
                    }
                    return resources.materials.get(key);
                };
                const sides=['east','west','up','down','south','north'];
                for(const cube of result.model.elements||[]){
                    if((cube?.type||'cube')!=='cube'||!Array.isArray(cube.from)||!Array.isArray(cube.to))continue;
                    const inflated=Number(cube.inflate)||0;
                    const signedSizes=cube.to.map((value,index)=>Number(value)-Number(cube.from[index])+2*inflated);
                    const sizes=signedSizes.map(value=>Math.max(.001,Math.abs(value)));
                    const geometry=new THREE.BoxGeometry(...sizes);resources.owned.add(geometry);
                    // Native cubes retain from/to orientation, including the
                    // inverted shells used by authored translucent effects.
                    const positions=geometry.getAttribute('position');
                    for(let vertex=0;vertex<positions.count;vertex++)positions.setXYZ(vertex,
                        positions.getX(vertex)*(signedSizes[0]<0?-1:1),
                        positions.getY(vertex)*(signedSizes[1]<0?-1:1),
                        positions.getZ(vertex)*(signedSizes[2]<0?-1:1));
                    positions.needsUpdate=true;
                    const uv=geometry.getAttribute('uv');
                    const materials=sides.map((side,index)=>{
                        const face=cube.faces?.[side];
                        if(!face)return hiddenFaceMaterial;
                        const implicit=usesDefaultTexture(face,cube);
                        const textureInfo=resources.textures.get(faceTextureKey(face,cube,implicit));
                        if(Array.isArray(face.uv)&&face.uv.length===4){
                            const w=Number(textureInfo?.record.uv_width||result.model.resolution?.width||16)||16;
                            const h=Number(textureInfo?.record.uv_height||result.model.resolution?.height||16)||16;
                            const [u1,v1,u2,v2]=face.uv;
                            const coords=[[u1/w,1-v1/h],[u2/w,1-v1/h],[u1/w,1-v2/h],[u2/w,1-v2/h]];
                            // Match the native cube UV permutation, including
                            // quarter-turns and intentionally mirrored ranges.
                            let rotation=((Number(face.rotation)||0)%360+360)%360;
                            while(rotation>=90){const first=coords[0];coords[0]=coords[2];coords[2]=coords[3];coords[3]=coords[1];coords[1]=first;rotation-=90;}
                            coords.forEach(([u,v],corner)=>uv.setXY(index*4+corner,u,v));
                        }
                        return materialFor(face,index,cube,sides[index],implicit);
                    });
                    uv.needsUpdate=true;
                    // Preserve the triangle order for picking, but collapse identical
                    // face materials into one draw and remove invisible faces.
                    const visibleGroups=geometry.groups.filter(group=>materials[group.materialIndex]?.visible!==false);
                    // Shader effects need the owning face's UV domain and source
                    // texture resolution even after native draw groups collapse.
                    const faceRanges=visibleGroups.map(group=>{
                        const face=cube.faces?.[sides[group.materialIndex]];
                        const info=resources.textures.get(faceTextureKey(face,cube,usesDefaultTexture(face,cube)));
                        return {start:group.start,count:group.count,faceKey:sides[group.materialIndex],materialIndex:group.materialIndex,textureSize:[
                            Number(info?.record.uv_width||result.model.resolution?.width||16)||16,
                            Number(info?.record.uv_height||result.model.resolution?.height||16)||16
                        ]};
                    });
                    const uniqueMaterials=[...new Set(visibleGroups.map(group=>materials[group.materialIndex]))];
                    let drawMaterial=materials;
                    if(uniqueMaterials.length===1){
                        const indices=[];for(const group of visibleGroups)for(let i=group.start;i<group.start+group.count;i++)indices.push(geometry.index.getX(i));
                        geometry.setIndex(indices);geometry.clearGroups();drawMaterial=uniqueMaterials[0];
                        let faceStart=0;for(const range of faceRanges){range.start=faceStart;faceStart+=range.count;}
                    }else if(uniqueMaterials.length>1&&uniqueMaterials.length<visibleGroups.length){
                        // Adjacent faces can share a draw without reordering
                        // transparent triangles or changing the six source slots.
                        // Logical UV/auto-tile domains stay separate above.
                        const groups=geometry.groups;
                        let write=0;
                        for(const group of groups){
                            const last=groups[write-1];
                            if(last&&last.start+last.count===group.start&&
                                materials[last.materialIndex]===materials[group.materialIndex]){
                                last.count+=group.count;
                            }else groups[write++]=group;
                        }
                        groups.length=write;
                    }
                    geometry.userData.saLogicalFaceRanges=faceRanges;
                    const holder=new THREE.Group();holder.rotation.order=window.Formats?.[result.manifest.format]?.euler_order||'ZYX';
                    const mesh=new THREE.Mesh(geometry,drawMaterial);
                    mesh.userData.lightflowSourcePrimitive='cube';
                    mesh.userData.lightflowSourceElement={sa_auto_tile:cube.sa_auto_tile,sa_face_auto_tile:cube.sa_face_auto_tile,sa_lighting_normal:cube.sa_lighting_normal,sa_cast_shadow:cube.sa_cast_shadow};
                    mesh.userData.lightflowSourceMaterialDefinitions=(Array.isArray(drawMaterial)?drawMaterial:[drawMaterial]).map(material=>material.sa_linked_material_definition||null);
                    mesh.castShadow=cube.sa_cast_shadow!==false;mesh.receiveShadow=true;holder.add(mesh);
                    const origin=Array.isArray(cube.origin)?cube.origin:[0,0,0];
                    mesh.position.fromArray(cube.from.map((value,index)=>(Number(value)+Number(cube.to[index]))/2-(Number(origin[index])||0)));
                    holder.position.fromArray(origin);
                    holder.rotation.fromArray((cube.rotation||[0,0,0]).map(value=>Number(value)*Math.PI/180));
                    if(result.manifest.format==='java_block'&&cube.rescale===true){
                        const rotation=cube.rotation||[],axis=rotation.findIndex(value=>Number(value)!==0);
                        if(axis>=0&&rotation.filter(value=>Number(value)!==0).length===1){
                            const cosine=Math.abs(Math.cos(Number(rotation[axis])*Math.PI/180));
                            if(cosine>.01)holder.scale.fromArray([0,1,2].map(i=>i===axis?1:1/cosine));
                        }
                    }
                    holder.visible=cube.visibility!==false;holder.userData.lightflowKind='geometry';
                    if(result.manifest.format==='skin'&&cube.layer===true){
                        holder.userData.lightflowSkinLayer=true;
                        resources.hasSecondarySkinLayer=true;
                    }
                    resources.cubes.set(cube.uuid,holder);
                }
                for(const record of result.model.elements||[]){
                    if(!['mesh','billboard','texture_mesh'].includes(record.type))continue;
                    const holder=new THREE.Group();holder.rotation.order=window.Formats?.[result.manifest.format]?.euler_order||'ZYX';
                    holder.position.fromArray(record.type==='billboard'?record.position||record.origin||[0,0,0]:record.origin||[0,0,0]);
                    holder.rotation.fromArray((record.rotation||[0,0,0]).map(value=>Number(value)*Math.PI/180));
                    holder.visible=record.visibility!==false;holder.userData.lightflowKind=record.type==='billboard'?'billboards':'geometry';
                    if(record.type==='texture_mesh'){
                        const textureRecord=core.textureMeshTexture(result.model,record);
                        const textureKey=String((result.model.textures||[]).indexOf(textureRecord));
                        const geometry=core.updateTextureMeshGeometry(new THREE.BufferGeometry(),record,result.model,textureRecord,null,THREE);
                        resources.owned.add(geometry);resources.textureMeshes.push({geometry,record,textureRecord});
                        // Texture Mesh contours are generated from the source
                        // alpha mask; a simple material swap would leave stale geometry.
                        const mesh=new THREE.Mesh(geometry,materialFor({texture:textureKey},0,record));
                        mesh.userData.lightflowTextureMeshRecord=record;
                        holder.add(mesh);
                    }else if(record.type==='billboard'){
                        const face=record.faces?.front,implicit=usesDefaultTexture(face,record),info=resources.textures.get(faceTextureKey(face,record,implicit));
                        const geometry=new THREE.PlaneGeometry(Number(record.size?.[0])||1,Number(record.size?.[1])||1);resources.owned.add(geometry);
                        const uv=face?.uv||[0,0,16,16],w=Number(info?.record.uv_width||result.model.resolution?.width)||16,h=Number(info?.record.uv_height||result.model.resolution?.height)||16;
                        let coords=[[uv[0]/w,1-uv[1]/h],[uv[2]/w,1-uv[1]/h],[uv[0]/w,1-uv[3]/h],[uv[2]/w,1-uv[3]/h]];
                        for(let turn=0;turn<(Number(face?.rotation)||0);turn+=90)coords=[coords[2],coords[0],coords[3],coords[1]];
                        coords.forEach((point,index)=>geometry.attributes.uv.setXY(index,...point));
                        geometry.userData.saLogicalFaceRanges=[{start:0,count:geometry.index.count,faceKey:'front',materialIndex:0,textureSize:[w,h]}];
                        const mesh=new THREE.Mesh(geometry,materialFor(face,0,record,'front',implicit));mesh.position.set(Number(record.offset?.[0])||0,Number(record.offset?.[1])||0,0);
                        mesh.userData.lightflowBillboard=record.facing_mode||'lookat';holder.add(mesh);
                    }else{
                        for(const [faceIndex,face] of Object.values(record.faces||{}).entries()){
                            const ids=face.vertices||[];if(ids.length<3||ids.some(id=>!Array.isArray(record.vertices?.[id])))continue;
                            const implicit=usesDefaultTexture(face,record);
                            const positions=[],uvs=[],info=resources.textures.get(faceTextureKey(face,record,implicit));
                            const w=Number(info?.record.uv_width||result.model.resolution?.width)||16,h=Number(info?.record.uv_height||result.model.resolution?.height)||16;
                            const vertices=ids.map(id=>new THREE.Vector3().fromArray(record.vertices[id]));
                            const normal=new THREE.Vector3().crossVectors(vertices[1].clone().sub(vertices[0]),vertices[2].clone().sub(vertices[0]));
                            const axis=Math.abs(normal.x)>Math.abs(normal.y)?(Math.abs(normal.x)>Math.abs(normal.z)?0:2):(Math.abs(normal.y)>Math.abs(normal.z)?1:2);
                            const projected=vertices.map(v=>axis===0?new THREE.Vector2(v.y,v.z):axis===1?new THREE.Vector2(v.x,v.z):new THREE.Vector2(v.x,v.y));
                            const triangles=THREE.ShapeUtils.triangulateShape(projected,[]);
                            for(const triangle of triangles)for(const vertexIndex of triangle){const id=ids[vertexIndex];
                                positions.push(...record.vertices[id]);const uv=face.uv?.[id]||[0,0];uvs.push(uv[0]/w,1-uv[1]/h);
                            }
                            const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.computeVertexNormals();resources.owned.add(geometry);
                            geometry.userData.saLogicalFaceRanges=[{start:0,count:positions.length/3,faceKey:Object.keys(record.faces||{})[faceIndex],materialIndex:0,textureSize:[w,h]}];
                            holder.add(new THREE.Mesh(geometry,materialFor(face,faceIndex,record,Object.keys(record.faces||{})[faceIndex],implicit)));
                        }
                    }
                    holder.traverse(mesh=>{if(mesh.isMesh){mesh.castShadow=record.sa_cast_shadow!==false;mesh.receiveShadow=true;mesh.userData.lightflowSourceElement={sa_auto_tile:record.sa_auto_tile,sa_mesh_face_auto_tile:record.sa_mesh_face_auto_tile,faces:record.faces,sa_lighting_normal:record.sa_lighting_normal,sa_cast_shadow:record.sa_cast_shadow};mesh.userData.lightflowSourceMaterialDefinitions=(Array.isArray(mesh.material)?mesh.material:[mesh.material]).map(material=>material.sa_linked_material_definition||null);}});
                    resources.cubes.set(record.uuid,holder);
                }
                // Derive eligibility from the actual imported materials, not
                // the source format. Keep billboard and geometry switches independent.
                resources.textureOverrideKinds=0;
                resources.textureOverrideGroups=new Map();
                const overrideKindsByElement=new Map();
                for(const [id,holder] of resources.cubes){
                    let replaceable=false;
                    holder.traverse(mesh=>{
                        if(mesh.isMesh&&(Array.isArray(mesh.material)?mesh.material:[mesh.material]).some(material=>material?.sa_linked_texture_override))replaceable=true;
                    });
                    if(!replaceable)continue;
                    const kind=holder.userData.lightflowKind==='billboards'?2:1;
                    overrideKindsByElement.set(id,kind);resources.textureOverrideKinds|=kind;
                }
                for(const group of result.manifest.groups){
                    const kinds=group.elementIds.reduce((mask,id)=>mask|(overrideKindsByElement.get(id)||0),0);
                    if(kinds)resources.textureOverrideGroups.set(group.id,kinds);
                }
                for(const section of terrain){
                    const holder=new THREE.Group(),geometry=new THREE.BufferGeometry(),data=section.terrain_geometry;
                    resources.owned.add(geometry);
                    for(const [name,attribute] of Object.entries(data.attributes))geometry.setAttribute(name,new THREE.BufferAttribute(decodeTerrainArray(attribute),attribute.itemSize,attribute.normalized===true));
                    if(data.index){
                        const indices=decodeTerrainArray(data.index),vertices=geometry.getAttribute('position').count;
                        for(let i=0;i<indices.length;i++)if(indices[i]>=vertices)throw new Error('Terrain index references a missing vertex.');
                        geometry.setIndex(new THREE.BufferAttribute(indices,1));
                    }
                    for(const group of data.groups||[])geometry.addGroup(group.start,group.count,group.materialIndex);
                    // Preserve compact UV domains until a Lightflow material is
                    // actually requested. Native atlas draws need no face objects.
                    geometry.userData.lightflowLinkedTerrain=true;
                    geometry.userData.lightflowTerrainFaceData={groups:data.groups,face_runs:data.face_runs};
                    if(data.connected_clip){
                        const clip=data.connected_clip,raw=atob(clip.data);
                        geometry.userData.lightflowTerrainConnectedClip={...clip,data:Uint8Array.from(raw,char=>char.charCodeAt(0))};
                    }
                    geometry.computeBoundingBox();geometry.computeBoundingSphere();
                    const materials=section.terrain_materials.map(record=>{
                        const texture=resources.textures.get(record.map)?.texture;
                        const key=`terrain:${!!geometry.getAttribute('bedrockGreedyRepeat')}:${!!geometry.getAttribute('bedrockBlockAo')}:${JSON.stringify(record)}`;
                        if(resources.materials.has(key))return resources.materials.get(key);
                        const material=new THREE.MeshBasicMaterial({map:texture||null,color:record.color??0xffffff,alphaTest:record.alphaTest||0,transparent:!!record.transparent,opacity:record.opacity??1,side:record.side??THREE.FrontSide,depthWrite:record.depthWrite!==false,vertexColors:!!record.vertexColors});
                        const mer=resources.textures.get(record.mer);
                        if(mer?.texture.isDataTexture)material.bedrockPackedMer={map:mer.texture,subsurface:mer.record.terrain_mer==='mers'};
                        material.sa_source_blockbench_texture=textureBindings.get(String(record.map));
                        material.sa_source_render_mode=material.sa_source_blockbench_texture?.render_mode||'default';
                        material.toneMapped=false;material.userData.bedrockAtlas=record.atlas===true;
                        installTerrainMaterialSupport(material,geometry);
                        resources.materials.set(key,material);resources.owned.add(material);return material;
                    });
                    const mesh=new THREE.Mesh(geometry,materials.length===1?materials[0]:materials);
                    mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=true;mesh.matrixAutoUpdate=false;
                    mesh.userData.lightflowTerrainSection=true;mesh.userData.bedrockStructurePrebatched=true;
                    mesh.userData.bedrockChunkLayer=Number(section.terrain_layer||0);
                    mesh.userData.bedrockRenderLayer=section.terrain_render_layer||'opaque';
                    holder.matrix.fromArray(section.matrix);holder.matrix.decompose(holder.position,holder.quaternion,holder.scale);
                    holder.userData.lightflowTerrainCoordinates=true;
                    const authoredId=typeof section.terrain_layer_id==='string'&&section.terrain_layer_id;
                    const layerId=authoredId?'stack:'+authoredId:'slot:'+mesh.userData.bedrockChunkLayer;
                    holder.userData.lightflowTerrainLayer=layerId;
                    mesh.userData.lightflowTerrainLayer=layerId;
                    resources.terrainLayers||=new Map();
                    if(!resources.terrainLayers.has(layerId)){
                        resources.terrainLayers.set(layerId,{
                            name:authoredId&&typeof section.terrain_layer_name==='string'?section.terrain_layer_name:'',
                            slot:mesh.userData.bedrockChunkLayer
                        });
                    }
                    holder.visible=section.visibility!==false;holder.userData.lightflowKind='geometry';holder.add(mesh);
                    resources.cubes.set(section.uuid,holder);
                }
                if(terrain.length){
                    resources.terrainNativeBytes=0;resources.terrainVertexCount=0;
                    resources.terrainLayerVertices=new Map();
                    const geometries=[];
                    for(const section of terrain){
                        const mesh=resources.cubes.get(section.uuid).children[0],geometry=mesh.geometry;
                        geometries.push(geometry);
                        for(const buffer of new Set(Object.values(geometry.attributes).map(attribute=>attribute.data||attribute)))resources.terrainNativeBytes+=buffer.array.byteLength;
                        resources.terrainNativeBytes+=geometry.index?.array.byteLength||0;
                        const count=geometry.getAttribute('position').count,layer=mesh.userData.lightflowTerrainLayer;
                        resources.terrainVertexCount+=count;
                        resources.terrainLayerVertices.set(layer,(resources.terrainLayerVertices.get(layer)||0)+count);
                    }
                    const limit=Number(result.model.lightflow_terrain?.performance?.maxGeometryBytes);
                    resources.terrainGeometryLimit=Number.isFinite(limit)&&limit>0?limit:384*1048576;
                    const remaining=resources.terrainGeometryLimit-resources.terrainNativeBytes-resources.terrainVertexCount*256;
                    if(remaining>0){
                        resources.terrainBatchCache=core.createStaticTerrainBatchTemplates(
                            resources.cubes,result.manifest,THREE,{maxAdditionalBytes:remaining});
                        if(resources.terrainBatchCache){
                            for(const geometry of resources.terrainBatchCache.geometries){
                                resources.owned.add(geometry);geometries.push(geometry);
                            }
                            resources.terrainNativeBytes+=resources.terrainBatchCache.stats.bakedGeometryBytes;
                            resources.terrainBakedGeometryBytes=resources.terrainBatchCache.stats.bakedGeometryBytes;
                            resources.terrainBakedClipBytes=resources.terrainBatchCache.stats.bakedClipBytes;
                        }
                    }
                    resources.terrainBufferOwner=core.createTerrainBufferOwnerGeometry(geometries,THREE);
                    resources.owned.add(resources.terrainBufferOwner);
                }else if(Array.isArray(terrain)&&terrain.length===0){resources.terrainVertexCount=0;}
                if(existing){existing.retired=true;if(!existing.users.size)existing.owned.forEach(resource=>resource.dispose?.());}
                renderResources.set(result.cacheKey,resources);
                return resources;
                }catch(error){
                    // No partially created source may survive a malformed import.
                    resources.retired=true;
                    resources.owned.forEach(resource=>resource.dispose?.());
                    throw error;
                }
            };
            const stillLinkedTexture=(source,resources)=>{
                const entry=resources.stillFrames.get(source);
                if(!entry)return source;
                if(!entry.texture){
                    entry.texture=source.isDataTexture
                        ?new THREE.DataTexture(Uint8Array.of(0,0,255,0),1,1,THREE.RGBAFormat)
                        :new THREE.Texture();
                    entry.texture.name=source.name;
                    entry.texture.flipY=source.flipY;
                    entry.texture.magFilter=source.magFilter;entry.texture.minFilter=source.minFilter;
                    entry.texture.wrapS=source.wrapS;entry.texture.wrapT=source.wrapT;
                    entry.texture.repeat.copy(source.repeat);entry.texture.offset.copy(source.offset);
                    entry.texture.center.copy(source.center);entry.texture.rotation=source.rotation;
                    entry.texture.matrixAutoUpdate=source.matrixAutoUpdate;entry.texture.matrix.copy(source.matrix);
                    entry.texture.generateMipmaps=false;
                    if('colorSpace'in source)entry.texture.colorSpace=source.colorSpace;
                    else entry.texture.encoding=source.encoding;
                    entry.texture.userData={...source.userData};
                    if(entry.makeImage)entry.texture.image=entry.makeImage();
                    entry.texture.needsUpdate=true;
                    resources.owned.add(entry.texture);
                }
                return entry.texture;
            };
            const stillLinkedMaterial=(material,geometry,resources,terrain,owned)=>{
                const packed=material.bedrockPackedMer,binding=material.sa_source_blockbench_texture;
                const group=binding?.getGroup?.(),members=group?.getTextures?.()||[];
                const animatedBinding=members.some(item=>resources.stillFrames.has(item.texture))||
                    resources.stillFrames.has(binding?.texture);
                if(!resources.stillFrames.has(material.map)&&!resources.stillFrames.has(packed?.map)&&!animatedBinding)return material;
                if(resources.stillMaterials.has(material))return resources.stillMaterials.get(material);
                const frozen=source=>stillLinkedTexture(source,resources);
                const still=material.clone();
                still.map=frozen(material.map);
                for(const key of ['sa_source_render_mode','sa_linked_material_definition','sa_linked_texture_override','sa_linked_uv_size'])
                    still[key]=material[key];
                still.sa_source_blockbench_texture=binding;
                if(animatedBinding){
                    const wrap=item=>({...item,texture:frozen(item.texture),getOwnMaterial:()=>{
                        const metadata=item.getOwnMaterial?.();
                        return metadata&&{...metadata,map:frozen(metadata.map)};
                    },getGroup:()=>frozenGroup});
                    const frozenGroup=group&&{...group,getTextures:()=>frozenMembers};
                    const frozenMembers=members.map(wrap);
                    still.sa_source_blockbench_texture=frozenMembers[members.indexOf(binding)]||wrap(binding);
                }
                if(packed)still.bedrockPackedMer={...packed,map:frozen(packed.map)};
                if(terrain)installTerrainMaterialSupport(still,geometry);
                if(owned.has(material))owned.add(still);
                else{
                    resources.stillMaterials.set(material,still);
                    resources.owned.add(still);
                }
                return still;
            };
            const terrainInstanceStates=new WeakMap();
            const mountedTerrainLayers=new WeakMap();
            const selectedTerrainLayers=new WeakMap();
            const readTerrainLayerOverrides=root=>{
                const settings=new Map();
                if(!root.terrain_layer_overrides)return settings;
                try{
                    const rows=JSON.parse(root.terrain_layer_overrides);
                    if(Array.isArray(rows))for(const row of rows){
                        if(Array.isArray(row)&&typeof row[0]==='string'){
                            settings.set(row[0],{hidden:row[1]===true,material:typeof row[2]==='string'?row[2]:''});
                        }
                    }
                }catch(_){/* Preserve unreadable settings until the user changes them. */}
                return settings;
            };
            const syncTerrainLayerVisibility=(root,layerId)=>{
                const settings=readTerrainLayerOverrides(root);
                const layers=mountedTerrainLayers.get(root);
                if(!layers)return false;
                let changed=false;
                for(const [id,holders] of layers){
                    if(layerId&&id!==layerId)continue;
                    for(const holder of holders){
                        const visible=holder.userData.lightflowTerrainSourceVisible&&settings.get(id)?.hidden!==true;
                        if(holder.visible!==visible){holder.visible=visible;changed=true;}
                    }
                }
                if(changed){
                    window.ShaderEngine?.refreshExternalMeshTransforms?.(root.mesh);
                    window.ShaderEngine?.invalidateExternalMeshIntegrationCaches?.();
                    window.LightManagerMarkShadowsDirty?.({scene:true});
                }
                return changed;
            };
            const mountedTextureMaterials=new WeakMap();
            const updateSecondarySkinLayer=element=>{
                const visible=element.secondary_skin_layer===true;
                let changed=false;
                for(const holder of mountedCubes.get(element)||[]){
                    if(holder.userData.lightflowSkinLayer&&holder.visible!==visible){
                        holder.visible=visible;changed=true;
                    }
                }
                if(changed)invalidateLinkedInstances();
                return changed;
            };
            const syncSceneText=(root)=>{
                const records=mountedSceneTexts.get(root);
                if(!records)return;
                const bridge=window.LightflowSceneText;
                const overrides=core.readSceneTextOverrides(root.scene_text_overrides);
                for(const [id,record] of records){
                    const {node,source,origin}=record;
                    if(record.bridge!==bridge){
                        record.renderable?.dispose();
                        record.renderable=null;
                        record.bridge=bridge;
                    }
                    const rules=designs.get(root)?.targets;
                    const text=rules?.get(id)?.text??rules?.get(record.pose?.source_group_id)?.text;
                    const patch=text===undefined?overrides.get(id):{...overrides.get(id),text:String(text)};
                    node.visible=typeof patch?.visible==='boolean'?patch.visible:source.visibility!==false;
                    if(!bridge)continue;
                    const entry=bridge.normalize({...source.scene_text,worldPosition:source.position,rotation:source.rotation,id:record.rasterId});
                    const effective=bridge.normalize({...entry,...patch,id:record.rasterId});
                    record.base=entry;
                    record.entry=effective;
                    node.position.fromArray(effective.worldPosition).sub(origin);
                    node.rotation.set(...(effective.mode==='plane'?effective.rotation:[0,0,0]).map(Math.degToRad));
                    if(record.renderable)record.renderable.update(effective);
                    else record.renderable=bridge.mount(node,effective,source.scale,root._lightflowProject);
                }
                bridge?.refresh();
            };
            const mountSceneText=(root,result,poses,parentForCube)=>{
                if(root.include_scene_text===false||!result.manifest.sceneTextIds?.length)return;
                const sources=new Map(result.model.elements.filter(element=>element?.type===core.SCENE_TEXT_TYPE).map(element=>[element.uuid,element]));
                const records=new Map();
                for(const id of result.manifest.sceneTextIds){
                    const group=parentForCube.get(id),pose=poses.get(group?.id);
                    const node=new THREE.Group();
                    node.name=root.uuid;
                    node.rotation.order=root._lightflowEulerOrder;
                    (pose?.mesh||root.mesh).add(node);
                    records.set(id,{node,source:sources.get(id),pose,origin:new THREE.Vector3().fromArray(group?.origin||[0,0,0]),rasterId:guid()});
                }
                mountedSceneTexts.set(root,records);
                syncSceneText(root);
            };
            const visibleSceneTextOverlays=root=>{
                const entries=[];
                for(const record of mountedSceneTexts.get(root)?.values()||[]){
                    if(!record.renderable||record.entry?.mode!=='overlay')continue;
                    let node=record.node;
                    while(node?.visible)node=node.parent;
                    if(!node)entries.push(record.entry);
                }
                return entries;
            };
            const clearMounted=(element,preserveResources=false)=>{
                if(activeMounts.has(element))window.ShaderEngine?.invalidateLinkedInstanceBatches?.(); // Before restoring/releasing source mesh materials and geometry.
                const sceneTexts=mountedSceneTexts.get(element);
                if(sceneTexts){
                    for(const record of sceneTexts.values()){
                        record.renderable?.dispose();
                        record.node.removeFromParent();
                    }
                    mountedSceneTexts.delete(element);
                }
                let released=false;
                for(const holder of mountedCubes.get(element)||[]){
                    const meshes=[];
                    holder.traverse(object=>{
                        if(object.isMesh&&!object.userData.lightflowTerrainBufferOwner&&
                            !object.userData.saOpaqueCoveragePass&&!object.userData.saToonOutlinePass)meshes.push(object);
                    });
                    // Releasing an integration can remove its child passes.
                    for(const object of meshes){
                        const terrain=terrainInstanceStates.has(object);
                        if(terrain&&object.userData.lightflowOwnedGeometry)object.geometry?.dispose();
                        window.ShaderEngine?.releaseMeshIntegration?.({mesh:object},object,{deferCacheInvalidation:true});released=true;
                        if(object.userData.lightflowOwnedGeometry){if(!terrain)object.geometry?.dispose();delete object.userData.lightflowOwnedGeometry;}
                        terrainInstanceStates.delete(object);
                    }
                    holder.parent?.remove(holder);
                }
                mountedCubes.delete(element);
                mountedTerrainLayers.delete(element);
                mountedTextureMaterials.get(element)?.forEach(material=>material.dispose());
                mountedTextureMaterials.delete(element);
                const old=activeMounts.get(element);
                if(old){
                    old.users.delete(element);
                    if(!old.users.size&&(old.retired||old.terrainVertexCount&&!preserveResources)){
                        old.retired=true;
                        old.owned.forEach(resource=>resource.dispose?.());
                        const key=old.result.cacheKey;
                        if(renderResources.get(key)===old)renderResources.delete(key);
                        if(assetCache.get(key)?.revision===old.revision)assetCache.delete(key);
                    }
                }
                activeMounts.delete(element);
                if(released)window.ShaderEngine?.invalidateExternalMeshIntegrationCaches?.();
            };
            // Resolve receiver overrides without changing shared source materials or textures.
            const linkedMaterialId=node=>{
                for(let current=node;current&&current!=='root';current=current.parent){
                    if(current.lightflow_material_override)return current.lightflow_material_override;
                }
                return '';
            };
            const receiverRequiresUnbatchedTerrain=(root,resources)=>{
                if(!resources?.terrainBatchCache||!rigidBatchingEnabled)return false;
                // Imported sections are opaque, but a receiver can later
                // select a translucent/additive Shader Architect override.
                // Three sorts transparent meshes individually; once baked,
                // sorting their former sections independently is impossible.
                const active=window.MaterialManager?.getRenderMaterial?.(
                    window.ShaderEngine?.globalRenderMode || 'classic');
                if(core.materialRequiresSortedTerrain(active))return true;
                const hasAuthoredOverride=node=>!!(
                    node?.lightflow_material_override ||
                    node?.children?.some(hasAuthoredOverride)
                );
                // Conservative even for currently opaque custom overrides:
                // material definitions can change alpha without a remount.
                return hasAuthoredOverride(root);
            };
            const sortedTerrainLayers=(root,resources,settings)=>{
                const manager=window.MaterialManager;
                if(!manager||root.include_geometry===false||!resources?.terrainBatchCache||receiverRequiresUnbatchedTerrain(root,resources)||
                    Project?.view_mode!=='lightflow')return [];
                return [...settings].filter(([id,setting])=>resources.terrainLayers.has(id)&&setting.material&&
                    core.materialRequiresSortedTerrain(manager.getRenderMaterial(setting.material))).map(([id])=>id).sort();
            };
            const terrainLayerMaterialKey=settings=>JSON.stringify([...settings].filter(([,setting])=>setting.material)
                .map(([id,setting])=>[id,setting.material]));
            const appliedTerrainLayerMaterials=new WeakMap();
            const linkedSourceResources=new WeakMap();
            const linkedSourceSlotCache=new WeakMap();
            const linkedDesignSlots=new WeakMap();
            const resolveSourceMaterialSlots=mesh=>{
                const manager=window.MaterialManager,resources=linkedSourceResources.get(mesh);
                if(!manager||!resources||mesh.userData.lightflowReceiverMaterialOverride)return null;
                if(resources.sourceMaterialManager!==manager){resources.sourceMaterialManager=manager;resources.sourceMaterialInstances=new Map();}
                const slots=(mesh.userData.lightflowSourceMaterialDefinitions||[]).map(definition=>{
                    if(!definition)return null;
                    const cache=linkedDesignSlots.get(mesh)||resources.sourceMaterialInstances;
                    let instance=cache.get(definition.id);
                    if(!instance){
                        const uniforms=manager.deserializeUniformMap(definition.uniforms||definition.uniformOverrides||{});
                        const bindings=core.linkedTextureBindings(resources.result.model,resources.textures);
                        for(const def of Object.values(uniforms)){
                            const id=def.texture_uuid||def.textureUuid,info=resources.textures.get(String(id));
                            if(def.type==='sampler2D'&&info)def.saLinkedTexture={map:info.texture,blockbenchTexture:bindings.get(String(id))||null};
                        }
                        instance={...definition,id:(linkedDesignSlots.has(mesh)?mesh.uuid:resources.result.cacheKey)+':'+definition.id,isMaterialInstance:true,baseMaterialId:definition.baseMaterialId||definition.materialId||'classic',uniforms};
                        cache.set(definition.id,instance);
                    }
                    return manager.getRenderMaterial(instance);
                });
                const cached=linkedSourceSlotCache.get(mesh);
                if(cached&&cached.length===slots.length&&cached.every((material,index)=>material===slots[index]))return cached;
                linkedSourceSlotCache.set(mesh,slots);
                return slots;
            };
            const terrainBudget=(options={})=>{
                const sources=new Set();let nativeBytes=0,clipBytes=0,vertices=0,limit=Infinity;
                for(const element of SceneInstanceElement.all){
                    const resources=activeMounts.get(element);
                    if(!resources)continue;
                    if(element._lightflowProject!==Project||!resources.terrainVertexCount||element.include_geometry===false)continue;
                    if(!sources.has(resources)){
                        sources.add(resources);
                        const hasBatchedReceiver=options.assumeBatch===true
                            ?[...resources.users].some(owner=>owner._lightflowProject===Project&&
                                owner.include_geometry!==false&&activeMounts.get(owner)===resources&&
                                !receiverRequiresUnbatchedTerrain(owner,resources))
                            :!resources.users||[...resources.users].some(owner=>owner._lightflowTerrainBatchStats&&
                                owner._lightflowProject===Project);
                        const withBatch=options.withoutBatch!==true && rigidBatchingEnabled &&
                            !resources.terrainBatchSuppressed && hasBatchedReceiver;
                        nativeBytes+=resources.terrainNativeBytes-
                            (withBatch?0:resources.terrainBakedGeometryBytes||0);
                        clipBytes+=withBatch?resources.terrainBakedClipBytes||0:0;
                    }
                    vertices+=resources.terrainVertexCount;limit=Math.min(limit,resources.terrainGeometryLimit);
                }
                return {nativeGeometryBytes:nativeBytes,bakedClipBytes:clipBytes,
                    estimatedDecoratedBytes:nativeBytes+clipBytes+vertices*256,maxGeometryBytes:limit};
            };
            // A large landscape needn't disable lighting on every small authored
            // building laid over it. Allocate whole secondary layers, per receiver,
            // from the remaining scene budget; never decorate the dominant terrain
            // piecemeal. Keep the partial bridge small even when the cap is large.
            const partialTerrainLayers=budget=>{
                const selected=new Map(),entries=[];
                let remaining=Math.min(budget.maxGeometryBytes-budget.nativeGeometryBytes-budget.bakedClipBytes,
                    budget.maxGeometryBytes/8,32*1048576);
                if(!(remaining>0))return selected;
                for(const root of SceneInstanceElement.all){
                    if(root._lightflowProject!==Project||root.include_geometry===false)continue;
                    const r=activeMounts.get(root);
                    if(!r?.terrainLayerVertices||r.terrainLayerVertices.size<2)continue;
                    for(const [layer,count] of r.terrainLayerVertices){
                        if(!String(layer).startsWith('stack:')||count*2>=r.terrainVertexCount)continue;
                        entries.push({root,layer,bytes:count*256});
                    }
                }
                entries.sort((a,b)=>a.bytes-b.bytes);
                for(const {root,layer,bytes} of entries){
                    if(bytes>remaining)break;
                    if(!selected.has(root))selected.set(root,new Set());
                    selected.get(root).add(layer);remaining-=bytes;
                }
                return selected;
            };
            const terrainNativePreviewMaterial=mode=>{
                const canvas=window.Canvas;
                switch(mode){
                    case 'solid':return canvas?.monochromaticSolidMaterial;
                    case 'colored_solid':return canvas?.getSolidColorMaterial?.(0);
                    case 'wireframe':return canvas?.wireframeMaterial;
                    case 'normal':return canvas?.normalHelperMaterial;
                    case 'uv':return canvas?.uvHelperMaterial;
                    default:return null;
                }
            };
            const restoreTerrainInstance=(mesh,engine,previewMaterial)=>{
                const state=terrainInstanceStates.get(mesh);
                if(!state)return;
                if(state.integrated){
                    mesh.geometry.dispose();engine?.releaseMeshIntegration?.({mesh},mesh,{deferCacheInvalidation:true});
                    mesh.geometry=core.createTerrainInstanceGeometry(state.source,THREE);
                    state.integrated=false;
                    mesh.material=previewMaterial||state.nativeMaterial;
                    return true;
                }
                mesh.material=previewMaterial||state.nativeMaterial;
                return false;
            };
            const applyLinkedMaterials=(root,layerId)=>{
                if(!layerId)window.ShaderEngine?.invalidateLinkedInstanceBatches?.(); // A previous proxy must not mask a newly decorated source material.
                const engine=window.ShaderEngine,manager=window.MaterialManager;
                const mode=Project?.view_mode;
                const textured=mode==='textured';
                const terrainBridge=engine&&manager&&(textured||mode==='lightflow');
                const actorOnly=activeMounts.get(root)?.terrainVertexCount===0 && !mountedTerrainLayers.get(root)?.size;
                let budget=actorOnly?null:terrainBudget();
                const nativePreview=terrainNativePreviewMaterial(mode);
                let complete=!budget||budget.estimatedDecoratedBytes<=budget.maxGeometryBytes;
                let partial=!complete&&terrainBridge?partialTerrainLayers(budget).get(root):null;
                let restored=false;
                const layerSettings=readTerrainLayerOverrides(root);
                const holders=layerId?mountedTerrainLayers.get(root)?.get(layerId):mountedCubes.get(root);
                if(mountedTerrainLayers.has(root))appliedTerrainLayerMaterials.set(root,terrainLayerMaterialKey(layerSettings));
                for(const holder of holders||[])holder.traverse(mesh=>{
                    if(!mesh.isMesh||mesh.userData.saOpaqueCoveragePass||mesh.userData.saToonOutlinePass||mesh.userData.lightflowTerrainBufferOwner)return;
                    const terrain=terrainInstanceStates.get(mesh);
                    if(terrain){
                        // Stale or externally replaced mount metadata must not bypass the true global limit.
                        if(!budget){
                            budget=terrainBudget();
                            complete=budget.estimatedDecoratedBytes<=budget.maxGeometryBytes;
                            partial=!complete&&terrainBridge?partialTerrainLayers(budget).get(root):null;
                        }
                        const allowed=complete||partial?.has(mesh.userData.lightflowTerrainLayer);
                        root._lightflowTerrainStats={...budget,staticBatch:root._lightflowTerrainBatchStats||null,bridgeState:!terrainBridge?'native':complete?(textured?'classic':'lightflow'):partial?.size?(textured?'partial_classic':'partial_lightflow'):'native_geometry_budget',decoratedLayers:partial?[...partial]:null};
                        if(!terrainBridge||!allowed){restored=restoreTerrainInstance(mesh,engine,nativePreview)||restored;return;}
                        if(terrain.integrated&&terrain.viewMode!==mode)restored=restoreTerrainInstance(mesh,engine)||restored;
                        if(!terrain.integrated)mesh.material=terrain.nativeMaterial;
                        if(!terrain.source.userData.saLogicalFaceRanges){
                            terrain.source.userData.saLogicalFaceRanges=core.terrainFaceRanges(terrain.source.userData.lightflowTerrainFaceData,terrain.source.index?.count||terrain.source.getAttribute('position').count);
                        }
                        mesh.geometry.userData.saLogicalFaceRanges=terrain.source.userData.saLogicalFaceRanges;
                    }
                    if(!engine||!manager)return;
                    const node=OutlinerNode.uuids[mesh.userData.lightflowPose]||root;
                    const terrainClassic=terrain&&textured;
                    const layerMaterial=terrain&&layerSettings.get(mesh.userData.lightflowTerrainLayer)?.material;
                    const id=terrainClassic?'':layerMaterial||linkedMaterialId(node);
                    mesh.userData.lightflowReceiverMaterialOverride=id;
                    const shader=manager.getRenderMaterial(terrainClassic?'classic':id||engine.globalRenderMode||'classic');
                    const applied=engine.applyToMesh({mesh,uuid:mesh.uuid,sa_lighting_normal:mesh.userData.bedrockRenderLayer==='vegetation'?'up':'physical'},shader,{reuseUnchangedMaterial:true});
                    if(terrain&&applied){
                        terrain.integrated=true;
                        terrain.viewMode=mode;
                        for(const material of [...(Array.isArray(mesh.material)?mesh.material:[mesh.material]),mesh.customDepthMaterial,mesh.customDistanceMaterial])installTerrainMaterialSupport(material,mesh.geometry);
                    }
                });
                if(restored)engine?.invalidateExternalMeshIntegrationCaches?.();
            };
            for(const Type of [SceneInstanceElement,ScenePoseElement])owned.push(new Property(Type,'string','lightflow_material_override',{default:''}));
            let linkedMaterialSignature='';
            let refreshingLinkedMaterials=false;
            const releaseDormantBatchBuffers=resources=>{
                if(!resources?.terrainBatchCache)return;
                if([...resources.users].some(owner=>owner._lightflowTerrainBatchStats))return;
                // Source CPU arrays and templates remain immutable, so Three can
                // upload them again on a later enable; retire only GPU storage.
                // All former batched receivers have been unmounted at this point.
                resources.terrainBatchCache.geometries.forEach(geometry=>geometry.dispose());
            };
            const getLinkedMaterialSignature=roots=>{
                if(!Project||!roots.length)return '';
                const parts=[Project.uuid,Project.view_mode,window.ShaderEngine?.globalRenderMode,window.ShaderEngine?.materialRecipeRevision];
                // Only linked subtrees can affect linked materials. Avoid walking
                // every native model element and its ancestry four times a second.
                const pending=roots.slice().reverse(),visited=new Set();
                while(pending.length){
                    const node=pending.pop();
                    if(!node||visited.has(node))continue;
                    visited.add(node);parts.push(node.uuid+':'+(node.lightflow_material_override||''));
                    const children=node.children||[];
                    for(let i=children.length-1;i>=0;i--)pending.push(children[i]);
                }
                return parts.join('|');
            };
            const refreshLinkedMaterials=(options={})=>{
                if(disposed||refreshingLinkedMaterials)return;
                refreshingLinkedMaterials=true;
                try{
                    const active=SceneInstanceElement.all.filter(root=>
                        root._lightflowProject===Project&&activeMounts.has(root));
                    // Explicit refreshes must remain unconditional. Record only
                    // the state actually prepared, leaving failed or mid-refresh
                    // changes visible to the periodic watcher.
                    linkedMaterialSignature='';
                    if(!active.length)return;
                    const signature=getLinkedMaterialSignature(active);
                    const resources=[...new Set(active.map(root=>activeMounts.get(root)))];
                    const previousSuppression=new Map(resources.map(resource=>[resource,!!resource.terrainBatchSuppressed]));
                    // Reevaluate the optional batch against the current number
                    // of receivers. A budget fallback must not become permanent
                    // after a duplicated instance is removed.
                    for(const resource of resources)resource.terrainBatchSuppressed=false;
                    const expensive=terrainBudget({assumeBatch:true});
                    const original=terrainBudget({withoutBatch:true});
                    // Batching is optional. If its baked buffers alone would
                    // push multiple instances over their shader integration
                    // limit, keep the Lightflow materials and use unbatched
                    // source sections instead of falling back to native.
                    if(expensive.estimatedDecoratedBytes>expensive.maxGeometryBytes &&
                        original.estimatedDecoratedBytes<=original.maxGeometryBytes){
                        const candidates=resources
                            .filter(resource=>resource?.terrainBatchCache)
                            .sort((a,b)=>(b.terrainBakedGeometryBytes+b.terrainBakedClipBytes)-
                                (a.terrainBakedGeometryBytes+a.terrainBakedClipBytes));
                        for(const resource of candidates){
                            resource.terrainBatchSuppressed=true;
                            if(terrainBudget({assumeBatch:true}).estimatedDecoratedBytes<=original.maxGeometryBytes)break;
                        }
                    }
                    for(const root of active){
                        const resources=activeMounts.get(root);
                        if(previousSuppression.get(resources)!==!!resources.terrainBatchSuppressed||
                            root._lightflowTerrainAlphaFallback!==receiverRequiresUnbatchedTerrain(root,resources)||
                            (resources.terrainBatchCache&&root._lightflowSortedTerrainLayers!==JSON.stringify(sortedTerrainLayers(root,resources,readTerrainLayerOverrides(root))))){
                            mountResult(root,resources.result);
                        }
                    }
                    for(const resource of resources)if(resource.terrainBatchSuppressed)releaseDormantBatchBuffers(resource);
                    for(const root of active)applyLinkedMaterials(root);
                    linkedMaterialSignature=signature;
                }finally{refreshingLinkedMaterials=false;}
                if(options?.suppressRender!==true){
                    if(window.ShaderEngine?.requestPreviewRender)window.ShaderEngine.requestPreviewRender({cause:'scene_link_material'});
                    else window.Preview?.selected?.render?.();
                }
            };
            // A render-mode transition can change globalRenderMode without a
            // change_view_mode event. The 250ms watcher is not a dependency
            // barrier: it may otherwise swap linked materials during compile.
            const ensureLinkedMaterialsCurrent=()=>{
                if(disposed||!Project)return true;
                if(refreshingLinkedMaterials)return false;
                const active=()=>SceneInstanceElement.all.filter(root=>root._lightflowProject===Project&&activeMounts.has(root));
                const signature=()=>getLinkedMaterialSignature(active());
                if(signature()===linkedMaterialSignature)return true;
                refreshLinkedMaterials({suppressRender:true});
                return signature()===linkedMaterialSignature;
            };
            const materialWatch=setInterval(()=>{
                if(disposed||!Project)return;
                const roots=SceneInstanceElement.all.filter(root=>root._lightflowProject===Project&&activeMounts.has(root));
                if(!roots.length){linkedMaterialSignature='';return;}
                if(getLinkedMaterialSignature(roots)!==linkedMaterialSignature)refreshLinkedMaterials();
            },250);
            owned.push({delete(){clearInterval(materialWatch);}},Blockbench.on('shader_architect_material_instances_changed',refreshLinkedMaterials),Blockbench.on('change_view_mode',refreshLinkedMaterials));
            const treeFor=element=>{
                const map=new Map();
                const visit=parent=>{
                    for(const child of parent.children){
                        if(child.type!=='lightflow_pose_group')continue;
                        map.set(child.source_group_id,child);
                        visit(child);
                    }
                };
                visit(element);
                return map;
            };
            const synchronizeTree=(element,result)=>{
                const map=treeFor(element);
                for(const group of result.manifest.groups){
                    let pose=map.get(group.id);
                    const parent=group.parentId?map.get(group.parentId):element;
                    if(!pose){
                        pose=new ScenePoseElement({name:group.name,source_group_id:group.id}).init();
                        pose.addTo(parent);
                        map.set(group.id,pose);
                    }
                    if(pose.parent!==parent)pose.addTo(parent);
                    if(pose.name==='Group')pose.name=group.name;
                    sourceForPose.set(pose,group);
                    pose.preview_controller?.updateTransform?.(pose);
                }
                return map;
            };
            let rigidBatchingEnabled=true;
            // Live leaves only: no fake Outliner elements and no renderer, material or picking ownership here.
            // Only a gated ShaderEngine asks for them; disabled mode allocates no per-leaf descriptors.
            const linkedLeafDescriptors=new WeakMap(),linkedLeafSourceIds=new WeakMap();
            const invalidateLinkedInstances=()=>window.ShaderEngine?.invalidateLinkedInstanceBatches?.();
            const visitInstancingCandidates=visit=>{
                if(typeof visit!=='function'||disposed||refreshingLinkedMaterials||!window.Project||!window.Canvas?.scene)return 0;
                let count=0;
                for(const owner of SceneInstanceElement.all){
                    if(owner._lightflowProject!==window.Project||!owner.mesh||owner._lightflowStatus!=='ready')continue;
                    const resources=activeMounts.get(owner);
                    if(!resources||resources.retired||resources.terrainLayers?.size||resources.flipbooks?.size)continue;
                    let ancestor=owner.mesh;while(ancestor&&ancestor!==window.Canvas.scene)ancestor=ancestor.parent;
                    if(!ancestor)continue;
                    for(const holder of mountedCubes.get(owner)||[]){
                        const sourceId=linkedLeafSourceIds.get(holder);
                        if(!sourceId||!holder.parent||holder.children.length!==1)continue;
                        const mesh=holder.children[0],data=mesh.userData;
                        // Never stand in for animated UVs, merged ranges, face-slot arrays, auxiliary passes or custom draw hooks.
                        if(!mesh.isMesh||mesh.isSkinnedMesh||mesh.isInstancedMesh||mesh.morphTargetInfluences||!mesh.geometry?.isBufferGeometry||data?.lightflowSceneInstance!==owner.uuid||data.lightflowSourcePrimitive!=='cube'||
                            data.lightflowTerrainSection||data.lightflowBillboard||data.lightflowTextureMeshRecord||data.bedrockStructurePrebatched||data.lightflowSourceRanges||
                            mesh.material?.visible===false||Array.isArray(mesh.material)||mesh.children.length||(mesh.onBeforeRender!==THREE.Object3D.prototype.onBeforeRender&&(mesh.onBeforeRender!==data.saPerDrawUniformSyncHandler||data.saPreviousOnBeforeRender!==THREE.Object3D.prototype.onBeforeRender)&&window.ShaderEngine?.isLinkedRenderHookOwned?.(mesh)!==true)||mesh.onAfterRender!==THREE.Object3D.prototype.onAfterRender)continue;
                        let inOwner=holder;while(inOwner&&inOwner!==owner.mesh)inOwner=inOwner.parent;
                        if(!inOwner)continue;
                        let descriptor=linkedLeafDescriptors.get(mesh);
                        if(!descriptor){
                            descriptor=Object.freeze({uuid:mesh.uuid,mesh,parent:'root',ownerUuid:owner.uuid,sourceId,owner});
                            linkedLeafDescriptors.set(mesh,descriptor);
                        }
                        visit(descriptor);count++;
                    }
                }
                return count;
            };

            const mountedInstanceStates=new WeakMap();
            const sourceTextureId=(record,index)=>'source:'+(record.uuid||record.id||index);
            const textureOverrideAvailable=(resources,root,groupId)=>{
                const kinds=groupId==null?resources?.textureOverrideKinds:resources?.textureOverrideGroups?.get(groupId);
                return !!(kinds&((root?.include_geometry!==false?1:0)|(root?.include_billboards!==false?2:0)));
            };
            const instanceTexture=(element,resources)=>{
                if(!resources||!element?.texture_override)return;
                const id=element.texture_override;
                if(id.startsWith('source:'))return resources.result.model.textures?.find((record,index)=>sourceTextureId(record,index)===id);
                return Project.textures?.find(texture=>'project:'+texture.uuid===id);
            };
            const instanceTextureMap=(element,resources,texture)=>{
                if(element.texture_override?.startsWith('source:')){
                    const index=resources?.result.model.textures?.indexOf(texture);
                    const map=resources?.textures.get(String(index))?.texture;
                    return map?.image?map:undefined;
                }
                return texture?.getOwnMaterial?.()?.map;
            };
            const instanceTextureSize=(texture,resources,source,map)=>{
                if(!texture)return;
                if(resources.perTextureUvSize&&!source){
                    // Texture.getUVWidth/Height consult the *receiver* format.
                    // A receiver with only a project-wide UV size cannot
                    // describe the independent UV domains of a linked model.
                    // In that case use each replacement image's own dimensions.
                    const image=map?.image;
                    const perTexture=Format?.per_texture_uv_size;
                    const w=Number(perTexture===false?(texture.width||image?.width||texture.uv_width):
                        (texture.uv_width||texture.getUVWidth?.()||texture.width||image?.width));
                    const h=Number(perTexture===false?(texture.display_height||texture.height||image?.height||texture.uv_height):
                        (texture.uv_height||texture.getUVHeight?.()||texture.display_height||texture.height||image?.height));
                    if(w>0&&h>0&&Number.isFinite(w)&&Number.isFinite(h))return [w,h];
                }
                const w=Number(source?texture.uv_width||resources.result.model.resolution?.width||16:
                    texture.getUVWidth?.()||texture.uv_width||texture.width);
                const h=Number(source?texture.uv_height||resources.result.model.resolution?.height||16:
                    texture.getUVHeight?.()||texture.uv_height||texture.display_height||texture.height);
                if(w>0&&h>0&&Number.isFinite(w)&&Number.isFinite(h))return [w,h];
            };
            const instanceTextureChoices=(root,resources,poses,load=false)=>{
                const textures=new Map();
                if(!textureOverrideAvailable(resources,root))return textures;
                const resolved=new Map();
                const add=(key,node)=>{
                    const id=node?.texture_override;
                    if(!id)return;
                    if(!resolved.has(id)){
                        const texture=instanceTexture(node,resources);
                        const binding=load&&texture&&id.startsWith('source:')
                            ?resources.loadTextureChoice(resources.result.model.textures.indexOf(texture)):texture;
                        const map=instanceTextureMap(node,resources,texture);
                        resolved.set(id,{id,texture,binding,map,renderMode:texture?.render_mode,
                            textureSize:instanceTextureSize(texture,resources,id.startsWith('source:'),map)});
                    }
                    textures.set(key,resolved.get(id));
                };
                add('',root);
                if(resources.textureOverrideGroups?.size){
                    const groups=poses||treeFor(root);
                    for(const id of resources.textureOverrideGroups.keys())if(textureOverrideAvailable(resources,root,id))add(id,groups.get(id));
                }
                for(const [id,rules] of designs.get(root)?.targets||[])if(typeof rules.texture==='string'&&rules.texture)add(id,{texture_override:rules.texture});
                return textures;
            };
            const hasSameMountedTexture=(element,resources,state,poses)=>{
                if(!state)return false;
                const choices=instanceTextureChoices(element,resources,poses);
                return choices.size===state.textures.size&&[...choices].every(([scope,choice])=>{
                    const mounted=state.textures.get(scope);
                    return mounted?.id===choice.id&&mounted.texture===choice.texture&&mounted.map===choice.map&&mounted.renderMode===choice.renderMode&&
                        mounted.textureSize?.[0]===choice.textureSize?.[0]&&mounted.textureSize?.[1]===choice.textureSize?.[1];
                });
            };
            const mountOptionsKey=element=>[element.include_geometry!==false,element.include_billboards!==false,element.animate_flipbooks!==false,element.include_scene_text!==false,
                !!Format.centered_grid,rigidBatchingEnabled,
                !!activeMounts.get(element)?.terrainBatchSuppressed,
                !!element._lightflowTerrainAlphaFallback].join('|');
            const rememberMountedInstance=(element,textures)=>mountedInstanceStates.set(element,{
                mesh:element.mesh,options:mountOptionsKey(element),flipbooks:element.animate_flipbooks!==false,textures
            });
            const canReuseMountedInstance=(element,result)=>{
                const resources=activeMounts.get(element),state=mountedInstanceStates.get(element),mounted=mountedCubes.get(element);
                if(!resources||resources.retired||resources.revision!==result.revision||resources.result.cacheKey!==result.cacheKey
                    ||!state||state.mesh!==element.mesh||state.options!==mountOptionsKey(element)||!mounted)return false;
                const poses=treeFor(element);
                if(result.manifest.groups.some(group=>!poses.has(group.id))||!hasSameMountedTexture(element,resources,state,poses))return false;
                return mounted.every(mesh=>{
                    for(let current=mesh;current;current=current.parent)if(current===element.mesh)return true;
                    return false;
                });
            };
            const generatedSurfaceAttributes=new Set([
                'saSurfaceFlags','saFaceMetrics',
                'normalizedFaceUv','uv_shadow_map','saLightingNormal','sa_bevel_join_face',
                'sa_bevel_ramp_center','sa_bevel_ramp_half_size','autoTileBasis','affected_by_shadow',
                'uvAspectRatio','faceSize','globalFaceSize','uvSize','smooth_normal','autoTile'
            ]);
            const rigidTemplates=(resources,manifest,unbatchedReceiver=false)=>{
                if(!rigidBatchingEnabled||resources.terrainBatchSuppressed||unbatchedReceiver)return resources.cubes;
                if(resources.batchCache?.version===resources.batchVersion)return resources.batchCache.templates;
                const templates=new Map(resources.cubes),parentIds=new Map(),buckets=new Map();
                for(const group of manifest.groups)for(const id of group.elementIds)parentIds.set(id,group.id);
                for(const [id,holder] of resources.cubes){
                    if(!holder.visible||holder.userData.lightflowKind!=='geometry'||holder.userData.lightflowSkinLayer)continue;
                    holder.updateMatrixWorld(true);
                    const meshes=[];holder.traverseVisible(object=>{if(object.isMesh)meshes.push(object);});
                    if(meshes.length!==1)continue;
                    const mesh=meshes[0],material=mesh.material;
                    if(mesh.userData.bedrockStructurePrebatched)continue;
                    const alpha=material?.map?.userData;
                    if(Array.isArray(material)||!material?.visible||material.opacity!==1||material.transparent&&!(alpha?.lightflowOpaque||alpha?.lightflowCutout&&getSemanticAlphaTest(material)>=.05))continue;
                    const key=[parentIds.get(id)||'',material.uuid,mesh.castShadow,mesh.receiveShadow,mesh.renderOrder,JSON.stringify(mesh.userData.lightflowSourceElement||{})].join('|');
                    if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push({id,holder,mesh});
                }
                for(const members of buckets.values()){
                    if(members.length<2)continue;
                    const ranges=[],faceRanges=[],inputs=[];
                    let vertexCount=0;
                    for(const {id,mesh} of members){
                        const geometry=mesh.geometry,p=geometry.getAttribute('position'),n=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv');
                        if(!p||!n||!uv||Object.keys(geometry.attributes).some(name=>!['position','normal','uv'].includes(name)&&!generatedSurfaceAttributes.has(name)))break;
                        const sourceFaces=geometry.userData.saLogicalFaceRanges;
                        if(!Array.isArray(sourceFaces)||!sourceFaces.length)break;
                        const index=geometry.index,count=index?.count??p.count;
                        for(const face of sourceFaces)faceRanges.push({...face,start:vertexCount+face.start,textureSize:face.textureSize?.slice()});
                        ranges.push({source:id,start:vertexCount/3,count:count/3});
                        inputs.push({matrix:mesh.matrixWorld,p,n,uv,index,count,start:vertexCount});
                        vertexCount+=count;
                    }
                    if(inputs.length!==members.length)continue;
                    // Allocate once at the final deindexed size. BufferAttribute takes ownership
                    // of the freshly allocated arrays without copying them again.
                    const positions=new Float32Array(vertexCount*3),normals=new Float32Array(vertexCount*3),uvs=new Float32Array(vertexCount*2);
                    const normalMatrix=new THREE.Matrix3(),point=new THREE.Vector3(),normal=new THREE.Vector3();
                    for(const {matrix,p,n,uv,index,count,start} of inputs){
                        normalMatrix.getNormalMatrix(matrix);
                        for(let i=0,j=start*3,k=start*2;i<count;i++){
                            const source=index?index.getX(i):i;
                            point.fromBufferAttribute(p,source).applyMatrix4(matrix);normal.fromBufferAttribute(n,source).applyNormalMatrix(normalMatrix);
                            positions[j]=point.x;normals[j++]=normal.x;
                            positions[j]=point.y;normals[j++]=normal.y;
                            positions[j]=point.z;normals[j++]=normal.z;
                            uvs[k++]=uv.getX(source);uvs[k++]=uv.getY(source);
                        }
                    }
                    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));geometry.setAttribute('uv',new THREE.BufferAttribute(uvs,2));geometry.computeBoundingBox();geometry.computeBoundingSphere();resources.owned.add(geometry);
                    geometry.userData.saLogicalFaceRanges=faceRanges;
                    const first=members[0].mesh,mesh=new THREE.Mesh(geometry,first.material);mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;mesh.renderOrder=first.renderOrder;mesh.userData.lightflowSourceRanges=ranges;mesh.userData.lightflowSourceMaterialDefinitions=first.userData.lightflowSourceMaterialDefinitions;mesh.userData.lightflowSourceElement=first.userData.lightflowSourceElement;
                    const holder=new THREE.Group();holder.userData.lightflowKind='geometry';holder.add(mesh);
                    members.forEach(member=>templates.delete(member.id));templates.set(members[0].id,holder);
                }
                if(resources.terrainBatchCache){
                    for(const id of resources.terrainBatchCache.removedIds)templates.delete(id);
                    for(const [id,holder] of resources.terrainBatchCache.templates)templates.set(id,holder);
                }
                resources.batchCache={version:resources.batchVersion,templates};return templates;
            };
            function instanceData(root){
                try{const data=JSON.parse(root.scene_parameters||'{}');if(data&&typeof data==='object'&&!Array.isArray(data))return data;}catch{}
                return {};
            }
            const designSourceTargets=new WeakMap();
            function animatedSceneProperties(root,def){
                if(!Modes.animate)return null;
                const values=Object.create(null);
                for(const animation of Animator.animations){
                    if(!animation.playing&&animation!==Animation.selected)continue;
                    const animator=animation.animators?.[root.uuid];
                    if(!animator?._scenePropertyChannels)continue;
                    for(const p of def.properties){
                        const channel=controlChannelPrefix+p.id,keys=animator[channel];
                        if(!keys?.length||animator.muted[channel])continue;
                        const cfg=animator.channels[channel];
                        if(cfg&&cfg.name!==p.name)cfg.name=p.name;
                        if(controlNumeric(p)){
                            const parser=Animator.MolangParser,prior=parser.context.animation,last=Animator._last_values;
                            try{
                                parser.context.animation=animation;Animator._last_values={};
                                const value=animator.interpolate(channel,false,'x');
                                if(Number.isFinite(value))values[p.id]=value;
                            }catch{/* A native MoLang error leaves the instance value intact. */}finally{parser.context.animation=prior;Animator._last_values=last;}
                        }else{
                            const time=animation.time;
                            let first,previous;
                            for(const key of keys){
                                if(!first||key.time<first.time)first=key;
                                if(key.time<=time+1e-7&&(!previous||key.time>previous.time))previous=key;
                            }
                            if(previous||first)values[p.id]=discreteControlKeyValue(p,previous||first);
                        }
                    }
                }
                return Object.keys(values).length?values:null;
            }
            const linkedTextureCatalogs=new WeakMap();
            function sourceTextureCatalog(model){
                if(!model)return core.sceneTextureCatalog();
                if(model===Project)return core.sceneTextureCatalog(model.textures);
                let catalog=linkedTextureCatalogs.get(model);
                if(!catalog){catalog=core.sceneTextureCatalog(model.textures);linkedTextureCatalogs.set(model,catalog);}
                return catalog;
            }
            function evaluateDesign(root,result,force=false){
                const old=designs.get(root);
                const def=old?.result===result&&!force?old.def:core.sceneDefinition(result.model);
                if(!def){designs.delete(root);return;}
                const animated=animatedSceneProperties(root,def),animatedKey=animated?JSON.stringify(animated):'';
                const time=timelineClock(root);
                if(!force&&old?.result===result&&old.raw===root.scene_parameters&&old.animatedKey===animatedKey&&(!old.dynamic||old.time===time))return old;
                const data=instanceData(root);
                let targets=designSourceTargets.get(result);
                if(!targets){
                    targets=new Set([
                        ...(result.model.elements||[]).map(node=>node.uuid),
                        ...(result.manifest.groups||[]).map(group=>group.id)
                    ]);
                    designSourceTargets.set(result,targets);
                }
                const state=core.sceneValues(def,data.values||{},time,data.tracks,id=>targets.has(id),animated,sourceTextureCatalog(result.model));
                Object.assign(state,{result,def,raw:root.scene_parameters,time,animatedKey,dynamic:!!data.tracks||(old?.def===def?old.dynamic:JSON.stringify(def).includes('q.time'))});
                applyPoseRules(state,result.manifest.groups,result.model,root._lightflowEulerOrder||'ZYX');
                const look=[],text=[];
                for(const [id,rules] of state.targets){
                    for(const [key,value] of Object.entries(rules)){
                        if(typeof value==='function'&&!/^(position|rotation|scale)_/.test(key)){delete rules[key];continue;}
                        if(key==='texture'||key==='color'||key.startsWith('uniform.'))look.push([id,key,value]);
                        if(key==='text')text.push([id,value]);
                    }
                }
                state.look=JSON.stringify(look);state.text=JSON.stringify(text);
                designs.set(root,state);
                return state;
            }
            const bindingPoseFrame=Symbol("scene-link-pose-frame");
            function applyDesignTransform(mesh,rules,source){
                if(!rules)return;
                if('visible' in rules)mesh.visible=!!rules.visible;
                const local={};
                for(const kind of ['position','rotation','scale'])for(const [i,axis] of [...'xyz'].entries()){
                    const key=kind+'_'+axis;
                    local['pose.'+key]=rules[bindingPoseFrame]?.[kind]?.[i]??mesh[kind][axis]*(kind==='rotation'?180/Math.PI:1);
                    local['this.'+key]=source?.[kind]?.[i]??local['pose.'+key];
                }
                for(const kind of ['position','rotation','scale'])for(const axis of 'xyz'){
                    const value=rules[kind+'_'+axis];
                    if(value===undefined)continue;
                    try{
                        const n=Number(typeof value==='function'?value(local):value);
                        if(Number.isFinite(n))mesh[kind][axis]=kind==='rotation'?Math.degToRad(n):n;
                    }catch{/* An invalid axis leaves the sampled pose intact. */}
                }
            }
            function decorateDesignMesh(object,rules,materials){
                if(!rules)return;
                const tint=typeof rules.color==='string'&&/^#[0-9a-f]{6}$/i.test(rules.color);
                if(tint){
                    const colorize=m=>{
                        const copy=m.clone();
                        for(const key of Object.keys(m))if(key.startsWith('sa_'))copy[key]=m[key];
                        copy.color?.set(rules.color);materials.add(copy);return copy;
                    };
                    object.material=Array.isArray(object.material)?object.material.map(colorize):colorize(object.material);
                }
                const entries=Object.entries(rules).filter(([k])=>k.startsWith('uniform.'));
                if(!entries.length)return;
                object.userData.lightflowSourceMaterialDefinitions=(object.userData.lightflowSourceMaterialDefinitions||[]).map(def=>{
                    if(!def)return null;
                    const uniforms={...(def.uniforms||def.uniformOverrides)};
                    for(const [key,value] of entries){
                        const name=key.slice(8);
                        if(!Object.hasOwn(uniforms,name)||!uniforms[name])continue;
                        const original=uniforms[name];
                        const color=typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
                        uniforms[name]={...original,value,...(color?{hexValue:value}:{})};
                    }
                    return {...def,uniforms};
                });
                linkedDesignSlots.set(object,new Map());
            }
            function refreshDesign(root){
                const resources=activeMounts.get(root);
                if(!resources)return;
                const old=designs.get(root),state=evaluateDesign(root,resources.result);
                if(!state||state===old)return;
                if(old?.look!==state.look)mountResult(root,resources.result);
                else{
                    if(old.text!==state.text)syncSceneText(root);
                    for(const holder of mountedCubes.get(root)||[]){
                        const id=holder.userData.lfDesignId;
                        const base=holder.userData.lfDesignBase;
                        if(base){
                            holder.position.fromArray(base.position);holder.rotation.fromArray(base.rotation);holder.scale.fromArray(base.scale);
                            applyDesignTransform(holder,state.targets.get(id));
                        }
                    }
                }
            }
            // Scope exists only for one explicitly enumerated project hydrate. Normal imports, undo,
            // texture callbacks and remounts never inherit it. Do not wait for unfinished file reads:
            // every eligible mount is locally correct immediately and every ready wave ends at a barrier.
            let actorHydrateEpoch=0;
            const actorHydrateEligible=(batch,element,previous,resources)=>{
                if(!batch||batch.epoch!==actorHydrateEpoch||disposed||refreshingLinkedMaterials||Project!==batch.project||
                    element._lightflowProject!==Project||!batch.members.has(element)||resources?.terrainVertexCount!==0||
                    (previous&&previous.terrainVertexCount!==0)||mountedTerrainLayers.get(element)?.size||
                    batch.mode!==Project.view_mode||batch.engine!==window.ShaderEngine||batch.manager!==window.MaterialManager||
                    batch.renderMode!==window.ShaderEngine?.globalRenderMode||batch.recipe!==window.ShaderEngine?.materialRecipeRevision)return false;
                // A root added from outside the cohort or a mixed/unknown active project must keep
                // its global terrain budget and the native ordering of refreshes, unchanged.
                return SceneInstanceElement.all.every(other=>{
                    if(other._lightflowProject!==Project||!batch.members.has(other))return false;
                    const r=activeMounts.get(other);
                    return !r||(r.terrainVertexCount===0&&!mountedTerrainLayers.get(other)?.size);
                });
            };
            const scheduleActorHydrateBarrier=batch=>{
                linkedMaterialSignature='';
                if(batch.queued)return;
                batch.queued=true;
                queueMicrotask(()=>{
                    batch.queued=false;
                    if(!disposed&&Project===batch.project)refreshLinkedMaterials();
                });
            };
            const textureWaveEligible=(batch,element,previous,resources)=>{
                if(!batch||disposed||refreshingLinkedMaterials||batch.epoch!==actorHydrateEpoch||
                    !Project||Project!==batch.project||batch.resources!==resources||previous!==resources||
                    resources.retired||resources.batchVersion!==batch.version||!batch.members.has(element)||
                    Project.view_mode!==batch.mode||window.ShaderEngine!==batch.engine||window.MaterialManager!==batch.manager||
                    batch.engine.globalRenderMode!==batch.renderMode||batch.engine.materialRecipeRevision!==batch.recipe||
                    resources.terrainVertexCount!==0||resources.textureMeshes?.length||resources.flipbooks?.size)return false;
                const roots=SceneInstanceElement.all;
                if(roots.length!==batch.world.size||resources.users.size!==batch.members.size)return false;
                return roots.every(owner=>{
                    const r=batch.world.get(owner);
                    return r&&owner._lightflowProject===Project&&activeMounts.get(owner)===r&&!r.retired&&
                        r.users.has(owner)&&r.terrainVertexCount===0&&!r.terrainLayers?.size&&!mountedTerrainLayers.get(owner)?.size&&
                        !r.textureMeshes?.length&&!r.flipbooks?.size&&batch.versions.get(r)===r.batchVersion&&
                        (r===resources)===batch.members.has(owner);
                });
            };
            const mountResult=(element,result,actorHydrate=null,textureWave=null)=>{
                if(!element?.mesh||result.status!=='ready')return;
                const previousActorMount=(actorHydrate||textureWave)?activeMounts.get(element):null;
                element._lightflowEulerOrder=window.Formats?.[result.manifest.format]?.euler_order||'ZYX';
                clearMounted(element,true);
                const design=evaluateDesign(element,result,true);
                const poses=synchronizeTree(element,result);
                const resources=createRenderResources(result);
                const unbatchedReceiver=receiverRequiresUnbatchedTerrain(element,resources);
                const layerSettings=resources.terrainLayers?readTerrainLayerOverrides(element):null;
                const sortedLayers=resources.terrainBatchCache&&!unbatchedReceiver&&layerSettings
                    ?sortedTerrainLayers(element,resources,layerSettings):[];
                element._lightflowSortedTerrainLayers=JSON.stringify(sortedLayers);
                element._lightflowTerrainAlphaFallback=unbatchedReceiver;
                element._lightflowTerrainBatchStats=rigidBatchingEnabled&&!resources.terrainBatchSuppressed&&!unbatchedReceiver
                    ?resources.terrainBatchCache?.stats||null:null;
                const textures=instanceTextureChoices(element,resources,poses,true);
                const textureMaterials=new Set(),replacementByChoice=new Map();
                const replaceTexture=(material,choice)=>{
                    if(!choice?.map||!material?.sa_linked_texture_override)return material;
                    if(!replacementByChoice.has(choice))replacementByChoice.set(choice,new Map());
                    const replacements=replacementByChoice.get(choice);
                    if(!replacements.has(material)){
                        const {map,binding,renderMode}=choice;
                        const alpha=map.userData;
                        const replacement=new THREE.MeshBasicMaterial({map,transparent:true,alphaTest:1/255,
                            depthWrite:!!(alpha?.lightflowOpaque||alpha?.lightflowCutout),side:THREE.DoubleSide});
                        replacement.sa_source_render_mode=renderMode||'default';
                        replacement.sa_source_blockbench_texture=binding;
                        replacement.sa_linked_uv_size=choice.textureSize;
                        replacement.sa_linked_material_definition=material.sa_linked_material_definition;
                        replacements.set(material,replacement);
                        textureMaterials.add(replacement);
                    }
                    return replacements.get(material);
                };
                const mounted=[];
                const terrainLayers=new Map();
                const parentForCube=new Map();
                for(const group of result.manifest.groups)for(const uuid of group.elementIds)parentForCube.set(uuid,group);
                if(result.manifest.sceneTextIds?.length)mountSceneText(element,result,poses,parentForCube);
                // The inspector's "Inherit Scene Link texture" is instance-wide. Only
                // an authored Designer binding paints descendants (e.g. a helmet shell).
                const parentForGroup=design?.targets.size?new Map(result.manifest.groups.map(group=>[group.id,group.parentId])):null;
                const inheritedTextures=new Map();
                const textureForGroup=id=>{
                    if(inheritedTextures.has(id))return inheritedTextures.get(id);
                    let choice=textures.get(id);
                    if(!choice?.map){
                        choice=textures.get('');
                        let scope=parentForGroup?.get(id),depth=0;
                        while(scope&&depth++<parentForGroup.size){
                            const inherited=textures.get(scope);
                            if(inherited?.map&&design.targets.get(scope)?.texture){choice=inherited;break;}
                            scope=parentForGroup.get(scope);
                        }
                    }
                    inheritedTextures.set(id,choice);
                    return choice;
                };
                const templates=design?.targets.size?resources.cubes:rigidTemplates(resources,result.manifest,unbatchedReceiver);
                // A replacement can have a different alpha/render mode than
                // the source material. Keep per-object sorting for affected
                // rigid batches without changing shared templates or terrain.
                const instanceTemplates=function*(){
                    const remainingSortedLayers=new Set(sortedLayers);
                    if(remainingSortedLayers.size&&!resources.terrainBatchSuppressed&&rigidBatchingEnabled){
                        for(const [id,template] of resources.cubes){
                            if(remainingSortedLayers.has(template.userData.lightflowTerrainLayer))yield [id,template];
                        }
                    }else remainingSortedLayers.clear();
                    for(const [id,template] of templates){
                        if(remainingSortedLayers.has(template.userData.lightflowTerrainLayer))continue;
                        const choice=textureForGroup(parentForCube.get(id)?.id);
                        const mesh=template.children[0];
                        const opaque=choice?.map?.userData?.lightflowOpaque===true&&(!choice.renderMode||choice.renderMode==='default');
                        if(choice?.map&&!opaque&&mesh?.material?.sa_linked_texture_override&&mesh.userData.lightflowSourceRanges){
                            for(const range of mesh.userData.lightflowSourceRanges)yield [range.source,resources.cubes.get(range.source)];
                        }else yield [id,template];
                    }
                };
                for(const [id,template] of instanceTemplates()){
                    if(template.userData.lightflowKind==='billboards'?element.include_billboards===false:element.include_geometry===false)continue;
                    const sourceGroup=parentForCube.get(id)||
                        result.manifest.groups.find(group=>group.id===template.userData.lightflowTerrainSourceGroupId);
                    const pose=sourceGroup?poses.get(sourceGroup.id):null;
                    const texture=textures.get(id)||textureForGroup(sourceGroup?.id);
                    const replace=material=>replaceTexture(material,texture);
                    const mesh=template.clone(true);
                    if(template.children[0]?.userData?.lightflowSourcePrimitive==='cube')linkedLeafSourceIds.set(mesh,id);
                    const direct=design?.targets.get(id),inherited=design?.targets.get(sourceGroup?.id);
                    if(design)mesh.userData.lfDesignId=id;

                    const layerId=mesh.userData.lightflowTerrainLayer;
                    if(layerId){
                        if(!terrainLayers.has(layerId))terrainLayers.set(layerId,[]);
                        terrainLayers.get(layerId).push(mesh);
                        mesh.userData.lightflowTerrainSourceVisible=template.visible;
                        mesh.visible=template.visible&&layerSettings.get(layerId)?.hidden!==true;
                    }
                    mesh.position.sub(new THREE.Vector3().fromArray(sourceGroup?.origin||[0,0,0]));
                    if(direct){
                        mesh.userData.lfDesignBase={position:mesh.position.toArray(),rotation:mesh.rotation.toArray(),scale:mesh.scale.toArray()};
                        applyDesignTransform(mesh,direct);
                    }
                    if(mesh.userData.lightflowTerrainCoordinates){const offset=core.terrainGridOffset(result.model,Format.centered_grid);mesh.position.x+=offset;mesh.position.z+=offset;}
                    mesh.traverse(object=>{if(object.isMesh){object.name=pose?.uuid||element.uuid;object.userData.lightflowSceneInstance=element.uuid;object.userData.lightflowPose=pose?.uuid||'';
                        linkedSourceResources.set(object,resources);
                        const originalMaterial=object.material;
                        if(texture?.map)object.material=Array.isArray(originalMaterial)?originalMaterial.map(replace):replace(originalMaterial);
                        if(inherited||direct)decorateDesignMesh(object,{...inherited,...direct},textureMaterials);
                        if(element.animate_flipbooks===false){
                            const still=material=>stillLinkedMaterial(material,object.geometry,resources,!!object.userData.lightflowTerrainSection,textureMaterials);
                            object.material=Array.isArray(object.material)?object.material.map(still):still(object.material);
                        }
                        // Shader face dimensions and join attributes depend on
                        // this instance's transform; never mutate a shared template.
                        if(object.geometry){
                                let source=object.geometry;
                            if(object.userData.lightflowTerrainSection){
                                object.geometry=core.createTerrainInstanceGeometry(source,THREE);
                                terrainInstanceStates.set(object,{source,nativeMaterial:object.material,integrated:false});
                                const beforeTerrainDraw=object.onBeforeRender;
                                object.onBeforeRender=function(renderer,scene,camera,geometry,material,group){
                                    if(beforeTerrainDraw!==THREE.Object3D.prototype.onBeforeRender)beforeTerrainDraw?.call(this,renderer,scene,camera,geometry,material,group);
                                    if(material?.isMeshBasicMaterial)setTerrainDisplayTransfer(renderer,material);
                                };
                            }else {
                                const textureMeshRecord=object.userData.lightflowTextureMeshRecord;
                                let rebuiltTextureMesh=false;
                                if(textureMeshRecord&&texture?.map?.image){
                                    try{
                                        const image=object.material?.map?.image||texture.map.image,canvas=document.createElement('canvas');
                                        canvas.width=image.width;canvas.height=image.height;
                                        const context=canvas.getContext('2d',{willReadFrequently:true});
                                        context.drawImage(image,0,0);
                                        const pixels=context.getImageData(0,0,canvas.width,canvas.height);
                                        const [width,height]=texture.textureSize||[image.width,image.height];
                                        const textureRecord={uv_width:width,uv_height:height};
                                        object.geometry=core.updateTextureMeshGeometry(new THREE.BufferGeometry(),textureMeshRecord,
                                            result.model,textureRecord,pixels,THREE);
                                        source=object.geometry;
                                        rebuiltTextureMesh=true;
                                    }catch(_){/* Keep source contours when the replacement image cannot be read. */}
                                }
                                if(!rebuiltTextureMesh)object.geometry=source.clone();
                                // Per-texture UV formats preserve authored pixel
                                // coordinates, not fractions of the old image.
                                // Legacy single-texture formats retain their
                                // normalized layout for skin/variant swapping.
                                if(texture?.map&&texture.textureSize&&source.userData.saLogicalFaceRanges){
                                    const uv=object.geometry.getAttribute('uv'),originalUv=source.getAttribute('uv');
                                    let changed=false;
                                    const ranges=source.userData.saLogicalFaceRanges.map(range=>{
                                        const material=Array.isArray(originalMaterial)?originalMaterial[range.materialIndex]:originalMaterial;
                                        if(!material?.sa_linked_texture_override)return {...range};
                                        const [w,h]=texture.textureSize,[oldW,oldH]=range.textureSize||[];
                                        if(resources.perTextureUvSize&&uv&&originalUv&&oldW>0&&oldH>0&&(oldW!==w||oldH!==h)){
                                            // Face ranges refer to index cursors (or
                                            // vertex offsets in a rigid batch). Read
                                            // from the immutable template so repeated
                                            // triangle vertices never scale twice.
                                            const end=Math.min(range.start+range.count,source.index?.count??uv.count);
                                            for(let cursor=range.start;cursor<end;cursor++){
                                                const vertex=source.index?source.index.getX(cursor):cursor;
                                                uv.setXY(vertex,originalUv.getX(vertex)*oldW/w,1-(1-originalUv.getY(vertex))*oldH/h);
                                            }
                                            changed=true;
                                        }
                                        return {...range,textureSize:texture.textureSize.slice()};
                                    });
                                    if(changed)uv.needsUpdate=true;
                                    object.geometry.userData={...object.geometry.userData,saLogicalFaceRanges:ranges};
                                }
                            }
                            object.userData.lightflowOwnedGeometry=true;
                        }
                        if(object.userData.lightflowBillboard)object.onBeforeRender=(_renderer,_scene,camera)=>{
                            const mode=object.userData.lightflowBillboard,target=camera.getWorldPosition(new THREE.Vector3());
                            if(mode.endsWith('_y'))target.y=object.getWorldPosition(new THREE.Vector3()).y;
                            if(mode.startsWith('rotate')){const q=camera.getWorldQuaternion(new THREE.Quaternion());if(mode==='rotate_y'){const e=new THREE.Euler().setFromQuaternion(q,'YXZ');q.setFromEuler(new THREE.Euler(0,e.y,0));}object.quaternion.copy(object.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));}
                            else object.lookAt(target);
                            object.updateMatrixWorld(true);
                        };
                    }});
                    (pose?.mesh||element.mesh).add(mesh);
                    mounted.push(mesh);
                }
                mountedCubes.set(element,mounted);
                if(terrainLayers.size){
                    mountedTerrainLayers.set(element,terrainLayers);
                    if(!terrainLayers.has(selectedTerrainLayers.get(element)))selectedTerrainLayers.delete(element);
                }
                updateSecondarySkinLayer(element);
                if(textureMaterials.size)mountedTextureMaterials.set(element,textureMaterials);
                if(resources.terrainBufferOwner&&element.include_geometry!==false){
                    const owner=new THREE.Mesh(resources.terrainBufferOwner,[]);
                    owner.name='Terrain shared buffer owner';owner.frustumCulled=false;owner.matrixAutoUpdate=false;
                    owner.raycast=()=>{};
                    owner.userData.lightflowTerrainBufferOwner=true;owner.userData.bedrockStructurePrebatched=true;
                    element.mesh.add(owner);mounted.push(owner);
                }
                resources.users.add(element);
                activeMounts.set(element,resources);
                if(resources.flipbooks?.size)ensureLinkedFlipbookTimer();
                rememberMountedInstance(element,textures);
                // A second linked world shares source streams but needs its own
                // derived streams. Preflight the whole scene before decorating it.
                if(textureWaveEligible(textureWave,element,previousActorMount,resources)){
                    textureWave.pending=true;linkedMaterialSignature='';
                    applyLinkedMaterials(element);
                }else if(actorHydrateEligible(actorHydrate,element,previousActorMount,resources)){
                    scheduleActorHydrateBarrier(actorHydrate);
                    applyLinkedMaterials(element);
                }else refreshLinkedMaterials();
                window.ShaderEngine?.refreshExternalMeshTransforms?.(element.mesh);
                element._lightflowManifest=result.manifest;
                element.source_model_format=result.manifest.format;
                element._lightflowAnimations=core.normalizeLinkedAnimations(result.model,window.invertMolang);
                element._lightflowVariableLines={};
                for(const line of String(result.model.animation_variable_placeholders||'').split('\n')){
                    let [key,value]=line.split(/=\s*(.+)/);if(value===undefined)continue;
                    key=key.replace(/[\s;]/g,'').replace(/^v\./,'variable.').replace(/^q\./,'query.').replace(/^t\./,'temp.').replace(/^c\./,'context.');
                    element._lightflowVariableLines[key]=value.trim();
                }
                for(const pose of poses.values())pose.preview_controller?.updateTransform?.(pose);
                scheduleAnimation();
                element._lightflowStatus='ready';
                invalidateLinkedInstances(); // A newly mounted actor can now join an existing source partition.
                element.source_revision=result.revision;
                element._lightflowMaterialLimit=false;
                window.ShaderEngine?.requestPreviewRender?.({cause:'scene_link_mount'});
                syncPanel();
            };
            const syncInstanceTexture=(element,force=false)=>{
                const resources=activeMounts.get(element);
                if(!resources||!force&&hasSameMountedTexture(element,resources,mountedInstanceStates.get(element)))return false;
                const status=element._lightflowStatus,revision=element.source_revision;
                mountResult(element,resources.result);
                element._lightflowStatus=status;element.source_revision=revision;
                updateAnimatedTree(element);
                return true;
            };
            // One native recovery dialog at a time; repeated hydration and linked
            // copies of the same source share a prompt. Dismissing keeps the link.
            const sourceRecoveryQueue=[],sourceRecoverySeen=new WeakMap();
            let sourceRecoveryTimer=null,sourceRecoveryDialog=null;
            const recoveryTargets=entry=>[...entry.targets].filter(([element,reference])=>
                !disposed&&entry.project===window.Project&&element.mesh?.parent&&element.source_link===reference&&
                ['missing','read_error'].includes(element._lightflowStatus)).map(([element])=>element);
            const scheduleSourceRecovery=()=>{
                if(disposed||sourceRecoveryDialog||sourceRecoveryTimer!==null||!sourceRecoveryQueue.length)return;
                sourceRecoveryTimer=setTimeout(()=>{
                    sourceRecoveryTimer=null;
                    if(disposed)return;
                    if(sourceRecoveryDialog||Dialog.open){scheduleSourceRecovery();return;}
                    let entry,targets;
                    do{entry=sourceRecoveryQueue.shift();targets=entry?recoveryTargets(entry):[];}while(entry&&!targets.length);
                    if(!entry)return;
                    targets.forEach(element=>sourceRecoverySeen.set(element,element.source_link));
                    const finish=()=>{sourceRecoveryDialog?.hide();sourceRecoveryDialog?.delete();sourceRecoveryDialog=null;scheduleSourceRecovery();};
                    sourceRecoveryDialog=new Dialog('lightflow_scene_link_recovery',{
                        title:t('source_unavailable'),width:560,
                        form:{
                            explanation:{type:'info',text:t('source_recovery_help')},
                            instances:{type:'text',label:t('instance_name'),value:targets.map(element=>element.name||element.uuid||'').join(', '),readonly:true},
                            source:{type:'text',label:t('linked_scene'),value:entry.path||'',readonly:true},
                            detail:{type:'text',label:t('could_not_read_source'),value:entry.message||statusText({_lightflowStatus:entry.status}),readonly:true}
                        },
                        buttons:[t('find_source_file'),t('leave_source_empty'),t('retry_source_later')],confirmIndex:0,cancelIndex:2,
                        onButton(index){
                            const current=recoveryTargets(entry);
                            finish();
                            if(index===0&&current.length)chooseSource(current);
                            if(index===1&&current.length){
                                Undo.initEdit({elements:current});
                                for(const element of current){
                                    element.extend({source_link:'',source_revision:''});
                                    element._lightflowRequest=(element._lightflowRequest||0)+1;
                                    element._lightflowPlaying=false;
                                    clearMounted(element);
                                    delete element._lightflowManifest;delete element._lightflowAnimations;
                                    element._lightflowStatus='empty';
                                }
                                Undo.finishEdit(t('empty_linked_scene'));
                                syncPanel();window.ShaderEngine?.requestPreviewRender?.({cause:'scene_link_empty'});
                            }
                            return false;
                        },
                        onCancel(){finish();}
                    });
                    sourceRecoveryDialog.show();
                },250);
            };
            const queueSourceRecovery=(element,result,force)=>{
                if(!force&&sourceRecoverySeen.get(element)===element.source_link)return;
                const project=element._lightflowProject||window.Project;
                let entry=sourceRecoveryQueue.find(item=>item.project===project&&item.path===result.path);
                if(!entry){entry={...result,project,targets:new Map()};sourceRecoveryQueue.push(entry);}
                entry.targets.set(element,element.source_link);
                scheduleSourceRecovery();
            };
            owned.push({delete(){
                if(sourceRecoveryTimer!==null)clearTimeout(sourceRecoveryTimer);
                sourceRecoveryTimer=null;sourceRecoveryQueue.length=0;
                sourceRecoveryDialog?.delete();sourceRecoveryDialog=null;
            }});
            const revisedMounts=new WeakMap();
            const refreshInstance=async(element,force=false,actorHydrate=null)=>{
                if(disposed||!element||element.type!=='lightflow_scene_instance')return;
                const project=element._lightflowProject||window.Project;
                const reference=element.source_link;
                const current=(element._lightflowRequest||0)+1;element._lightflowRequest=current;
                element._lightflowStatus='updating';syncPanel();
                const result=await readSource(element,force);
                if(disposed||element._lightflowRequest!==current||element.source_link!==reference||!element.mesh?.parent||project!==window.Project)return;
                if(result.status==='ready'&&element.source_revision_pin&&result.revision!==element.source_revision_pin){
                    element._lightflowStatus='pinned_revision_missing';syncPanel();return;
                }
                const mounted=activeMounts.get(element)?.result;
                if(!force&&result.status==='ready'&&mounted&&result.revision!==mounted.revision){
                    element._lightflowStatus='changed';syncPanel();return;
                }
                element._lightflowStatus=result.status;
                if(result.status==='ready'){
                    confirmedSources.set(element,{reference,path:result.path});
                    sourceRecoverySeen.delete(element);
                    element._lightflowManifest=result.manifest;
                    // Source files are still checked on project selection. An
                    // unchanged resident mount keeps its geometry and GPU programs.
                    if(!force&&canReuseMountedInstance(element,result)){
                        element.source_revision=result.revision;
                        applyLinkedMaterials(element);
                        updateAnimatedTree(element);
                        window.ShaderEngine?.requestPreviewRender?.({cause:'scene_link_resume'});
                        syncPanel();
                        return;
                    }
                    mountResult(element,result,actorHydrate);
                }
                else {
                    confirmedSources.delete(element);
                    if(result.status==='empty'){clearMounted(element);element._lightflowPlaying=false;}
                    if(['missing','read_error'].includes(result.status))queueSourceRecovery(element,result,force);
                    syncPanel();
                }
            };

            const selected=()=>Outliner.selected.find(node=>node?.type==='lightflow_scene_instance'||node?.type==='lightflow_pose_group');
            const selectionBox=new THREE.Box3();
            const selectionOutline=new THREE.Box3Helper(selectionBox,0x5d9dff);
            selectionOutline.name='lightflow_scene_link_selection';
            selectionOutline.visible=false;
            selectionOutline.renderOrder=2000;
            selectionOutline.material.depthTest=true;
            selectionOutline.material.depthWrite=false;
            selectionOutline.material.transparent=true;
            selectionOutline.material.opacity=.78;
            selectionOutline.raycast=()=>{};
            Canvas.outlines?.add(selectionOutline);
            const selectionEdges=new THREE.Group();
            selectionEdges.name='lightflow_scene_link_edges';
            let edgeSignature='';
            const terrainSelectionEdges=new WeakMap();
            const clearSelectionEdges=()=>{for(const edge of [...selectionEdges.children]){if(!edge.userData.sharedTerrainGeometry)edge.geometry.dispose();edge.material.dispose();selectionEdges.remove(edge);}};
            updateOutline=()=>{
                const element=selected();
                let visible=!!element?.mesh;for(let node=element?.mesh;node;node=node.parent)if(!node.visible)visible=false;
                if(!visible){selectionOutline.visible=false;selectionEdges.visible=false;return;}
                // Native selection refreshes may empty Canvas.outlines.
                if(selectionOutline.parent!==Canvas.outlines||!Canvas.outlines?.children.includes(selectionOutline))Canvas.outlines?.add(selectionOutline);
                if(selectionEdges.parent!==Canvas.outlines||!Canvas.outlines?.children.includes(selectionEdges))Canvas.outlines?.add(selectionEdges);
                if(Canvas.outlines)Canvas.outlines.visible=true;
                element.mesh.updateWorldMatrix(true,true);
                const layerId=mountedTerrainLayers.has(element)&&selectedTerrainLayers.get(element);
                const meshes=[];element.mesh.traverseVisible(mesh=>{
                    if(mesh.isMesh&&mesh.geometry&&!mesh.userData.lightflowTerrainBufferOwner&&
                        (!layerId||layerId===mesh.userData.lightflowTerrainLayer))meshes.push(mesh);
                });
                selectionBox.makeEmpty();for(const mesh of meshes){if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();selectionBox.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));}
                selectionOutline.visible=!selectionBox.isEmpty();
                const root=rootOf(element);
                const marker=Number.isInteger(root?.color)&&root.color>=0?window.markerColors?.[root.color%markerColors.length]:null;
                selectionOutline.material.color.set(marker?.pastel||0x5d9dff);
                const outlineMeshes=core.selectionEdgeMeshes(meshes,mesh=>terrainInstanceStates.has(mesh));
                const signature=outlineMeshes.map(mesh=>mesh.uuid).join('|');
                if(signature!==edgeSignature){
                    clearSelectionEdges();edgeSignature=signature;
                    for(const mesh of outlineMeshes){
                        const source=terrainInstanceStates.get(mesh)?.source,resources=linkedSourceResources.get(mesh);
                        let geometry=source&&terrainSelectionEdges.get(source);
                        if(!geometry){geometry=new THREE.EdgesGeometry(source||mesh.geometry);if(source){terrainSelectionEdges.set(source,geometry);resources.owned.add(geometry);}}
                        const edge=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:marker?.pastel||0x5d9dff,depthTest:true,depthWrite:false,transparent:true,opacity:.8}));
                        edge.matrixAutoUpdate=false;edge.userData.source=mesh;edge.userData.sharedTerrainGeometry=!!source;edge.raycast=()=>{};edge.renderOrder=2001;selectionEdges.add(edge);
                    }
                }
                selectionEdges.visible=outlineMeshes.length>0;
                selectionEdges.updateWorldMatrix(true,false);
                const inverse=new THREE.Matrix4().copy(selectionEdges.matrixWorld).invert();
                for(const edge of selectionEdges.children){edge.matrix.copy(inverse).multiply(edge.userData.source.matrixWorld);edge.matrixWorldNeedsUpdate=true;edge.material.color.copy(selectionOutline.material.color);}
            };
            owned.push({delete(){clearSelectionEdges();selectionEdges.parent?.remove(selectionEdges);selectionOutline.parent?.remove(selectionOutline);selectionOutline.geometry.dispose();selectionOutline.material.dispose();}});
            const statusText=element=>{
                const status=element?._lightflowStatus||'ready';
                if(status==='pinned_revision_missing')return String(window.Language?.code||'').startsWith('es')?'Revisión fijada no disponible':'Pinned revision unavailable';
                return ({ready:t("connected"),changed:t("changes_available"),updating:t("updating"),missing:t("source_missing"),empty:t('empty_source'),incompatible:t("incompatible_source"),read_error:t("could_not_read_source")})[status]||status;
            };
            const sourcePath=element=>{
                const root=rootOf(element);
                if(!root)return '';
                try{return confirmedSource(root)||core.resolveLinkReference(JSON.parse(root.source_link),receiverBase(root._lightflowProject||Project),paths)||'';}
                catch(_){return '';}
            };
            const edit=(element,values,label)=>{
                Undo.initEdit({elements:[element]});
                element.extend(values);
                if('animate_flipbooks'in values){
                    const resources=activeMounts.get(element);
                    if(resources)mountResult(element,resources.result);
                }
                if('secondary_skin_layer'in values&&updateSecondarySkinLayer(element))window.ShaderEngine?.invalidateExternalMeshIntegrationCaches?.();
                element.preview_controller?.updateTransform?.(element);
                Undo.finishEdit(label);
                window.ShaderEngine?.requestPreviewRender?.({cause:'scene_link_edit'});
                syncPanel();
            };
            const animationIds=root=>Array.isArray(root?.animation_ids)&&root.animation_ids.length?root.animation_ids:root?.animation_id?[root.animation_id]:[];
            const sourceAnimationId=animation=>String(animation.uuid||animation.name);
            const findSourceAnimation=(root,id)=>root?._lightflowAnimations?.find(animation=>sourceAnimationId(animation)===id&&core.animationSupported(animation));
            const animationsFor=root=>animationIds(root).map(id=>findSourceAnimation(root,id)).filter(Boolean);
            const mountedAnimationRoot=id=>{
                const root=OutlinerNode.uuids[id];
                return root?.type==='lightflow_scene_instance'&&root._lightflowProject===Project&&activeMounts.has(root)?root:null;
            };
            const listAnimationGroups=()=>(Project?.elements||[]).filter(root=>root.type==='lightflow_scene_instance'&&activeMounts.has(root))
                .map(root=>({id:root.uuid,name:root.name,animations:(root._lightflowAnimations||[]).filter(core.animationSupported)
                    .map(animation=>({id:sourceAnimationId(animation),name:animation.name}))}))
                .filter(group=>group.animations.length);
            const animationFor=root=>animationsFor(root).find(a=>String(a.uuid||a.name)===root?.animation_id)||animationsFor(root)[0];
            const layerFor=(root,id)=>root?.animation_layers?.find(layer=>layer.id===id);
            class LinkedSourceAnimator extends BoneAnimator {
                getGroup(){return this.group;}
                select(){return GeneralAnimator.prototype.select.call(this);}
                doRender(){return false;}
                createKeyframe(){Blockbench.showQuickMessage(t("edit_these_keyframes_in_the_source_project"));}
                showContextMenu(event){new Menu([{name:t("open_source_project"),icon:'open_in_new',click:()=>openSource(this.group)}]).open(event);}
            }
            let sourceTrackSignature='';
            const showSourceKeyframes=node=>{
                if(!Modes.animate||!node?.source_group_id){for(const animator of [...Timeline.animators])if(animator._lightflowReadOnly)Timeline.animators.remove(animator);sourceTrackSignature='';return;}
                const root=rootOf(node),clips=animationsFor(root),signature=node.uuid+'|'+root.source_revision+'|'+clips.map(a=>String(a.uuid||a.name)+':'+((Number(root.animation_offset)||0)+(Number(layerFor(root,String(a.uuid||a.name))?.offset)||0))).join('|');
                if(signature===sourceTrackSignature&&Timeline.animators.some(a=>a._lightflowReadOnly))return;
                for(const animator of [...Timeline.animators])if(animator._lightflowReadOnly)Timeline.animators.remove(animator);
                sourceTrackSignature=signature;
                for(const clip of clips){
                    const track=clip.animators?.[node.source_group_id];if(!track?.keyframes?.length)continue;
                    const offset=(Number(root.animation_offset)||0)+(Number(layerFor(root,String(clip.uuid||clip.name))?.offset)||0);
                    const animator=new LinkedSourceAnimator(guid(),{...clip,time:0,animators:{}});animator._lightflowReadOnly=true;animator.group=node;
                    Object.defineProperty(animator,'name',{get:()=>node.name+' · '+clip.name.split('.').at(-1),configurable:true});
                    for(const data of track.keyframes){const key=animator.addKeyframe({...data,time:Number(data.time)-offset});if(!key)continue;key._lightflowReadOnly=true;
                        const fixedTime=key.time;Object.defineProperty(key,'time',{get:()=>fixedTime,set(){},configurable:true});
                        for(const method of ['set','offset','flip','remove','extend'])key[method]=()=>key;
                        key.select=()=>key;key.clickSelect=()=>{Timeline.setTime(Math.max(0,key.time));Animator.preview();};
                    }
                    animator.expanded=true;animator.addToTimeline();
                }
                Vue.nextTick(()=>{if(disposed)return;for(const animator of Timeline.animators)if(animator._lightflowReadOnly){const row=document.querySelector('.animator[uuid="'+animator.uuid+'"]');row?.classList.add('lf-links-readonly-track');if(row)row.title=t("source_animation_read_only");}});
            };
            owned.push({delete(){for(const animator of [...Timeline.animators])if(animator._lightflowReadOnly)Timeline.animators.remove(animator);}});
            const guardSourceKeyframe=event=>{
                const element=event.target.closest?.('.keyframe[id]');if(!element)return;
                const track=Timeline.animators.find(animator=>animator._lightflowReadOnly&&animator.keyframes.some(key=>key.uuid===element.id.replace(/^_/,'')));if(!track)return;
                event.preventDefault();event.stopImmediatePropagation();
                if(event.type==='contextmenu')new Menu([{name:t("open_source_project"),icon:'open_in_new',click:()=>openSource(track.group)}]).open(event);
                else if(event.type==='mousedown')Blockbench.showQuickMessage(t("source_keyframes_are_read_only"));
            };
            for(const type of ['pointerdown','mousedown','touchstart','contextmenu'])document.addEventListener(type,guardSourceKeyframe,true);
            owned.push({delete(){for(const type of ['pointerdown','mousedown','touchstart','contextmenu'])document.removeEventListener(type,guardSourceKeyframe,true);}});
            const clipTime=(root,animation)=>{const layer=layerFor(root,String(animation.uuid||animation.name));const state={...root,animation_offset:(Number(root.animation_offset)||0)+(Number(layer?.offset)||0),animation_loop:typeof layer?.loop==='boolean'?layer.loop:root.animation_loop_override?root.animation_loop:animation.loop==='loop'};return core.linkedAnimationTime(layer?.locked?{...state,animation_locked:true,animation_time:layer.time}:state,animation,timelineClock(root));};
            const timelineClock=root=>Modes.animate?Number(Timeline.time)||0:Number(root?._lightflowTime??root?.animation_time)||0;
            const animationTime=root=>animationFor(root)?clipTime(root,animationFor(root)):0;
            const sampleNativePoseKeyframes=(animator,root)=>{
                const keys=[];
                for(const key of animator[poseChannel]||[]){try{keys.push({key,snapshot:core.normalizePoseSnapshot(key.lightflow_pose_snapshot)});}catch{/* Ignore malformed or future snapshots. */}}
                if(!keys.length)return null;
                const groups={},order=root._lightflowEulerOrder||'ZYX';
                const neutralMesh={fix_rotation:new THREE.Euler(0,0,0,order),rotation:new THREE.Euler(0,0,0,order)};
                const lastValues=Animator._last_values;
                Animator._last_values=Object.fromEntries(Object.entries(lastValues||{}).map(([channel,values])=>[channel,Array.isArray(values)?values.slice():values]));
                try{
                    for(const id of new Set(keys.flatMap(({snapshot})=>Object.keys(snapshot.groups)))){
                        const sampler=Object.create(BoneAnimator.prototype);
                        sampler.animation=animator.animation;sampler.uuid=animator.uuid;
                        sampler.quaternion_interpolation=animator.quaternion_interpolation;
                        sampler.group={mesh:neutralMesh,scene_object:neutralMesh};
                        const values={};
                        for(const channel of ['position','rotation','scale']){
                            sampler[channel]=keys.filter(({snapshot})=>snapshot.groups[id]).map(({key,snapshot})=>{
                                // Read-only native Keyframe views: interpolation, handles and times stay owned by the real key.
                                const view=Object.create(key),xyz=snapshot.groups[id][channel];
                                Object.defineProperties(view,{channel:{value:channel},animator:{value:sampler},transform:{value:true},uniform:{value:false},data_points:{value:[{x:xyz[0],y:xyz[1],z:xyz[2]}]}});return view;
                            });
                            values[channel]=BoneAnimator.prototype.interpolate.call(sampler,channel);
                        }
                        if(values.position&&values.rotation&&values.scale)groups[id]={position:values.position,scale:values.scale,quaternion:core.quaternionFromDegrees(values.rotation,order)};
                    }
                }finally{Animator._last_values=lastValues;}
                return groups;
            };
            const updateLinkedGizmo=()=>{
                const transformer=window.Transformer;
                if(transformer&&!transformer.dragging&&rootOf(Group.first_selected||Outliner.selected[0]))transformer.updateSelection();
            };
            const updateAnimatedTree=(element,updateGizmo=true)=>{
                if(designs.has(element))refreshDesign(element);
                updatingAnimatedTree=true;
                try{
                    const frames=[];
                    if(Modes.animate&&hasPoseRig(element))for(const animation of Animator.animations){
                        const animator=animation.animators?.[element.uuid];
                        if(!animation.playing||!animator||animator.muted?.[poseChannel]||!animator[poseChannel]?.length)continue;
                        const groups=sampleNativePoseKeyframes(animator,element);
                        if(groups)frames.push({groups,weight:Math.max(0,Math.min(1,Number(animator._lightflowPoseWeight??1)||0)),override:!!animation.override});
                    }
                    poseTrackFrames.set(element,frames);
                    element?.preview_controller?.updateTransform?.(element);
                    element?.forEachChild?.(pose=>{if(pose.type==='lightflow_pose_group'&&rootOf(pose)===element)pose.preview_controller?.updateTransform?.(pose);});
                    if(Modes.animate)for(const animation of Animator.animations){
                        if(!animation.playing)continue;
                        for(const animator of Object.values(animation.animators)){
                            const node=OutlinerNode.uuids[animator.uuid];
                            // Only replay tracks for the transforms reset above.
                            // Native attachments already received their own keys from Blockbench.
                            if(node===element||node?.type==='lightflow_pose_group'&&rootOf(node)===element)animator.displayFrame();
                        }
                    }
                }finally{updatingAnimatedTree=false;}
                element?.mesh?.updateMatrixWorld(true);
                window.ShaderEngine?.refreshExternalMeshTransforms?.(element?.mesh);
                updateOutline();
                if(updateGizmo)updateLinkedGizmo();
                window.ShaderEngine?.requestPreviewRender?.({cause:'scene_link_animation'});
            };
            const expressionSamplers=new WeakMap(),instanceVariables=new WeakMap();
            const sampleLinkedChannel=(pose,animation,channel,time)=>{
                const track=animation.animators?.[pose.source_group_id];
                if(!track?.keyframes?.length)return null;
                if(!animation.blend_weight&&!track?.keyframes?.some(key=>key.interpolation==='bezier'||key.data_points?.some(point=>['x','y','z'].some(axis=>typeof point[axis]==='string'&&!Number.isFinite(Number(point[axis]))))))return core.sampleAnimationChannel(animation,pose.source_group_id,channel,time);
                if(!track.keyframes.some(key=>key.channel===channel))return null;
                let clips=expressionSamplers.get(pose);if(!clips){clips=new WeakMap();expressionSamplers.set(pose,clips);}
                let sampler=clips.get(animation);
                if(!sampler){const context={...animation,time,animators:{}};sampler=new BoneAnimator(pose.uuid,context);track.keyframes.forEach(key=>sampler.addKeyframe(key));clips.set(animation,sampler);}
                sampler.animation.time=time;
                const root=rootOf(pose),parser=Animator.MolangParser,previousAnimation=parser.context.animation,previousVariables=parser.global_variables,previousValues=Animator._last_values,previousLines=Animator.global_variable_lines;
                let variables=instanceVariables.get(root);if(!variables){variables={...previousVariables};instanceVariables.set(root,variables);}
                try{parser.context.animation=sampler.animation;parser.global_variables=variables;Animator.global_variable_lines=root._lightflowVariableLines||{};Animator._last_values={};const value=sampler.interpolate(channel),weight=animation.blend_weight?Math.max(0,Number(parser.parse(animation.blend_weight,{'query.anim_time':time}))||0):1;return Array.isArray(value)?value.map(v=>channel==='scale'?1+(v-1)*weight:v*weight):value;}
                finally{parser.context.animation=previousAnimation;parser.global_variables=previousVariables;Animator.global_variable_lines=previousLines;Animator._last_values=previousValues;}
            };
            applyPoseAnimation=pose=>{
                const root=rootOf(pose),mesh=pose.mesh;
                if(!root)return;
                const basePosition=mesh.position.clone(),baseRotation=mesh.rotation.clone(),baseScale=mesh.scale.clone();
                const entries=window.LightflowCinematic?.getLinkedAnimationFrame?.(root.uuid)
                    ?? animationsFor(root).map(animation=>({animation,time:clipTime(root,animation),weight:1}));
                for(const {animation,time,weight} of entries){
                    if(weight<=0)continue;
                    const position=sampleLinkedChannel(pose,animation,'position',time);
                    const rotation=sampleLinkedChannel(pose,animation,'rotation',time);
                    const scale=sampleLinkedChannel(pose,animation,'scale',time);
                    const override=animation.override&&weight>=1;
                    if(position){if(override)mesh.position.copy(basePosition);mesh.position.addScaledVector(new THREE.Vector3().fromArray(position),weight);}
                    if(rotation){if(override)mesh.rotation.copy(baseRotation);mesh.rotation.x+=Math.degToRad(rotation[0])*weight;mesh.rotation.y+=Math.degToRad(rotation[1])*weight;mesh.rotation.z+=Math.degToRad(rotation[2])*weight;}
                    if(scale){if(override)mesh.scale.copy(baseScale);mesh.scale.multiply(new THREE.Vector3().fromArray(scale.map(value=>(1+(value-1)*weight)||.00001)));}
                }
            };
            // A native, unsaved clock enables Timeline playback when the scene has
            // no local animation. It is never inserted into Animation.all.
            const timelineCarriers=new Map();
            const ensureTimeline=()=>{
                if(!Modes.animate||!Project)return;
                const current=Animation.selected;
                if(current&&!current._lightflowSceneLinkClock)return;
                const roots=(Project.elements||[]).filter(e=>e.type==='lightflow_scene_instance');
                const propertyLength=roots.reduce((end,root)=>{
                    if(!root.scene_parameters)return end;
                    for(const keys of Object.values(instanceData(root).tracks||{}))if(Array.isArray(keys))for(const k of keys)if(Number.isFinite(k?.time))end=Math.max(end,k.time);
                    return end;
                },0);
                const length=Math.max(.001,propertyLength,...roots.flatMap(root=>animationsFor(root).map(a=>(Number(a.length)||0)+Math.max(0,-((Number(root.animation_offset)||0)+(Number(layerFor(root,String(a.uuid||a.name))?.offset)||0))))));
                let carrier=timelineCarriers.get(Project);
                if(!carrier){carrier=new Animation({name:t("linked_scene_timeline"),length,loop:'hold'});carrier._lightflowSceneLinkClock=true;timelineCarriers.set(Project,carrier);}
                carrier.length=length;
                if(current!==carrier){if(current)current.selected=false;Animation.selected=carrier;carrier.selected=true;}
                Timeline.vue.animation_length=length;Timeline.updateSize();
            };
            const syncTimeline=()=>{
                if(disposed||!Project)return;
                for(const root of Project.elements||[])if(root.type==='lightflow_scene_instance'){
                    if(Modes.animate)root._lightflowTime=Number(Timeline.time)||0;
                    updateAnimatedTree(root,false);
                }
                // Blockbench centers the gizmo before dispatching display_animation_frame.
                updateLinkedGizmo();
                motionPanel?.inside_vue?.syncPlayback?.();
            };
            const nativeSetTime=Timeline.setTime;
            const linkedSetTime=function(...args){const result=nativeSetTime.apply(this,args);if(Modes.animate)syncTimeline();return result;};
            Timeline.setTime=linkedSetTime;
            owned.push(Blockbench.on('display_animation_frame',syncTimeline));
            owned.push({delete(){
                if(Timeline.setTime===linkedSetTime)Timeline.setTime=nativeSetTime;
                if(Animation.selected?._lightflowSceneLinkClock){Animation.selected=null;Timeline.clear();}
                for(const [project,carrier] of timelineCarriers)if(project.selected_animation===carrier)project.selected_animation=null;
                timelineCarriers.clear();
            }});
            scheduleAnimation=()=>{};
            const setAnimations=(element,ids)=>{
                const root=rootOf(element);if(!root)return;
                const available=new Set((root._lightflowAnimations||[]).filter(core.animationSupported).map(a=>String(a.uuid||a.name)));
                const next=[...new Set(ids)].filter(id=>available.has(id));
                delete root._lightflowTime;root._lightflowPlaying=false;
                const layers=(root.animation_layers||[]).map(layer=>({...layer}));
                next.forEach(id=>{if(!layers.some(layer=>layer.id===id))layers.push({id,locked:false,time:0});});
                edit(root,{animation_ids:next,animation_id:next.includes(root.animation_id)?root.animation_id:next[0]||'',animation_layers:layers},t("choose_linked_animations"));
                ensureTimeline();updateAnimatedTree(root);
            };
            const setAnimation=(element,id)=>setAnimations(element,id?[id]:[]);
            const selectClip=(element,id)=>{
                const root=rootOf(element);if(!root)return;
                const locked=(root.animation_layers||[]).filter(layer=>layer.locked&&animationIds(root).includes(layer.id)&&layer.id!==id);
                const inactive=(root.animation_layers||[]).filter(layer=>!animationIds(root).includes(layer.id)&&layer.id!==id);
                const existing=layerFor(root,id);
                edit(root,{animation_id:id,animation_ids:[...locked.map(layer=>layer.id),id],animation_layers:[...inactive,...locked,existing||{id,locked:false,time:0}]},t("select_linked_clip"));
                ensureTimeline();updateAnimatedTree(root);
            };
            const toggleAnimation=(element,id)=>{
                const root=rootOf(element);if(!root)return;
                const ids=animationIds(root),existing=layerFor(root,id),active=ids.includes(id);
                let layers=(root.animation_layers||[]).filter(layer=>layer.id!==id);
                const next=ids.filter(value=>value!==id);
                if(!active||existing?.locked&&root.animation_id===id){next.push(id);layers.push({...existing,id,locked:false,time:0});}
                else if(!existing?.locked){next.push(id);layers.push({...existing,id,locked:true,time:timelineClock(root)});}
                if(active&&existing?.locked&&root.animation_id!==id)layers.push({...existing,locked:false});
                edit(root,{animation_ids:next,animation_layers:layers,...(!next.includes(root.animation_id)?{animation_id:next[0]||''}:{})},t("change_linked_playback_state"));
                ensureTimeline();updateAnimatedTree(root);
            };
            const setAnimationTime=(element,time)=>{
                const root=rootOf(element);if(!root)return;
                edit(root,{animation_locked:true,animation_time:Math.max(0,Number(time)||0)},t("lock_linked_animation_pose"));updateAnimatedTree(root);
            };
            const setClipPlayback=(root,id,locked)=>{
                const ids=animationIds(root),layers=(root.animation_layers||[]).filter(layer=>layer.id!==id);
                layers.push({...layerFor(root,id),id,locked,time:locked?timelineClock(root):0});
                edit(root,{animation_ids:ids.includes(id)?ids:[...ids,id],animation_layers:layers,animation_id:root.animation_id||id},t("change_linked_playback_state"));
                ensureTimeline();updateAnimatedTree(root);
            };
            const togglePlayback=()=>{ensureTimeline();if(Timeline.playing)Timeline.pause();else Timeline.start();};
            const showAnimationMenu=(root,anchor)=>{
                if(!root)return;
                const menu=new Menu(()=>[
                    {name:t("original_pose"),icon:animationIds(root).length?'radio_button_unchecked':'check_box',click:()=>setAnimations(root,[])},
                    '_',...(root._lightflowManifest?.animations||[]).map(a=>({
                        name:a.name+(a.supported?'':' · '+t("unsupported")),
                        icon:animationIds(root).includes(a.id)?'check_box':'check_box_outline_blank',
                        condition:a.supported,click:()=>{const ids=animationIds(root);setAnimations(root,ids.includes(a.id)?ids.filter(id=>id!==a.id):[...ids,a.id]);}
                    }))
                ],{keep_open:true});
                activeAnimationMenu?.hide();activeAnimationMenu=menu;menu.open(anchor);
            };
            const setClipOffset=(root,id,total)=>{
                const value=Number(total);if(!root||!Number.isFinite(value))return;
                const layers=(root.animation_layers||[]).map(layer=>({...layer}));
                let layer=layers.find(item=>item.id===id);if(!layer){layer={id,locked:false,time:0};layers.push(layer);}
                layer.offset=value-(Number(root.animation_offset)||0);
                edit(root,{animation_layers:layers},t("offset_linked_clip"));ensureTimeline();updateAnimatedTree(root);
            };
            const showClipMenu=(root,id,anchor)=>{
                const clip=root?._lightflowManifest?.animations?.find(a=>a.id===id);if(!clip)return;
                const totalOffset=()=>(Number(root.animation_offset)||0)+(Number(layerFor(root,id)?.offset)||0);
                const menu=new Menu([
                    {name:t("start_at_timeline_cursor")+' · '+Timeline.time.toFixed(2)+' s',icon:'vertical_align_center',click:()=>setClipOffset(root,id,-Timeline.time)},
                    {name:t("edit_time_offset"),icon:'schedule',click:()=>{
                        const dialog=new Dialog('lightflow_linked_clip_offset',{title:clip.name,width:440,form:(window.LightManagerUI?.prepareForm || (form => form))({
                            offset:{label:t("time_offset_seconds"),type:'number',value:totalOffset(),step:.05},
                            help:{type:'info',text:t("clip_time_timeline_offset_a_negative_offset_delays_its_start")}
                        }),onConfirm(values){if(root._lightflowProject===Project)setClipOffset(root,id,values.offset);dialog.delete();}});
                        offsetDialog?.delete();offsetDialog=dialog;dialog.show();
                    }},
                    {name:t("reset_offset"),icon:'restart_alt',click:()=>setClipOffset(root,id,0)},
                    {name:t("loop_animation"),icon:(typeof layerFor(root,id)?.loop==='boolean'?layerFor(root,id).loop:root.animation_loop_override?root.animation_loop:root._lightflowAnimations?.find(a=>String(a.uuid||a.name)===id)?.loop==='loop')?'check_box':'check_box_outline_blank',click:()=>{
                        const source=root._lightflowAnimations?.find(a=>String(a.uuid||a.name)===id),existing=layerFor(root,id);
                        const looping=typeof existing?.loop==='boolean'?existing.loop:root.animation_loop_override?root.animation_loop:source?.loop==='loop';
                        const layers=(root.animation_layers||[]).filter(layer=>layer.id!==id).map(layer=>({...layer}));layers.push({...existing,id,loop:!looping});
                        edit(root,{animation_layers:layers},t("change_clip_loop"));updateAnimatedTree(root);
                    }},
                    '_',{name:t("playback_state"),icon:'play_circle',children:[
                        {name:t("play"),icon:'far.fa-play-circle',click:()=>setClipPlayback(root,id,false)},
                        {name:t("lock_current_pose"),icon:'fas.fa-lock',click:()=>setClipPlayback(root,id,true)}
                    ]}
                ]);
                activeAnimationMenu?.hide();activeAnimationMenu=menu;menu.open(anchor);
            };
            let offsetDialog=null;
            owned.push({delete(){offsetDialog?.delete();}});
            let activeAnimationMenu=null;
            owned.push({delete(){activeAnimationMenu?.hide();}});

            const openSource=async element=>{
                const root=rootOf(element),project=window.Project,reference=root?.source_link;
                if(!reference)return;
                try{
                    const file=await core.readLinkedFile(JSON.parse(reference),receiverBase(root._lightflowProject||project),paths,async path=>{
                        const key=core.canonicalPathKey(path,paths);
                        const existing=window.ModelProject?.all?.find(tab=>core.canonicalPathKey(tab.save_path,paths)===key||
                            (/\.json$/i.test(path)&&tab.export_codec==='java_block'&&core.canonicalPathKey(tab.export_path,paths)===key));
                        return existing?{existing}:{text:await readFile(path)};
                    });
                    if(disposed||window.Project!==project||root.source_link!==reference||!root.mesh?.parent)return;
                    if(file.status!=='ready')throw new Error(file.message||file.status);
                    if(file.bytes.existing)file.bytes.existing.select();
                    else if(/\.json$/i.test(file.path))Codecs.java_block.load(JSON.parse(file.bytes.text),{path:file.path});
                    else Codecs.project.load(core.parseBBModel(file.bytes.text),{path:file.path});
                }catch(error){
                    if(!disposed&&window.Project===project&&root.source_link===reference)Blockbench.showQuickMessage(t("could_not_open_source_project"));
                }
            };
            const importPath=async(path,automatic=false)=>{
                const targetProject=Project;
                const receiver=targetProject?.save_path||'';
                if(!targetProject)return;
                let source;
                try{source=core.makeLinkReference(path,receiver,paths).absoluteFallback;}
                catch(error){Blockbench.showMessageBox({title:t("cannot_link_this_scene"),message:error.message});return;}
                if(receiver&&core.canonicalPathKey(receiver,paths)===core.canonicalPathKey(source,paths)){
                    Blockbench.showMessageBox({title:t("choose_another_project"),message:t("a_project_cannot_contain_a_linked_instance_of_itself")});
                    return;
                }
                const base=receiverBase(targetProject);
                const link=core.makeLinkReference(source,base,paths);
                const result=await core.readLinkedSource(link,base,paths,{readFile,readAsset:path=>readFile(path,'buffer'),prepareModel:prepareSourceModel},hash);
                if(disposed||Project!==targetProject)return;
                if(result.status!=='ready'){
                    Blockbench.showMessageBox({title:t("cannot_link_this_scene"),message:result.message||statusText({_lightflowStatus:result.status})});
                    return;
                }
                if(!result.manifest.visualCount){
                    Blockbench.showMessageBox({title:t("no_supported_geometry"),message:t("choose_a_project_with_cubes_meshes_or_billboards_effects_and_loc")});
                    return;
                }
                const geometryCount=(result.manifest.elementTypes.cube||0)+(result.manifest.elementTypes.mesh||0)+(result.manifest.elementTypes.texture_mesh||0);
                const billboardCount=result.manifest.elementTypes.billboard||0;
                const textCount=result.manifest.elementTypes[core.SCENE_TEXT_TYPE]||0;
                const name=result.manifest.name||source.split('/').pop().replace(/\.(?:bbmodel|json)$/i,'');
                const hasCustomMaterials=result.model.elements?.some(item=>item.sa_material_instance_id);
                const addInstance=form=>{
                    if(disposed||Project!==targetProject)return false;
                    const geometry=form.geometry!==false&&geometryCount>0,billboards=!!form.billboards&&billboardCount>0;
                    const sceneText=form.sceneText!==false&&textCount>0;
                    if(!geometry&&!billboards&&!sceneText)return false;
                    Undo.initEdit({outliner:true,elements:[],selection:true});
                    // Keep the default for sources that may acquire text after linking.
                    const element=new SceneInstanceElement({name:form.name||name,source_link:JSON.stringify(link),include_geometry:geometry,include_billboards:billboards,include_scene_text:!textCount||sceneText}).init();
                    element._lightflowProject=Project;element.addTo();element.select();
                    confirmedSources.set(element,{reference:element.source_link,path:result.path});
                    assetCache.set(result.cacheKey,result);mountResult(element,result);
                    Undo.finishEdit(t("add_linked_scene"),{outliner:true});return element;
                };
                if(automatic)return addInstance({name,geometry:true,billboards:true});
                importDialog?.delete?.();
                const checkboxRow=window.LightManagerUI?.formDesign?.checkboxRow || (options=>({type:'checkbox',...options}));
                importDialog=new Dialog('lightflow_scene_link_import',{title:t("link_a_scene"),width:460,form:(window.LightManagerUI?.prepareForm || (form => form))({
                    summary:{type:'info',text:t("choose_what_this_instance_includes_textures_follow_the_selected")},
                    name:{type:'text',label:t("instance_name"),value:name},
                    geometry:checkboxRow({label:t("geometry"),supporting_text:t("cubes_and_meshes_from_the_source_project"),summary:geometryCount,value:true,condition:geometryCount>0}),
                    billboards:checkboxRow({label:'Billboards',supporting_text:t("sprite_elements_from_the_source_project"),summary:billboardCount,value:true,condition:billboardCount>0}),
                    sceneText:checkboxRow({label:t("scene_text"),supporting_text:t("link_scene_text"),summary:textCount,value:true,condition:textCount>0}),
                    skipped:{type:'info',condition:Object.keys(result.manifest.ignoredTypes).length>0,text:t("excluded_from_this_version")+Object.entries(result.manifest.ignoredTypes).map(([type,count])=>`${count} ${type}`).join(', ')+'.'},
                    animations:{type:'info',condition:result.manifest.animations.length>0,text:`${result.manifest.animations.length} ${t("source_animations_available_in_the_instance_inspector_group_tran")}`},
                    material_note:{type:'info',condition:hasCustomMaterials,text:t("source_material_overrides_are_preserved_receiver_overrides_take")},
                    file:{type:'info',text:source}
                }),onConfirm(form){
                    if(disposed||Project!==targetProject)return false;
                    if(!addInstance(form)){Blockbench.showQuickMessage(t("select_link_content"));return false;}
                }});importDialog.show();
            };
            const chooseSource=(element=null)=>{
                const targetProject=window.Project,targets=Array.isArray(element)?element:element?[element]:[];
                const references=new Map(targets.map(target=>[target,target.source_link]));
                const stillCurrent=target=>!disposed&&window.Project===targetProject&&target.mesh?.parent&&target.source_link===references.get(target);
                return Blockbench.import({extensions:['bbmodel','json'],type:t("linked_model_file"),resource_id:'lightflow_scene_link'},async files=>{
                    const path=files?.[0]?.path;
                    if(!path||disposed||window.Project!==targetProject)return;
                    if(targets.length){
                        if(!targets.some(stillCurrent))return;
                        if(core.canonicalPathKey(targetProject?.save_path,paths)===core.canonicalPathKey(path,paths)){
                            Blockbench.showMessageBox({title:t("choose_another_project"),message:t("a_project_cannot_contain_a_linked_instance_of_itself")});
                            return;
                        }
                        const base=receiverBase(targetProject);
                        const link=core.makeLinkReference(path,base,paths);
                        const result=await core.readLinkedSource(link,base,paths,{readFile,readAsset:path=>readFile(path,'buffer'),prepareModel:prepareSourceModel},hash);
                        const current=targets.filter(stillCurrent);
                        if(!current.length)return;
                        if(result.status!=='ready'){
                            Blockbench.showMessageBox({title:t('cannot_link_this_scene'),message:result.message||statusText({_lightflowStatus:result.status})});
                            return;
                        }
                        const apply=()=>{
                            const valid=current.filter(stillCurrent);
                            if(!valid.length)return;
                            Undo.initEdit({elements:valid});
                            for(const target of valid)target.extend({source_link:JSON.stringify(link),
                                ...(target.source_revision_pin&&target.source_revision_pin!==result.revision?{source_revision_pin:'',source_revision_snapshot:''}:{})});
                            Undo.finishEdit(t('relink_scene'));
                            for(const target of valid)refreshInstance(target,true);
                        };
                        if(current.some(target=>target.source_revision&&target.source_revision!==result.revision)){
                            const es=String(window.Language?.code||window.settings?.language?.value||'en').startsWith('es');
                            Blockbench.showMessageBox({
                                title:es?'La revisión es distinta':'Source revision differs',
                                message:es?'El SHA-256 del archivo elegido no coincide con la revisión guardada. Puedes sustituir el origen con esta revisión.':'The selected file’s SHA-256 differs from the saved revision. You can replace the source with this revision.',
                                buttons:[es?'Sustituir origen':'Replace source',es?'Cancelar':'Cancel'],confirm:0,cancel:1
                            },index=>{if(index===0)apply();});
                        }else apply();
                    }else importPath(path);
                });
            };
            let restoreSkinDialog=null;
            owned.push({delete(){restoreSkinDialog?.();}});
            const createSkinLink=()=>{
                const receiver=Project,native=Formats.skin?.setup_dialog;
                if(!receiver||!native||receiver.locked)return;
                restoreSkinDialog?.();
                const confirm=native.onConfirm,cancel=native.onCancel;
                const restore=()=>{native.onConfirm=confirm;native.onCancel=cancel;restoreSkinDialog=null;};
                restoreSkinDialog=restore;
                native.onCancel=function(){restore();receiver.select();};
                native.onConfirm=function(form){
                    if(form.model==='flat_texture'){Blockbench.showQuickMessage(t("choose_a_3d_skin_model"));return false;}
                    if(form.texture_source==='upload_texture'&&!form.texture_file){Blockbench.showQuickMessage(t("choose_a_skin_texture"));return false;}
                    restore();confirm.call(native,form);
                    const skin=Project;
                    if(skin===receiver||skin.format?.id!=='skin')return;
                    // Keep the new native project editable if saving is cancelled.
                    Vue.nextTick(async()=>{
                        // Uploaded and downloaded images must be decoded before embedding.
                        for(let attempt=0;attempt<600&&!disposed;attempt++){
                            if(Project!==skin)return;
                            const texture=skin.textures.find(texture=>texture.img?.complete&&texture.img.naturalWidth>0);
                            if(texture&&!Dialog.open)break;
                            if(attempt===599){Blockbench.showQuickMessage(t("load_a_skin_texture_before_saving_this_project"));return;}
                            await new Promise(resolve=>setTimeout(resolve,100));
                        }
                        if(disposed||Project!==skin)return;
                        Blockbench.export({resource_id:'model',type:Codecs.project.name,extensions:['bbmodel'],name:skin.name||'Skin',content:null,
                            custom_writer(_content,path){
                                if(disposed||Project!==skin)return;
                                if(receiver.save_path&&paths.normalize(path).toLowerCase()===paths.normalize(receiver.save_path).toLowerCase()){Blockbench.showQuickMessage(t("save_the_skin_separately_from_the_current_scene"));return;}
                                skin.save_path=path;skin.name=paths.normalize(path).split('/').pop().replace(/\.bbmodel$/i,'');
                                const content=Codecs.project.compile();
                                Blockbench.writeFile(path,{content},()=>{
                                    if(disposed)return;
                                    Codecs.project.afterSave(path);
                                    if(ModelProject.all.includes(receiver)){receiver.select();importPath(path,true);}
                                });
                            }
                        });
                    });
                };
                native.show();
            };
            const showSourcePicker=event=>{
                const receiver=Project;
                const active=document.activeElement;
                const trigger=event?.currentTarget instanceof HTMLElement && event.currentTarget.matches('button,[role="button"]')
                    ? event.currentTarget : active;
                const restoreFocus=()=>requestAnimationFrame(()=>{
                    if(!disposed && Project===receiver && !Dialog.open && trigger?.isConnected && trigger!==document.body) {
                        trigger.focus?.({preventScroll:true});
                    }
                });
                const current=Project?.save_path||'';
                // Native Recent keeps thumbnails in StartScreen's path-keyed map,
                // not on the recent-project records themselves.
                const start=window.StartScreen?.vue||document.getElementById('start_screen')?.__vue__;
                try{start?.updateThumbnails?.();}catch(_){}
                const thumbnailFor=project=>start?.thumbnails?.[project.save_path||project.path]||project.thumbnail||'';
                const candidates=new Map();
                for(const project of window.ModelProject?.all||[]){
                    const path=String(project.save_path||(project.export_codec==='java_block'?project.export_path:'')||'');
                    if(/\.(?:bbmodel|json)$/i.test(path))candidates.set(paths.normalize(path).toLowerCase(),{path,name:project.name||path.split(/[\\/]/).pop(),open:true,self:paths.normalize(path).toLowerCase()===paths.normalize(current).toLowerCase(),thumbnail:thumbnailFor(project)});
                }
                for(const recent of typeof recent_projects!=='undefined'?recent_projects:[]){
                    const path=String(recent.path||'');
                    if(/\.bbmodel$/i.test(path)&&!candidates.has(paths.normalize(path).toLowerCase()))candidates.set(paths.normalize(path).toLowerCase(),{path,name:recent.name||path.split(/[\\/]/).pop(),open:false,self:paths.normalize(path).toLowerCase()===paths.normalize(current).toLowerCase(),thumbnail:thumbnailFor(recent)});
                }
                const projects=[...candidates.values()].filter(project=>!project.self);
                pickerDialog?.delete?.();
                const picker=new Dialog('lightflow_scene_link_picker',{title:t("link_a_scene"),width:740,buttons:[],onCancel:restoreFocus,component:{
                    data(){return {query:'',projects};},
                    computed:{visible(){const q=this.query.trim().toLowerCase();return this.projects.filter(project=>!q||`${project.name} ${project.path}`.toLowerCase().includes(q));}},
                    methods:{
                        choose(project){if(project.self)return;picker.hide();importPath(project.path);},
                        browse(){picker.hide();chooseSource();},
                        skin(){picker.hide();createSkinLink();},
                        close(){picker.hide();restoreFocus();}
                    },
                    template:`<div class="lf-links-picker">
                        <header class="lf-links-picker-head"><div class="lf-links-picker-intro"><h2>${t("compose_with_a_linked_project")}</h2><p>${t("choose_a_blockbench_project_each_instance_has_its_own_position_a")}</p></div><button type="button" class="lf-links-browse" @click="browse"><i class="material-icons" aria-hidden="true">folder_open</i>${t("choose_linked_model")}</button></header>
                        <div class="lf-links-picker-tools"><label v-if="projects.length" class="lf-links-search"><i class="material-icons" aria-hidden="true">search</i><input v-model="query" type="search" :placeholder="'${t("find_a_project")}'" :aria-label="'${t("find_a_project")}'"></label><span v-if="projects.length" class="lf-links-count" aria-live="polite">{{ visible.length }} {{ visible.length === 1 ? '${t("project")}' : '${t("projects")}' }}</span><button type="button" class="lf-links-skin" @click="skin"><i class="material-icons" aria-hidden="true">person_add</i>${t("create_skin")}</button></div>
                        <main class="lf-links-picker-scroll"><div v-if="visible.length" class="lf-links-grid"><button v-for="project in visible" :key="project.path" type="button" class="lf-links-card" :disabled="project.self" :title="project.path" @click="choose(project)"><div class="lf-links-cover"><img v-if="project.thumbnail" :src="project.thumbnail" @error="project.thumbnail=''" alt=""><div v-else class="lf-links-cover-fallback"><i class="material-icons" aria-hidden="true">view_in_ar</i></div></div><div class="lf-links-card-info"><div class="lf-links-card-heading"><strong>{{ project.name }}</strong><span class="lf-links-origin">{{ project.self ? '${t("current_scene")}' : project.open ? '${t("open")}' : '${t("recent")}' }}</span></div><small>{{ project.path }}</small></div><i v-if="!project.self" class="material-icons lf-links-card-arrow" aria-hidden="true">chevron_right</i></button></div><div v-else class="lf-links-empty"><i class="material-icons" aria-hidden="true">search_off</i><p v-if="projects.length">${t("no_matching_projects_choose_a_bbmodel_file_to_continue")}</p><p v-else>${t("no_linkable_projects")}</p></div></main>
                        <footer class="lf-links-picker-foot"><span>${t("the_source_remains_editable_in_its_own_tab")}</span><button type="button" @click="close">${t("close")}</button></footer>
                    </div>`
                }});
                pickerDialog=picker;picker.show();
                requestAnimationFrame(()=>{
                    if(Dialog.open!==picker) return;
                    const initial=picker.object?.querySelector(projects.length ? '.lf-links-search input' : '.lf-links-browse');
                    initial?.focus({preventScroll:true});
                });
            };
            const addAction=new Action('lightflow_scene_link_add',{name:'lightflow_links.add',icon:'kid_star',category:'edit',condition:()=>!!Project,click:showSourcePicker});
            const skinLibraryMenus=new Set();
            let poseMenuRequest=0;
            const poseMenuPosition=event=>{
                if(Number.isFinite(event?.clientX)&&Number.isFinite(event?.clientY)&&(event.clientX||event.clientY))
                    return {clientX:event.clientX,clientY:event.clientY};
                const anchor=event?.currentTarget?.getBoundingClientRect?.();
                return anchor?.width?{clientX:anchor.left,clientY:anchor.bottom}:'mouse';
            };
            const closePoseMenus=()=>{
                poseMenuRequest++;
                for(const menu of skinLibraryMenus)if(Menu.open===menu)menu.hide();
                skinLibraryMenus.clear();
            };
            const requestPoseMenu=position=>{
                const request=++poseMenuRequest,parentMenu=Menu.open;
                return async(active,open)=>{
                    // Blockbench closes the clicked menu in a bubbling handler.
                    // Mount the next menu after that handler releases Menu.open.
                    await new Promise(resolve=>setTimeout(resolve,0));
                    if(request!==poseMenuRequest||!active()||(Menu.open&&Menu.open!==parentMenu))return;
                    const menu=open(position);
                    if(menu){skinLibraryMenus.clear();skinLibraryMenus.add(menu);}
                };
            };
            const poseTargetGuard=root=>{
                const receiver=Project,reference=root.source_link,revision=root.source_revision;
                return ()=>!disposed&&Project===receiver&&OutlinerNode.uuids[root.uuid]===root&&root.source_link===reference&&root.source_revision===revision;
            };
            const unposedGroups=async({model,manifest})=>manifest.format==='skin'
                ?core.inspectBBModel(await prepareSourceModel({...model,skin_pose:'',skin_pose_data:{}})).groups
                :manifest.groups;
            const captureLibraryPose=async root=>{
                const active=poseTargetGuard(root),result=activeMounts.get(root)?.result;
                if(!result||!hasPoseRig(root))throw Error(t('source_unavailable'));
                const order=root._lightflowEulerOrder||'ZYX',snapshot=captureLinkedPose(root);
                const groups=await unposedGroups(result);
                if(!active())return null;
                const byId=new Map(groups.map(group=>[group.id,group])),paths=core.rigPosePaths(groups),bones=[];
                for(const [id,transform] of Object.entries(snapshot.groups)){
                    const group=byId.get(id);if(!group)continue;
                    const base=core.groupLocalOrigin(group,byId);
                    bones.push({path:paths.get(id),rotation:transform.rotation,scale:transform.scale,offset:transform.position.map((value,i)=>value-base[i])});
                }
                return {schema:'lightflow_linked_pose',version:1,order,bones};
            };
            const buildSkinPoseSnapshot=async(root,preset,data)=>{
                if(!hasPoseRig(root))throw Error(t('pose_source_changed'));
                const active=poseTargetGuard(root),result=await readSource(root);
                if(!active())return null;
                if(result.status!=='ready'||result.revision!==root.source_revision)throw Error(t('pose_source_changed'));
                const {manifest,model}=result,library=window.LightflowSkinPoses;
                const isSkin=manifest.format==='skin';
                let snapshot;
                if(library?.core.isLinkedPose(data)){
                    const pose=library.core.data(data),groups=await unposedGroups(result),order=root._lightflowEulerOrder||'ZYX';
                    const rotationFor=rotation=>pose.order===order?rotation:new THREE.Euler(...rotation.map(Math.degToRad),pose.order)
                        .reorder(order).toArray().slice(0,3).map(Math.radToDeg);
                    snapshot=core.retargetRigPose(groups,pose,rotationFor);
                }else if(isSkin){
                    if(data&&Object.keys(data).length&&!Object.keys(core.retargetLegacyPose(manifest.groups,data).groups).length)throw Error(t('pose_no_matching_bones'));
                    const posed=await prepareSourceModel({...model,skin_pose:'',skin_pose_data:data},preset);
                    const groups=core.inspectBBModel(posed).groups,byId=new Map(groups.map(group=>[group.id,group]));
                    snapshot=core.normalizePoseSnapshot({version:1,groups:Object.fromEntries(groups.map(group=>[group.id,{
                        position:core.groupLocalOrigin(group,byId),rotation:group.rotation,scale:group.scale
                    }]))});
                }else{
                    if(!data||preset)throw Error(t('pose_no_matching_bones'));
                    snapshot=core.retargetLegacyPose(manifest.groups,data);
                }
                if(!active())return null;
                const mounted=treeFor(root);
                for(const id of Object.keys(snapshot.groups))if(!mounted.has(id))delete snapshot.groups[id];
                if(!Object.keys(snapshot.groups).length)throw Error(t('pose_no_matching_bones'));
                return snapshot;
            };
            const poseKeyContext=(root,keys=null)=>{
                if(disposed||!Modes.animate||!hasPoseRig(root)||!window.Format?.animation_mode)return null;
                const animation=Animation.selected;
                if(!animation||animation._lightflowSceneLinkClock){Blockbench.showQuickMessage(t('select_local_animation'));return null;}
                return {root,project:Project,animation,time:Timeline.snapTime(Timeline.time),keys};
            };
            const insertSkinPoseKeys=async(context,preset,data,name,mode='bones')=>{
                if(!context||disposed||!Modes.animate)return [];
                const {root,project,animation,time,keys}=context,snapshot=await buildSkinPoseSnapshot(root,preset,data);
                if(!snapshot||disposed||!Modes.animate||Project!==project||Animation.selected!==animation||OutlinerNode.uuids[root.uuid]!==root||!hasPoseRig(root))return [];
                if(!keys&&Math.abs(Timeline.snapTime(Timeline.time)-time)>1e-7)return [];
                if(keys&&!keys.every(key=>key.animator?.animation===animation&&key.animator[poseChannel]?.includes(key)))return [];
                const created=[];
                if(mode==='pose'){
                    const value={lightflow_pose_snapshot:snapshot,lightflow_pose_label:String(name||t('pose_channel'))};
                    const animator=animation.getBoneAnimator(root);animator.addToTimeline();
                    Undo.initEdit({keyframes:keys||created});
                    if(keys)for(const key of keys)key.extend(value);
                    else {
                        created.push(animator.createKeyframe(value,time,poseChannel,false,false));
                    }
                }else{
                    Animator.preview();
                    const requests=[];
                    for(const pose of treeFor(root).values()){
                        const target=snapshot.groups[pose.source_group_id],mesh=pose.mesh;if(!target||!mesh)continue;
                        const basePosition=mesh.fix_position||mesh.position,baseRotation=mesh.fix_rotation||mesh.rotation,baseScale=mesh.fix_scale||mesh.scale;
                        if(!animation.override&&baseScale.toArray().some((value,i)=>Math.abs(value)<1e-9&&target.scale[i]!==0))throw Error(t('pose_zero_scale'));
                        requests.push({pose,values:{position:target.position.map((value,i)=>value-basePosition.getComponent(i)),rotation:target.rotation.map((value,i)=>value-Math.radToDeg(baseRotation.toArray()[i])),scale:target.scale.map((value,i)=>animation.override?value:Math.abs(baseScale.getComponent(i))<1e-9?1:value/baseScale.getComponent(i))}});
                    }
                    if(!requests.length)return [];
                    for(const{pose}of requests)animation.getBoneAnimator(pose).addToTimeline(true);
                    Undo.initEdit({keyframes:created});
                    for(const{pose,values}of requests){const animator=animation.getBoneAnimator(pose);
                        for(const channel of ['position','rotation','scale']){const value=values[channel];created.push(animator.createKeyframe({x:value[0],y:value[1],z:value[2]},time,channel,false,false));}}
                }
                Undo.finishEdit(mode==='pose'?t('pose_keyframe'):t('pose_keyframes'));
                (keys?.[0]||created[0])?.select();TickUpdates.keyframe_selection=true;Animator.preview();
                return keys||created;
            };
            const chooseLinkedPose=async(root,choose,event)=>{
                const open=requestPoseMenu(poseMenuPosition(event));
                const receiver=Project,active=poseTargetGuard(root),library=window.LightflowSkinPoses,result=await readSource(root);
                if(!active()||!Modes.animate||!hasPoseRig(root)||window.LightflowSkinPoses!==library)return;
                const pick=(...args)=>{if(active()&&Modes.animate)choose(...args);};
                const items=[];
                if(isSkinRoot(root))items.push(new MenuSeparator('lightflow_pose_presets',t('skin_pose')),
                    ...skinPresets.map(id=>({id:'preset_'+id,name:tl('panel.skin_pose.'+id),icon:'accessibility_new',click:()=>pick(id,undefined,tl('panel.skin_pose.'+id))})));
                const saved=StateMemory.get('skin_poses')||[];
                if(saved.length)items.push(new MenuSeparator('lightflow_pose_global',t('saved_poses')),...saved.map((pose,index)=>({id:'global_'+index,name:pose.name,icon:'accessibility',click:()=>pick(undefined,JSON.parse(JSON.stringify(pose.data)),pose.name)})));
                if(library){
                    const append=(model,prefix)=>{const entries=library.menuItems(model,(data,pose)=>pick(undefined,data,pose?.name||t('pose_channel')));
                        items.push(...entries.map(item=>item instanceof MenuSeparator?new MenuSeparator(prefix+'_'+item.id,prefix+' · '+item.label):{...item,id:prefix+'_'+item.id}));};
                    append(receiver,t('project_skin_poses'));if(result.status==='ready')append(result.model,t('source_skin_poses').replace(/…$/,''));
                }
                if(!items.length){Blockbench.showQuickMessage(t('no_saved_poses'));return;}
                await open(()=>active()&&Modes.animate&&window.LightflowSkinPoses===library,
                    anchor=>library?.openMenu?library.openMenu(items,anchor):new Menu(items,{searchable:true}).open(anchor));
            };
            const runPosePicker=(context,mode,event)=>{
                if(!context)return;
                const report=error=>{if(!disposed&&Project===context.project)Blockbench.showMessageBox({title:t('cannot_apply_pose'),message:String(error.message||error)});};
                chooseLinkedPose(context.root,(preset,data,name)=>insertSkinPoseKeys(context,preset,data,name,mode).catch(report),event).catch(report);
            };
            const poseKeysAction=new Action('lightflow_scene_link_pose_keys',{name:t('pose_keyframes'),icon:'key',condition:()=>!!Modes.animate&&!!window.Format?.animation_mode&&hasPoseRig(rootOf(selected())),click:event=>runPosePicker(poseKeyContext(rootOf(selected())),'bones',event)});
            const poseTrackAction=new Action('lightflow_scene_link_pose_track',{name:t('pose_keyframe'),icon:'add',condition:()=>!!Modes.animate&&!!window.Format?.animation_mode&&hasPoseRig(rootOf(selected())),click:event=>runPosePicker(poseKeyContext(rootOf(selected())),'pose',event)});
            const selectedPoseKeys=()=>disposed?[]:Timeline.selected.filter(key=>key.channel===poseChannel&&hasPoseRig(rootOf(key.animator?.getGroup?.())));
            const keyPoseAction=new Action('lightflow_scene_link_key_pose',{name:t('choose_key_pose'),icon:'accessibility',condition:()=>!!Modes.animate&&selectedPoseKeys().length>0,click:event=>{
                const keys=selectedPoseKeys(),root=keys[0]?.animator?.getGroup();if(!root||!keys.every(key=>key.animator.getGroup()===root))return;
                runPosePicker(poseKeyContext(root,keys),'pose',event);
            }});
            owned.push(poseKeysAction,poseTrackAction,keyPoseAction);
            const keyMenu=Keyframe.prototype.menu;
            keyMenu.addAction(keyPoseAction);
            owned.push({delete(){keyMenu.removeAction(keyPoseAction);}});
            // Extend the existing Keyframe inspector, alongside other custom animated properties.
            const keyframeVue=window.Panels?.keyframe?.inside_vue;
            const originalKeyframeRender=keyframeVue?.$options?.render;
            const PoseKeyControl={
                name:'lightflow-pose-key-control',props:['keyframes'],
                computed:{
                    sameRoot(){return this.keyframes.every(key=>key.animator?.getGroup?.()===this.keyframes[0]?.animator?.getGroup?.());},
                    label(){const keys=this.keyframes;return keys.every(key=>key.lightflow_pose_label===keys[0]?.lightflow_pose_label)?keys[0]?.lightflow_pose_label||t('pose_channel'):t('multiple_poses');}
                },
                methods:{
                    choose(event){if(this.sameRoot)keyPoseAction.click(event);},
                    keyboard(event){if(['Enter',' '].includes(event.key)){event.preventDefault();event.stopPropagation();this.choose(event);}}
                },
                render(h){return h('div',{class:'lf-links-pose-key-properties'},[
                    h('div',{class:'lf-links-pose-key-row'},[
                        h('label',{attrs:{for:'lightflow_keyframe_pose'}},t('pose_channel')),
                        h('div',{class:'bb-select',attrs:{id:'lightflow_keyframe_pose',role:'button',tabindex:this.sameRoot?0:-1,'aria-disabled':!this.sameRoot,'aria-haspopup':'menu','aria-label':t('choose_key_pose'),title:this.label},on:{click:this.choose,keydown:this.keyboard}},[this.label])
                    ])
                ]);}
            };
            const ScenePropertyKeyControl={
                name:'lightflow-scene-property-key-control',props:['keyframes','root','property','signature'],
                mounted(){this.draw();},watch:{signature(){this.draw();}},
                methods:{draw(){
                    const {keyframes,root,property:p}=this,state=designs.get(root);
                    if(!state||!keyframes.length)return;
                    const value=discreteControlKeyValue(p,keyframes[0]);
                    drawControls(this.$el,state.result.model,{controls:[{p,show:true,enabled:true}],values:{[p.id]:value},errors:[]},(_p,next)=>{
                        if(Undo.current_save||!scenePropertyAnimation(root)||!keyframes.every(key=>key.animator.animation===Animation.selected&&key.animator[key.channel]?.includes(key)))return;
                        Undo.initEdit({keyframes});
                        for(const key of keyframes)key.extend(controlKeyData(p,next));
                        Undo.finishEdit(trD('Edit property keyframe','Editar fotograma de propiedad'));
                        Animator.preview();
                    });
                    const section=this.$el.querySelector('details'),row=section?.querySelector('.lfd-row');
                    if(row)section.replaceWith(row);
                }},
                render(h){return h('div',{class:'lfd-ui lf-links-pose-key-properties lf-scene-property-key-value'});}
            };
            if(typeof originalKeyframeRender==='function'){
                const render=function(...args){
                    const tree=originalKeyframeRender.apply(this,args);
                    if(disposed||!Modes.animate||!this.keyframes.length)return tree;
                    const id=controlId(this.channel),first=this.keyframes[0],root=first.animator?.getGroup?.();
                    const property=id&&controlDefinition(root,id);
                    const isDiscrete=property&&!controlNumeric(property)&&this.keyframes.every(key=>key.channel===first.channel&&key.animator===first.animator);
                    const isPose=this.channel===poseChannel&&this.keyframes.every(key=>key.channel===poseChannel&&hasPoseRig(key.animator?.getGroup?.()));
                    if(!isDiscrete&&!isPose)return tree;
                    const hideValues=node=>{if(node?.data?.staticClass==='keyframe_data_point')node.children=[];else node?.children?.forEach(hideValues);};hideValues(tree);
                    tree.children||=[];
                    if(isPose)tree.children.push(this.$createElement(PoseKeyControl,{key:'lightflow_pose_properties',props:{keyframes:this.keyframes}}));
                    if(isDiscrete)tree.children.push(this.$createElement(ScenePropertyKeyControl,{
                        key:'lightflow_scene_property_value',props:{keyframes:this.keyframes.slice(),root,property,
                        signature:this.keyframes.map(key=>key.uuid+':'+key.lightflow_control_value).join('|')}
                    }));
                    return tree;
                };
                keyframeVue.$options.render=render;keyframeVue.$forceUpdate();
                owned.push({delete(){if(keyframeVue.$options.render===render)keyframeVue.$options.render=originalKeyframeRender;keyframeVue.$forceUpdate();}});
            }
            function updatePoseKeyPanel(){if(!disposed)keyframeVue?.$forceUpdate();}
            owned.push(Blockbench.on('update_keyframe_selection',updatePoseKeyPanel));
            owned.push(Blockbench.addCSS('#panel_keyframe .lf-links-pose-key-properties{padding:3px 8px}#panel_keyframe .lf-links-pose-key-row{display:flex;align-items:center;gap:7px;margin:4px 0;min-width:0}#panel_keyframe .lf-links-pose-key-row>label{flex:0 0 80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--color-subtle_text)}#panel_keyframe .lf-links-pose-key-row>.bb-select{flex:1;min-width:0;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#panel_keyframe .lf-links-pose-key-row>.bb-select:focus-visible{outline:1px solid var(--color-accent)}'));
            const applySkinPose=async(root,preset,data)=>{
                if(!hasPoseRig(root))return;
                const active=poseTargetGuard(root),snapshot=await buildSkinPoseSnapshot(root,preset,data);
                if(!snapshot||!active())return;
                const poses=[...treeFor(root).values()].filter(pose=>Object.hasOwn(snapshot.groups,pose.source_group_id));
                Undo.initEdit({elements:poses});
                for(const pose of poses){
                    const target=snapshot.groups[pose.source_group_id];
                    const parent=pose.parent?.type==='lightflow_pose_group'?recordFor(pose.parent):null;
                    pose.extend({pose_mode:'absolute',position:target.position.map((value,i)=>value+(parent?.origin[i]||0)),rotation:target.rotation,scale:target.scale});
                    pose.preview_controller.updateTransform(pose);
                }
                Undo.finishEdit(t("apply_skin_pose"));
                updateOutline();syncPanel();window.updateSelection?.();
            };
            const skinPresets=['none','natural','walking','crouching','sitting','jumping','aiming'];
            const skinPoseAction=new Action('lightflow_scene_link_skin_pose',{
                name:t("linked_pose"),icon:'accessibility_new',category:'edit',
                condition:()=>hasPoseRig(rootOf(selected())),
                children(){
                    const root=rootOf(selected());if(!hasPoseRig(root))return [];
                    const receiver=Project,active=poseTargetGuard(root);
                    const report=error=>{if(active())Blockbench.showMessageBox({title:t("cannot_apply_pose"),message:String(error.message||error)});};
                    const apply=(preset,data)=>{if(active())return applySkinPose(root,preset,data).catch(report);};
                    const items=isSkinRoot(root)?skinPresets.map(id=>({name:tl('panel.skin_pose.'+id),icon:'accessibility_new',click:()=>apply(id)})):[];
                    const saved=StateMemory.get('skin_poses')||[];
                    if(saved.length)items.push('_',{name:t("saved_poses"),icon:'format_list_bulleted',children:saved.map(pose=>({name:pose.name,icon:'accessibility',click:()=>apply(undefined,JSON.parse(JSON.stringify(pose.data)))}))});
                    const library=window.LightflowSkinPoses;
                    if(library){
                        const target={name:root.name,active:()=>active()&&window.LightflowSkinPoses===library,capture:()=>captureLibraryPose(root),apply:data=>apply(undefined,data)};
                        let projectPoses=[];
                        try{projectPoses=library.menuItems(receiver,target.apply);}
                        catch(error){items.push({name:t("cannot_apply_pose"),icon:'error',click:()=>{if(!disposed)Blockbench.showMessageBox({title:t("cannot_apply_pose"),message:String(error.message||error)});}});}
                        if(projectPoses.length)items.push({name:t("project_skin_poses"),icon:'format_list_bulleted',click:(context,event)=>{
                            const open=requestPoseMenu(poseMenuPosition(event||context));
                            return open(target.active,position=>library.openMenu(projectPoses,position)).catch(report);
                        }});
                        items.push({name:t("source_skin_poses"),icon:'folder_open',click:async(context,event)=>{
                            const open=requestPoseMenu(poseMenuPosition(event||context));
                            try{
                                const result=await readSource(root);
                                if(!target.active())return;
                                if(result.status!=='ready')throw Error(result.message||t("cannot_apply_pose"));
                                const entries=library.menuItems(result.model,target.apply);
                                if(!entries.length){Blockbench.showQuickMessage(t("source_skin_poses_empty"));return;}
                                if(library.importFromModel)entries.push('_',{name:t('import_source_poses'),icon:'file_upload',click:()=>library.importFromModel(receiver,result.model,target)});
                                await open(target.active,position=>library.openMenu(entries,position));
                            }catch(error){if(target.active())report(error);}
                        }});
                        if(library.linkedActions)items.push('_',...library.linkedActions(receiver,target));
                    }
                    items.push('_',{name:t("restore_source_pose"),icon:'restart_alt',click:()=>{
                        if(!active())return;
                        const poses=[...treeFor(root).values()];Undo.initEdit({elements:poses});
                        for(const pose of poses){pose.extend({pose_mode:'additive',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]});pose.preview_controller.updateTransform(pose);}
                        Undo.finishEdit(t("restore_source_pose"));updateOutline();syncPanel();window.updateSelection?.();
                    }});return items;
                }
            });
            owned.push({delete:closePoseMenus},Blockbench.on('select_project',closePoseMenus));
            owned.push(skinPoseAction);
            const openAction=new Action('lightflow_scene_link_open',{name:'lightflow_links.open',icon:'open_in_new',category:'edit',condition:()=>!!rootOf(selected()),click:()=>openSource(selected())});
            const applySourceRevision=(node,result)=>{
                const old=activeMounts.get(node)?.result;
                const revisions=revisedMounts.get(node)||new Map();
                if(old)revisions.set(old.revision,old);
                revisions.set(result.revision,result);
                if(revisions.size>8)revisions.delete(revisions.keys().next().value);
                revisedMounts.set(node,revisions);
                node.extend({source_revision_pin:'',source_revision_snapshot:''});
                mountResult(node,result);
            };
            // This action always targets the active project, never the selection.
            let allRevisionJob=null;
            const stopAllRevisionJob=()=>{
                const job=allRevisionJob;allRevisionJob=null;
                job?.cancelReview?.();
            };
            owned.push(Blockbench.on('select_project',stopAllRevisionJob),{delete:stopAllRevisionJob});
            const reviewAllSourceUpdates=async()=>{
                const project=window.Project;
                if(disposed||allRevisionJob||!project||Undo.current_save)return;
                const job={};allRevisionJob=job;
                const current=()=>!disposed&&allRevisionJob===job&&window.Project===project;
                const es=String(window.Language?.code||'').startsWith('es'),say=(en,sp)=>es?sp:en;
                const title=tl('lightflow_links.refresh_all');
                const notice=(en,sp)=>Blockbench.showQuickMessage(say(en,sp));
                const groups=new Map(),changes=[],failures=[];
                const choices={pinned:0,locked:0,busy:0,unchanged:0,removed:0};
                const live=e=>e.node.source_link===e.reference&&!e.node.locked&&!e.node.source_revision_pin&&e.node.mesh?.parent
                    &&(e.node._lightflowRequest||0)===e.request&&e.node._lightflowStatus!=='updating'
                    &&e.node.source_revision===e.revision&&activeMounts.get(e.node)?.result===e.old;
                const clean=value=>String(value||'').replace(/[\n\r\[\]()<>*_~#|\x60]/g,' ').trim().slice(0,92);
                try{
                    for(const node of project.elements){
                        if(node.type!=='lightflow_scene_instance'||!node.source_link)continue;
                        if(node.locked){choices.locked++;continue;}if(node.source_revision_pin){choices.pinned++;continue;}
                        if(!node.mesh?.parent||node._lightflowStatus==='updating'){choices.busy++;continue;}
                        const reference=node.source_link,entry={node,reference,request:node._lightflowRequest||0,revision:node.source_revision,old:activeMounts.get(node)?.result};
                        let key;
                        try{
                            const ref=JSON.parse(reference),base=receiverBase(project),primary=core.sourceCacheKey(ref,base,paths);
                            if(!primary)throw new Error();
                            // Two stale relative references can point to different valid fallback files.
                            key=JSON.stringify([primary,ref.absoluteFallback?core.canonicalPathKey(ref.absoluteFallback,paths):primary]);
                        }catch(_){failures.push(clean(node.name)+': '+say('invalid reference','referencia inválida'));continue;}
                        if(!groups.has(key))groups.set(key,[]);groups.get(key).push(entry);
                    }
                    for(const entries of groups.values()){
                        if(!current())return;
                        const sample=entries.find(live);if(!sample){choices.busy+=entries.length;continue;}
                        let result;try{result=await readSource(sample.node,true);}catch(_){result={status:'read_error'};}
                        if(!current())return;
                        if(result?.status!=='ready'){
                            const reason=result?.status==='missing'?say('file missing','archivo ausente'):result?.status==='incompatible'?say('incompatible source','origen incompatible'):say('read failed','error de lectura');
                            failures.push(entries.map(e=>clean(e.node.name)).join(', ')+': '+reason);continue;
                        }
                        const diffs=new Map();
                        for(const e of entries){
                            if(!live(e)){choices.busy++;continue;}
                            if(e.old&&e.old.revision===result.revision){choices.unchanged++;continue;}
                            changes.push({e,result});
                            if(!e.old)continue;
                            if(!diffs.has(e.old.revision))diffs.set(e.old.revision,core.compareSourceRevisions(e.old,result));
                            const d=diffs.get(e.old.revision);
                            if(d.missingGroups.length||d.missingSlots.length||d.designer?.controls.removed.length||d.designer?.bindings.removed.length)choices.removed++;
                        }
                    }
                    if(!current())return;
                    const report=[
                        changes.length?say('Links to update: ','Enlaces por actualizar: ')+changes.length:say('No links need updating.','No hay enlaces por actualizar.'),
                        choices.unchanged?say('Already current: ','Ya actualizados: ')+choices.unchanged:'',
                        choices.pinned?say('Kept pinned: ','Se mantienen fijados: ')+choices.pinned:'',
                        choices.locked?say('Kept locked: ','Se mantienen bloqueados: ')+choices.locked:'',
                        choices.busy?say('Busy or unavailable: ','Ocupados o no disponibles: ')+choices.busy:'',
                        choices.removed?say('Source revisions remove bones, slots, controls or bindings on ','Las revisiones eliminan huesos, ranuras, controles o vínculos en ')+choices.removed+say(' link(s).',' enlace(s).'):'',
                        failures.length?say('Not updated: ','Sin actualizar: ')+failures.join('; '):''
                    ].filter(Boolean).join('\n\n');
                    if(!changes.length){
                        if(failures.length||choices.pinned||choices.locked||choices.busy)Blockbench.showMessageBox({title,message:report});
                        else Blockbench.showQuickMessage(report);
                        return;
                    }
                    const accepted=await new Promise(resolve=>{
                        job.cancelReview=()=>resolve(false);
                        Blockbench.showMessageBox({title,icon:'sync',message:report,buttons:[title,'dialog.cancel'],confirm:0,cancel:1},choice=>resolve(choice===0||choice===title));
                    });
                    if(!accepted||!current())return;
                    const members=new Set(project.elements);
                    if(Undo.current_save||changes.some(({e})=>!members.has(e.node)||!live(e))){
                        notice('The scene changed during review. Run Update All again.','La escena cambió durante la revisión. Vuelve a actualizar.');return;
                    }
                    Undo.initEdit({elements:changes.map(({e})=>e.node),outliner:true});
                    try{
                        for(const {e,result} of changes){
                            applySourceRevision(e.node,result);
                            confirmedSources.set(e.node,{reference:e.reference,path:result.path});
                            sourceRecoverySeen.delete(e.node);
                        }
                        Undo.finishEdit(title);
                    }catch(error){if(Undo.current_save)Undo.cancelEdit();throw error;}
                    notice('Updated '+changes.length+' Scene Links.','Se actualizaron '+changes.length+' Scene Links.');
                }finally{if(allRevisionJob===job)allRevisionJob=null;}
            };
            const reviewSourceUpdate=async()=>{
                const root=rootOf(selected()),project=window.Project,reference=root?.source_link;
                if(!reference||root.locked)return;
                // Capture selection before reading the file. Never combine an old
                // click with the next selection if IO finishes out of order.
                const selectedOnly=new Set(Outliner.selected.map(rootOf).filter(Boolean));
                selectedOnly.add(root);
                const result=await readSource(root,true);
                const valid=()=>!disposed&&window.Project===project&&root.source_link===reference&&root.mesh?.parent;
                if(!valid())return;
                if(result.status!=='ready'){refreshInstance(root,true);return;}
                const current=activeMounts.get(root)?.result;
                const diff=core.compareSourceRevisions(current,result);
                const es=String(window.Language?.code||'').startsWith('es');
                const label=(en,spanish)=>es?spanish:en;
                const sourceKey=core.sourceCacheKey(JSON.parse(reference),receiverBase(project),paths);
                const related=project.elements.filter(node=>{
                    if(node.type!=='lightflow_scene_instance'||!node.source_link)return false;
                    try{return core.sourceCacheKey(JSON.parse(node.source_link),receiverBase(project),paths)===sourceKey;}catch(_){return false;}
                });
                const targets=related.filter(node=>!node.locked&&selectedOnly.has(node));
                const counts=new Map(),indices=new Map(),displayNames=new Map();
                for(const node of related)counts.set(node.name,(counts.get(node.name)||0)+1);
                for(const node of related){
                    const i=(indices.get(node.name)||0)+1;indices.set(node.name,i);
                    displayNames.set(node,counts.get(node.name)>1?node.name+' #'+i:node.name);
                }
                const names=nodes=>nodes.slice(0,4).map(node=>displayNames.get(node)).join(', ')+(nodes.length>4?' (+'+(nodes.length-4)+')':'');
                const designNames=new Map([...(current?.manifest.groups||[]),...result.manifest.groups,
                    ...(current?.model.elements||[]),...(result.model.elements||[])].map(node=>[node.id||node.uuid,node.name]));
                const bindingName=b=>(designNames.get(b.target)||label('Unknown object','Objeto desconocido'))+' / '+(channelsD[b.channel]||b.channel);
                const summarize=(title,items,display=item=>item)=>items?.length
                    ?title+': '+items.slice(0,4).map(display).join(', ')+(items.length>4?' (+'+(items.length-4)+')':''):'';
                const report=[
                    label('Instances using this source','Instancias que usan este origen')+` (${related.length}) · ${names(related)}`,
                    label('Apply to selected','Aplicar a las seleccionadas')+` (${targets.length}) · ${names(targets)}`,
                    root.source_revision&&current&&label(
                        'Pin keeps a copy of the current revision in this project for '+displayNames.get(root)+' only.',
                        'Fijar guarda la revisión actual en este proyecto solo para '+displayNames.get(root)+'.'),
                    diff.missingGroups.length&&label('Lost bones','Huesos ausentes')+` · ${diff.missingGroups.join(', ')}`,
                    diff.renamedGroups.length&&diff.renamedGroups.join(', '),
                    diff.missingSlots.length&&label('Lost slots','Slots ausentes')+` · ${diff.missingSlots.join(', ')}`,
                    summarize(label('New controls','Controles nuevos'),diff.designer?.controls.added),
                    summarize(label('Removed controls','Controles eliminados'),diff.designer?.controls.removed),
                    summarize(label('Updated controls','Controles modificados'),diff.designer?.controls.changed),
                    summarize(label('New bindings','Vínculos nuevos'),diff.designer?.bindings.added,bindingName),
                    summarize(label('Removed bindings','Vínculos eliminados'),diff.designer?.bindings.removed,bindingName),
                    summarize(label('Updated bindings','Vínculos modificados'),diff.designer?.bindings.changed,bindingName),
                    diff.materialsChanged&&label('Material assignments changed','Cambió la asignación de materiales'),
                    diff.texturesChanged&&label('Textures or flipbooks changed','Cambiaron texturas o flipbooks'),
                    !current&&label('The previous revision is not mounted.','La revisión anterior no está montada.')
                ].filter(Boolean).join('\n\n').replace(/[`<>]/g,'');
                const applyLabel=label('Apply revision','Aplicar revisión'),pinLabel=label('Pin current revision','Fijar revisión actual');
                const buttons=[applyLabel,...(root.source_revision?[pinLabel]:[]),'dialog.cancel'];
                const expected=new Map(targets.map(node=>[node,node.source_link]));
                Blockbench.showMessageBox({title:tl('lightflow_links.refresh'),message:report,buttons,confirm:0,cancel:buttons.length-1},choice=>{
                    if(!valid()||Undo.current_save)return;
                    if(choice===0||choice===applyLabel){
                        const live=targets.filter(node=>!node.locked&&node.mesh?.parent&&node.source_link===expected.get(node));
                        if(!live.length)return;
                        Undo.initEdit({elements:live,outliner:true});
                        for(const node of live)applySourceRevision(node,result);
                        Undo.finishEdit(applyLabel);
                    }else if(root.source_revision&&(choice===1||choice===pinLabel)){
                        if(!current){edit(root,{source_revision_pin:root.source_revision},pinLabel);return;}
                        core.snapshotPinnedScene(current,paths,path=>readFile(path,'buffer'),(data,file)=>new Promise((resolve,reject)=>{
                            const reader=new FileReader();
                            const ext=file.split('.').at(-1).toLowerCase();
                            reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);
                            reader.readAsDataURL(new Blob([data],{type:'image/'+(ext==='jpg'?'jpeg':ext)}));
                        })).then(snapshot=>{
                            if(valid()&&!Undo.current_save&&root.source_revision===current.revision){
                                edit(root,{source_revision_pin:current.revision,source_revision_snapshot:snapshot},pinLabel);
                            }
                        }).catch(error=>{if(valid())Blockbench.showQuickMessage(error.message);});
                    }
                });
            };
            const refreshAction=new Action('lightflow_scene_link_refresh',{name:'lightflow_links.refresh',icon:'sync',category:'edit',condition:()=>!!rootOf(selected()),
                click:()=>reviewSourceUpdate().catch(error=>{if(!disposed)Blockbench.showQuickMessage(error.message);})});
            const refreshAllAction=new Action('lightflow_scene_link_refresh_all',{name:'lightflow_links.refresh_all',icon:'sync',category:'edit',
                condition:()=>!allRevisionJob&&!!window.Project?.elements?.some(node=>node.type==='lightflow_scene_instance'&&node.source_link),
                click:()=>reviewAllSourceUpdates().catch(error=>{if(!disposed)Blockbench.showQuickMessage(String(error.message||error));})});
            const relocateAction=new Action('lightflow_scene_link_relocate',{name:'lightflow_links.relocate',icon:'folder_open',category:'edit',condition:()=>!!rootOf(selected()),click:()=>chooseSource(rootOf(selected()))});
            const resetAction=new Action('lightflow_scene_link_reset_pose',{name:'lightflow_links.reset',icon:'restart_alt',category:'edit',condition:()=>selected()?.type==='lightflow_pose_group',click:()=>edit(selected(),{position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]},t("reset_local_pose"))});
            const inspectAction=new Action('lightflow_scene_link_inspect',{name:t("instance_settings"),icon:'kid_star',category:'edit',condition:()=>!!rootOf(selected()),click:()=>{
                if(Modes.edit)editTabChoice='links';
                syncPanel();
                const host=inspector?.getHostPanel?.();
                if(host!==Panels.uv||window.LightManagerUI?.workspace?.isEditInspector?.(inspector.id))host?.selectTab?.(inspector);
            }});
            const changeSceneTextOverride=(root,id,record,update,label)=>{
                if(disposed||Project!==root._lightflowProject||!Project?.elements.includes(root)||root.locked||Undo.current_save||
                    mountedSceneTexts.get(root)?.get(id)!==record)return false;
                const overrides=core.readSceneTextOverrides(root.scene_text_overrides);
                const next=update(overrides.get(id));
                if(next&&Object.keys(next).length)overrides.set(id,next);
                else overrides.delete(id);
                const serialized=overrides.size?JSON.stringify(Object.fromEntries(overrides)):'';
                if(serialized===(root.scene_text_overrides||''))return true;
                Undo.initEdit({elements:[root]});
                root.scene_text_overrides=serialized;
                syncSceneText(root);
                Undo.finishEdit(t(label));
                syncPanel();
                return true;
            };
            const saveTerrainLayerOverrides=(root,settings)=>{
                root.terrain_layer_overrides=settings.size?JSON.stringify([...settings].map(([id,value])=>[id,value.hidden,value.material])):'';
            };
            const editTerrainLayer=(root,layerId,change,{undo=true}={})=>{
                const resources=activeMounts.get(root);
                if(!resources?.terrainLayers?.has(layerId)||root.include_geometry===false)return;
                const settings=readTerrainLayerOverrides(root),before=settings.get(layerId)||{hidden:false,material:''};
                const next={...before,...change};
                if(next.hidden===before.hidden&&next.material===before.material)return;
                if(next.hidden||next.material)settings.set(layerId,next);else settings.delete(layerId);
                if(undo)Undo.initEdit({elements:[root]});
                saveTerrainLayerOverrides(root,settings);
                if(undo)Undo.finishEdit(t(next.material!==before.material?'override_linked_material':next.hidden?'hide_terrain_layer':'show_terrain_layer'));
                if(next.hidden!==before.hidden)syncTerrainLayerVisibility(root,layerId);
                if(next.material!==before.material){
                    const sortedKey=JSON.stringify(sortedTerrainLayers(root,resources,settings));
                    if(sortedKey!==root._lightflowSortedTerrainLayers)mountResult(root,resources.result);
                    else applyLinkedMaterials(root,layerId);
                    window.LightManagerMarkShadowsDirty?.({scene:true});
                }
                if(window.ShaderEngine?.requestPreviewRender)window.ShaderEngine.requestPreviewRender({cause:'scene_link_terrain_layer'});
                else window.Preview?.selected?.render?.();
                syncPanel();
                return true;
            };
            const getSelectedTerrainLayer=root=>{
                if(!root||root._lightflowProject!==Project)return null;
                const id=selectedTerrainLayers.get(root);
                if(!mountedTerrainLayers.get(root)?.has(id))return null;
                const layer=activeMounts.get(root)?.terrainLayers?.get(id);
                return layer?{id,name:terrainLinkLayerName(layer),material:readTerrainLayerOverrides(root).get(id)?.material||''}:null;
            };
            const getTerrainLayerMaterialAssignments=root=>[...readTerrainLayerOverrides(root)].filter(([,settings])=>settings.material)
                .map(([id,settings])=>[id,settings.material]);
            const clearTerrainLayerMaterialAssignments=(root,material)=>{
                const settings=readTerrainLayerOverrides(root);
                let changed=false;
                for(const [id,value] of settings)if(value.material===material){
                    if(value.hidden)settings.set(id,{hidden:true,material:''});else settings.delete(id);
                    changed=true;
                }
                if(changed)saveTerrainLayerOverrides(root,settings);
            };
            const refreshTerrainMaterialBatching=material=>{
                for(const root of SceneInstanceElement.all){
                    const resources=activeMounts.get(root);
                    if(root._lightflowProject!==Project||!resources?.terrainBatchCache)continue;
                    const settings=readTerrainLayerOverrides(root);
                    if(![...settings.values()].some(setting=>setting.material===material))continue;
                    if(root._lightflowSortedTerrainLayers!==JSON.stringify(sortedTerrainLayers(root,resources,settings))){
                        mountResult(root,resources.result);
                    }
                }
            };
            const openLinkedMaterialMenu=(event,node)=>{
                const manager=window.MaterialManager;if(!node||!manager)return;
                const project=Project,current=node.lightflow_material_override;
                const assign=id=>{
                    if(Project!==project||selected()!==node)return;
                    edit(node,{lightflow_material_override:id},t("override_linked_material"));
                    refreshLinkedMaterials();syncPanel();
                };
                const presets = Object.values(manager.materials||{});
                for(const id of ['toon_outline_classic','toon_outline_lightflow']){
                    const preset=manager.materials?.[id];
                    if(preset&&!presets.includes(preset))presets.push(preset);
                }
                new Menu([
                    {name:t("inherit_material"),icon:current?'radio_button_unchecked':'radio_button_checked',click:()=>assign('')},
                    '_',
                    ...Object.values(manager.instances||{}).map(instance=>({name:instance.name||instance.id,icon:current===instance.id?'radio_button_checked':instance.icon||'palette',click:()=>assign(instance.id)})),
                    '_',
                    ...presets.map(material=>({name:material.name||material.id,icon:current===material.id?'radio_button_checked':material.icon||'palette',click:()=>assign(material.id)}))
                ]).open(event);
            };
            const materialAction=new Action('lightflow_scene_link_material',{name:t("material_override"),icon:'palette',condition:()=>!!rootOf(selected())&&!getSelectedTerrainLayer(selected()),click:event=>openLinkedMaterialMenu(event,selected())});
            const terrainLinkLayerName=layer=>layer.name||t(layer.slot===1?'secondary_terrain_layer':'primary_terrain_layer');
            const terrainOutlinerRows=new Map();
            let terrainOutlinerList;
            const selectTerrainOutlinerLayer=(root,id)=>{
                if(root._lightflowProject!==Project||!mountedTerrainLayers.get(root)?.has(id))return false;
                selectedTerrainLayers.set(root,id);
                if(selected()===root)syncPanel();else root.select();
                if(window.ShaderEngine?.requestPreviewRender)window.ShaderEngine.requestPreviewRender({cause:'scene_link_layer_selection'});
                else window.Preview?.selected?.render?.();
                return true;
            };
            const makeTerrainOutlinerRow=(root,id)=>{
                const row=document.createElement('li');
                row.className='lf-links-outliner-layer outliner_node';
                row.setAttribute('role','presentation');
                const object=document.createElement('div');
                object.className='outliner_object';
                const button=(className,icon)=>{
                    const control=document.createElement('button');
                    control.type='button';control.className=className;
                    const glyph=document.createElement('i');
                    glyph.className='material-icons';glyph.setAttribute('aria-hidden','true');glyph.textContent=icon;
                    control.append(glyph);object.append(control);
                    return {control,glyph};
                };
                const {control:select}=button('lf-links-outliner-select','layers');
                const label=document.createElement('span');select.append(label);
                const {control:eye,glyph:eyeIcon}=button('lf-links-outliner-action','visibility');
                row.append(object);
                for(const event of ['mousedown','touchstart','dblclick'])row.addEventListener(event,event=>event.stopPropagation());
                row.addEventListener('keydown',event=>{
                    if((event.key!=='Enter'&&event.key!==' ')||event.target.tagName!=='BUTTON')return;
                    event.preventDefault();event.stopPropagation();
                    if(!event.repeat)event.target.click();
                });
                select.addEventListener('click',()=>selectTerrainOutlinerLayer(root,id));
                eye.addEventListener('click',()=>{
                    const hidden=readTerrainLayerOverrides(root).get(id)?.hidden===true;
                    editTerrainLayer(root,id,{hidden:!hidden});
                });
                row.addEventListener('contextmenu',event=>{
                    event.preventDefault();event.stopPropagation();
                });
                return {row,object,select,label,eye,eyeIcon};
            };
            const clearOutlinerLayerSelection=event=>{
                const object=event.target.closest?.('.outliner_object.lightflow_scene_link');
                if(!object||event.target.closest('.icon-open-state,.outliner_toggle'))return;
                const root=OutlinerNode.uuids[object.parentElement.id];
                if(root&&selectedTerrainLayers.delete(root))syncPanel();
            };
            // Project these rows into the mounted Outliner. The native scene
            // tree remains the input for dragging, duplication and Undo saves.
            const syncTerrainOutlinerRows=()=>{
                if(disposed)return;
                const list=document.getElementById('cubes_list');
                if(list!==terrainOutlinerList){
                    terrainOutlinerObserver.disconnect();
                    terrainOutlinerList?.removeEventListener('click',clearOutlinerLayerSelection,true);
                    terrainOutlinerList=list;
                    if(list){
                        list.addEventListener('click',clearOutlinerLayerSelection,true);
                        terrainOutlinerObserver.observe(list,{childList:true,subtree:true});
                    }
                }
                const shown=new Set();
                if(list)for(const root of SceneInstanceElement.all){
                    if(root._lightflowProject!==Project||!root.isOpen||root.include_geometry===false)continue;
                    const layers=activeMounts.get(root)?.terrainLayers;
                    if(!layers?.size)continue;
                    const nativeRow=document.getElementById(root.uuid);
                    const children=nativeRow?.querySelector(':scope > ul');
                    if(!children||!list.contains(children))continue;
                    shown.add(root);
                    const rows=terrainOutlinerRows.get(root)||new Map();
                    terrainOutlinerRows.set(root,rows);
                    for(const [id,view] of rows)if(!layers.has(id)){view.row.remove();rows.delete(id);}
                    const config=readTerrainLayerOverrides(root);
                    let previous=null;
                    for(const [id,layer] of layers){
                        if(!rows.has(id))rows.set(id,makeTerrainOutlinerRow(root,id));
                        const {row,object,select,label,eye,eyeIcon}=rows.get(id);
                        const active=selected()===root&&selectedTerrainLayers.get(root)===id;
                        const hidden=config.get(id)?.hidden===true;
                        const name=terrainLinkLayerName(layer);
                        const setText=(element,text)=>{if(element.textContent!==text)element.textContent=text;};
                        setText(label,name);select.title=name;select.setAttribute('aria-pressed',String(active));
                        object.classList.toggle('selected',active);
                        setText(eyeIcon,hidden?'visibility_off':'visibility');
                        eye.title=t(hidden?'show_terrain_layer':'hide_terrain_layer')+' · '+name;
                        eye.setAttribute('aria-label',eye.title);
                        const next=previous?previous.nextElementSibling:children.firstElementChild;
                        if(next!==row)children.insertBefore(row,next);
                        previous=row;
                    }
                }
                for(const [root,rows] of terrainOutlinerRows)if(!shown.has(root)){
                    for(const {row} of rows.values())row.remove();
                    terrainOutlinerRows.delete(root);
                }
            };
            const terrainOutlinerObserver=new MutationObserver(changes=>{
                if(changes.some(change=>!change.target.closest?.('.lf-links-outliner-layer')&&
                    [...change.addedNodes,...change.removedNodes].some(node=>!node.classList?.contains('lf-links-outliner-layer')))){
                    syncTerrainOutlinerRows();
                }
            });
            owned.push({delete(){
                terrainOutlinerObserver.disconnect();
                terrainOutlinerList?.removeEventListener('click',clearOutlinerLayerSelection,true);
                for(const rows of terrainOutlinerRows.values())for(const {row} of rows.values())row.remove();
                terrainOutlinerRows.clear();
            }});
            owned.push(materialAction);
            let costDialog=null,costIsolation=null;
            const resetCostIsolation=()=>{
                if(!costIsolation)return;
                for(const [mesh,visible] of costIsolation)if(mesh.visible===false)mesh.visible=visible;
                costIsolation=null;
                window.LightManagerMarkShadowsDirty?.({scene:true});
                window.ShaderEngine?.requestPreviewRender?.({cause:'scene_cost_restore'});
            };
            const openSceneCost=()=>{
                const project=window.Project;
                if(!project || !window.Canvas?.scene)return;
                resetCostIsolation();costDialog?.delete?.();
                const es=String(window.Language?.code||'').startsWith('es'),tx=(en,spanish)=>es?spanish:en;
                const roots=project.elements.filter(node=>node.type==='lightflow_scene_instance'&&node.mesh)
                    .map(node=>({id:node.uuid,name:node.name,mesh:node.mesh,node}));
                const terrain=Canvas.scene.getObjectByName('Terrain World Preview')||Canvas.scene.getObjectByName('Bedrock Structure Baked Chunks');
                if(terrain)roots.push({id:'terrain',name:'Terrain',mesh:terrain});
                if(!roots.length){Blockbench.showQuickMessage(tx('No Terrain or Scene Links in this scene.','Esta escena no contiene Terrain ni Scene Links.'));return;}
                const shadowFaces=Object.values(window.three_lights||{}).reduce((count,light)=>count+
                    (light.visible&&light.castShadow?(light.isPointLight?6:1):0),0);
                for(const entry of roots){
                    let draws=0,triangles=0,shadowDraws=0;
                    const textures=new Set(),materials=new Set();
                    entry.mesh.traverseVisible(mesh=>{
                        if(!mesh.isMesh||!mesh.geometry||mesh.userData.lightflowTerrainBufferOwner)return;
                        const geometry=mesh.geometry,slots=Array.isArray(mesh.material)?mesh.material:[mesh.material];
                        const groups=Array.isArray(mesh.material)?geometry.groups:[{start:0,count:Infinity,materialIndex:0}];
                        const end=Math.min(geometry.index?.count||geometry.attributes.position?.count||0,geometry.drawRange.start+geometry.drawRange.count);
                        for(const group of groups){
                            const material=slots[group.materialIndex];
                            const count=Math.min(end,group.start+group.count)-Math.max(group.start,geometry.drawRange.start);
                            if(!material||material.visible===false||count<=0)continue;
                            draws++;triangles+=Math.floor(count/3)*(mesh.isInstancedMesh?mesh.count:1);
                            if(mesh.castShadow)shadowDraws+=shadowFaces;
                            materials.add(material);
                        }
                    });
                    for(const material of materials){
                        for(const property of Object.values(material))if(property?.isTexture)textures.add(property);
                        for(const uniform of Object.values(material.uniforms||{}))if(uniform?.value?.isTexture)textures.add(uniform.value);
                    }
                    entry.cost={draws,triangles,textures:textures.size,shadowDraws};
                }
                roots.sort((a,b)=>b.cost.draws-a.cost.draws||b.cost.triangles-a.cost.triangles);
                const selection=()=>roots.find(entry=>entry.id===costDialog?.form?.getResult()?.object);
                const previewStats=window.ShaderEngine?.getPerformanceStats?.()||{};
                const studio=window.LightflowStudioRenderDiagnostics;
                const studioMs=studio?.projectId===project.uuid&&Number.isFinite(studio.tileRenderMs)?Math.round(studio.tileRenderMs):null;
                costDialog=new Dialog('lightflow_scene_cost',{
                    title:tx('Scene cost','Coste de escena'),width:560,form:{
                        object:{type:'select',label:tx('Source','Origen'),value:roots[0].id,options:Object.fromEntries(roots.map(({id,name,cost})=>[id,
                            `${name} · ${cost.draws} ${tx('draws','llamadas')} · ${cost.triangles.toLocaleString()} tris · ${cost.textures} tex · ${cost.shadowDraws} ${tx('shadow draws','llamadas de sombra')}`]))},
                        totals:{type:'info',text:`${tx('Last viewport frame','Último fotograma de viewport')} · ${previewStats.rendererCallsLastFrame??'—'} ${tx('draws','llamadas')}\n${tx('Last Studio tiles','Últimos tiles de Studio')} · ${studioMs==null?'—':studioMs+' ms'}`},
                        isolate:{type:'action_button',semantic_button:true,icon:'visibility',text:tx('Toggle isolation','Alternar aislamiento'),click:()=>{
                            if(costIsolation){resetCostIsolation();return;}
                            const picked=selection();if(!picked||Project!==project)return;
                            costIsolation=new Map();
                            for(const entry of roots)if(entry!==picked&&entry.mesh.visible){costIsolation.set(entry.mesh,true);entry.mesh.visible=false;}
                            window.LightManagerMarkShadowsDirty?.({scene:true});window.ShaderEngine?.requestPreviewRender?.({cause:'scene_cost_isolate'});
                        }},
                        locate:{type:'action_button',semantic_button:true,icon:'my_location',text:tx('Locate in Outliner','Localizar en Outliner'),click:()=>{
                            const node=selection()?.node;if(!node||Project!==project)return;
                            resetCostIsolation();costDialog.hide();node.select();node.showInOutliner?.();
                        }}
                    },onCancel:resetCostIsolation,onConfirm:resetCostIsolation
                });
                costDialog.show();
            };
            const costAction=new Action('lightflow_scene_link_cost',{name:t('scene_cost'),icon:'speed',category:'view',
                condition:()=>!!window.Project&&(Project.elements.some(node=>node.type==='lightflow_scene_instance'&&node.mesh)||
                    !!Canvas.scene?.getObjectByName('Terrain World Preview')||!!Canvas.scene?.getObjectByName('Bedrock Structure Baked Chunks')),click:openSceneCost});
            owned.push(costAction,{delete(){resetCostIsolation();costDialog?.delete?.();}},Blockbench.on('select_project',()=>{
                resetCostIsolation();costDialog?.hide?.();
            }));
            MenuBar.addAction(costAction,'view');
            owned.push(addAction,openAction,refreshAction,relocateAction,resetAction,inspectAction);
            MenuBar.addAction(addAction,'tools');
            owned.push(refreshAllAction);
            MenuBar.addAction(refreshAllAction,'tools');
            const globalLinksOutlinerMenu=Panels.outliner?.menu;
            if(globalLinksOutlinerMenu?.addAction){
                globalLinksOutlinerMenu.addAction(refreshAllAction);
                owned.push({delete(){globalLinksOutlinerMenu.removeAction(refreshAllAction);}});
            }
            let exportingBundle=false,bundleConfirmation=null;
            owned.push({delete(){bundleConfirmation?.(false);}});
            const exportBundleAction=new Action('lightflow_scene_link_export_bundle',{
                name:'lightflow_links.export_bundle',icon:'folder_zip',category:'file',
                condition:()=>!exportingBundle&&!!window.Project?.elements?.some(node=>node.type==='lightflow_scene_instance'&&node.source_link),
                async click(){
                    if(disposed||exportingBundle||!window.Project)return;
                    const project=window.Project,spanish=String(window.Language?.code||window.settings?.language?.value||'en').startsWith('es');
                    const title=tl('lightflow_links.export_bundle');
                    const checkActive=()=>{if(disposed)throw new Error('Scene Links unloaded');};
                    exportingBundle=true;
                    try{
                        if(typeof JSZip!=='function')throw new Error(spanish?'Blockbench no tiene disponible la compresión ZIP.':'ZIP compression is unavailable in this Blockbench build.');
                        Blockbench.showQuickMessage(spanish?'Preparando el ZIP de la escena…':'Preparing scene ZIP…');
                        const model=Codecs.project.compile({raw:true,bitmaps:true});
                        const bundle=await core.buildSceneBundle(model,receiverBase(project),project.name,paths,{
                            readProject:readFile,readAsset:path=>readFile(path,'buffer'),prepareModel:prepareSourceModel,digest:hash,checkActive
                        });
                        checkActive();
                        const required=core.sceneBundleResources(bundle.external,spanish);
                        const approved=await new Promise(resolve=>{
                            bundleConfirmation=accepted=>{bundleConfirmation=null;resolve(accepted);};
                            Blockbench.showMessageBox({title,icon:'folder_zip',message:[
                                spanish?'Confirma que tienes permiso para redistribuir los proyectos y texturas incluidos.':'Confirm that you may redistribute the included projects and textures.',
                                required.length?(spanish?'Instala estos recursos por separado en el equipo de destino:':'Install these resources separately on the destination computer:'):'',
                                ...required
                            ].filter(Boolean).join('\n\n').replace(/[`<>]/g,''),
                            buttons:[spanish?'Exportar ZIP':'Export ZIP',spanish?'Cancelar':'Cancel'],confirm:0,cancel:1},index=>bundleConfirmation?.(index===0));
                        });
                        if(!approved)return;
                        checkActive();
                        const zip=new JSZip();
                        for(const [file,content] of bundle.entries)zip.file(file,content);
                        const content=await zip.generateAsync({type:'blob',compression:'DEFLATE'});
                        checkActive();
                        Blockbench.export({resource_id:'lightflow_scene_bundle',type:'ZIP',extensions:['zip'],
                            name:bundle.root.replace(/\.bbmodel$/i,''),savetype:'zip',content},()=>{
                            if(!disposed)Blockbench.showQuickMessage(spanish?'Paquete de escena exportado.':'Scene package exported.');
                        });
                    }catch(error){
                        if(!disposed)Blockbench.showMessageBox({title,icon:'error_outline',message:
                            (spanish?'No se pudo exportar el ZIP.':'Could not export the ZIP.')
                            +'\n\n'+String(error.message).replace(/[`<>]/g,'')});
                    }finally{exportingBundle=false;}
                }
            });
            owned.push(exportBundleAction);
            MenuBar.addAction(exportBundleAction,'file.export');
            const verifyBundleAction=new Action('lightflow_scene_link_verify_bundle',{
                name:'lightflow_links.verify_bundle',icon:'fact_check',category:'file',condition:()=>typeof JSZip==='function',
                click(){
                    Blockbench.import({type:'Scene Bundle ZIP',extensions:['zip'],readtype:'buffer',resource_id:'lightflow_scene_bundle'},async files=>{
                        if(disposed||!files?.length)return;
                        const es=String(window.Language?.code||window.settings?.language?.value||'en').startsWith('es');
                        const title=tl('lightflow_links.verify_bundle');
                        try{
                            const passport=await core.verifySceneBundle(await JSZip.loadAsync(files[0].content),hash);
                            const required=core.sceneBundleResources(passport.external,es);
                            if(!disposed)Blockbench.showMessageBox({title,icon:'fact_check',message:[
                                es?`SHA-256 verificado en ${passport.files.length} archivos.`:`SHA-256 verified for ${passport.files.length} files.`,
                                required.length?(es?'Recursos no incluidos en el ZIP:':'Resources not included in the ZIP:'):'',
                                ...required
                            ].filter(Boolean).join('\n\n')});
                        }catch(error){
                            if(!disposed)Blockbench.showMessageBox({title,icon:'error_outline',message:
                                (es?'No se pudo verificar el ZIP.':'Could not verify the ZIP.')+'\n\n'+String(error.message).replace(/[`<>]/g,'')});
                        }
                    });
                }
            });
            owned.push(verifyBundleAction);
            MenuBar.addAction(verifyBundleAction,'file.import');
            let injectedSceneControl=null;
            const refreshSceneCreate=()=>{
                if(disposed)return;
                const form=Panels.lightflow_scene?.form;
                if(!form?.form_config)return;
                if(!form.form_config._scene_link){
                    injectedSceneControl={type:'action_button',semantic_button:true,text:tl('lightflow_links.add'),icon:'kid_star',background:'var(--color-button)',click:()=>showSourcePicker()};
                    form.form_config._scene_link=injectedSceneControl;
                }
                form.form_config._scene_link.text=tl('lightflow_links.add');
                form.buildForm();
            };
            setTimeout(refreshSceneCreate,0);
            SceneInstanceElement.prototype.menu=new Menu(['lightflow_scene_link_inspect','lightflow_scene_link_skin_pose','lightflow_scene_link_pose_keys','lightflow_scene_link_pose_track','lightflow_scene_link_material','lightflow_scene_link_refresh','lightflow_scene_link_refresh_all','lightflow_scene_link_open','lightflow_scene_link_relocate','set_element_marker_color','_',...Outliner.control_menu_group,'_','rename','delete']);
            ScenePoseElement.prototype.menu=new Menu(['lightflow_scene_link_inspect','lightflow_scene_link_skin_pose','lightflow_scene_link_pose_keys','lightflow_scene_link_pose_track','lightflow_scene_link_material','lightflow_scene_link_reset_pose','lightflow_scene_link_open','_',...Outliner.control_menu_group,'_','rename','delete']);

            // Designer and receiver share the same form renderer and expression evaluator.
            const designKey='lightflow_scene_definition';
            const designControlFolders=new WeakMap();
            const designBindingDrafts=new WeakMap();
            const designBindingViews=new WeakMap(), suspendedBindingDrafts=new WeakMap();
            const designBindingClipboard=new WeakMap(), designBindingNames=new WeakMap();
            let syncBindingTargets;
            const bindingNode=id=>{
                if(core.unassignedBindingTarget(id))return null;
                const node=OutlinerNode.uuids[id];
                return node&&(Group.all.includes(node)||Outliner.elements.includes(node))?node:null;
            };
            function rememberBindingNames(project,bindings){
                let names=designBindingNames.get(project);
                if(!names)designBindingNames.set(project,names=new Map());
                for(const {target} of bindings){
                    const name=bindingNode(target)?.name;
                    if(name)names.set(target,name);
                }
                return names;
            }
            const labelBindings=(def,project)=>({...def,bindings:def.bindings.map(binding=>{
                const label=bindingNode(binding.target)?.name||designBindingNames.get(project)?.get(binding.target)||binding.targetLabel;
                return label&&label!==binding.targetLabel?{...binding,targetLabel:label}:binding;
            })});
            function bindingView(project){
                let view=designBindingViews.get(project);
                if(!view)designBindingViews.set(project,view={open:new Set(),selected:new Set()});
                return view;
            }
            let syncDesignBindings, syncBindingIcons, bindingSelectionFrame, closeBindingNavigation;
            const designerSelectedIds=()=>new Set([
                ...(Group.multi_selected||[]),...(Outliner.selected||[])
            ].map(node=>node.uuid));
            function focusBindingTarget(id){
                const node=Project&&bindingNode(id);
                if(!node)return false;
                if(!designerSelectedIds().has(id))node.select();
                node.showInOutliner?.();
                return true;
            }
            function queueDesignerBindingSelection(){
                if(!designMode?.selected||designTab!==1||!syncDesignBindings||bindingSelectionFrame)return;
                bindingSelectionFrame=requestAnimationFrame(()=>{
                    bindingSelectionFrame=null;
                    if(designMode?.selected&&designTab===1)syncDesignBindings?.();
                });
            }
            const trD=(en,es)=>String(window.Language?.code||'').startsWith('es')?es:en;
            const designTitle=trD('Scene Link Designer','Diseñador de Scene Links');
            const blankDesign=()=>({version:1,properties:[],bindings:[]});
            const cloneD=x=>JSON.parse(JSON.stringify(x));
            const readDesign=()=>cloneD(core.sceneDefinition(Project)||blankDesign());
            const previewData=new WeakMap(),previewRestore=[];
            let closeBindingEditor, suspendBindingEditor, activeBindingFolder, cancelBindingDrag;
            let designPanel,designPosePanel,designMode,designTab=0,designDialog,designQuery='';
            const elD=(parent,tag,css='',text)=>{
                const node=document.createElement(tag);node.className=css;
                if(text!==undefined)node.textContent=text;
                parent.append(node);return node;
            };
            function buttonD(parent,icon,name,click,compact=false){
                const b=elD(parent,'button',compact?'lfd-icon lf-square-action':'');
                b.type='button';b.title=name;b.setAttribute('aria-label',name);
                elD(b,'i','material-icons',icon);
                if(!compact)elD(b,'span','',name);
                b.onclick=click;return b;
            }
            const saveDesign=(def)=>{
                if(!core.sceneDefinition({[designKey]:def}))return Blockbench.showQuickMessage(trD('Invalid definition','Definición inválida'));
                Undo.initEdit({lf_scene_design:true});
                Project[designKey]=labelBindings(def,Project);
                Undo.finishEdit(designTitle);
                previewData.delete(Project);renderDesigner();
            };
            owned.push(Blockbench.on('create_undo_save',({save,aspects})=>{
                if(aspects.lf_scene_design)save[designKey]=readDesign();
            }),Blockbench.on('load_undo_save',({save})=>{
                if(save[designKey]){Project[designKey]=cloneD(save[designKey]);previewData.delete(Project);renderDesigner();}
            }));
            const designParse=({model})=>{
                Project[designKey]=model[designKey]?cloneD(model[designKey]):null;
                const def=core.sceneDefinition(Project);
                if(!def)return;
                const wanted=new Set(def.bindings.map(binding=>binding.target));
                const names=new Map();
                const collect=nodes=>{
                    for(const node of nodes||[]){
                        if(!node||typeof node!=='object')continue;
                        if(node.name&&wanted.has(node.uuid))names.set(node.uuid,node.name);
                        if(Array.isArray(node.children))collect(node.children);
                    }
                };
                collect(model.elements);collect(model.groups);collect(model.outliner);
                designBindingNames.set(Project,names);
            };
            const designCompile=({model})=>{
                if(!Project?.[designKey])return;
                const def=core.sceneDefinition(Project);
                model[designKey]=cloneD(def?labelBindings(def,Project):Project[designKey]);
            };
            Codecs.project.on('parse',designParse);Codecs.project.on('compile',designCompile);
            owned.push({delete(){Codecs.project.removeListener('parse',designParse);Codecs.project.removeListener('compile',designCompile);}});
            function dialogD(title,form,accept,update){
                const project=Project;
                let dialog;
                designDialog=dialog=new Dialog({id:'lf_scene_design_form',title,form,width:480,onFormChange(values){
                    if(!disposed&&Project===project&&dialog)update?.(dialog,values);
                },onConfirm(values){
                    if(disposed||Project!==project)return;
                    try{return accept(values);}catch(e){Blockbench.showQuickMessage(e.message,3000);return false;}
                }});
                designDialog.show();
            }
            const typesD={checkbox:trD('Checkbox','Casilla'),slider:trD('Slider','Deslizador'),number:trD('Number','Número'),select:trD('Dropdown','Lista'),texture:trD('Texture','Textura'),color:trD('Color','Color'),text:trD('Text','Texto'),pose:trD('Pose','Pose')};
            const designSnapValues=(value,min,max,step)=>Array.isArray(value)?[...new Set(value.filter(n=>
                Number.isFinite(n)&&n>=min&&n<=max&&Math.abs((n-min)/step-Math.round((n-min)/step))<1e-6
            ))].sort((a,b)=>a-b).slice(0,12):[];
            const designSnapIcon=/^(?:(?:fas|far|fab)\.fa-[a-z0-9-]+|(?:lightflow:)?[a-z][a-z0-9_-]{0,60})$/i;
            function designSnapCaption(point){
                if(typeof point==='number')return {value:point};
                if(!point||!Number.isFinite(point.value))return null;
                if(typeof point.icon==='string'&&designSnapIcon.test(point.icon))return {value:point.value,icon:point.icon};
                return {value:point.value,label:typeof point.label==='string'?point.label.slice(0,40):''};
            }
            function parseDesignSnapPoint(entry){
                const split=entry.indexOf('=');
                const raw=(split<0?entry:entry.slice(0,split)).trim();
                const caption=split<0?'':entry.slice(split+1).trim();
                const value=/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(raw)?Number(raw.replace(',','.')):NaN;
                if(!caption)return {value};
                if(caption.startsWith('icon:')){
                    const icon=caption.slice(5).trim();
                    if(!designSnapIcon.test(icon))throw Error(trD('Use an icon name, for example icon:star.','Usa el nombre del icono, por ejemplo icon:star.'));
                    return {value,icon};
                }
                return {value,label:caption.slice(0,40)};
            }
            function editProperty(def,index,onSave,preferredSection){
                const p=def.properties[index]||{},numeric=f=>f.type==='slider';
                const initialNumber=p.type==='slider'||p.type==='number'?String(p.value??''):'';
                const layout=core.sceneControlSections(def),unsectioned='__lf_none__';
                const sectionOptions=Object.fromEntries([[unsectioned,trD('No section','Sin sección')],...layout.sections.filter(section=>section.id).map(section=>[section.id,section.name])]);
                dialogD(p.name||trD('New property','Nueva propiedad'),{
                    name:{label:trD('Label','Etiqueta'),value:p.name||''},
                    id:{label:'v.',value:p.id||'',placeholder:core.suggestSceneControlId(p.name,def.properties),condition:()=>!p.id},
                    type:{label:trD('Control','Control'),type:'select',options:typesD,value:p.type||'checkbox'},
                    section:{label:trD('Section','Sección'),type:'select',options:sectionOptions,value:preferredSection||layout.byControl.get(p.id)||unsectioned},
                    options:{label:trD('Options (comma)','Opciones (coma)'),value:p.options?.join(', ')||'',condition:f=>f.type==='select'},
                    min:{label:'Min',type:'number',value:p.min??0,condition:numeric},
                    max:{label:'Max',type:'number',value:p.max??1,condition:numeric},
                    step:{label:trD('Step','Paso'),type:'number',value:p.step??0.01,condition:numeric},
                    snap_points:{label:trD('Snap points','Puntos de ajuste'),type:'textarea',value:(Array.isArray(p.snap_points)?p.snap_points:[]).map(designSnapCaption).filter(Boolean).map(m=>
                        m.icon?m.value+' = icon:'+m.icon:m.label?m.value+' = '+m.label:String(m.value)).join('\n'),
                        placeholder:'-90\n0 = '+trD('Center','Centro')+'\n45 = icon:star',condition:numeric,
                        description:trD('One per line or separated by semicolons: value, value = text, or value = icon:star.','Uno por línea o separado con punto y coma: valor, valor = texto o valor = icon:star.')},
                    initialNumber:{label:trD('Default','Valor inicial'),value:initialNumber,placeholder:trD('Optional','Opcional'),condition:f=>numeric(f)||f.type==='number'},
                    initialText:{label:trD('Default','Valor inicial'),type:'textarea',value:p.type==='text'?String(p.value??''):'',condition:f=>f.type==='text'},
                    initialChecked:{label:trD('On by default','Activado al inicio'),type:'checkbox',value:p.type==='checkbox'&&!!p.value,condition:f=>f.type==='checkbox'},
                    show:{label:trD('Show when','Mostrar si'),value:p.show||'',placeholder:'v.enabled'},
                    enabled:{label:trD('Enable when','Habilitar si'),value:p.enabled||'',placeholder:'!v.shield'},
                    hint:{label:trD('Hint','Ayuda'),value:p.hint||''}
                },v=>{
                    const id=p.id||String(v.id??'').trim()||core.suggestSceneControlId(v.name,def.properties);
                    if(!v.name.trim()||!/^([a-zA-Z_]\w*)$/.test(id)||Object.hasOwn(Object.prototype,id)||def.properties.some((x,i)=>i!==index&&x.id===id))throw Error(trD('Choose a unique ID','Elige un ID único'));
                    const options=v.options.split(',').map(s=>s.trim()).filter(Boolean);
                    if(v.type==='select'&&!options.length||v.type==='slider'&&(!(v.min<v.max)||!(v.step>0)))throw Error(trD('Check options or range','Revisa opciones o rango'));
                    for(const expr of [v.show,v.enabled])if(expr)verifyExpression({...def,properties:[...def.properties,{id}]},expr);
                    let value=p.type===v.type?p.value:({slider:v.min,number:0,checkbox:false,select:options[0],color:'#ffffff'})[v.type]??'';
                    if(v.type==='checkbox')value=!!v.initialChecked;
                    if(v.type==='text')value=core.normalizeSceneControlValue({type:'text'},v.initialText);
                    if(v.type==='select'&&!options.includes(value))value=options[0];
                    if(numeric(v)||v.type==='number'){
                        const raw=String(v.initialNumber??'').trim().replace(',','.');
                        value=raw?Number(raw):(numeric(v)?v.min:0);
                        if((raw&&!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw))||!Number.isFinite(value))throw Error(trD('Enter a valid default value.','Introduce un valor inicial válido.'));
                        if(numeric(v)&&(value<v.min||value>v.max))throw Error(trD('The default must be within the slider range.','El valor inicial debe estar dentro del rango.'));
                    }
                    const {snap_points:raw,section,initialNumber:_number,initialText:_text,initialChecked:_checked,...settings}=v;
                    const entries=v.type==='slider'?String(raw??'').split(/[;\n]/).map(x=>x.trim()).filter(Boolean):[];
                    const captions=new Map(entries.map(parseDesignSnapPoint).map(mark=>[mark.value,mark]));
                    const points=[...captions.keys()];
                    const values=designSnapValues(points,v.min,v.max,v.step);
                    if(points.length!==values.length)throw Error(trD('Use up to 12 snap points within the range and step.','Usa hasta 12 puntos dentro del rango y el paso.'));
                    const snap_points=values.map(point=>{const mark=captions.get(point);return mark.label||mark.icon?mark:point;});
                    const destination=layout.sections.find(item=>item.id===section);
                    // Materialize legacy sections on an explicit edit, never while reading.
                    if(destination?.id&&!def.control_sections?.some?.(item=>item.id===destination.id))
                        def.control_sections=layout.sections.filter(item=>item.id);
                    def.properties[index]=core.setSceneControlSection({...settings,id,options,value,...(snap_points.length?{snap_points}:{})},destination);
                    if(!p.id)designControlFolders.get(Project)?.delete(destination?.id||'');
                    onSave?.(id);saveDesign(def);
                },(dialog,values)=>{
                    if(p.id)return;
                    const input=dialog.form?.form_data?.id?.input||dialog.object?.querySelector('input[id="id"]');
                    if(input)input.placeholder=core.suggestSceneControlId(values.name,def.properties);
                });
            }
            const channelsD={visible:trD('Visibility','Visibilidad'),texture:trD('Texture','Textura'),text:trD('Scene text','Texto de escena'),color:trD('Tint','Tinte'),uniform:trD('Material uniform','Uniform de material'),pose:'Pose'};
            for(const [key,name] of [['rotation',trD('Rotation','Rotación')],['position',trD('Position','Posición')],['scale',trD('Scale','Escala')]])
                for(const axis of 'xyz')channelsD[key+'_'+axis]=name+' '+axis.toUpperCase();
            const previewValues=(def,values)=>core.sceneValues(def,values,0,{},id=>!!bindingNode(id),undefined,sourceTextureCatalog(Project));
            const nodeName=(id,remembered)=>bindingNode(id)?.name||designBindingNames.get(Project)?.get(id)||remembered||
                (core.unassignedBindingTarget(id)?trD('Unassigned binding','Vínculo sin asignar'):trD('Unknown object','Objeto desconocido'));
            function bindingObjectIcon(target){
                const node=bindingNode(target), shared=window.LightManagerUI?.createOutlinerNodeIcon;
                if(shared)return shared(node);
                const id=typeof node?.icon==='string'?node.icon.replace('fa ','').replace(/ /g,'.'):node?'deployed_code':'link_off';
                const icon=Blockbench.getIconNode(id),palette=globalThis.markerColors;
                if(typeof settings!=='undefined'&&settings.outliner_colors?.value&&node?.color>=0&&palette?.length)
                    icon.style.color=palette[node.color%palette.length]?.pastel||'';
                icon.setAttribute('aria-hidden','true');return icon;
            }
            function verifyExpression(def,expr,axis=false,catalog){
                const compiled=core.sceneExpression(expr);
                if(compiled.usesTexture&&!catalog)throw Error(trD('texture() is only available on Texture bindings.','texture() solo se puede usar en vínculos de Textura.'));
                if(catalog)for(const name of compiled.textureReferences)catalog.resolve(name);
                const symbols=expr.replace(/'[^']*'|"[^"]*"/g,'').match(/\b(?:v|q|this|pose)\.\w+/g)||[];
                for(const name of symbols){
                    if(name==='q.time'||name.startsWith('v.')&&def.properties.some(p=>p.id===name.slice(2)))continue;
                    if(axis&&/^(this|pose)\.(position|scale|rotation)_[xyz]$/.test(name))continue;
                    throw Error(trD('Unknown symbol: ','S\u00edmbolo no declarado: ')+name);
                }
            }
            function createControlFromBindings(draft){
                const project=Project;
                if(draft)designBindingDrafts.set(project,draft);
                designTab=0;designQuery='';renderDesigner();
                const definition=readDesign();
                editProperty(definition,definition.properties.length,id=>{
                    if(draft&&!draft.values.variable)draft.values.variable=id;
                });
            }
            function editBinding(def,index,preferred,targetId,draft,folderTarget=draft?.folderTarget){
                if(designTab!==1){designTab=1;designQuery='';renderDesigner();}
                const panel=designPanel?.inside_vue?.$el;
                const body=panel?.querySelector('.lfd-body');
                if(!body)return;
                const b=def.bindings[index];
                const footer=folderTarget?[...body.querySelectorAll('details[data-binding-target]')]
                    .find(section=>section.dataset.bindingTarget===folderTarget)?.querySelector(':scope > .lfd-binding-folder-add'):null;
                const row=b?body.querySelector('[data-binding-index="'+index+'"]'):footer;
                const folder=row?.closest('details');
                const fixedTarget=b?.target||folderTarget||draft?.fixedTarget;
                const trigger=footer||row?.firstElementChild;
                // Read the button position before removing the previous editor above it.
                const footerTop=footer?.getBoundingClientRect().top;
                if(row?.nextElementSibling?.dataset.editBinding===String(index)){
                    closeBindingEditor?.(true);return;
                }
                if(suspendBindingEditor)suspendBindingEditor();else closeBindingEditor?.();
                const project=Project, view=bindingView(project);
                const pendingKey=b?b.target+'|'+b.channel:null;
                const saved=pendingKey?suspendedBindingDrafts.get(project)?.get(pendingKey):null;
                if(saved){
                    suspendedBindingDrafts.get(project).delete(pendingKey);
                    if(!draft&&saved.original.expr===b.expr)draft=saved;
                }
                const host=row?document.createElement('section'):body.querySelector('.lfd-binding-new');
                if(!host)return;
                const anchorTop=footerTop??row?.getBoundingClientRect().top;
                if(row){
                    host.className='lfd-binding-draft lfd-binding-inline';host.dataset.editBinding=index;
                    activeBindingFolder=folder.dataset.bindingTarget;
                    view.open.add(activeBindingFolder);folder.open=true;row.after(host);
                    focusBindingTarget(activeBindingFolder);
                    trigger.setAttribute('aria-expanded','true');
                }
                const ui=window.LightManagerUI;
                const menuStyle={text_only_menu:true,menu_class:ui?.menus?.className};
                const enumD=options=>ui?.formDesign?.enum({...menuStyle,...options})||
                    {type:'select',...options,options:Object.fromEntries(Object.entries(options.options).map(([key,v])=>[key,v?.name||v]))};
                const targets=[],seen=new Set(),eligible=new Set(fixedTarget?[]:[...Group.all,...Outliner.elements]);
                const visit=node=>{
                    if(!node||seen.has(node))return;
                    seen.add(node);if(eligible.has(node))targets.push(node);
                    for(const child of node.children||[])visit(child);
                };
                if(!fixedTarget)for(const node of Outliner.root||[])visit(node);
                for(const node of eligible)visit(node);
                const names=new Map();
                for(const node of targets)names.set(node.name,(names.get(node.name)||0)+1);
                const choices={'':{name:trD('Choose an object…','Elige un objeto…'),condition:()=>false}};
                for(const node of targets){
                    const path=[];
                    for(let parent=node.parent;parent instanceof Group;parent=parent.parent)path.unshift(parent.name);
                    const group=node instanceof Group;
                    const type=group?trD('Group','Grupo'):trD('Element','Elemento');
                    const detail=[...path,type].join(' / ');
                    const name=names.get(node.name)>1?node.name+' · '+detail:node.name;
                    choices[node.uuid]={name,description:detail,icon:group?'folder':'deployed_code'};
                }
                const selectedIds=()=>((Group.multi_selected||[]).length?Group.multi_selected:Outliner.selected).map(g=>g.uuid).filter(id=>Object.hasOwn(choices,id));
                let ids=draft?.ids||selectedIds();
                if(!fixedTarget&&!targets.length)return Blockbench.showQuickMessage(trD('Add a group first','A\u00f1ade un grupo primero'));
                choices.selection={name:trD('Outliner selection','Selección del Outliner'),icon:'my_location',condition:()=>ids.length>1};
                const suggested={checkbox:'visible',texture:'texture',text:'text',color:'color',pose:'pose'};
                const kind=b?.channel.startsWith('uniform.')?'uniform':b?.channel||suggested[def.properties.find(p=>p.id===preferred)?.type]||'';
                const uniform=kind==='uniform'?b?.channel.slice(8):'';
                const variables=Object.fromEntries(def.properties.map(p=>[p.id,p.name]));
                const direct=def.properties.find(p=>b?.expr==='v.'+p.id);
                const custom=':expression',declare=':declare';
                const label=b?(channelsD[kind]||kind)+' / '+nodeName(b.target,b.targetLabel):trD('New binding','Nuevo v\u00ednculo');
                let form;
                const codeD=window.LightManagerUI?.formDesign?.code || (options=>({type:'textarea',...options}));
                const defaults={visible:'checkbox',texture:'texture',text:'text',color:'color',pose:'pose'};
                const controlTypes=['checkbox','number','text','texture','color','pose'];
                const controlNames=Object.fromEntries(controlTypes.map(id=>[id,typesD[id]]));
                const expandedTargets=new Set();let targetTreeOpened=false;
                const formConfig={
                    ...(!fixedTarget?{target:enumD({label:trD('Object','Objeto'),options:choices,value:targetId||(ids.length>1?'selection':ids[0])||'',
                        open_picker:ui?.openOutlinerPicker&&( (anchor,selected,choose,onClose)=>ui.openOutlinerPicker(anchor,{
                            label:trD('Choose scene object','Elegir objeto de escena'),placeholder:trD('Find an object…','Buscar objeto…'),
                            nodes:targets,selected,expanded:expandedTargets,initialized:targetTreeOpened,filter:node=>eligible.has(node),
                            onInitialize:()=>{targetTreeOpened=true;},choose,onClose,
                            extra:ids.length>1?{label:trD('Use Outliner selection','Usar selección del Outliner'),value:'selection'}:null
                        }))})}:{}),
                    kind:enumD({label:trD('What changes','Qué cambia'),options:{'':trD('Choose a property…','Elige una propiedad…'),...channelsD},value:kind}),
                    uniform:{label:'Uniform',value:uniform||'',condition:f=>f.kind==='uniform'},
                    variable:enumD({label:trD('Driven by','Lo controla'),options:{'':trD('Choose a control…','Elige un control…'),...variables,[declare]:trD('New control…','Nuevo control…'),[custom]:trD('Expression\u2026','Expresi\u00f3n\u2026')},value:b?(direct?.id||custom):preferred||''}),
                    controlName:{label:trD('Control name','Nombre del control'),value:'',condition:f=>f.variable===declare},
                    controlType:enumD({label:trD('Control type','Tipo de control'),options:controlNames,value:defaults[kind]||'number',condition:f=>f.variable===declare}),
                    expr:codeD({label:trD('MoLang expression','Expresión MoLang'),language:'molang',compact:true,value:b?.expr||'',height:72,
                        placeholder:'v.show_item && !v.shield',condition:f=>f.variable===custom,
                        valid_status:'',autocompletePortal:true,expandHorizontally:true,
                        autocomplete:(text,position)=>{
                            const channel=form?.form_data.kind.getValue()||kind;
                            const catalog=channel==='texture'?sourceTextureCatalog(Project):null;
                            const result=core.sceneExpressionSuggestions(def,text,position,/^(rotation|position|scale)_/.test(channel),catalog);
                            if(!catalog||!result.some(entry=>entry.textureId))return result;
                            const byId=new Map(catalog.entries.map(entry=>[entry.id,entry.texture]));
                            return result.map(entry=>({...entry,thumbnail:byId.get(entry.textureId)?.img?.src}));
                        },
                        validate:expr=>{
                            if(!expr.trim())return trD('Enter an expression.','Escribe una expresión.');
                            const channel=form?.form_data.kind.getValue()||kind;
                            verifyExpression(def,expr,/^(rotation|position|scale)_/.test(channel),channel==='texture'?sourceTextureCatalog(Project):null);
                        }})
                };
                if(draft)for(const [key,value] of Object.entries(draft.values)){
                    if(Object.hasOwn(formConfig,key))formConfig[key].value=value;
                }
                const commit=v=>{
                    const target=fixedTarget||v.target;
                    if(!target||!v.kind||!v.variable)throw Error(fixedTarget?
                        trD('Choose a property and a control first.','Primero elige una propiedad y un control.'):
                        trD('Choose an object, a property and a control first.','Primero elige un objeto, una propiedad y un control.'));
                    let control;
                    if(v.variable===declare){
                        const name=v.controlName.trim(),base=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
                        if(!base||!controlTypes.includes(v.controlType))throw Error(trD('Enter a control name and type.','Elige un nombre y tipo de control.'));
                        const stem=/^[a-z_]/.test(base)?base:'control_'+base;
                        let id=stem,n=2;
                        while(Object.hasOwn(Object.prototype,id)||Object.hasOwn(variables,id))id=stem+'_'+n++;
                        const value=v.controlType==='number'?(v.kind.startsWith('scale_')?1:0):v.controlType==='checkbox'?true:v.controlType==='color'?'#ffffff':'';
                        control={id,name,type:v.controlType,value};
                    }
                    const expr=v.variable===custom?v.expr.trim():'v.'+(control?.id||v.variable);
                    if(!expr)throw Error(trD('Enter an expression.','Escribe una expresión.'));
                    const next=cloneD(def);
                    if(control)next.properties.push(control);
                    verifyExpression(next,expr,/^(rotation|position|scale)_/.test(v.kind),v.kind==='texture'?sourceTextureCatalog(Project):null);
                    if(v.kind==='uniform'&&!/^[a-zA-Z_]\w*$/.test(v.uniform))throw Error('Uniform');
                    const channel=v.kind==='uniform'?'uniform.'+v.uniform:v.kind;
                    const targets=!fixedTarget&&target==='selection'?ids:[target];
                    if(!targets.length||(!fixedTarget&&targets.some(id=>!bindingNode(id))))throw Error(trD('Select an existing object.','Selecciona un objeto que exista.'));
                    if(targets.some(target=>def.bindings.some((x,i)=>i!==index&&x.target===target&&x.channel===channel)))throw Error(trD('Channel already bound','Canal ya vinculado'));
                    next.bindings.splice(index,b?1:0,...targets.map(target=>({...(b||{}),target,channel,expr})));
                    saveDesign(next);
                };
                host.hidden=false;
                if(!b&&!footer)elD(host,'strong','lf-subsection-title',label);
                if(!fixedTarget){
                    const selection=elD(host,'div','lfd-actions lfd-target-actions');
                    const useTargets=next=>{
                        if(!next.length)return feedback(trD('Select an object in the Outliner first.','Selecciona primero un objeto en el Outliner.'));
                        ids=next;
                        form.form_data.target.setValue(ids.length===1?ids[0]:'selection');form.update();
                        feedback(ids.map(nodeName).join(', '));
                    };
                    const pick=buttonD(selection,'my_location',trD('Use Outliner selection','Tomar selección'),()=>useTargets(selectedIds()));
                    selection.dataset.bindingDrop='target';
                    selection.applyBindingDrop=node=>{if(Object.hasOwn(choices,node.uuid))useTargets([node.uuid]);};
                    pick.title=trD('Select in the Outliner, then click here','Selecciona en el Outliner y pulsa aquí');
                }
                form=new InputForm((window.LightManagerUI?.prepareForm||(x=>x))(formConfig));
                form.node.style.setProperty('padding','0','important');host.append(form.node);
                form.form_data.expr.bar?.removeAttribute('title');
                const utilities=row?elD(host,'div','lfd-actions lfd-binding-utilities'):host;
                buttonD(utilities,'add',trD('New control','Nuevo control'),()=>{
                    createControlFromBindings({index,folderTarget,fixedTarget,original:b,ids:[...ids],values:form.getResult()});
                }).classList.add('lfd-binding-control');
                const texturePicker=buttonD(utilities,'texture',trD('Insert texture','Insertar textura'),()=>{
                    const field=form.form_data.expr,catalog=sourceTextureCatalog(Project);
                    const selection=field.codeSelection?.()||{start:field.input.selectionStart,end:field.input.selectionEnd};
                    const source=field.getValue(),argument=selection.start===selection.end?core.sceneTextureArgument(source,selection.start):null;
                    const insert=entry=>{
                        if(!field.input?.isConnected||source!==field.getValue())return;
                        const range=argument?{start:selection.start-argument.overlap,end:selection.end}:selection;
                        const snippet=argument?argument.insert(entry.id):entry?'texture('+JSON.stringify(entry.id)+')':"''";
                        if(field.replaceCodeSelection)field.replaceCodeSelection(range,snippet);
                        else{field.setValue(source.slice(0,range.start)+snippet+source.slice(range.end));field.change();}
                    };
                    const rows=catalog.entries.map((entry,index)=>({
                        id:'lfd_binding_texture_'+index,name:entry.name+(entry.duplicate?' · '+entry.id.slice(0,10):''),
                        description:entry.id,icon:designTextureThumbnail(entry.texture)||'texture',click:()=>insert(entry)
                    }));
                    // Keep the original-texture shortcut outside argument completion.
                    if(!argument)rows.unshift({id:'lfd_binding_texture_original',name:trD('Use original','Usar original'),icon:'restart_alt',click:()=>insert(null)});
                    if(!rows.length)return;
                    const ids=rows.filter(row=>row.id!=='lfd_binding_texture_original').map(row=>row.id);
                    showDesignMenu(texturePicker,rows,ids.length>8,{dark:true,scrollItems:ids.length>8?ids:[],placeholder:trD('Find a texture','Buscar textura')});
                });
                texturePicker.classList.add('lfd-binding-texture-picker');
                const syncTexturePicker=result=>{texturePicker.hidden=result.kind!=='texture'||result.variable!==custom;};
                syncTexturePicker(form.getResult());
                const foot=elD(host,'div','lfd-actions lfd-binding-footer');
                if(b){
                    buttonD(foot,'delete_outline',trD('Remove binding','Eliminar vínculo'),()=>{
                        if(Project!==project)return;
                        const next=readDesign(),current=next.bindings.findIndex(x=>x.target===b.target&&x.channel===b.channel);
                        if(current<0)return;
                        next.bindings.splice(current,1);
                        saveDesign(next);
                        const panel=designPanel?.inside_vue?.$el;
                        const heading=[...panel?.querySelectorAll('details[data-binding-target]')||[]]
                            .find(node=>!node.hidden&&node.dataset.bindingTarget===b.target)?.firstElementChild;
                        (heading||panel?.querySelector('.lfd-add-binding'))?.focus({preventScroll:true});
                    },true).classList.add('lfd-binding-delete');
                }
                const cancel=buttonD(foot,'close',trD('Cancel','Cancelar'),()=>{closeBindingEditor?.(true);});
                cancel.classList.add('lfd-binding-cancel');
                buttonD(foot,'link',b?trD('Save','Guardar'):trD('Connect','Vincular'),()=>{
                    if(Project!==project)return;
                    try{commit(form.getResult());revealBindingRow(index,anchorTop);}catch(e){feedback(e.message,true);}
                }).classList.add('lfd-create');
                const status=elD(host,'p','lfd-binding-status');status.setAttribute('role','status');
                const feedback=(text,error=false)=>{status.textContent=text;status.classList.toggle('lfd-error',error);status.hidden=!text;};
                feedback(ids.length>1&&form.getResult().target==='selection'?ids.map(nodeName).join(', '):'');
                let prior=form.getResult().kind;
                form.on('change',({result})=>{
                    syncTexturePicker(result);
                    if(result.kind!==prior){
                        prior=result.kind;
                        form.form_data.controlType.setValue(defaults[prior]||'number');
                        form.form_data.expr.validate?.();
                    }
                    feedback(result.target==='selection'?ids.map(nodeName).join(', '):'');
                });
                host.onkeydown=event=>{if(event.key==='Escape'&&!event.defaultPrevented&&!designerMenu){event.stopPropagation();cancel.click();}};
                let stopReveal;
                suspendBindingEditor=()=>{
                    if(pendingKey){
                        const drafts=suspendedBindingDrafts.get(project)||new Map();
                        suspendedBindingDrafts.set(project,drafts);
                        drafts.set(pendingKey,{original:b,ids:[...ids],values:form.getResult()});
                    }
                    closeBindingEditor?.();
                };
                closeBindingEditor=(restore=false)=>{
                    closeBindingEditor=null;suspendBindingEditor=null;activeBindingFolder=null;stopReveal?.();body.style.removeProperty('--lfd-binding-tail');form.delete();
                    if(row){
                        host.remove();trigger.setAttribute('aria-expanded','false');
                        if(restore){if(footer)restoreBindingAnchor(body,footer,anchorTop);else revealBindingRow(index,anchorTop);}
                    }else{
                        host.replaceChildren();host.hidden=true;host.onkeydown=null;
                    }
                };
                if(!row)host.scrollIntoView({block:'nearest'});
                else {
                    if(footer)restoreBindingAnchor(body,footer,footerTop,true,false);
                    let frame,stopScroll;
                    Vue.nextTick(()=>{
                        if(host.isConnected)frame=requestAnimationFrame(()=>{
                            if(host.isConnected)stopScroll=showInlineBindingEditor(body,row,host,!!footer);
                        });
                    });
                    stopReveal=()=>{if(frame)cancelAnimationFrame(frame);stopScroll?.();};
                }
            }
            function showInlineBindingEditor(body,row,editor,fromFooter=false){
                const view=body.getBoundingClientRect(),anchor=row.getBoundingClientRect(),draft=editor.getBoundingClientRect();
                const folder=row.closest('details')?.getBoundingClientRect()||anchor;
                // Prefer the folder heading immediately below search. In long folders, advance only
                // as far as needed to reveal the draft, without scrolling its own row out of sight.
                const folderOffset=folder.top-view.top-5, rowOffset=anchor.top-view.top-5;
                const fit=draft.bottom-view.bottom+8;
                const distance=Math.min(rowOffset,Math.max(fromFooter?0:folderOffset,fit));
                const from=body.scrollTop,to=Math.max(0,from+distance);
                reserveBindingScroll(body,to);
                if(Math.abs(to-from)<1)return;
                if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
                    body.scrollTop=to;return;
                }
                const started=performance.now();
                let frame;
                const stop=()=>{
                    if(frame)cancelAnimationFrame(frame);
                    body.removeEventListener('wheel',stop);
                    body.removeEventListener('pointerdown',stop);
                };
                const move=now=>{
                    if(!editor.isConnected)return stop();
                    const t=Math.min(1,(now-started)/145);
                    body.scrollTop=from+(to-from)*(1-(1-t)**3);
                    if(t<1)frame=requestAnimationFrame(move);else stop();
                };
                body.addEventListener('wheel',stop,{passive:true});
                body.addEventListener('pointerdown',stop);
                frame=requestAnimationFrame(move);
                return stop;
            }
            function revealBindingRow(index,anchorTop){
                if(!Number.isFinite(anchorTop))return;
                const body=designPanel?.inside_vue?.$el?.querySelector('.lfd-body');
                const row=body?.querySelector('[data-binding-index="'+index+'"]');
                if(!row||row.hidden||row.closest('details')?.hidden)return;
                row.closest('details').open=true;
                restoreBindingAnchor(body,row,anchorTop);
            }
            function reserveBindingScroll(body,to){
                const extra=Math.max(0,Math.ceil(to-(body.scrollHeight-body.clientHeight)));
                if(extra){
                    const tail=parseFloat(body.style.getPropertyValue('--lfd-binding-tail'))||0;
                    body.style.setProperty('--lfd-binding-tail',(tail+extra)+'px');
                }
            }
            function restoreBindingAnchor(body,row,anchorTop,reserve=false,focus=true){
                if(!row.isConnected||!Number.isFinite(anchorTop))return;
                const bounds=body.getBoundingClientRect();
                const destination=Math.max(bounds.top+6,Math.min(bounds.bottom-row.offsetHeight-5,anchorTop));
                const to=Math.max(0,body.scrollTop+row.getBoundingClientRect().top-destination);
                if(reserve)reserveBindingScroll(body,to);
                body.scrollTop=to;
                if(focus)(row.matches('button')?row:row.firstElementChild)?.focus({preventScroll:true});
            }
            function textureChoices(model,receiver){
                const items=[['',trD('Original','Original')]];
                for(const [i,t] of (model.textures||[]).entries())items.push([sourceTextureId(t,i),t.name||String(i)]);
                if(receiver)for(const t of Project.textures||[])items.push(['project:'+t.uuid,'↗ '+t.name]);
                return items;
            }
            function importDesignTexture(root,p){
                const receiver=Project;
                Blockbench.import({resource_id:'texture',type:trD('Texture','Textura'),readtype:'image',extensions:Texture.getAllExtensions()},files=>{
                    const f=files?.[0];
                    if(disposed||!f||receiver!==Project||root._lightflowProject!==receiver||!Project.elements.includes(root))return;
                    const existing=Project.textures.find(t=>t.path&&t.path===f.path);
                    const added=[],data=instanceData(root);
                    Undo.initEdit({elements:[root],textures:added});
                    try{
                        const texture=existing||new Texture({name:f.name}).fromFile(f).add(false,true);
                        if(!existing)added.push(texture);
                        root.extend({scene_parameters:JSON.stringify({...data,values:{...data.values,[p.id]:'project:'+texture.uuid}})});
                    }catch(e){Undo.cancelEdit();Blockbench.showQuickMessage(e.message);return;}
                    Undo.finishEdit(designTitle);
                    updateAnimatedTree(root);syncPanel();
                });
            }
            let designerMenu, expandedControls, folderBindingPicker;
            function showDesignMenu(anchor,items,filter=false,style={}){
                designerMenu?.hide();
                const project=Project,ui=window.LightManagerUI,section=style.scrollItems?.length&&ui?.SectionedMenu;
                const search=filter&&!section&&ui?.searchMenu;
                const create=style.dark&&ui?.menus?.create||((...args)=>new Menu(...args));
                const menu=create('lf_scene_design_choices',items,{searchable:filter&&!search&&!section,onClose(){
                    if(style.trackExpanded)anchor.setAttribute('aria-expanded','false');
                    if(designerMenu===menu)designerMenu=null;
                }});
                const guard=rows=>{for(const item of rows){
                    if(!item||typeof item!=='object')continue;
                    if(Array.isArray(item.children))guard(item.children);
                    if(typeof item.click!=='function')continue;
                    const action=item.click;
                    item.click=function(...args){if(!disposed&&project===Project&&anchor.isConnected)return action.apply(this,args);};
                }};
                guard(items);
                designerMenu=menu;menu.node.classList.add('lf-links-choice-menu');
                if(!filter)menu.node.classList.add('lfd-compact-menu');
                if(filter)menu.node.style.width='min(284px, calc(100vw - 20px))';
                if(style.keepFieldFocus)menu.node.addEventListener('mousedown',event=>event.preventDefault());
                menu.open(style.position||anchor);
                if(style.trackExpanded)anchor.setAttribute('aria-expanded',String(Menu.open===menu));
                if(style.grid)ui?.GridMenu?.decorate(menu,{...style.grid,anchor});
                if(section)section.decorate(menu,{anchor,scrollItems:style.scrollItems,height:268,search:filter,placeholder:style.placeholder});
                else if(search)search(menu,Object.fromEntries(items.filter(x=>x.id).map(x=>[x.id,x])),anchor,{labeledSections:true,descriptions:true});
                else if(items.some(item=>Array.isArray(item?.children)))ui?.menus?.fitSubmenus?.(menu,style.submenus);
            }
            function assignBindingFolder(from,to,{paste=false}={}){
                if(!designMode?.selected||designTab!==1||Undo.current_save||(!paste&&from===to))return;
                const node=to&&bindingNode(to);
                if(to&&!node)return;
                const definition=readDesign();
                const clipboard=paste&&designBindingClipboard.get(Project);
                if(paste&&!clipboard)return;
                // Rebind preserves the whole folder; paste parks only the rows it would overwrite.
                const result=core.changeSceneBindingFolder(definition.bindings,{
                    from,to,label:from&&nodeName(from,definition.bindings.find(b=>b.target===from)?.targetLabel),
                    destinationLabel:node?.name,copies:clipboard?.bindings
                });
                if(!result.count)return;
                if(result.bindings.length>2048)return Blockbench.showQuickMessage(trD('Binding limit reached','Límite de vínculos alcanzado'));
                suspendBindingEditor?.();
                const focus=to||result.parked;
                bindingView(Project).open.add(focus);
                if(node)focusBindingTarget(to);
                saveDesign({...definition,bindings:result.bindings});
                if(to&&result.parked)Blockbench.showQuickMessage(trD('Previous bindings kept as unassigned','Los vínculos anteriores quedaron sin asignar'),2700);
                const locate=()=>{
                    const body=designPanel?.inside_vue?.$el?.querySelector('.lfd-body');
                    return {body,folder:[...body?.querySelectorAll('details[data-binding-target]')||[]]
                        .find(item=>item.dataset.bindingTarget===focus)};
                };
                let {body,folder}=locate();
                if(folder?.hidden&&designQuery){
                    designQuery='';renderDesigner();({body,folder}=locate());
                }
                if(folder&&!folder.hidden){
                    const head=folder.firstElementChild,rect=head.getBoundingClientRect(),bounds=body.getBoundingClientRect();
                    if(rect.top<bounds.top||rect.bottom>bounds.bottom)body.scrollTop+=rect.top-bounds.top-5;
                    head.focus({preventScroll:true});
                }
            }
            function copyBindingFolder(from){
                const bindings=readDesign().bindings.filter(binding=>binding.target===from);
                if(!bindings.length)return;
                designBindingClipboard.set(Project,{target:from,bindings:cloneD(bindings)});
                Blockbench.showQuickMessage(trD('Bindings copied','Vínculos copiados'));
            }
            function openBindingFolderPicker(from,anchor,{paste=false}={}){
                const project=Project,picker=window.LightManagerUI?.openOutlinerPicker;
                if(typeof picker!=='function')return Blockbench.showQuickMessage(trD('Drag a new object from the Outliner instead.','Arrastra otro objeto desde el Outliner.'));
                folderBindingPicker?.close();
                const eligible=new Set([...Group.all,...Outliner.elements]);
                folderBindingPicker=picker(anchor,{
                    appearance:'theme',label:paste?trD('Paste bindings to object','Pegar vínculos en un objeto'):trD('Move bindings to object','Mover vínculos a un objeto'),
                    placeholder:trD('Find an object.','Buscar objeto.'),nodes:[...(Outliner.root||[]),...eligible],
                    filter:node=>eligible.has(node),selected:from,
                    choose:to=>{if(Project===project&&anchor.isConnected)assignBindingFolder(from,to,{paste});},
                    onClose:()=>{folderBindingPicker=null;}
                });
            }
            function removeBindingFolder(target){
                const definition=readDesign(),bindings=definition.bindings.filter(binding=>binding.target!==target);
                if(bindings.length===definition.bindings.length)return;
                suspendBindingEditor?.();
                saveDesign({...definition,bindings});
                designPanel?.inside_vue?.$el?.querySelector('.lfd-add-binding')?.focus({preventScroll:true});
            }
            function designTextureThumbnail(texture,sourceUrl){
                const url=texture?.img?.src||sourceUrl;
                if(!url)return null;
                const img=document.createElement('img');img.className='icon';
                img.src=url;img.alt='';return img;
            }
            function textureField(field,input,p,model,state,value,change){
                const receiver=model!==Project;
                const textures=model.textures||[];
                const thumb=(texture,source)=>designTextureThumbnail(texture,source&&texture&&getTextureSource(texture,state.result.path));
                const active=value.startsWith('project:')?Project.textures.find(t=>'project:'+t.uuid===value):
                    textures.find((t,i)=>sourceTextureId(t,i)===value);
                const fallback=textures.find(t=>t.name===p.original);
                const shown=active||(!value&&fallback);
                const title=shown?.name||(value?trD('Missing texture','Falta textura'):trD('Original','Original'));
                const pick=buttonD(field,'texture',title,()=>{
                    const items=[{id:'default',name:trD('Use original','Usar original'),marked:!value,icon:'restart_alt',click:()=>change(p,'')}];
                    const add=(list,source)=>{
                        if(!list.length)return;
                        items.push(new MenuSeparator(source?'source':'local',t(source?'linked_project_textures':'current_project_textures')));
                        for(const [i,tex] of list.entries()){
                            const id=source?sourceTextureId(tex,i):'project:'+tex.uuid;
                            items.push({id,marked:value===id,name:tex.name||String(i),icon:thumb(tex,receiver&&source)||'texture',click:()=>change(p,id)});
                        }
                    };
                    if(receiver)add(Project.textures||[],false);
                    add(textures,true);
                    const ids=items.slice(1).flatMap(item=>item instanceof MenuSeparator?[]:[item.id]);
                    showDesignMenu(pick,items,ids.length>8,{dark:true,scrollItems:ids.length>8?ids:[],placeholder:trD('Find a texture','Buscar textura')});
                });
                input.hidden=true;input.tabIndex=-1;
                field.insertBefore(pick,input);pick.className='lfd-swatch';pick.disabled=input.disabled;
                const img=thumb(shown,receiver&&!value.startsWith('project:'));
                if(img)pick.firstChild.replaceWith(img);
                elD(pick,'i','fas fa-caret-down lf-menu-caret').setAttribute('aria-hidden','true');
                pick.title=p.name+' · '+title;
            }
            function expandDesign(root){
                if(expandedControls)expandedControls.close();
                const project=Project,card=elD(document.body,'section','lfd-float lfd-ui');
                card.setAttribute('role','dialog');card.setAttribute('aria-label',root.name);
                const head=elD(card,'div','lfd-float-head');
                elD(head,'i','material-icons','tune');elD(head,'strong','',root.name);
                const close=()=>{
                    disposeDesignNumbers(card);card.remove();expandedControls=null;
                    document.removeEventListener('keydown',escape,true);
                };
                const escape=e=>{
                    if(e.key==='Escape'&&!Dialog.open&&!Menu.open){e.stopPropagation();close();}
                };
                document.addEventListener('keydown',escape,true);
                buttonD(head,'close',trD('Close','Cerrar'),close,true);
                head.onpointerdown=e=>{
                    if(e.target.closest('button'))return;
                    const x=e.clientX-card.offsetLeft,y=e.clientY-card.offsetTop;
                    head.setPointerCapture(e.pointerId);
                    head.onpointermove=event=>{
                        card.style.left=Math.max(0,Math.min(innerWidth-card.offsetWidth,event.clientX-x))+'px';
                        card.style.top=Math.max(0,Math.min(innerHeight-42,event.clientY-y))+'px';card.style.right='auto';
                    };
                    head.onlostpointercapture=()=>{head.onpointermove=null;};
                };
                const body=elD(card,'div','lfd-float-body');
                expandedControls={root,project,body,close};
                renderReceiver(body,root);
            }
            function designSearch(bar,placeholder,handler){
                if(window.LightManagerUI?.formDesign?.search&&typeof FormElement!=='undefined'&&FormElement.types?.panel_search){
                    const form={form_data:{},updateValues:()=>{designQuery=field.getValue();handler();}};
                    const field=new FormElement.types.panel_search('lf_designer_query',LightManagerUI.formDesign.search({
                        query_only:true,compact_toolbar:true,value:designQuery,placeholder:'Search'
                    }),form);
                    form.form_data[field.id]=field;
                    const mount=elD(bar,'div','lfd-search-mount');
                    field.build(mount);field.setup();
                    field.input.setAttribute('aria-label',placeholder);
                    return field.input;
                }
                const wrap=elD(bar,'div','lfd-search');elD(wrap,'i','material-icons','search');
                const search=elD(wrap,'input');search.type='search';search.placeholder=placeholder;search.value=designQuery;
                search.oninput=()=>{designQuery=search.value;handler();};
                return search;
            }
            function filterControls(host){
                const q=designQuery.trim().toLowerCase();
                for(const section of host.querySelectorAll('details')){
                    let matches=0;
                    for(const row of section.querySelectorAll('.lfd-row')){
                        row.hidden=!(section.dataset.sectionLabel+' '+row.dataset.property+' '+row.querySelector('label').textContent).toLowerCase().includes(q);
                        if(!row.hidden)matches++;
                    }
                    const namedEmpty=section.dataset.section!==''&&!section.querySelector('.lfd-row');
                    section.hidden=matches===0&&!(namedEmpty&&section.dataset.sectionLabel.toLowerCase().includes(q));
                    section.open=!!(q&&matches)||!designControlFolders.get(Project)?.has(section.dataset.section);
                }
            }
            function editControlSection(def,section){
                const layout=core.sceneControlSections(def),sections=layout.sections.filter(item=>item.id);
                if(!section&&sections.length>=256)return;
                dialogD(section?trD('Rename section','Renombrar sección'):trD('New section','Nueva sección'),{
                    name:{label:trD('Name','Nombre'),value:section?.name||''}
                },values=>{
                    const name=String(values.name||'').trim();
                    if(!name||name.length>48)throw Error(trD('Use a name between 1 and 48 characters.','Usa un nombre de 1 a 48 caracteres.'));
                    if(sections.some(item=>item.id!==section?.id&&item.name.toLowerCase()===name.toLowerCase()))
                        throw Error(trD('A section already uses that name.','Ya hay una sección con ese nombre.'));
                    if(section){
                        const edited=sections.find(item=>item.id===section.id);
                        edited.name=name;
                        for(const p of def.properties)if(layout.byControl.get(p.id)===edited.id)core.setSceneControlSection(p,edited);
                    }else{
                        sections.push(core.sceneControlSection('section_'+guid(),name));
                    }
                    def.control_sections=sections;
                    designQuery='';
                    saveDesign(def);
                });
            }
            function controlSectionActions(head,section,def,layout){
                if(!section.id)return;
                const sections=layout.sections.filter(item=>item.id),index=sections.findIndex(item=>item.id===section.id);
                const move=step=>{
                    [sections[index],sections[index+step]]=[sections[index+step],sections[index]];
                    def.control_sections=sections;saveDesign(def);
                };
                const owner=Project;
                const setIcon=icon=>{
                    if(disposed||Project!==owner||!head.isConnected)return;
                    const next=core.normalizeSceneSectionIcon(icon);
                    if(icon&&!next){
                        Blockbench.showQuickMessage(trD('Use an icon name, for example star or lightflow:rendercraft.','Usa un nombre de icono, por ejemplo star o lightflow:rendercraft.'));
                        return;
                    }
                    if(next===sections[index].icon)return;
                    sections[index].icon=next;def.control_sections=sections;saveDesign(def);
                };
                const icons=[
                    ['person',trD('Character','Personaje')],['accessibility_new',trD('Pose','Pose')],
                    ['checkroom',trD('Clothing','Vestuario')],['back_hand',trD('Hand','Mano')],
                    ['shield',trD('Shield','Escudo')],['inventory_2',trD('Items','Objetos')],
                    ['handyman',trD('Tools','Herramientas')],['visibility',trD('Visibility','Visibilidad')],
                    ['title',trD('Text','Texto')],['palette',trD('Color','Color')],
                    ['lightbulb',trD('Light','Luz')],['movie',trD('Animation','Animación')],
                    ['tune',trD('Controls','Controles')],['star',trD('Star','Estrella')]
                ].map(([icon,label])=>({id:icon,icon,label}));
                const more=buttonD(head,'more_horiz',trD('Section options: ','Opciones de sección: ')+section.name,event=>{
                    event.preventDefault();event.stopPropagation();
                    const grid=window.LightManagerUI?.GridMenu,iconEditors=new Map();
                    const none={id:'lfd_section_icon_none',icon:'do_not_disturb_on',marked:!section.icon,
                        name:grid?'\u00a0':trD('No icon','Sin icono'),description:trD('No icon','Sin icono'),click:()=>setIcon('')};
                    const options=grid?grid.iconItems(iconEditors,{
                        id:'lfd_section_icon',options:icons,value:section.icon,
                        label:trD('Custom icon','Icono personalizado'),apply:setIcon
                    }):icons.map(({id,icon,label})=>({id:'lfd_section_icon_'+id,icon,name:label,marked:icon===section.icon,click:()=>setIcon(icon)}));
                    showDesignMenu(more,[
                        {id:'lfd_section_add_control',icon:'add',name:trD('Add control here','Nuevo control aquí'),click:()=>editProperty(def,def.properties.length,undefined,section.id)},
                        {id:'lfd_section_rename',icon:'edit',name:trD('Rename','Renombrar'),click:()=>editControlSection(def,section)},
                        {id:'lfd_section_icon',icon:'interests',name:trD('Change icon…','Cambiar icono…'),children:grid?[...options.slice(0,-1),none,options.at(-1)]:[none,...options]},
                        '_',
                        ...index>0?[{id:'lfd_section_up',icon:'arrow_upward',name:trD('Move up','Subir'),click:()=>move(-1)}]:[],
                        ...index<sections.length-1?[{id:'lfd_section_down',icon:'arrow_downward',name:trD('Move down','Bajar'),click:()=>move(1)}]:[],
                        {id:'lfd_section_remove',icon:'folder_off',name:trD('Remove section (keep controls)','Quitar sección (conservar controles)'),click:()=>{
                            for(const p of def.properties)if(layout.byControl.get(p.id)===section.id)core.setSceneControlSection(p,null);
                            def.control_sections=sections.filter(item=>item.id!==section.id);saveDesign(def);
                        }}
                    ],false,{grid:grid?{
                        itemSelector:'li[menu_item^="lfd_section_icon_"]',columns:5,maxColumns:5,cellSize:32,padding:5,refined:true,iconEditors
                    }:null});
                },true);
                more.classList.add('lfd-section-more');
            }
            function propertyActions(row,p,def,layout){
                const i=def.properties.indexOf(p),edit=()=>editProperty(def,i);
                const sectionId=layout.byControl.get(p.id);
                const siblings=def.properties.filter(item=>layout.byControl.get(item.id)===sectionId);
                const siblingIndex=siblings.indexOf(p);
                const move=step=>{const j=def.properties.indexOf(siblings[siblingIndex+step]);[def.properties[i],def.properties[j]]=[def.properties[j],def.properties[i]];saveDesign(def);};
                const destinations=layout.sections.filter(item=>item.id&&item.id!==sectionId);
                if(sectionId)destinations.push({id:'',name:trD('No section','Sin sección')});
                const moveTo=section=>{
                    def.control_sections=layout.sections.filter(item=>item.id);
                    core.setSceneControlSection(p,section);
                    designControlFolders.get(Project)?.delete(section.id);
                    saveDesign(def);
                };
                const remove=()=>{
                    const used=new RegExp('\\bv\\.'+p.id+'\\b');
                    if(def.bindings.some(b=>used.test(b.expr))||def.properties.some(other=>other!==p&&(used.test(other.show)||used.test(other.enabled))))
                        return Blockbench.showQuickMessage(trD('Still in use · ','Aún en uso · ')+'v.'+p.id);
                    def.properties.splice(i,1);saveDesign(def);
                };
                const menu=()=>showDesignMenu(more,[
                    {icon:'edit',name:trD('Edit','Editar')+' · v.'+p.id,click:edit},
                    {icon:'link',name:trD('Connect…','Vincular…'),click:()=>editBinding(def,def.bindings.length,p.id)},
                    {icon:'account_tree',name:trD('Show bindings','Ver vínculos'),click:()=>{designTab=1;designQuery='v.'+p.id;renderDesigner();}},
                    '_',
                    ...destinations.length?[{id:'lfd_move_control_section',icon:'drive_file_move',name:trD('Move to section','Mover a sección'),children:destinations.map((section,index)=>({
                        id:'lfd_move_control_section_'+index,icon:section.icon||'folder_open',name:section.name,click:()=>moveTo(section)
                    }))}]:[],
                    ...siblingIndex>0?[{icon:'arrow_upward',name:trD('Move up','Subir'),click:()=>move(-1)}]:[],
                    ...siblingIndex<siblings.length-1?[{icon:'arrow_downward',name:trD('Move down','Bajar'),click:()=>move(1)}]:[],
                    {icon:'delete',name:trD('Remove','Eliminar'),click:remove}
                ],false,{submenus:{lfd_move_control_section:{anchor:more,height:288,placeholder:trD('Find a section','Buscar sección')}}});
                const more=buttonD(row,'more_horiz',p.name+' · v.'+p.id,menu,true);
                more.classList.add('lfd-more');
                row.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();menu();};
                const label=row.querySelector('label');
                label.onclick=edit;label.draggable=true;
                label.classList.add('lfd-control-drag');
                label.title=trD('Click to edit or drag to move','Haz clic para editar o arrastra para mover');
            }
            function bindControlLayoutDrag(list){
                const owner=Project;
                const zone=elD(list,'div','lfd-ungroup-drop',trD('Drop here to remove from a section','Suelta aquí para sacar de la sección'));
                zone.hidden=true;
                let source,marked,edge;
                const mark=(node,nextEdge)=>{
                    if(marked===node&&edge===nextEdge)return;
                    marked?.removeAttribute('data-lfd-drop');
                    marked=node;edge=nextEdge;
                    if(marked)marked.dataset.lfdDrop=edge;
                };
                const clear=()=>{source=null;zone.hidden=true;mark(null,'');};
                const sectionId=node=>node.closest('details[data-section]')?.dataset.section;
                const targetFor=event=>{
                    const el=event.target;
                    if(!el?.closest)return null;
                    const section=el.closest('details[data-section]');
                    const row=el.closest('.lfd-row[data-property]');
                    if(source.kind==='control'&&(zone.contains(el)||el===list))
                        return {kind:'section',id:'',node:zone,edge:'into'};
                    if(source.kind==='control'&&row&&list.contains(row)){
                        const bounds=row.getBoundingClientRect();
                        return {kind:'control',id:row.dataset.property,node:row,edge:event.clientY>=bounds.y+bounds.height/2?'after':'before'};
                    }
                    if(!section||!list.contains(section))return null;
                    if(source.kind==='section'&&!section.dataset.section)return null;
                    const bounds=(el.closest('summary')||section).getBoundingClientRect();
                    return {kind:'section',id:section.dataset.section,node:section,
                        edge:source.kind==='control'?'into':event.clientY>=bounds.y+bounds.height/2?'after':'before'};
                };
                list.addEventListener('dragstart',event=>{
                    const handle=event.target.closest?.('.lfd-section-drag,.lfd-control-drag');
                    if(!handle||!event.dataTransfer||Project!==owner)return;
                    source=handle.classList.contains('lfd-section-drag')?
                        {kind:'section',id:sectionId(handle)}:{kind:'control',id:handle.closest('.lfd-row')?.dataset.property};
                    if(!source.id){clear();event.preventDefault();return;}
                    event.dataTransfer.setData('application/x-lightflow-control-layout',source.id);
                    event.dataTransfer.effectAllowed='move';
                    zone.hidden=source.kind!=='control';
                });
                list.addEventListener('dragover',event=>{
                    if(!source||Project!==owner)return;
                    const target=targetFor(event);
                    if(!target||source.kind===target.kind&&source.id===target.id){mark(null,'');return;}
                    event.preventDefault();
                    event.dataTransfer.dropEffect='move';
                    mark(target.node,target.edge);
                });
                list.addEventListener('dragleave',event=>{if(!list.contains(event.relatedTarget))mark(null,'');});
                list.addEventListener('dragend',clear);
                list.addEventListener('drop',event=>{
                    if(!source||Project!==owner)return clear();
                    const target=targetFor(event);
                    if(!target)return clear();
                    event.preventDefault();event.stopPropagation();
                    const next=core.moveSceneControlLayout(readDesign(),source,target,target.edge==='after');
                    clear();
                    if(!next)return;
                    if(target.kind==='section')designControlFolders.get(owner)?.delete(target.id);
                    saveDesign(next);
                });
            }
            function disposeDesignNumbers(host){
                host?.querySelectorAll('.lfd-exact-control').forEach(node=>node._designNumber?.dispose());
            }
            function restoreDesignFieldFocus(host,id,selector){
                const row=host.querySelector('[data-property="'+id+'"]');
                const requested=row?.querySelector(selector);
                const available=requested&&!requested.disabled&&requested.getAttribute('aria-disabled')!=='true';
                const fallback=row?.querySelector('.lfd-exact:not(:disabled),.lfd-choice:not(:disabled),.lfd-field :is(input,textarea):not(:disabled)');
                (available?requested:fallback)?.focus({preventScroll:true});
            }
            function drawControls(host,model,state,change,extras,defaults=false,definition=state.def){
                const sections=new Map(),visible=state.controls.filter(entry=>defaults||entry.show);
                const layout=core.sceneControlSections(definition||{properties:visible.map(entry=>entry.p)});
                const counts=new Map();
                for(const {p} of visible){const id=layout.byControl.get(p.id)??'';counts.set(id,(counts.get(id)||0)+1);}
                const closed=new Set([...host.querySelectorAll('details:not([open])')].map(d=>d.dataset.section));
                disposeDesignNumbers(host);host.replaceChildren();
                for(const section of layout.sections){
                    const count=counts.get(section.id)||0;
                    if(!count&&(!defaults||!section.id))continue;
                    const title=section.name||trD('Properties','Propiedades');
                    const d=elD(host,'details','lf-native-disclosure lf-panel-disclosure lf-disclosure-controls');
                    d.classList.add('lfd-control-section');
                    d.dataset.section=section.id;d.dataset.sectionLabel=title;d.open=!closed.has(section.id);
                    const head=elD(d,'summary');
                    elD(head,'i','material-icons lfd-folder-caret','chevron_right').setAttribute('aria-hidden','true');
                    if(section.icon){
                        const icon=Blockbench.getIconNode(section.icon);
                        icon.classList.add('lfd-section-icon');icon.setAttribute('aria-hidden','true');head.append(icon);
                    }
                    elD(head,'span','lf-subsection-title',title).title=title;
                    elD(head,'small','',count);
                    if(defaults&&definition){
                        if(section.id){
                            const grip=elD(head,'i','material-icons lfd-section-drag','drag_indicator');
                            grip.draggable=true;grip.setAttribute('aria-hidden','true');
                            grip.title=trD('Drag to reorder the section','Arrastra para ordenar la sección');
                            grip.onclick=event=>{event.preventDefault();event.stopPropagation();};
                        }
                        controlSectionActions(head,section,definition,layout);
                    }
                    sections.set(section.id,d);
                }
                for(const {p,enabled} of visible){
                    const row=elD(sections.get(layout.byControl.get(p.id)??''),'div','lfd-row');
                    row.dataset.property=p.id;
                    const label=elD(row,'label','',p.name);
                    row.title=!enabled&&p.enabled&&!defaults?trD('Enabled when ','Se habilita si ')+p.enabled:p.hint||'v.'+p.id;
                    const field=elD(row,'div','lfd-field');
                    if(!defaults&&!enabled&&p.enabled)label.title=row.title;
                    const value=state.values[p.id];
                    const resetValue=core.normalizeSceneControlValue(p,p.value);
                    const live=v=>change.live?.(p,v);
                    if(change.reset){
                        const openReset=e=>{
                            const input=field.querySelector('input,select,textarea');
                            let draft=value;
                            if(input&&['text','color'].includes(p.type))draft=input.value;
                            if(input&&['number','slider'].includes(p.type)){
                                const raw=(field.querySelector('input.lfd-exact:focus')||input).value;
                                if(raw.trim()&&Number.isFinite(Number(raw)))draft=Number(raw);
                            }
                            const available=change.canReset?.(p,draft,resetValue)??!Object.is(core.normalizeSceneControlValue(p,draft),resetValue);
                            if(!available)return;
                            e.preventDefault();e.stopPropagation();
                            const panel=host.closest('.lfd-editor')||host;
                            const viaKeyboard=e.type==='keydown'||!e.button;
                            showDesignMenu(row,[{
                                id:'lfd_reset_property',icon:'replay',name:trD('Reset to default','Restablecer valor'),
                                click:()=>{
                                    // Removing a focused textarea can dispatch its pending change on blur.
                                    // A reset must discard that draft instead of committing it again.
                                    const commit=input?.matches('textarea')?input.onchange:null;
                                    if(commit)input.onchange=null;
                                    try{change.reset(p);}
                                    finally{if(commit&&input.isConnected)input.onchange=commit;}
                                    if(viaKeyboard)restoreDesignFieldFocus(panel,p.id,'.lfd-exact:not(:disabled),.lfd-choice:not(:disabled),.lfd-field :is(input,textarea):not(:disabled)');
                                }
                            }],false,{position:viaKeyboard?row:e,keepFieldFocus:true});
                        };
                        row.addEventListener('contextmenu',openReset);
                        row.addEventListener('keydown',e=>{
                            if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10'))openReset(e);
                        });
                    }
                    if(p.type==='number'){
                        const number=window.LightManagerUI?.controls?.createInlineNumberField?.({
                            label:p.name,value,unbounded:true,step:1,disabled:!defaults&&!enabled,
                            onCommit:v=>{if(v!==value)change(p,v);}
                        });
                        if(number){
                            number.input.classList.add('lfd-exact');
                            number.input.inputMode='decimal';
                            number.node.classList.add('lfd-exact-control','lfd-number-control','lf-controls');
                            number.node._designNumber=number;
                            field.append(number.node);
                            label.onclick=()=>number.input.focus();
                            if(extras)extras(row,p,layout);
                            continue;
                        }
                    }
                    const choice=['texture','pose','select'].includes(p.type);
                    const multiline=p.type==='text';
                    const input=elD(field,choice?'select':multiline?'textarea':'input');
                    const sizeText=()=>{
                        // Older Electron versions fall back to native rows. Modern ones also size to wrapped lines.
                        input.rows=Math.min(4,input.value.split('\n').length);
                    };
                    if(multiline){input.classList.add('lfd-text-value');input.maxLength=4096;}
                    input.setAttribute('aria-label',p.name);input.disabled=!defaults&&!enabled;
                    label.onclick=()=>input.focus();
                    let poseChoices;
                    if(choice){
                        const items=p.type==='texture'?textureChoices(model,model!==Project):p.type==='pose'?
                            [['',trD('No pose','Sin pose')],...(window.LightflowSkinPoses?.read(model).poses||[]).map(x=>[x.id,x.name])]:
                            (p.options||[]).map(x=>[x,x]);
                        if(p.type==='pose')poseChoices=items.map(([id])=>id);
                        for(const [id,name] of items)input.add(new Option(name,id));
                        if(p.type==='texture'&&change.importTexture){
                            const upload=buttonD(field,'file_upload',trD('Import texture…','Importar textura…'),()=>change.importTexture(p),true);
                            upload.disabled=input.disabled;
                        }
                        if(!items.some(([id])=>id===value))input.add(new Option('⚠ '+value,value));
                    }else if(!multiline)input.type=p.type==='slider'?'range':['checkbox','color','number'].includes(p.type)?p.type:'text';
                    if(p.type==='checkbox')input.checked=value;else input.value=value;
                    if(p.type==='slider'){
                        row.classList.add('lfd-slider-row');
                        input.classList.add('lf-slider-track');
                        input.min=p.min;input.max=p.max;input.step=p.step;input.value=value;
                        const exact=window.LightManagerUI?.controls?.createInlineNumberField?.({
                            label:p.name,min:+p.min,max:+p.max,step:+p.step,value,disabled:input.disabled,
                            onCommit:v=>{if(v!==+input.value)change(p,v);}
                        });
                        if(exact){
                            exact.input.classList.add('lfd-exact');exact.input.inputMode='decimal';
                            exact.node.classList.add('lfd-exact-control','lf-controls');exact.node._designNumber=exact;
                            field.append(exact.node);
                        }else{
                            const number=elD(field,'input','lfd-exact lfd-exact-control');
                            number.type='number';number.disabled=input.disabled;number.setAttribute('aria-label',p.name);
                            for(const key of ['min','max','step','value'])number[key]=input[key];
                            number.onchange=()=>{if(Number.isFinite(number.valueAsNumber))change(p,Math.min(+p.max,Math.max(+p.min,+number.value)));};
                        }
                        const captions=new Map((Array.isArray(p.snap_points)?p.snap_points.slice(0,12):[]).map(designSnapCaption).filter(Boolean).map(mark=>[mark.value,mark]));
                        const marks=designSnapValues([...captions.keys()],+p.min,+p.max,+p.step);
                        const markButtons=[];
                        let magnet=false;
                        const updateMarks=()=>markButtons.forEach(([point,button])=>{
                            const selected=point===+input.value;button.classList.toggle('selected',selected);
                            button.setAttribute('aria-pressed',String(selected));
                        });
                        if(marks.length){
                            const group=elD(field,'div','lfd-snap-points light_manager_marked_slider');
                            const list=elD(group,'div','light_manager_slider_marks');
                            list.setAttribute('aria-label',trD('Snap points','Puntos de ajuste'));list.setAttribute('role','group');
                            const choose=point=>{if(point!==+input.value)change(p,point);};
                            for(const [index,point] of marks.entries()){
                                const {icon,label}=captions.get(point);
                                const button=elD(list,'button','light_manager_slider_mark');
                                button.type='button';button.disabled=input.disabled;
                                button.title=label?label+' · '+point:icon?icon+' · '+point:String(point);
                                button.setAttribute('aria-label',button.title);
                                if(icon){const glyph=Blockbench.getIconNode(icon);glyph.setAttribute('aria-hidden','true');button.append(glyph);}
                                else {
                                    const caption=elD(button,'span','lfd-mark-label',label||String(point));
                                    const gap=Math.min(point-(marks[index-1]??-Infinity),(marks[index+1]??Infinity)-point);
                                    if(Number.isFinite(gap))caption.style.maxInlineSize='clamp(12px, calc('+100*gap/(p.max-p.min)+'cqw - 16px), 76px)';
                                }
                                const position=100*(point-p.min)/(p.max-p.min);
                                button.style.left=position+'%';if(position<7||position>93)button.classList.add(position<7?'lfd-mark-start':'lfd-mark-end');
                                button.onclick=()=>choose(point);markButtons.push([point,button]);
                            }
                            updateMarks();
                            input.title=trD('Alt + drag snaps to a point. Alt + arrows jumps between points.','Alt al arrastrar ajusta a un punto. Alt + flechas salta entre ellos.');
                            const arm=e=>{magnet=!!(e.buttons&1)&&e.altKey;};
                            input.addEventListener('pointerdown',arm);input.addEventListener('pointermove',arm);
                            for(const event of ['pointerup','pointercancel','blur'])input.addEventListener(event,()=>{magnet=false;});
                            input.addEventListener('keydown',event=>{
                                magnet=false;
                                if(!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
                                event.preventDefault();event.stopPropagation();
                                const current=+input.value;
                                const point=event.key==='ArrowRight'?marks.find(n=>n>current):marks.findLast(n=>n<current);
                                if(point!==undefined)choose(point);
                            });
                        }
                        input.oninput=()=>{
                            if(magnet&&marks.length){const raw=+input.value;input.value=marks.reduce((a,b)=>Math.abs(b-raw)<Math.abs(a-raw)?b:a);}
                            updateMarks();
                            if(exact)exact.setValue(+input.value);else field.querySelector('.lfd-exact').value=input.value;
                            live(+input.value);
                        };
                    }
                    if(multiline){
                        sizeText();
                        input.oninput=()=>{sizeText();live(input.value);};
                    }
                    if(p.type==='color')input.oninput=()=>live(input.value);
                    if(p.type==='number')input.step='any';
                    if(p.type==='slider')input.onpointercancel=()=>live(value);
                    input.onchange=()=>{
                        const next=p.type==='checkbox'?input.checked:['slider','number'].includes(p.type)?+input.value:
                            multiline?core.normalizeSceneControlValue(p,input.value):input.value;
                        if(!multiline||next!==value)change(p,next);
                    };
                    if(p.type==='texture')textureField(field,input,p,model,state,value,change);
                    if(p.type==='checkbox'){
                        const toggle=elD(field,'label','lfd-switch');toggle.append(input);elD(toggle,'span');
                    }
                    if(p.type==='select'||p.type==='pose'){
                        const menuUI=window.LightManagerUI?.menus;
                        const choose=next=>{
                            if(input.disabled||next===value)return false;
                            change(p,next);
                            return true;
                        };
                        const items=[...input.options].map((option,i)=>({
                            id:'choice_'+i,name:option.text,icon:null,marked:option.selected,
                            click:()=>choose(option.value)
                        }));
                        const trigger=elD(field,'button','lfd-choice');
                        trigger.type='button';trigger.disabled=input.disabled;
                        trigger.setAttribute('aria-haspopup','menu');trigger.setAttribute('aria-expanded','false');
                        const title=input.selectedOptions[0]?.text||String(value);
                        trigger.setAttribute('aria-label',p.name+': '+title);
                        elD(trigger,'span','',title);
                        const caret=menuUI?.caret?.()||elD(trigger,'i','fas fa-caret-down lf-menu-caret');
                        caret.setAttribute('aria-hidden','true');trigger.append(caret);
                        trigger.onclick=()=>showDesignMenu(trigger,items,items.length>8,{dark:true,trackExpanded:true,
                            scrollItems:items.length>8?items.map(item=>item.id):[]});
                        if(p.type==='pose'){
                            // Unknown IDs are retained for display, but are not valid choices for wheel navigation.
                            const choices=poseChoices;
                            if(menuUI?.bindWheelCycle?.(trigger,{
                                enabled:choices.length>1,
                                step:direction=>{
                                    const next=menuUI.adjacentValue(choices,value,direction);
                                    return next!==undefined&&choose(next);
                                }
                            }))trigger.title=trD('Ctrl + scroll to cycle','Ctrl + rueda para recorrer');
                        }
                        label.onclick=()=>trigger.focus();input.remove();
                    }
                    if(extras)extras(row,p,layout);
                }
                if(state.errors.length)elD(host,'small','lfd-error',state.errors.join(' · '));
            }
            function setParameters(root,data){
                if(!root||root._lightflowProject!==Project||disposed)return;
                edit(root,{scene_parameters:JSON.stringify(data)},designTitle);
                updateAnimatedTree(root);syncPanel();
                window.ShaderEngine?.requestPreviewRender?.({cause:'scene_link_parameters'});
            }
            function renderReceiver(host,root){
                if(!host||disposed)return;
                if(expandedControls&&host!==expandedControls.body){
                    if(Project!==expandedControls.project||root!==expandedControls.root)expandedControls.close();
                    else renderReceiver(expandedControls.body,root);
                }
                const state=designs.get(root);
                if(!state?.controls.length){disposeDesignNumbers(host);host.replaceChildren();delete host._state;delete host._controlRoot;return;}
                if(host._state===state&&host._controlAnimate===!!Modes.animate)return;
                host._controlAnimate=!!Modes.animate;
                const active=document.activeElement;
                const focusSelector=active?.matches('.lfd-number-control input')?'.lfd-number-control input':null;
                const focusId=focusSelector&&host._controlRoot===root&&host.contains(active)
                    ?active.closest('[data-property]')?.dataset.property:null;
                host._state=state;host._controlRoot=root;
                const data=instanceData(root),model=state.result.model;
                const change=(p,v)=>{const current=instanceData(root);setParameters(root,{...current,values:{...current.values,[p.id]:v}});};
                change.canReset=(p,draft,initial)=>{
                    const authored=data.values||{};
                    const value=Object.is(draft,state.values[p.id])?
                        (Object.hasOwn(authored,p.id)?authored[p.id]:p.value):draft;
                    return !Object.is(core.normalizeSceneControlValue(p,value),initial);
                };
                change.reset=p=>{
                    const current=instanceData(root),values={...current.values};
                    if(!Object.hasOwn(values,p.id)){
                        // No stored override: discard only the in-progress field draft.
                        updateAnimatedTree(root);host._state=null;renderReceiver(host,root);return;
                    }
                    delete values[p.id];setParameters(root,{...current,values});
                };
                change.importTexture=p=>importDesignTexture(root,p);
                change.live=(p,v)=>{
                    if(state!==designs.get(root)||!root.mesh)return;
                    const sample=core.sceneValues(state.def,{...state.values,[p.id]:v},state.time,{},undefined,undefined,sourceTextureCatalog(model));
                    applyPoseRules(sample,state.result.manifest.groups,model,root._lightflowEulerOrder||'ZYX');
                    const stored=state.targets;
                    state.targets=sample.targets;
                    try{updateAnimatedTree(root);}finally{state.targets=stored;}
                };
                drawControls(host,model,state,change);
                const actions=elD(host,'div','lfd-actions lfd-tools');
                host.prepend(actions);
                const scope=elD(actions,'span','lfd-instance-scope',trD('This copy','Esta copia'));
                scope.title=trD('Changes affect only this instance, not the source. Right-click a control to reset it.',
                    'Los cambios solo afectan a esta instancia, no al origen. Haz clic derecho en un control para restablecerlo.');
                buttonD(actions,'bookmarks',trD('Presets','Preajustes'),e=>{
                    const presets=Array.isArray(data.presets)?data.presets:[];
                    const items=presets.map((item,i)=>({name:item.name,icon:'bookmark',click:()=>setParameters(root,{...data,values:item.values}),children:[
                        {name:trD('Remove','Eliminar'),icon:'delete',click:()=>setParameters(root,{...data,presets:presets.filter((_,j)=>j!==i)})}
                    ]}));
                    if(items.length)items.push('_');
                    items.push({name:trD('Save preset…','Guardar ajuste…'),icon:'add',click:()=>dialogD(trD('Preset','Ajuste'),{name:{label:trD('Name','Nombre')}},v=>{
                        if(v.name.trim())setParameters(root,{...data,presets:[...presets,{name:v.name,values:state.values}]});
                    })});
                    showDesignMenu(e.currentTarget,items,false,{trackExpanded:true});
                },true).setAttribute('aria-haspopup','menu');
                if(Modes.animate)buttonD(actions,'add',trD('Add property keyframe','Añadir fotograma de propiedad'),
                    event=>openScenePropertyKeyMenu(root,event.currentTarget),true).setAttribute('aria-haspopup','menu');
                buttonD(actions,'restart_alt',trD('Reset control values for this copy','Restablecer los controles de esta copia'),()=>setParameters(root,{...data,values:{}}),true);
                if(host!==expandedControls?.body)buttonD(actions,'open_in_new',
                    trD('Open controls in a floating panel','Abrir controles en un panel flotante'),
                    ()=>expandDesign(root),true).classList.add('lfd-float-trigger');
                if(focusId)restoreDesignFieldFocus(host,focusId,focusSelector);
            }
            function scenePropertyAnimation(root){
                const animation=Animation.selected;
                return Modes.animate&&root&&root._lightflowProject===Project&&!root.locked&&designs.has(root)&&animation&&
                    !animation._lightflowSceneLinkClock?animation:null;
            }
            function addScenePropertyKey(root,id){
                const animation=scenePropertyAnimation(root);
                if(!animation){Blockbench.showQuickMessage(t('select_local_animation'));return;}
                const state=designs.get(root),p=controlDefinition(root,id);
                if(!p||Undo.current_save)return;
                const animator=animation.getBoneAnimator(root),channel=controlChannelPrefix+id;
                if(!animator?.prepareKeyframeChannel(channel))return;
                animator.select();
                animator.createKeyframe(controlKeyData(p,state.values[id]),Timeline.time,channel,true);
                Animator.preview();syncPanel();
            }
            function importScenePropertyKeys(root){
                const animation=scenePropertyAnimation(root);
                if(!animation||Undo.current_save)return;
                const data=instanceData(root),tracks={...data.tracks},entries=[];
                for(const [id,keys] of Object.entries(tracks)){
                    const p=controlDefinition(root,id);
                    if(!p||!Array.isArray(keys)||!keys.length||!keys.every(key=>Number.isFinite(key?.time)&&key.time>=0))continue;
                    entries.push({id,p,keys});
                }
                if(!entries.length)return;
                const animator=animation.getBoneAnimator(root);
                if(!animator)return;
                Undo.initEdit({animations:[animation],elements:[root]});
                for(const {id,p,keys} of entries){
                    const channel=controlChannelPrefix+id;
                    animator.prepareKeyframeChannel(channel);
                    for(const key of keys){
                        if(animator[channel].some(existing=>Math.abs(existing.time-key.time)<1e-7))continue;
                        animator.addKeyframe({channel,time:key.time,interpolation:'linear',...controlKeyData(p,key.value)});
                    }
                    delete tracks[id];
                }
                root.extend({scene_parameters:JSON.stringify({...data,tracks})});
                animation.setLength();Undo.finishEdit(trD('Import Scene Link property keys','Importar fotogramas de Scene Link'));
                animator.select();Animator.preview();syncPanel();
            }
            function scenePropertyKeyItems(root){
                const animation=scenePropertyAnimation(root);
                if(!animation)return [];
                const state=designs.get(root),names=new Map();
                for(const {p} of state.controls)names.set(p.name,(names.get(p.name)||0)+1);
                const addItems=state.controls.map(({p})=>({
                    id:'lf_scene_property_'+p.id,name:names.get(p.name)>1?p.name+' · '+(p.category||'v.'+p.id):p.name,icon:null,
                    description:(p.category?p.category+' · ':'')+'v.'+p.id,
                    click:()=>{if(Animation.selected===animation)addScenePropertyKey(root,p.id);}
                }));
                const rows=[...addItems];
                if(Object.values(instanceData(root).tracks||{}).some(keys=>keys?.length)){
                    rows.push('_',{id:'lf_scene_convert_old_tracks',name:trD('Import existing property keys','Importar fotogramas existentes'),icon:'playlist_add',
                        click:()=>{if(Animation.selected===animation)importScenePropertyKeys(root);}});
                }
                return rows;
            }
            function openScenePropertyKeyMenu(root,anchor){
                if(!scenePropertyAnimation(root)){Blockbench.showQuickMessage(t('select_local_animation'));return;}
                if(!anchor?.isConnected)return;
                const rows=scenePropertyKeyItems(root),ids=rows.flatMap(item=>item?.id?.startsWith('lf_scene_property_')?[item.id]:[]);
                showDesignMenu(anchor,rows,ids.length>8,{scrollItems:ids,trackExpanded:true,
                    placeholder:trD('Find a property','Buscar propiedad')});
            }
            const scenePropertyKeyAction=new Action('lightflow_scene_link_property_key',{
                name:trD('Scene Link property','Propiedad de Scene Link'),icon:'kid_star',category:'animation',
                condition:()=>!!scenePropertyAnimation(rootOf(selected()))&&!!designs.get(rootOf(selected()))?.controls.length,
                click:event=>openScenePropertyKeyMenu(rootOf(selected()),event?.currentTarget?.isConnected?event.currentTarget:
                    BarItems.lightflow_scalar_property_key?.nodes.find(node=>node.isConnected)||scenePropertyKeyAction.nodes[0])
            });
            owned.push(scenePropertyKeyAction);
            const designPoseBase=new WeakMap();
            const nativeRigValues=group=>({rotation:group.rotation.slice(),scale:group.scale?.slice()||[1,1,1]});
            function poseTargetD(){
                const project=Project;
                return {name:project.name,active:()=>!disposed&&Project===project&&designMode.selected,
                    capture:()=>{
                        const bones=Group.all.map(group=>{
                            const path=[];
                            for(let g=group;g instanceof Group;g=g.parent)path.unshift(g.name);
                            return {path,rotation:group.rotation.slice(),scale:group.scale?.slice()||[1,1,1],offset:[0,0,0]};
                        });
                        return {schema:'lightflow_linked_pose',version:1,order:Format.euler_order||'ZYX',bones};
                    },
                    apply:data=>{
                        const groups=Group.all.map(g=>({id:g.uuid,parentId:g.parent?.uuid,name:g.name,origin:g.origin,rotation:g.rotation,scale:g.scale||[1,1,1]}));
                        const baseline=designPoseBase.get(project)||new Map();
                        const source=groups.map(g=>({...g,...baseline.get(g.id)}));
                        const snap=data?designPose(source,data,Format.euler_order||'ZYX'):null;
                        if(data&&!Object.keys(snap.groups).length){Blockbench.showQuickMessage(t('pose_no_matching_bones'));return false;}
                        const affected=Group.all.filter(g=>baseline.has(g.uuid)||snap?.groups[g.uuid]);
                        if(!affected.length)return false;
                        clearPreview(designTab===2);
                        Undo.initEdit({groups:affected});
                        for(const g of affected){
                            if(data&&!baseline.has(g.uuid))baseline.set(g.uuid,nativeRigValues(g));
                            const pose=snap?.groups[g.uuid]||baseline.get(g.uuid);
                            g.rotation.splice(0,3,...pose.rotation);
                            if(Array.isArray(g.scale))g.scale.splice(0,3,...pose.scale);
                        }
                        if(data)designPoseBase.set(project,baseline);
                        Canvas.updateView({groups:affected,group_aspects:{transform:true}});
                        Undo.finishEdit(designTitle);
                        if(designTab===2)previewDesign(previewValues(readDesign(),previewData.get(project)||{}));
                        return true;
                    }};
            }
            function designPose(groups,data,order){
                return data?.schema==='lightflow_linked_pose'?core.retargetRigPose(groups,data,r=>data.order===order?r:
                    new THREE.Euler(...r.map(Math.degToRad),data.order).reorder(order).toArray().slice(0,3).map(Math.radToDeg)):core.retargetLegacyPose(groups,data);
            }
            const designPoseHistory=new WeakMap(), designPoseCatalog=new WeakMap();let posePanelFrame=0;
            const poseRigFingerprint=()=>JSON.stringify(Group.all.map(g=>[g.uuid,g.rotation,g.scale]));
            function scheduleDesignPoses(){
                if(disposed||!designMode?.selected||posePanelFrame)return;
                posePanelFrame=requestAnimationFrame(()=>{posePanelFrame=0;renderDesignPoses();});
            }
            function renderDesignPoses(){
                const host=designPosePanel?.inside_vue?.$el;
                if(!host||!Project||!designMode?.selected||disposed)return;
                const previouslyFocused=host.contains(document.activeElement)?document.activeElement.dataset.poseFocus:null;
                const lib=window.LightflowSkinPoses;
                if(!lib){host._lfPoseView=null;host.replaceChildren();elD(host,'p','lfd-pose-empty',trD('Enable Light Manager for poses','Activa Light Manager para usar poses'));return;}
                const project=Project,target=poseTargetD(),raw=project[lib.core.schema],globalRaw=StateMemory.get('skin_poses');
                let catalog=designPoseCatalog.get(project);
                if(!catalog||catalog.lib!==lib||catalog.raw!==raw||catalog.globalRaw!==globalRaw){
                    const library=lib.read(project);
                    const local=library.poses.map(p=>({...p,key:'project:'+p.id}));
                    const global=(globalRaw||[]).map((p,i)=>({...p,key:'global:'+i}));
                    const entries=[...local,...global].filter(p=>typeof p.name==='string'&&p.data&&Object.keys(p.data).length>0);
                    const groupNames=new Map(library.groups.map(g=>[g.id,g.name])),sets=new Map();
                    for(const p of entries){
                        const group=p.key.startsWith('global:')?'global':groupNames.has(p.group)?p.group:'project';
                        if(!sets.has(group))sets.set(group,[]);
                        sets.get(group).push(p);
                    }
                    catalog={lib,raw,globalRaw,entries:[...sets.values()].flat(),groupNames,sets};
                    designPoseCatalog.set(project,catalog);
                }
                const {entries}=catalog;
                const history=designPoseHistory.get(project)||new Map();
                const fingerprint=history.size||designPoseBase.has(project)?poseRigFingerprint():null;
                const active=entries.find(p=>p.key===history.get(fingerprint));
                const baseline=designPoseBase.get(project);
                const canReset=!!baseline&&Group.all.some(g=>{
                    const pose=baseline.get(g.uuid);
                    return pose&&(pose.rotation.some((v,i)=>v!==g.rotation[i])||pose.scale.some((v,i)=>v!==(g.scale?.[i]??1)));
                });
                if(host._lfPoseView?.catalog===catalog&&host._lfPoseView.active===active&&host._lfPoseView.canReset===canReset)return;
                host._lfPoseView={catalog,active,canReset};host.replaceChildren();
                const apply=(pose,focus)=>{
                    if(!target.active()||!target.apply(pose?.data))return false;
                    const key=poseRigFingerprint();history.delete(key);if(pose)history.set(key,pose.key);
                    if(history.size>24)history.delete(history.keys().next().value);
                    designPoseHistory.set(project,history);
                    renderDesignPoses();
                    if(focus)[...host.querySelectorAll('[data-pose-focus]')].find(node=>node.dataset.poseFocus===focus)?.focus({preventScroll:true});
                    return true;
                };
                const toolbar=elD(host,'div','lfd-pose-toolbar');
                const [saveAction,...libraryActions]=lib.linkedActions(project,target);
                const save=buttonD(toolbar,'add',saveAction.name,saveAction.click,true);save.dataset.poseFocus='save';
                const chooseTitle=trD('Choose pose','Elegir pose');
                const picker=buttonD(toolbar,'format_list_bulleted',active?.name||chooseTitle,()=>{
                    const rows=[{id:'designer_no_pose',name:trD('No pose','Sin pose'),marked:!canReset,click:()=>{if(canReset)apply(null,'picker');}}];
                    const {sets,groupNames}=catalog;
                    for(const [group,poses] of sets){
                        if(sets.size>1)rows.push(new MenuSeparator('designer_pose_'+group,groupNames.get(group)||
                            (group==='global'?trD('Global poses','Poses globales'):trD('Project poses','Poses del proyecto'))));
                        for(const p of poses)rows.push({id:p.key,name:p.name,icon:'accessibility',marked:active?.key===p.key,click:()=>apply(p,'picker')});
                    }
                    if(rows.length)showDesignMenu(picker,rows,entries.length>8,{dark:true,trackExpanded:true,scrollItems:entries.length>8?['designer_no_pose',...entries.map(p=>p.key)]:[],placeholder:trD('Find a pose','Buscar pose')});
                });
                picker.classList.add('lfd-pose-picker','lf-dropdown');picker.dataset.poseFocus='picker';picker.disabled=!entries.length;
                if(!entries.length){
                    picker.remove();
                    elD(toolbar,'span','lfd-pose-empty',trD('No saved poses','Sin poses guardadas'));
                }
                const menuUI=window.LightManagerUI?.menus;
                const pickerLabel=active?active.name+' · '+chooseTitle:chooseTitle;
                picker.title=pickerLabel;picker.setAttribute('aria-label',pickerLabel);
                picker.setAttribute('aria-haspopup','menu');picker.setAttribute('aria-expanded','false');
                picker.append(menuUI?.caret?.()||Blockbench.getIconNode('fa-caret-down'));
                const step=(direction,key)=>{
                    if(!entries.length)return false;
                    const index=entries.indexOf(active);
                    const next=index<0?(direction>0?0:entries.length-1):(index+direction+entries.length)%entries.length;
                    const pose=menuUI?.adjacentValue?.(entries,active,direction)??entries[next];
                    return pose!==active&&apply(pose,key);
                };
                if(menuUI?.bindWheelCycle?.(picker,{
                    enabled:entries.length>1,
                    step:direction=>step(direction,document.activeElement===picker?'picker':undefined)
                })){
                    picker.title+=' · '+trD('Ctrl + scroll to cycle','Ctrl + rueda para recorrer');
                }
                if(entries.length>1)for(const [n,key,icon,name] of [[-1,'prev','chevron_left',trD('Previous pose','Pose anterior')],[1,'next','chevron_right',trD('Next pose','Siguiente pose')]]){
                    const btn=buttonD(toolbar,icon,name,()=>step(n,key),true);btn.dataset.poseFocus=key;
                }
                const more=buttonD(toolbar,'more_horiz',trD('Pose options','Opciones de poses'),()=>showDesignMenu(more,[
                    ...libraryActions,
                    {icon:'file_open',name:trD('Import from project.','Importar de proyecto.'),click:()=>Blockbench.import({extensions:['bbmodel'],type:'Blockbench',readtype:'text'},files=>{
                        if(!target.active()||!files[0])return;
                        try{lib.importFromModel(project,JSON.parse(files[0].content),target);}catch(e){Blockbench.showQuickMessage(e.message);}
                    })}
                ],false,{dark:true}),true);more.dataset.poseFocus='more';more.setAttribute('aria-haspopup','menu');
                if(previouslyFocused)[...host.querySelectorAll('[data-pose-focus]')].find(node=>node.dataset.poseFocus===previouslyFocused)?.focus({preventScroll:true});
            }
            function playerDesign(){
                const d=blankDesign();
                const add=(category,id,name,type,value,options=[],enabled='')=>d.properties.push({category,id,name,type,value,options,enabled});
                const bind=(name,channel,expr)=>{
                    const g=Group.all.find(g=>g.name===name);
                    if(g)d.bindings.push({target:g.uuid,channel,expr});
                };
                const body=trD('Character','Personaje');
                add(body,'player_skin','Skin','texture','');
                for(const part of ['Head','Body','Right Arm','Left Arm','Right Leg','Left Leg'])bind(part,'texture','v.player_skin');
                add(body,'player_name',trD('Name','Nombre'),'text',Outliner.elements.find(x=>x.type==='lightflow_scene_text')?.scene_text?.text||'Player');
                bind('playername','text','v.player_name');
                add(body,'stance','Pose','pose','');
                // Standard Player legs are siblings of Waist. Pose bindings only drive their own branch.
                for(const branch of ['Waist','Right Leg','Left Leg'])bind(branch,'pose','v.stance');
                for(const side of ['right','left']){
                    const left=side==='left',section=left?trD('Left hand','Mano izquierda'):trD('Right hand','Mano derecha');
                    const guard=left?'!v.shield':'true';
                    if(left){
                        add(section,'shield',trD('Shield','Escudo'),'checkbox',false);
                        bind('shield','visible','v.shield');
                        add(section,'shield_tex',trD('Shield texture','Textura del escudo'),'texture','',[],'v.shield');
                        bind('shield','texture','v.shield_tex');
                    }
                    const types={tool:left?'Left Tool':'Right Tool',carried:side+'Item',...left?{}:{bow:'Bow',spear:'spear',crossbow:'crossbow',lantern:'lantern'}};
                    add(section,side+'_show',trD('Show item','Mostrar objeto'),'checkbox',false,[],guard);
                    const on=guard+' && v.'+side+'_show';
                    add(section,side+'_type',trD('Type','Tipo'),'select','tool',Object.keys(types),on);
                    add(section,side+'_texture',trD('Texture','Textura'),'texture','',[],on);
                    for(const [id,name] of Object.entries(types)){
                        bind(name,'visible',on+' && v.'+side+"_type == '"+id+"'");
                        bind(name,'texture','v.'+side+'_texture');
                    }
                }
                const cape=trD('Cape','Capa');
                add(cape,'cape',cape,'checkbox',true);bind('cape','visible','v.cape');
                add(cape,'cape_texture',trD('Texture','Textura'),'texture','',[],'v.cape');bind('cape','texture','v.cape_texture');
                add(cape,'cape_angle',trD('Angle','Ángulo'),'slider',0,[],'v.cape');
                Object.assign(d.properties.at(-1),{min:-90,max:90,step:1});
                bind('cape','rotation_x','pose.rotation_x + v.cape_angle');
                for(const property of d.properties){
                    const filename={player_skin:'steve.png',cape_texture:'mojang_studios.png',shield_tex:'shield.png',right_texture:'iron_sword.png',left_texture:'iron_sword.png'}[property.id];
                    if(filename&&!['right_texture','left_texture'].includes(property.id))property.original=filename;
                }
                saveDesign(d);
            }
            const designerSelectionBox=new THREE.Box3();
            let designerSelectionGuide,designerSelectionFrame;
            function clearDesignerSelectionGuide(){
                if(designerSelectionFrame)cancelAnimationFrame(designerSelectionFrame);
                designerSelectionFrame=null;
                designerSelectionGuide?.parent?.remove(designerSelectionGuide);
            }
            function updateDesignerSelectionGuide(){
                clearDesignerSelectionGuide();
                if(disposed||!Project||!designMode?.selected||designTab!==2||!Canvas.outlines)return;
                const ids=designerSelectedIds();
                const candidates=[...ids].map(id=>OutlinerNode.uuids[id]).filter(node=>{
                    if(!node?.mesh)return false;
                    for(let p=node.parent;p&&p!=='root';p=p.parent)if(ids.has(p.uuid))return false;
                    return true;
                });
                // Use Blockbench's own outline whenever there is one on a visible element.
                // Only supply a locator for a single group, hidden piece or custom mesh.
                if(candidates.length!==1)return;
                const element=candidates[0],mesh=element.mesh;
                let visible=true;
                for(let parent=mesh;parent;parent=parent.parent)if(!parent.visible){visible=false;break;}
                if(visible&&mesh.outline?.visible)return;
                designerSelectionBox.makeEmpty();
                const bounds=new THREE.Box3();
                mesh.updateWorldMatrix(true,true);
                mesh.traverse(object=>{
                    if(!(object.isMesh||object.isSprite)||!object.geometry)return;
                    const geometry=object.geometry;
                    if(!geometry.boundingBox)geometry.computeBoundingBox();
                    if(!geometry.boundingBox?.isEmpty())designerSelectionBox.union(bounds.copy(geometry.boundingBox).applyMatrix4(object.matrixWorld));
                });
                if(designerSelectionBox.isEmpty())return;
                designerSelectionBox.expandByScalar(.08);
                if(!designerSelectionGuide){
                    designerSelectionGuide=new THREE.Box3Helper(designerSelectionBox,0x5d9dff);
                    designerSelectionGuide.name='lightflow_designer_selection';
                    designerSelectionGuide.renderOrder=2002;
                    designerSelectionGuide.material.transparent=true;
                    designerSelectionGuide.material.depthWrite=false;
                    designerSelectionGuide.raycast=()=>{};
                }
                if(Canvas.outlineMaterial?.color)designerSelectionGuide.material.color.copy(Canvas.outlineMaterial.color);
                designerSelectionGuide.material.depthTest=visible;
                designerSelectionGuide.material.opacity=visible?.80:.56;
                Canvas.outlines.add(designerSelectionGuide);
                Canvas.outlines.visible=true;
            }
            function queueDesignerSelectionGuide(){
                if(disposed||!designMode?.selected||designTab!==2||designerSelectionFrame)return;
                designerSelectionFrame=requestAnimationFrame(()=>{
                    designerSelectionFrame=null;
                    updateDesignerSelectionGuide();
                    window.ShaderEngine?.requestPreviewRender?.({cause:'scene_designer_selection'});
                });
            }
            function clearPreview(keepBatchScope=false){
                clearDesignerSelectionGuide();
                try{while(previewRestore.length)previewRestore.pop()();}
                finally{if(!keepBatchScope)window.ShaderEngine?.setDesignerPreviewBatchScope?.(null);}
            }
            function previewDesign(state){
                clearPreview(true);
                const groups=Group.all.map(g=>({id:g.uuid,parentId:g.parent?.uuid,name:g.name,origin:g.origin,scale:g.scale||[1,1,1]}));
                applyPoseRules(state,groups,Project,Format.euler_order||'ZYX');
                const unbatched=new Set();
                const include=node=>{
                    if(!node||unbatched.has(node))return;
                    unbatched.add(node);
                    for(const child of node.children||[])include(child);
                };
                for(const [id,rules] of state.targets){
                    const node=OutlinerNode.uuids[id];
                    if(!node)continue;
                    if('visible' in rules||rules.texture||rules.color||Object.keys(rules).some(key=>/^(position|rotation|scale)_[xyz]$/.test(key)))include(node);
                }
                window.ShaderEngine?.setDesignerPreviewBatchScope?.(Project,unbatched);
                for(const [id,rules] of state.targets){
                    if(rules.text===undefined)continue;
                    const target=OutlinerNode.uuids[id], bridge=window.LightflowSceneText;
                    if(!bridge?.setDesignerPreview)continue;
                    const visit=node=>{
                        if(node?.type===core.SCENE_TEXT_TYPE){
                            const restore=bridge.setDesignerPreview(node,rules.text);
                            if(restore)previewRestore.push(restore);
                        }else for(const child of node?.children||[])visit(child);
                    };
                    visit(target);
                }
                for(const [id,rules] of state.targets){
                    const node=OutlinerNode.uuids[id],mesh=node?.mesh;
                    if(!mesh)continue;
                    const pos=mesh.position.clone(),rot=mesh.rotation.clone(),scale=mesh.scale.clone(),visible=mesh.visible;
                    previewRestore.push(()=>{mesh.position.copy(pos);mesh.rotation.copy(rot);mesh.scale.copy(scale);mesh.visible=visible;mesh.updateMatrixWorld(true);});
                    applyDesignTransform(mesh,rules,node);
                    const texture=Project.textures.find((t,i)=>sourceTextureId(t,i)===rules.texture);
                    const applyLook=child=>{
                        if(child instanceof Group){for(const nested of child.children)applyLook(nested);return;}
                        const m=child.mesh;
                        if(!m?.material)return;
                        if(texture&&child.type==='texture_mesh'&&m.geometry){
                            // Keep the native mesh intact. A map change also changes the extruded
                            // alpha silhouette, so a sword cannot be used as the sides of an axe.
                            const canvas=texture.canvas,context=canvas?.getContext?.('2d');
                            if(context&&canvas.width&&canvas.height){
                                const before=m.geometry,meshGeometry=new THREE.BufferGeometry();
                                try{
                                    const height=texture.display_height||canvas.height;
                                    const pixels=context.getImageData(0,0,canvas.width,height);
                                    m.geometry=core.updateTextureMeshGeometry(meshGeometry,child,Project,texture,pixels,THREE);
                                    previewRestore.push(()=>{if(m.geometry===meshGeometry)m.geometry=before;meshGeometry.dispose();});
                                }catch(_){meshGeometry.dispose(); /* A tainted image falls back to the source mesh. */}
                            }
                        }
                        const original=m.material;
                        const copies=[original].flat().map(mat=>{
                            const copy=mat.clone();
                            if(texture){
                                const own=texture.getOwnMaterial();
                                const map=own.uniforms?.map?.value||own.map;
                                copy.map=map;
                                // Native Blockbench ShaderMaterial samples the uniform, not the property.
                                if(copy.uniforms?.map)copy.uniforms.map.value=map;
                            }
                            if(rules.color)copy.color?.set(rules.color);
                            return copy;
                        });
                        m.material=Array.isArray(original)?copies:copies[0];
                        previewRestore.push(()=>{m.material=original;copies.forEach(c=>c.dispose());});
                    };
                    if(texture||rules.color)applyLook(node);
                    mesh.updateMatrixWorld(true);
                }
                // Native viewport picking only checks the individual element mesh,
                // so an invisible parent alone still leaves an invisible prop pickable.
                for(const element of Outliner.elements){
                    const mesh=element.mesh;
                    if(!mesh?.visible)continue;
                    let parent=mesh.parent;
                    while(parent&&parent.visible)parent=parent.parent;
                    if(parent){
                        mesh.visible=false;
                        previewRestore.push(()=>{mesh.visible=true;});
                    }
                }
                queueDesignerSelectionGuide();
                window.ShaderEngine?.requestPreviewRender?.({cause:'scene_designer_preview'});
            }
            function applyPoseRules(state,groups,model,order){
                if(!window.LightflowSkinPoses)return;
            let library;const poseSnapshots=new Map();
            const parents=new Map(groups.map(g=>[g.id,g.parentId]));
            for(const [id,rules] of [...state.targets]){
                    if(!rules.pose)continue;
                    try{
                        library||=window.LightflowSkinPoses.read(model).poses;
                    const pose=library.find(p=>p.id===rules.pose);
                        if(!pose)continue;
                        let snapshot=poseSnapshots.get(pose);
                    if(!snapshot){snapshot=designPose(groups,pose.data,order);poseSnapshots.set(pose,snapshot);}
                        for(const [target,frame] of Object.entries(snapshot.groups)){
                            let g=target;
                            while(g&&g!==id)g=parents.get(g);
                            if(!g)continue;
                            const values={};
                            for(const [i,axis] of [...'xyz'].entries()){
                                values['rotation_'+axis]=frame.rotation[i];values['scale_'+axis]=frame.scale[i];values['position_'+axis]=frame.position[i];
                            }
                            // Axis overrides run after retargeting. pose.* must read that sample,
                        // not the rest mesh, for trim sliders to layer on top of a stance.
                        state.targets.set(target,{...values,...state.targets.get(target),[bindingPoseFrame]:frame});
                        }
                    }catch(e){state.errors.push(e.message);}
                }
            }
            function bindSelectionNavigation(viewport,body,list){
                let frame;
                const buttons={};
                const targets={};
                for(const [direction, icon] of [['up','keyboard_arrow_up'],['down','keyboard_arrow_down']]){
                    const button=buttonD(viewport,icon,'',()=>{
                        const heading=targets[direction];
                        if(!heading?.isConnected)return;
                        body.scrollBy({top:heading.getBoundingClientRect().top-body.getBoundingClientRect().top-6,behavior:'instant'});
                        heading.focus({preventScroll:true});
                        queue();
                    },true);
                    button.classList.add('lfd-binding-jump','lfd-binding-jump-'+direction);
                    button.hidden=true;buttons[direction]=button;
                }
                const render=()=>{
                    frame=null;
                    const bounds=body.getBoundingClientRect();
                    const above=[],below=[];
                    for(const head of list.querySelectorAll('details[data-selected] > summary')){
                        const rect=head.getBoundingClientRect();
                        if(!rect.height)continue;
                        if(rect.bottom<=bounds.top+1)above.push(head);
                        else if(rect.top>=bounds.bottom-1)below.push(head);
                    }
                    for(const [direction,heading] of [['up',above.at(-1)],['down',below[0]]]){
                        const btn=buttons[direction];
                        targets[direction]=heading;btn.hidden=!heading||!bounds.height;
                        if(!heading)continue;
                        const name=nodeName(heading.parentElement.dataset.bindingTarget);
                        const label=(direction==='up'?trD('Selected above: ','Selección arriba: '):
                            trD('Selected below: ','Selección abajo: '))+name;
                        btn.title=label;btn.setAttribute('aria-label',label);
                    }
                };
                const queue=()=>{if(!frame)frame=requestAnimationFrame(render);};
                body.addEventListener('scroll',queue,{passive:true});
                list.addEventListener('toggle',queue,true);
                const resize=new ResizeObserver(queue);
                resize.observe(body);resize.observe(list);
                closeBindingNavigation=()=>{
                    if(frame)cancelAnimationFrame(frame);
                    resize.disconnect();body.removeEventListener('scroll',queue);list.removeEventListener('toggle',queue,true);
                    closeBindingNavigation=null;
                };
                return queue;
            }
            function renderDesigner(){
                const host=designPanel?.inside_vue?.$el;
                if(!host||!designMode?.selected||!Project||disposed)return;
                cancelBindingDrag?.();folderBindingPicker?.close();closeBindingEditor?.();closeBindingNavigation?.();clearPreview(designTab===2);
                const def=readDesign(),names=rememberBindingNames(Project,def.bindings),top=host.querySelector('.lfd-body')?.scrollTop||0,tabChanged=host.dataset.tab!==String(designTab);
                syncDesignBindings=null;syncBindingIcons=null;syncBindingTargets=null;
                const previewFolds=designTab===2&&!tabChanged ? new Set([...host.querySelectorAll('details[data-section]:not([open])')].map(section=>section.dataset.section)) : null;
                host.dataset.tab=designTab;
                const focused=document.activeElement,focusId=host.contains(focused)?focused.closest('[data-property]')?.dataset.property:null;
                disposeDesignNumbers(host);host.replaceChildren();
                const toolbar=elD(host,'div','lfd-sticky-toolbar');
                const tabs=elD(toolbar,'div',window.LightManagerUI?'lfd-tabs lf-compact-tabs':'lfd-tabs lfd-tabs-standalone');
                [trD('Controls','Controles'),trD('Bindings','Vínculos'),trD('Preview','Probar')].forEach((name,i)=>{
                    const b=elD(tabs,'button','',name);
                    b.type='button';
                    b.setAttribute('aria-pressed',String(designTab===i));
                    b.onclick=()=>{
                        if(designTab===i)return;
                        const restoreFocus=document.activeElement===b;
                        designTab=i;designQuery='';renderDesigner();
                        if(restoreFocus)host.querySelector('.lfd-tabs [aria-pressed=true]')?.focus({preventScroll:true});
                    };
                });
                const viewport=designTab===1?elD(host,'div','lfd-binding-viewport'):host;
                const body=elD(viewport,'div','lfd-body');
                if(Project[designKey]&&!core.sceneDefinition(Project))return elD(body,'p','lfd-error',trD('Unknown definition version','Versión desconocida'));
                const bar=elD(toolbar,'div','lfd-actions lfd-panel-actions lf-search-toolbar');
                if(designTab===0){
                    if(def.properties.length||def.control_sections?.length)designSearch(bar,trD('Find control','Buscar control'),()=>filterControls(body));
                    buttonD(bar,'create_new_folder',trD('New section','Nueva sección'),()=>editControlSection(def),true).classList.add('lfd-create','lf-search-toolbar-action');
                    buttonD(bar,'add',trD('New control','Nuevo control'),()=>editProperty(def,def.properties.length),!!def.properties.length).classList.add('lfd-create','lf-search-toolbar-action');
                    if(!def.properties.length&&!def.bindings.length&&['Waist','Head','Right Tool','leftItem'].every(name=>Group.all.some(g=>g.name===name)))
                        buttonD(bar,'person','PLAYER',playerDesign);
                    if(!def.properties.length)elD(body,'p','',trD('Create controls here. Their values become the defaults for new links.','Crea controles aquí. Sus valores serán los iniciales de cada enlace.'));
                    const controlsList=elD(body,'div','lfd-control-list');
                    drawControls(controlsList,Project,core.sceneValues(def),(p,v)=>{p.value=v;saveDesign(def);},(row,p,layout)=>propertyActions(row,p,def,layout),true,def);
                    bindControlLayoutDrag(controlsList);
                    const closed=designControlFolders.get(Project)||new Set();
                    designControlFolders.set(Project,closed);
                    for(const section of body.querySelectorAll('details[data-section]')){
                        section.firstElementChild.addEventListener('click',event=>{
                            if(event.target.closest('button,.lfd-section-drag'))return;
                            if(section.open)closed.add(section.dataset.section);
                            else closed.delete(section.dataset.section);
                        });
                    }
                    filterControls(body);
                }else if(designTab===1){
                    if(def.bindings.length)designSearch(bar,trD('Find binding','Buscar vínculo'),()=>filter());
                    buttonD(bar,'add',trD('Add binding','Vincular'),()=>editBinding(def,def.bindings.length),!!def.bindings.length).classList.add('lfd-create','lfd-add-binding','lf-search-toolbar-action');
                    const drop=buttonD(body,'link',trD('Drag an object from the Outliner','Arrastra un objeto del Outliner'),()=>editBinding(def,def.bindings.length));
                    drop.classList.add('lfd-binding-drop');
                    drop.dataset.bindingDrop='new';
                    drop.applyBindingDrop=node=>{
                        const active=body.querySelector('.lfd-binding-draft:not([hidden]) [data-binding-drop="target"]');
                        if(active)active.applyBindingDrop(node);
                        else editBinding(def,def.bindings.length,undefined,node.uuid);
                    };
                    elD(body,'section','lfd-binding-draft lfd-binding-new').hidden=true;
                    const list=elD(body,'div','lfd-bindings-list');
                    const queueBindingNavigation=bindSelectionNavigation(viewport,body,list);
                    const project=Project, view=bindingView(project);
                    syncDesignBindings=(force=false)=>{
                        if(project!==Project||!list.isConnected)return;
                        const next=designerSelectedIds();
                        const changed=view.selected.size!==next.size||[...next].some(id=>!view.selected.has(id));
                        if(!force&&!changed)return;
                        if(changed&&activeBindingFolder&&next.size&&!next.has(activeBindingFolder))suspendBindingEditor?.();
                        for(const section of list.querySelectorAll(':scope > details[data-binding-target]')){
                            const target=section.dataset.bindingTarget,chosen=next.has(target);
                            if(chosen&&!view.selected.has(target))view.open.add(target);
                            section.open=view.open.has(target);
                            section.toggleAttribute('data-selected',chosen);
                            const head=section.firstElementChild;
                            if(chosen)head.setAttribute('aria-current','true');
                            else head.removeAttribute('aria-current');
                        }
                        view.selected=next;
                        queueBindingNavigation();
                    };
                    const bindingRows=[], icons=[];
                    const iconKey=node=>[node?.icon,node?.color,node?.type,node?.light_type,typeof settings!=='undefined'&&settings.outliner_colors?.value].join('|');
                    const buildIcon=target=>{
                        const icon=bindingObjectIcon(target);icon.classList.add('lfd-binding-object-icon');return icon;
                    };
                    syncBindingIcons=()=>{
                        if(!designMode?.selected||designTab!==1||Project!==project||!list.isConnected)return;
                        for(const entry of icons){
                            const key=iconKey(OutlinerNode.uuids[entry.target]);
                            if(key===entry.key)continue;
                            const next=buildIcon(entry.target);
                            entry.node.replaceWith(next);entry.node=next;entry.key=key;
                        }
                    };
                    const filter=()=>{
                        const terms=designQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
                        for(const [row,haystack] of bindingRows){
                            row.hidden=row.firstElementChild.getAttribute('aria-expanded')!=='true'&&!terms.every(term=>haystack.includes(term));
                        }
                        let hits=0;
                        for(const folder of list.querySelectorAll(':scope > details')){
                            folder.hidden=!folder.querySelector('.lfd-binding:not([hidden])');
                            if(!folder.hidden)hits++;
                        }
                        empty.hidden=hits>0||!terms.length;
                        queueBindingNavigation();
                    };
                    {
                        const groups=new Map();
                        def.bindings.forEach((b,i)=>{
                            const title=nodeName(b.target,b.targetLabel),name=b.channel.startsWith('uniform.')?b.channel.slice(8):channelsD[b.channel]||b.channel;
                            const source=def.properties.find(p=>b.expr==='v.'+p.id);
                            const status=bindingNode(b.target)?'':core.unassignedBindingTarget(b.target)?trD('Unassigned','Sin asignar'):trD('Object missing','Objeto ausente');
                            const haystack=[title,status,name,b.expr,source?.name||''].join(' ').toLowerCase();

                            if(!groups.has(b.target))groups.set(b.target,{title,status,items:[]});
                            groups.get(b.target).items.push({b,i,name,haystack});
                        });
                        syncBindingTargets=()=>{
                            if(!designMode?.selected||designTab!==1||Project!==project||!list.isConnected)return;
                            for(const [id,{title,status}] of groups){
                                const node=bindingNode(id);
                                if(node)names.set(id,node.name);
                                if(!!node===!!status||(node&&node.name!==title)){
                                    suspendBindingEditor?.();renderDesigner();return;
                                }
                            }
                        };
                        for(const [target,{title,status,items}] of groups){
                            const section=elD(list,'details','lf-native-disclosure lf-panel-disclosure lf-disclosure-controls');
                            section.dataset.bindingTarget=target;section.dataset.bindingDrop='folder';
                            section.applyBindingDrop=node=>assignBindingFolder(target,node?.uuid);
                            const head=elD(section,'summary');
                            const symbol=buildIcon(target);head.append(symbol);icons.push({target,node:symbol,key:iconKey(OutlinerNode.uuids[target])});
                            const caret=elD(head,'i','material-icons lfd-folder-caret','chevron_right');
                            caret.setAttribute('aria-hidden','true');
                            const heading=elD(head,'span','lf-subsection-title lfd-binding-object-title',title);
                            if(status){
                                section.dataset.bindingState=core.unassignedBindingTarget(target)?'unassigned':'missing';
                                elD(heading,'small','lfd-binding-object-state',status);
                                heading.title=title+' · '+status;
                            }
                            elD(head,'small','',items.length);
                            head.addEventListener('click',event=>{
                                event.preventDefault();
                                const selected=designerSelectedIds().has(target);
                                const exists=!!bindingNode(target);
                                const collapse=section.open&&(event.target===caret||selected||!exists);
                                if(suspendBindingEditor&&(activeBindingFolder!==target||collapse))suspendBindingEditor();
                                if(collapse){
                                    view.open.delete(target);section.open=false;
                                }else{
                                    view.open.add(target);section.open=true;
                                    if(exists){focusBindingTarget(target);syncDesignBindings?.();}
                                }
                            });
                            const actions=event=>{
                                event.preventDefault();event.stopPropagation();
                                showDesignMenu(head,[
                                    {id:'retarget_bindings',icon:'drive_file_move',name:status?trD('Assign object','Asignar objeto'):trD('Change object','Cambiar objeto'),click:()=>openBindingFolderPicker(target,head)},
                                    ...(!status?[{id:'unassign_bindings',icon:'link_off',name:trD('Unassign bindings','Desasignar vínculos'),click:()=>assignBindingFolder(target,null)}]:[]),
                                    '_',
                                    {id:'copy_bindings',icon:'content_copy',name:trD('Copy bindings','Copiar vínculos'),click:()=>copyBindingFolder(target)},
                                    ...(designBindingClipboard.get(Project)?[status||designBindingClipboard.get(Project).target===target?
                                        {id:'paste_bindings_to',icon:'content_paste',name:trD('Paste to object…','Pegar en objeto…'),click:()=>openBindingFolderPicker(null,head,{paste:true})}:
                                        {id:'paste_bindings',icon:'content_paste',name:trD('Paste bindings here','Pegar vínculos aquí'),click:()=>assignBindingFolder(null,target,{paste:true})}]:[]),
                                    '_',
                                    {id:'remove_object_bindings',icon:'delete_outline',name:trD('Remove all bindings','Eliminar todos los vínculos'),click:()=>removeBindingFolder(target)}
                                ],false,{position:event.type==='contextmenu'?event:head});
                            };
                            head.addEventListener('contextmenu',actions);
                            head.addEventListener('keydown',event=>{
                                if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10')actions(event);
                            });
                            for(const {b,i,name,haystack} of items){
                                const source=def.properties.find(p=>'v.'+p.id===b.expr);
                                const row=elD(section,'div','lfd-binding');
                                row.dataset.bindingIndex=i;bindingRows.push([row,haystack]);
                                const btn=buttonD(row,source?'link':'functions',name,()=>editBinding(def,i));
                                btn.setAttribute('aria-expanded','false');
                                const expression=elD(btn.lastChild,source?'small':'code',source?'lfd-binding-source':'',source?.name||b.expr);
                                expression.title=b.expr;
                                const detail=title+' / '+name+' ← '+(source?.name||b.expr);
                                btn.title=detail;btn.setAttribute('aria-label',trD('Edit binding: ','Editar vínculo: ')+detail);
                            }
                            if(status)buttonD(section,'link',trD('Assign object','Asignar objeto'),event=>
                                openBindingFolderPicker(target,event.currentTarget)).classList.add('lfd-binding-folder-assign');
                            const add=buttonD(section,'add',trD('Add binding','Añadir vínculo'),
                                ()=>editBinding(def,def.bindings.length,undefined,undefined,undefined,target));
                            add.classList.add('lfd-binding-folder-add');add.setAttribute('aria-expanded','false');
                        }
                    }
                    const empty=elD(list,'p','',trD('No matches','Sin resultados'));
                    syncDesignBindings(true);
                    filter();
                    if(!def.properties.length)buttonD(list,'add',trD('New control','Nuevo control'),()=>createControlFromBindings()).classList.add('lfd-binding-control','lfd-empty-control');
                    const draft=designBindingDrafts.get(Project);
                    if(draft){
                        designBindingDrafts.delete(Project);
                        const current=draft.original?def.bindings.findIndex(b=>b.target===draft.original.target&&b.channel===draft.original.channel):def.bindings.length;
                        if(current>=0)editBinding(def,current,undefined,undefined,draft);
                    }
                }else{
                    const data=previewData.get(Project)||{};
                    const state=previewValues(def,data);
                    if(def.properties.length){
                        bar.classList.add('lfd-preview-actions');
                        const reset=elD(bar,'button','lfd-preview-reset',trD('Restore defaults','Restablecer valores'));
                        reset.type='button';
                        const glyph=Blockbench.getIconNode('replay');glyph.setAttribute('aria-hidden','true');reset.prepend(glyph);
                        reset.setAttribute('aria-disabled',String(!state.controls.some(({p})=>!Object.is(state.values[p.id],core.normalizeSceneControlValue(p,p.value)))));
                        reset.onclick=()=>{
                            if(reset.getAttribute('aria-disabled')==='true')return;
                            const restoreFocus=document.activeElement===reset;
                            previewData.delete(Project);renderDesigner();
                            if(restoreFocus)host.querySelector('.lfd-preview-reset')?.focus({preventScroll:true});
                        };
                    }else bar.hidden=true;
                    const change=(p,v)=>{previewData.set(Project,{...data,[p.id]:v});renderDesigner();};
                    change.reset=p=>{
                        const remaining={...data};delete remaining[p.id];
                        previewData.set(Project,remaining);renderDesigner();
                    };
                    const project=Project;
                    let pendingPreview=0;
                    change.live=(p,v)=>{
                        if(pendingPreview)cancelAnimationFrame(pendingPreview);
                        pendingPreview=requestAnimationFrame(()=>{
                            pendingPreview=0;
                            if(!disposed&&Project===project&&designMode.selected&&designTab===2&&body.isConnected)
                                previewDesign(previewValues(def,{...data,[p.id]:v}));
                        });
                    };
                    drawControls(elD(body,'div'),Project,state,change,undefined,false,def);
                    if(previewFolds)for(const section of body.querySelectorAll('details[data-section]'))if(previewFolds.has(section.dataset.section))section.open=false;
                    previewDesign(state);
                }
                if(focusId&&!tabChanged)restoreDesignFieldFocus(host,focusId,focused.classList.contains('lfd-exact')?'.lfd-exact':'.lfd-field > :first-child');
                if(!host.querySelector('.lfd-binding-draft:not([hidden])'))body.scrollTop=tabChanged?0:top;
            }
            function startBindingDrag(event){
                if(event.button!==0||!designMode?.selected||designTab!==1||event.target.closest('button,input:not(:disabled),[contenteditable],.outliner_toggle'))return;
                const row=event.target.closest('#cubes_list li.outliner_node'),node=row&&OutlinerNode.uuids[row.id];
                if(!node||![...Group.all,...Outliner.elements].includes(node))return;
                cancelBindingDrag?.();
                const project=Project,startX=event.clientX,startY=event.clientY,controller=new AbortController();
                const config={signal:controller.signal,capture:true};
                let helper,hover;
                const cleanup=()=>{controller.abort();helper?.remove();hover?.classList.remove('lfd-drag-over');cancelBindingDrag=null;};
                const targetAt=e=>{
                    const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-binding-drop]');
                    return hit?.closest('.lfd-editor')===designPanel?.inside_vue?.$el&&hit.dataset.bindingTarget!==node.uuid?hit:null;
                };
                document.addEventListener('mousemove',e=>{
                    if(!e.buttons||disposed||Project!==project||designTab!==1||!designMode.selected)return cleanup();
                    if(!helper&&Math.hypot(e.clientX-startX,e.clientY-startY)<7)return;
                    if(!helper)helper=elD(document.body,'div','lfd-drag-label',node.name);
                    helper.style.left=e.clientX+12+'px';helper.style.top=e.clientY+12+'px';
                    const hit=targetAt(e);
                    if(hover!==hit){hover?.classList.remove('lfd-drag-over');hover=hit;hover?.classList.add('lfd-drag-over');}
                },config);
                document.addEventListener('mouseup',e=>{
                    const hit=helper&&Project===project&&targetAt(e);
                    cleanup();if(hit?.applyBindingDrop){e.preventDefault();hit.applyBindingDrop(node);}
                },config);
                document.addEventListener('keydown',e=>{if(e.key==='Escape')cleanup();},config);
                window.addEventListener('blur',cleanup,config);
                cancelBindingDrag=cleanup;
            }
            document.addEventListener('mousedown',startBindingDrag,true);
            owned.push({delete(){document.removeEventListener('mousedown',startBindingDrag,true);cancelBindingDrag?.();}});
            designMode=new Mode('lf_scene_design',{name:'Designer',icon:'kid_star',category:'edit',default_tool:'rotate_tool',selectElements:true,
                condition:()=>!!window.Project&&designMode?.selected===true,
                onSelect(){expandedControls?.close();designTab=0;designQuery='';Vue.nextTick(renderDesigner);scheduleDesignPoses();},onUnselect(){cancelBindingDrag?.();folderBindingPicker?.close();closeBindingEditor?.();closeBindingNavigation?.();designerMenu?.hide();clearPreview();}});
            designPanel=new Panel('lf_scene_designer',{name:'Designer',icon:'kid_star',growable:true,resizable:true,
                condition:{modes:['lf_scene_design'],project:true},default_position:{slot:'left_bar',height:540,folded:false},
                component:{template:'<div class="lfd-ui lfd-editor"></div>',mounted(){this.$nextTick(renderDesigner);}}});
            designPosePanel=new Panel('lf_scene_designer_poses',{name:trD('Poses','Poses'),icon:'accessibility',growable:false,resizable:false,
                condition:{modes:['lf_scene_design'],project:true},
                default_position:{slot:'right_bar',height:40,folded:false,sidebar_index:2},
                component:{template:'<div class="lfd-ui lfd-pose-dock"></div>',mounted(){this.$nextTick(renderDesignPoses);}}});
            const nativeUnselect=typeof SharedActions!=='undefined'&&SharedActions.actions?.unselect_all?.find(action=>
                Array.isArray(action.condition?.modes)&&action.condition.modes.includes('edit'));
            const modeLists=[Panels.outliner,Panels.transform,BarItems.rotate_tool,BarItems.move_tool,nativeUnselect].map(x=>x?.condition?.modes)
                .filter((a,i,all)=>Array.isArray(a)&&all.indexOf(a)===i&&!a.includes(designMode.id));
            modeLists.forEach(a=>a.push(designMode.id));
            owned.push(designMode,designPanel,designPosePanel,Blockbench.on('select_project',()=>{Vue.nextTick(renderDesigner);scheduleDesignPoses();}),
                Blockbench.on('update_selection',()=>{queueDesignerBindingSelection();queueDesignerSelectionGuide();}),
                ...['finished_edit','undo','redo'].map(event=>Blockbench.on(event,()=>{
                    scheduleDesignPoses();syncBindingIcons?.();syncBindingTargets?.();
                })),
                {delete(){clearDesignerSelectionGuide();designerSelectionGuide?.geometry.dispose();designerSelectionGuide?.material.dispose();
                    if(bindingSelectionFrame)cancelAnimationFrame(bindingSelectionFrame);if(posePanelFrame)cancelAnimationFrame(posePanelFrame);folderBindingPicker?.close();closeBindingNavigation?.();closeBindingEditor?.();clearPreview();expandedControls?.close();designerMenu?.hide();designDialog?.hide();modeLists.forEach(a=>a.remove(designMode.id));if(designMode.selected)Modes.options.edit.select();}});
            owned.push(Blockbench.addCSS( `
                .lfd-ui{--lfd-line:color-mix(in srgb,var(--color-text) 11%,transparent);--lfd-soft:color-mix(in srgb,var(--color-accent) 14%,var(--color-ui));min-width:0;color:var(--color-text);container-type:inline-size;font-size:13px}
                .lfd-binding-object-title{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis}
                .lfd-binding-object-state{display:block;font-size:.85em;font-weight:normal;opacity:.75}
                .lfd-editor{display:flex;flex-direction:column;overflow:hidden;height:100%;max-height:100%;background:var(--color-ui)}
                .lfd-editor > .lfd-body,.lfd-binding-viewport > .lfd-body{flex:1 1 auto;min-height:0;overflow:auto}
                .lfd-binding-viewport > .lfd-body:has(.lfd-binding-inline){overflow-anchor:none}
                .lfd-binding-viewport{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0}
                .lfd-ui .lfd-binding-viewport > button.lfd-binding-jump{position:absolute;z-index:1;inset-inline-end:14px;background:var(--color-button);color:var(--color-accent);border:1px solid var(--color-border)}
                .lfd-ui .lfd-binding-jump-up{top:3px}
                .lfd-ui .lfd-binding-jump-down{bottom:3px}
                .lfd-ui [hidden]{display:none!important}
                :where(.lfd-ui) :is(button,input,select){box-sizing:border-box;margin:0;min-width:0;max-width:100%;font:inherit;border:0;outline-offset:-1px;box-shadow:none;border-radius:5px}
                :where(.lfd-ui) button{display:flex;align-items:center;justify-content:center;gap:6px;min-height:27px;height:auto;padding:4px 8px;cursor:pointer;color:var(--color-text);background:var(--color-button)}
                .lfd-ui i.material-icons{font-size:17px;flex:none}
                .lfd-ui :is(button span,code,.lfd-row>label,summary span){min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
                .lfd-ui .lfd-sticky-toolbar{flex:none;z-index:2;background:transparent}
                .lfd-ui .lfd-tabs{display:flex;border-bottom:1px solid var(--lfd-line)}
                .lfd-ui .lfd-actions.lfd-panel-actions{padding:6px 9px}
                .lfd-ui .lfd-search-mount{flex:1 1 0;min-width:0}
                .lfd-ui .lfd-search-mount .light_manager_panel_search_input > .icon{color:var(--color-text)}
                .lfd-ui .lfd-tabs-standalone{gap:2px;padding:5px;background:var(--color-back)}
                .lfd-ui .lfd-tabs > button{flex:1 1 0;min-height:32px;white-space:nowrap;box-shadow:none}
                .lfd-ui .lfd-actions.lfd-preview-actions{justify-content:flex-end;padding:5px 10px 7px;min-height:36px}
                .lfd-ui .lfd-actions > .lfd-preview-reset{display:inline-flex;align-items:center;gap:6px;flex:0 1 auto;min-height:26px;padding:0 8px;background:transparent;color:var(--color-subtle_text);font-size:11px;box-shadow:none}
                .lfd-ui .lfd-preview-reset .icon{font-size:15px}
                .lfd-ui .lfd-actions > .lfd-preview-reset[aria-disabled=true]{cursor:default;opacity:.6}
                .lfd-ui .lfd-actions > .lfd-preview-reset[aria-disabled=false]:hover{background:var(--color-hover);color:var(--color-text)}
                .lfd-ui .lfd-actions > .lfd-preview-reset:focus-visible{outline:1px solid var(--color-accent)}
                .lfd-ui .lfd-tabs-standalone button[aria-pressed=true]{background:var(--lfd-soft);color:var(--color-accent)}
                .lfd-ui button.lfd-icon{flex:0 0 27px;width:27px;height:27px;padding:0;background:transparent;color:var(--color-subtle_text)}
                .lfd-ui .lfd-body{padding:0 9px calc(10px + var(--lfd-binding-tail,0px))}
                .lfd-ui .lfd-body>p,.lfd-ui .lfd-error{display:block;line-height:1.45;margin:4px 0;color:var(--color-subtle_text);overflow-wrap:anywhere}
                .lfd-ui .lfd-error{color:var(--color-error)}
                /* Shared Lightflow disclosure owns the card surface; low-specificity defaults for standalone Scene Links. */
                :where(.lfd-ui details.lf-native-disclosure){border:1px solid var(--color-border);border-radius:8px;margin:3px 0;overflow:hidden;background:var(--color-ui)}
                :where(.lfd-ui details.lf-native-disclosure[open]){background:var(--color-back);padding-bottom:4px}
                :where(.lfd-ui details.lf-native-disclosure > summary){padding:0 7px;min-height:28px}
                :where(.lfd-ui details.lf-native-disclosure > summary:hover){background:var(--color-hover)}
                :where(.lfd-ui details.lf-native-disclosure[open] > summary){border-bottom:1px solid var(--color-border)}
                :where(.lfd-ui details.lf-native-disclosure > :not(summary)){margin-inline:7px}
                .lfd-ui summary{display:flex;align-items:center;gap:5px;cursor:pointer;font-weight:600;list-style:none;color:var(--color-text)}
                .lfd-ui summary::-webkit-details-marker{display:none}
                .lfd-ui summary:focus-visible{outline:2px solid var(--color-accent);outline-offset:-2px}
                .lfd-ui summary .lfd-folder-caret{order:1;color:var(--color-subtle_text);margin:0}
                .lfd-ui summary .lfd-binding-object-icon{display:inline-grid;place-items:center;flex:0 0 16px;width:16px;height:16px;font-size:16px;line-height:1;margin:0;color:var(--color-text)}
                .lfd-ui summary .lfd-binding-object-icon svg{width:16px;height:16px}
                .lfd-ui details[open]>summary .lfd-folder-caret{transform:rotate(90deg)}
                .lfd-ui summary small{margin-inline-start:auto;font-weight:400;color:var(--color-subtle_text);font-size:11px}
                .lfd-ui .lfd-control-section>summary>.lf-subsection-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
                .lfd-ui .lfd-control-section>summary>.lfd-section-icon{display:inline-grid;place-items:center;flex:0 0 16px;width:16px;height:16px;font-size:16px;line-height:1;margin:0;color:var(--color-text)}
                .lfd-ui .lfd-control-section>summary>.lfd-section-icon svg,.lfd-ui .lfd-control-section>summary>svg.lfd-section-icon{width:16px;height:16px}
                .lfd-ui .lfd-control-section>summary>.lfd-section-more{order:2;display:grid;place-items:center;--lf-action-size:24px;flex:0 0 24px;inline-size:24px;block-size:24px;min-inline-size:24px;min-block-size:24px;max-block-size:24px;box-sizing:border-box;padding:0;background:transparent;color:var(--color-subtle_text)}
                .lfd-ui .lfd-control-section>summary>.lfd-section-more>i{margin:0;font-size:17px;line-height:1}
                .lfd-ui .lfd-control-section>summary>.lfd-section-more:hover{background:var(--color-button);color:var(--color-text)}
                .lfd-ui .lfd-control-section>summary>.lfd-section-drag{order:1;flex:0 0 16px;width:16px;height:16px;line-height:1;font-size:16px;margin:0;cursor:grab;color:var(--color-subtle_text)}
                .lfd-ui .lfd-control-section>summary>.lfd-section-drag:hover{color:var(--color-text)}
                .lfd-ui .lfd-row>label.lfd-control-drag{cursor:grab}
                .lfd-ui .lfd-control-list [data-lfd-drop]{position:relative}
                .lfd-ui .lfd-control-list [data-lfd-drop="into"]{outline:2px solid var(--color-accent);outline-offset:-2px}
                .lfd-ui .lfd-control-list [data-lfd-drop="before"]::before,.lfd-ui .lfd-control-list [data-lfd-drop="after"]::after{
                    content:'';position:absolute;inset-inline:0;z-index:2;height:2px;background:var(--color-accent);pointer-events:none
                }
                .lfd-ui .lfd-control-list [data-lfd-drop="before"]::before{top:0}
                .lfd-ui .lfd-control-list [data-lfd-drop="after"]::after{bottom:0}
                .lfd-ui .lfd-ungroup-drop:not([hidden]){display:grid;place-items:center;min-height:33px;margin:6px 0;padding:4px 8px;border:1px dashed var(--color-border);border-radius:7px;color:var(--color-subtle_text);text-align:center}
                .lfd-ui .lfd-ungroup-drop[hidden]{display:none}
                .lfd-ui :is(.lfd-row,.lfd-field,.lfd-actions,.lfd-binding,.lfd-search,.lfd-float-head){display:flex;gap:4px;align-items:center;min-width:0}
                .lfd-ui .lfd-actions{gap:6px;padding:8px 0}
                .lfd-ui .lfd-actions:empty{display:none}
                .lfd-ui .lfd-actions button:not(.lfd-icon){flex:1}
                .lfd-ui .lfd-actions .lfd-create{background:var(--color-accent);color:var(--color-accent_text)}
                .lfd-ui .lfd-actions .lfd-create.lf-square-action{--lf-action-size:var(--lf-search-size,32px)}
                .lfd-ui .lfd-create.lf-square-action{display:grid;place-items:center;flex:0 0 var(--lf-action-size,28px);inline-size:var(--lf-action-size,28px);block-size:var(--lf-action-size,28px);min-inline-size:var(--lf-action-size,28px);min-block-size:var(--lf-action-size,28px);padding:0}
                .lfd-ui .lfd-create.lf-square-action>i{margin:0;display:grid;place-items:center;inline-size:18px;block-size:18px;line-height:1}
                .lfd-ui .lfd-actions .lfd-create:hover{filter:brightness(1.15)}
                .lfd-ui .lf-search-toolbar .lf-search-toolbar-action.lf-square-action{border-radius:var(--lf-search-radius,8px);border:1px solid var(--color-border);background:var(--color-back);color:var(--color-accent)}
                .lfd-ui .lf-search-toolbar .lf-search-toolbar-action.lf-square-action:hover{filter:none;background:color-mix(in srgb,var(--color-accent) 10%,var(--color-back));border-color:color-mix(in srgb,var(--color-accent) 45%,var(--color-border))}
                .lfd-ui .lfd-tools{padding:4px 0}
                .lfd-ui .lfd-instance-scope{font-size:.82em;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--color-text)}
                .lfd-ui .lfd-tools .lfd-float-trigger{margin-inline-start:auto}
                .lfd-ui .lfd-search{flex:1 1 0;padding:0 6px;color:var(--color-subtle_text);background:var(--color-back);border-radius:5px}
                .lfd-ui .lfd-search input[type=search]{height:28px;border:none;background:transparent;padding-left:1px}
                .lfd-ui .lfd-row{min-height:33px;padding:2px 0 2px 6px;border-radius:5px}
                .lfd-ui .lfd-row>label{flex:0 1 39%;font-size:12px;line-height:25px;cursor:pointer}
                .lfd-ui .lfd-row:has(:disabled)>.lfd-field,.lfd-ui .lfd-row:has(:disabled)>label{opacity:.52}
                .lfd-ui .lfd-row:has(.lfd-switch)>label{flex:1}
                .lfd-ui .lfd-row:has(.lfd-switch) .lfd-field{flex:none}
                .lfd-ui .lfd-row:not(:has(.lfd-more)){padding-right:4px}
                .lfd-ui .lfd-field{flex:1;justify-content:flex-end;position:relative}
                .lfd-ui .lfd-field :is(input,select,textarea),.lfd-ui .lfd-search input{width:100%;flex:1;height:26px;padding:3px 7px;background:var(--color-back);color:var(--color-text);font-size:12px;accent-color:var(--color-accent)}
                .lfd-ui .lfd-field textarea.lfd-text-value{
                    box-sizing:border-box;min-inline-size:0;block-size:auto;min-block-size:26px;
                    max-block-size:74px;field-sizing:content;resize:none;overflow:auto;
                    font-family:inherit;line-height:16px;white-space:pre-wrap;overflow-wrap:anywhere
                }
                .lfd-ui .lfd-field select{appearance:none;padding-right:23px;cursor:pointer;text-overflow:ellipsis}
                .lfd-ui .lfd-choice{flex:1;min-width:0;justify-content:space-between;font-size:12px;min-height:26px;padding:0 7px;background:var(--color-back)}
                .lfd-ui .lfd-slider-row{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:4px;row-gap:1px}
                .lfd-ui .lfd-slider-row:has(>.lfd-more){grid-template-columns:minmax(0,1fr) auto auto}
                .lfd-ui .lfd-slider-row .lfd-field{display:contents}
                .lfd-ui .lfd-slider-row .lfd-exact-control{grid-area:1/2}
                .lfd-ui .lfd-exact-control.lf-controls{height:var(--lf-input-h,28px)!important;width:72px!important}
                .lfd-ui .lfd-exact-control input.lfd-exact{padding-inline-end:18px;background:transparent}
                .lfd-ui .lfd-number-control.lf-controls{flex:0 1 100px!important;width:100px!important;max-width:100%;min-width:0}
                .lfd-ui .lfd-slider-row .lfd-more{grid-area:1/3}
                .lfd-ui .lfd-snap-points{grid-area:3/1/4/-1;min-width:0}
                .lfd-ui .lfd-snap-points .lfd-mark-start{justify-content:flex-start}
                .lfd-ui .lfd-snap-points .lfd-mark-end{justify-content:flex-end}
                .lfd-ui .lfd-snap-points .lfd-mark-label{flex:none;max-inline-size:76px}
                .lfd-ui .lfd-slider-row input[type=range]{grid-column:1/-1;grid-row:2;padding:0;background:none;cursor:ew-resize;height:19px}
                .lfd-ui .lfd-field input[type=color]{padding:1px;cursor:pointer}
                .lfd-ui .lfd-switch{display:block;position:relative;width:29px;height:16px;margin:0 3px;flex:none}
                .lfd-ui .lfd-switch input[type=checkbox]{position:absolute;inset:0;cursor:pointer;width:100%;height:100%;opacity:0;z-index:1}
                .lfd-ui .lfd-switch span{display:block;height:100%;border-radius:12px;background:var(--color-button);padding:3px}
                .lfd-ui .lfd-switch span:before{content:'';display:block;background:var(--color-text);width:10px;height:10px;border-radius:50%}
                .lfd-ui .lfd-switch input:checked+span{background:var(--color-accent)}
                .lfd-ui .lfd-switch input:checked+span:before{transform:translateX(13px);background:var(--color-accent_text)}
                .lfd-ui .lfd-row:has(.lfd-swatch){--lfd-texture-size:28px}
                .lfd-ui .lfd-row:has(.lfd-swatch)>.lfd-more{--lf-action-size:var(--lfd-texture-size);inline-size:var(--lfd-texture-size);block-size:var(--lfd-texture-size);min-inline-size:var(--lfd-texture-size);min-block-size:var(--lfd-texture-size);flex:0 0 var(--lfd-texture-size);padding:0;display:grid;place-items:center}
                .lfd-ui .lfd-row:has(.lfd-swatch)>.lfd-more>i{margin:0}
                .lfd-ui .lfd-field .lfd-swatch{flex:1;justify-content:flex-start;background:var(--color-back);font-size:12px;gap:6px;padding:0 4px;block-size:var(--lfd-texture-size);min-block-size:var(--lfd-texture-size)}
                .lfd-ui .lfd-actions .lfd-add-binding:not(.lf-square-action){min-height:32px;padding-inline:8px}
                .lfd-ui .lfd-actions .lfd-add-binding:not(.lf-square-action):only-child{flex:1}
                .lfd-ui .lfd-binding-draft{border-radius:6px;background:var(--color-back);padding:9px;margin-bottom:8px}
                .lfd-ui .lfd-binding-inline{margin:2px 7px 7px;padding:7px;background:var(--color-ui);border-inline-start:1px solid var(--color-border);border-radius:var(--lf-radius-control,8px)}
                .lfd-ui .lfd-binding button[aria-expanded=true]{color:var(--color-accent)}
                .lfd-ui .lfd-binding-draft .lf-code-editor{min-width:0}
                .lfd-ui .lfd-binding-draft .lf-code-compact pre code{font-size:inherit!important;line-height:inherit!important;white-space:pre!important;overflow-wrap:normal;overflow:visible;text-overflow:clip}
                .lfd-ui .lfd-binding-draft .lf-code-compact pre code *{white-space:inherit!important;overflow-wrap:inherit}
                .lfd-ui .lfd-binding-utilities{margin:3px 0 6px;justify-content:space-between}
                .lfd-ui .lfd-binding-inline .lfd-binding-control{width:auto;background:transparent;color:var(--color-subtle_text);margin:0 auto 0 0}
                .lfd-ui :is(.lfd-binding-folder-add,.lfd-binding-folder-assign){width:calc(100% - 14px);justify-content:flex-start;margin:3px 7px 5px;color:var(--color-accent);background:transparent}
                .lfd-ui :is(.lfd-binding-folder-add,.lfd-binding-folder-assign):is(:hover,[aria-expanded=true]){background:var(--color-button)}
                .lfd-ui .lfd-binding-footer button.lfd-binding-delete{flex:0 0 27px;width:27px;height:27px;padding:0}
                .lfd-ui .lfd-binding-footer button.lfd-binding-delete:hover{background:var(--color-hover);color:var(--color-error)}
                .lfd-ui .lfd-binding-inline .lfd-binding-control:hover{background:var(--color-hover);color:var(--color-text)}
                .lfd-ui .lfd-binding-control{justify-content:flex-start;width:100%;margin:3px 0 8px;padding-inline:8px}
                .lfd-ui:has(.lfd-binding-draft:not([hidden])) .lfd-empty-control{display:none}
                .lfd-ui .lfd-bindings-list > details[data-selected]{--lfd-selection-border:color-mix(in srgb,var(--color-accent) 68%,var(--color-border));border-color:var(--lfd-selection-border);outline:2px solid var(--lfd-selection-border);outline-offset:-2px}
                .lfd-ui .lfd-bindings-list > details[data-selected] > summary{color:var(--color-accent)}
                .lfd-ui .lfd-bindings-list > details[data-selected] > summary .lf-subsection-title{color:inherit}
                .lfd-ui .lfd-binding-draft .lfd-target-actions button{justify-content:flex-start}
                .lfd-ui .lfd-binding-draft .lfd-binding-status{margin:2px 0;font-size:12px;overflow-wrap:anywhere}
                .lfd-ui .lfd-binding-drop{width:100%;justify-content:flex-start;margin:0 0 8px;color:var(--color-subtle_text);background:var(--color-back);font-size:12px}
                .lfd-ui .lfd-drag-over{outline:1px dashed var(--color-accent);outline-offset:-1px;color:var(--color-text);background:var(--lfd-soft)}
                .lfd-drag-label{position:fixed;z-index:30;pointer-events:none;padding:5px 8px;border-radius:5px;color:var(--color-text);background:var(--color-button);font-size:12px}
                .lfd-ui .lfd-swatch img.icon{flex:none;object-fit:contain;image-rendering:pixelated;width:23px;height:23px;background:var(--color-button);border-radius:3px;margin:0}
                .lfd-ui .lfd-swatch i:not(.lf-menu-caret){color:var(--color-subtle_text)}
                .lfd-ui .lfd-swatch .lf-menu-caret{margin-inline-start:auto}
                .lfd-ui .lfd-binding button:first-child{flex:1;justify-content:flex-start;text-align:left;background:var(--color-button);margin:2px 0;width:100%;padding:5px 7px;gap:9px}
                .lfd-ui .lfd-binding button:first-child i{color:var(--color-accent)}
                .lfd-pose-dock{padding:5px 7px 6px;background:var(--color-ui);}
                .lfd-pose-dock .lfd-pose-toolbar{display:flex;align-items:center;gap:3px;min-width:0;}
                .lfd-pose-dock .lfd-pose-toolbar .lf-square-action{flex:0 0 27px;width:27px;height:27px;display:grid;place-items:center;border-radius:var(--lf-radius-control,8px);}
                .lfd-pose-dock .lfd-pose-picker{display:grid;grid-template-columns:16px minmax(0,1fr) 16px;align-items:center;flex:1;min-width:0;height:27px;background:var(--color-back);gap:5px;padding:0 6px;border-radius:var(--lf-radius-control,8px);}
                .lfd-pose-picker > span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:start;}
                .lfd-pose-dock .lfd-pose-picker > i{align-self:center;justify-self:center;margin:0;}
                @container (max-width:235px){.lfd-pose-dock .lfd-pose-picker{grid-template-columns:minmax(0,1fr) 16px}.lfd-pose-picker > i:first-child{display:none}}
                .lfd-pose-empty{flex:1;min-width:0;margin:0 4px;color:var(--color-subtle_text);font-size:12px;}
                .lfd-ui .lfd-binding>button:first-child>span{flex:1}.lfd-ui .lfd-binding code,.lfd-ui .lfd-binding-source{display:block;color:var(--color-subtle_text);font-size:11px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
                .lfd-ui code{display:block;font-size:11px;color:var(--color-subtle_text);margin-top:2px}
                .lfd-ui .lfd-more{color:var(--color-text);opacity:.82}
                /* Keep the folder surface stable so each control retains its own hover contrast. */
                .lfd-ui :is(.lfd-row,.lfd-binding):is(:hover,:focus-within) .lfd-more{opacity:1}
                .lfd-ui .lfd-row:has(.lfd-more)>label:hover{color:var(--color-accent)}
                .lfd-ui button:not(:disabled):not(.lf-compact-tabs > button):hover,.lfd-ui .lfd-field :is(select,.lfd-swatch):not(:disabled):hover{background-color:var(--color-selected);color:var(--color-light)}
                .lfd-ui details.lf-disclosure-controls :is(.lfd-swatch,.lfd-choice,select,textarea.lfd-text-value,input:not([type=range],[type=checkbox],.lfd-exact),.lfd-more,.lfd-binding button:first-child,.lfd-field button.lfd-icon){
                    background:var(--lf-folder-control-bg,color-mix(in srgb,var(--color-back) 45%,var(--color-button)));color:var(--color-text);opacity:1
                }
                .lfd-ui details.lf-disclosure-controls :is(.lfd-swatch,.lfd-choice,select,.lfd-more,.lfd-binding button:first-child,.lfd-field button.lfd-icon):not(:disabled):hover{
                    background:var(--lf-folder-control-hover,var(--color-button));color:var(--color-text)
                }
                .lfd-ui details.lf-disclosure-controls .lfd-switch input:not(:checked)+span{background:var(--lf-folder-control-bg,color-mix(in srgb,var(--color-back) 45%,var(--color-button)))}
                .lfd-ui details.lf-disclosure-controls .lfd-row:has(:disabled)>.lfd-field{opacity:.62}
                .lfd-ui button:disabled{cursor:default}
                .lfd-ui :focus-visible:not(.lfd-exact,.lf-slider-track),.lfd-ui .lfd-switch input:focus-visible+span{outline:1px solid var(--color-accent);outline-offset:-1px}
                .lfd-float{position:fixed;z-index:20;top:12vh;right:min(30vw,350px);width:min(348px,94vw);max-height:80vh;display:flex;flex-direction:column;outline:1px solid var(--lfd-line);outline-offset:-1px;border-radius:9px;overflow:hidden;background:var(--color-ui)}
                .lfd-float .lfd-float-head{cursor:move;background:var(--color-back);padding:6px 10px;gap:8px}
                .lfd-float-head strong{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
                .lfd-float-head>i{color:var(--color-accent)}
                .lfd-float-body{overflow:auto;padding:0 10px 6px}

                @container(max-width:275px){.lfd-ui .lfd-row:has(.lfd-swatch){flex-wrap:wrap}.lfd-ui .lfd-row:has(.lfd-swatch)>label{flex-basis:100%;line-height:18px}}
            `));
            const inspectorFields=[
                {key:'position',icon:'open_with',label:t("position"),poseLabel:t("offset"),step:.25,reset:0},
                {key:'rotation',icon:'sync',label:t("rotation"),poseLabel:t("rotation"),step:1,reset:0},
                {key:'scale',icon:'aspect_ratio',label:t("scale"),poseLabel:t("scale"),step:.1,reset:1}
            ];
            // Embed Light Manager's real custom_vector/NumSlider control inside
            // the Vue inspector. The form owns its native DOM; Vue only owns the
            // mount point, model identity and the edit transaction.
            const sceneVectorComponent={
                props:['field','value','elementId','pose'],
                template:'<div class="lf-links-shared-vector" ref="host"></div>',
                methods:{
                    currentElement(){const element=selected();return !disposed&&Project===this._vectorProject&&element?.uuid===this.elementId?element:null;},
                    beginEdit(){
                        if(this._vectorEdit||!this.currentElement())return;
                        const element=this.currentElement();
                        Undo.initEdit({elements:[element]});
                        this._vectorEdit={element,changed:false};
                    },
                    changeVector({result,changed_keys}){
                        if(changed_keys?.length&&!changed_keys.includes(this.field.key))return;
                        const element=this.currentElement(),next=result?.[this.field.key];
                        if(!element||!Array.isArray(next)||next.length!==3||!next.every(Number.isFinite))return;
                        if(next.every((value,index)=>value===element[this.field.key][index]))return;
                        const single=!this._vectorEdit;
                        if(single)this.beginEdit();
                        if(!this._vectorEdit)return;
                        element.extend({[this.field.key]:next.slice()});
                        element.preview_controller?.updateTransform?.(element);
                        window.ShaderEngine?.requestPreviewRender?.({cause:'scene_link_edit'});
                        this._vectorEdit.changed=true;
                        if(single)this.finishEdit();
                    },
                    finishEdit(){
                        const transaction=this._vectorEdit;
                        if(!transaction)return;
                        this._vectorEdit=null;
                        if(transaction.changed)Undo.finishEdit(t("edit_linked_transform"));
                        else Undo.cancelEdit(false);
                        if(!disposed&&Project===this._vectorProject)syncPanel();
                    },
                    syncValue(value){
                        if(this._vectorEdit||!this._vectorForm)return;
                        const control=this._vectorForm.form_data[this.field.key];
                        if(!control||!Array.isArray(value)||value.length!==3)return;
                        if(control.getValue().some((number,index)=>number!==value[index]))control.setValue(value.slice(),false);
                    },
                    disposeForm(){
                        this.finishEdit();
                        const form=this._vectorForm;
                        this._vectorForm=null;
                        if(this._vectorListener?.delete)this._vectorListener.delete();
                        else if(typeof this._vectorListener==='function')this._vectorListener();
                        else form?.removeListener?.('change',this._vectorCallback);
                        this._vectorListener=null;this._vectorCallback=null;
                        if(!form)return;
                        if(typeof form.delete==='function')form.delete();
                        else for(const control of Object.values(form.form_data)){
                            control.native_vector_sliders?.forEach(slider=>slider.delete?.());
                            control.numberEditors?.forEach(editor=>editor.dispose?.());
                        }
                        form.node.remove();
                    }
                },
                watch:{value:{handler(next){this.syncValue(next);},deep:true}},
                mounted(){
                    this._vectorProject=Project;
                    const key=this.field.key;
                    const form=new InputForm((window.LightManagerUI?.prepareForm||((config)=>config))({
                        [key]:window.LightManagerUI.formDesign.vector({
                            label:this.pose?this.field.poseLabel:this.field.label,hide_header:true,resettable:false,axis_labels:true,dimensions:3,
                            value:this.value.slice(),default:[this.field.reset,this.field.reset,this.field.reset],
                            step:this.field.step,onBefore:()=>this.beginEdit(),onAfter:()=>this.finishEdit()
                        })
                    }));
                    // Blockbench applies Form's own 6px padding with a higher
                    // cascade layer priority than plugin CSS; remove it only
                    // for this embedded, already-titled 28px vector.
                    form.node.style.setProperty('padding','0px','important');
                    this._vectorForm=form;
                    this._vectorCallback=event=>this.changeVector(event);
                    this._vectorListener=form.on('change',this._vectorCallback);
                    const vector=form.form_data[key];
                    vector.inputs_container.style.height='28px';
                    Array.from(vector.inputs_container.children).forEach((row,index)=>{
                        const axis=row.querySelector(':scope > span');
                        if(axis)axis.style.color='var(--color-axis-'+['x','y','z'][index]+')';
                    });
                    for(const slider of vector.native_vector_sliders||[]){
                        slider.node.style.height='28px';
                        slider.node.style.borderRadius='8px';
                        slider.jq_inner.css({'justify-content':'center','text-align':'center'});
                        // Scene Links previously rejected blank/non-numeric XYZ
                        // edits. Blockbench's NumSlider otherwise converts blank
                        // text (or invalid pasted vector parts) to zero.
                        const stopInput=slider.stopInput;
                        slider.stopInput=function(...args){
                            if(this.jq_inner.hasClass('editing')){
                                const raw=this.jq_inner.text().trim().replace(/,(?=\d+$)/,'.');
                                const parts=raw.split(/\s+/);
                                const numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
                                if(![1,3].includes(parts.length)||!parts.every(part=>numeric.test(part)&&Number.isFinite(Number(part)))){
                                    this.jq_inner.text(String(this.value));
                                }
                            }
                            return stopInput.apply(this,args);
                        };
                    }
                    this.$refs.host.append(form.node);
                },
                beforeDestroy(){this.disposeForm();}
            };
            inspector=new Panel('lightflow_scene_links_inspector',{name:t("scene_links"),icon:'kid_star',growable:true,resizable:true,
                condition:{modes:['edit','render'],project:true,method:()=>Modes.render||
                    !window.LightManagerUI?.workspace?.canDockEditInspector?.()||
                    window.LightManagerUI.workspace.isEditInspector('lightflow_scene_links_inspector')},
                default_position:{slot:'right_bar',height:350,folded:false,attached_to:'transform',attached_index:1},
                component:{
                    components:{'lf-scene-vector':sceneVectorComponent},
                    data(){return {currentId:'',rootId:'',name:'',rootName:'',pose:false,renderMode:false,sharedVectors:false,status:'',statusKey:'ready',path:'',file:'',poseMode:'additive',modified:0,stats:null,materialLimit:false,hasTextureChoice:false,textureLabel:'',choiceMenu:'',hasSecondarySkinLayer:false,secondarySkinLayer:false,hasFlipbooks:false,animateFlipbooks:true,sceneTexts:[],sceneTextId:'',sceneTextLocked:false,sceneTextAvailable:false,animations:[],animationId:'',playing:false,playbackTime:0,animationLength:0,loop:false,values:{position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]},fields:inspectorFields};},
                    computed:{
                        sceneText(){return this.sceneTexts.find(text=>text.id===this.sceneTextId)||null;}
                    },
                    methods:{
                        syncSelection(){
                            const element=selected(),root=rootOf(element);
                            // Keep the same receiver DOM (and folder/focus state) when
                            // moving between this actor and one of its pose bones.
                            this.$nextTick?.(()=>{
                                if(!disposed&&this.rootId===(root?.uuid||'')&&rootOf(selected())===root)
                                    renderReceiver(this.$refs.parameters,root);
                            });
                            if(this.currentId!==element?.uuid||this._choiceMenuProject!==Project)this.closeChoiceMenu();
                            this.sharedVectors=typeof InputForm!=='undefined'&&typeof FormElement!=='undefined'&&!!FormElement.types?.custom_vector&&!!window.LightManagerUI?.formDesign?.vector;
                            this.currentId=element?.uuid||'';this.rootId=root?.uuid||'';this.pose=element?.type==='lightflow_pose_group';this.renderMode=!!Modes.render;
                            this.name=element?.name||'';this.rootName=root?.name||'';this.status=root?statusText(root):'';this.statusKey=root?._lightflowStatus||'ready';
                            this.path=root?sourcePath(root):'';this.file=this.path.split(/[\\/]/).pop()||t("source_unavailable");
                            this.poseMode=this.pose?element.pose_mode||'additive':'additive';
                            this.values={position:element?.position?.slice()||[0,0,0],rotation:element?.rotation?.slice()||[0,0,0],scale:element?.scale?.slice()||[1,1,1]};
                            this.stats=root?._lightflowManifest||null;this.materialLimit=!!root?._lightflowMaterialLimit;
                            const resources=activeMounts.get(root);
                            const records=mountedSceneTexts.get(root);
                            const texts=records?core.sceneTextEntriesForPose(records,this.pose?element:null):[];
                            const textOverrides=texts.length?core.readSceneTextOverrides(root.scene_text_overrides):null;
                            this.sceneTexts=texts.map(([id,{source,node}])=>({
                                id,name:source.name||t('scene_text'),visible:node.visible,overridden:textOverrides.has(id)
                            }));
                            const textId=selectedSceneTexts.get(element);
                            this.sceneTextId=this.sceneTexts.some(text=>text.id===textId)?textId:this.sceneTexts[0]?.id||'';
                            this.sceneTextLocked=!!(root?.locked||element?.locked);
                            this.sceneTextAvailable=!!window.LightflowSceneText;
                            this.hasFlipbooks=(root?.include_geometry!==false||root?.include_billboards!==false)&&!!resources?.stillFrames.size;
                            this.animateFlipbooks=root?.animate_flipbooks!==false;
                            this.hasSecondarySkinLayer=!!resources?.hasSecondarySkinLayer&&root.include_geometry!==false;
                            this.secondarySkinLayer=root?.secondary_skin_layer===true;
                            this.hasTextureChoice=!!resources&&textureOverrideAvailable(resources,root,this.pose?element.source_group_id:null);
                            this.textureLabel=instanceTexture(element,resources)?.name||t(element?.texture_override
                                ?'missing_instance_texture':this.pose?'inherit_instance_texture':'source_default_texture');
                            this.animations=this.stats?.animations||[];this.animationId=root?.animation_id||'';this.loop=!!root?.animation_loop;this.animationLength=Number(animationFor(root)?.length)||0;this.syncPlayback();
                            let count=0;
                            root?.forEachChild?.(child=>{if(child.type==='lightflow_pose_group'&&(child.pose_mode==='absolute'||child.position?.some(v=>v!==0)||child.rotation?.some(v=>v!==0)||child.scale?.some(v=>v!==1)))count++;});
                            this.modified=count;
                        },
                        closeChoiceMenu(){
                            if(this._choiceMenu?.node.isConnected)this._choiceMenu.hide();
                        },
                        openChoiceMenu(kind,anchor,items,{textureSearch=false}={}){
                            if(this.choiceMenu===kind){this.closeChoiceMenu();return;}
                            this.closeChoiceMenu();
                            const project=Project,element=selected();
                            for(const item of items){
                                if(typeof item.click!=='function')continue;
                                const choose=item.click;
                                item.click=()=>{
                                    if(!disposed&&Project===project&&selected()===element&&anchor.isConnected)choose();
                                };
                            }
                            const search=textureSearch&&window.LightManagerUI?.searchMenu;
                            const menu=new Menu('lightflow_scene_link_'+kind,items,{
                                searchable:!search&&(textureSearch||items.length>12),
                                onClose:()=>{
                                    if(this._choiceMenu!==menu)return;
                                    this.choiceMenu='';
                                    this._choiceMenu=null;
                                    this._choiceMenuProject=null;
                                }
                            });
                            this._choiceMenu=menu;this._choiceMenuProject=project;
                            // Use the existing Lightflow-sized Blockbench menu on all inspector pickers.
                            menu.node.classList.add('lf-links-choice-menu');
                            menu.node.style.maxHeight='min(420px, calc(100vh - 56px))';
                            menu.node.style.width='min(280px, calc(100vw - 16px))';
                            menu.open(anchor);
                            this.choiceMenu=kind;
                            if(search)search(menu,Object.fromEntries(items.filter(item=>item.id).map(item=>[item.id,item])),anchor,{labeledSections:true,descriptions:true});
                        },
                        openSceneTextMenu(event){
                            this.openChoiceMenu('scene_text',event.currentTarget,this.sceneTexts.map(text=>({
                                name:text.name,icon:'text_fields',marked:this.sceneTextId===text.id,
                                click:()=>{
                                    selectedSceneTexts.set(selected(),text.id);
                                    this.sceneTextId=text.id;
                                }
                            })));
                        },
                        sceneTextTarget(){
                            const element=selected(),root=rootOf(element),id=this.sceneTextId;
                            if(element?.uuid!==this.currentId||root?.uuid!==this.rootId||root.locked||element.locked||!this.sceneText)return null;
                            const record=mountedSceneTexts.get(root)?.get(id);
                            return record&&(record.pose??root)===element?{root,id,record}:null;
                        },
                        editSceneText(){
                            const target=this.sceneTextTarget();
                            if(!target?.record.entry)return;
                            const {root,id,record}=target;
                            const before=root.scene_text_overrides;
                            window.LightflowSceneText?.edit(Project,record.entry,edited=>{
                                if(root.scene_text_overrides!==before)return false;
                                return changeSceneTextOverride(root,id,record,patch=>{
                                    const next=core.sceneTextOverride(record.base,edited);
                                    if(typeof patch?.visible==='boolean')next.visible=patch.visible;
                                    return next;
                                },'edit_scene_text');
                            });
                        },
                        toggleSceneText(){
                            const target=this.sceneTextTarget();
                            if(!target)return;
                            const {root,id,record}=target;
                            const visible=!record.node.visible;
                            changeSceneTextOverride(root,id,record,patch=>{
                                const next={...patch};
                                if(visible===(record.source.visibility!==false))delete next.visible;
                                else next.visible=visible;
                                return next;
                            },visible?'show_scene_text':'hide_scene_text');
                        },
                        resetSceneText(){
                            const target=this.sceneTextTarget();
                            if(target)changeSceneTextOverride(target.root,target.id,target.record,()=>null,'reset_scene_text');
                        },
                        toggleSecondarySkinLayer(event){
                            const element=selected();
                            if(element?.uuid!==this.rootId||!this.hasSecondarySkinLayer)return;
                            edit(element,{secondary_skin_layer:event.target.checked},t('toggle_skin_layer'));
                        },
                        toggleFlipbooks(event){
                            const element=selected();
                            if(element?.uuid===this.rootId&&this.hasFlipbooks)
                                edit(element,{animate_flipbooks:event.target.checked},t('animate_linked_textures'));
                        },
                        openTextureMenu(event){
                            const element=selected(),root=rootOf(element),project=Project,anchor=event.currentTarget;
                            if(!root||!this.hasTextureChoice)return;
                            if(this.choiceMenu==='texture'){this.closeChoiceMenu();return;}
                            const resources=activeMounts.get(root),pose=element!==root;
                            const defaultChoice=pose?'inherit_instance_texture':'source_default_texture';
                            const sourceTextures=resources?.result.model.textures||[];
                            const choose=id=>{
                                if(disposed||Project!==project||selected()!==element||rootOf(element)!==root||!anchor.isConnected||
                                    activeMounts.get(root)!==resources||
                                    (id.startsWith('project:')&&!project.textures.some(texture=>'project:'+texture.uuid===id)))return;
                                anchor.focus();
                                if(id===element.texture_override)return;
                                Undo.initEdit({elements:[element]});
                                element.extend({texture_override:id});
                                syncInstanceTexture(root);
                                Undo.finishEdit(t(pose?'change_bone_texture':'change_instance_texture'));
                                syncPanel();
                            };
                            const items=[{id:defaultChoice,name:t(defaultChoice),icon:'image',click:()=>choose('')}];
                            if(sourceTextures.length)items.push(new MenuSeparator('linked_project',t('linked_project_textures')));
                            for(const [index,texture] of sourceTextures.entries()){
                                const id=sourceTextureId(texture,index),url=getTextureSource(texture,resources.result.path);
                                const icon=document.createElement('img');
                                icon.className='icon';
                                if(url)icon.src=url;
                                items.push({id,name:texture.name||texture.id||String(index+1),description:texture.path,icon:url?icon:'texture',click:()=>choose(id)});
                            }
                            if(project.textures?.length)items.push(new MenuSeparator('current_project',t('current_project_textures')));
                            for(const texture of project.textures||[]){
                                const id='project:'+texture.uuid;
                                const icon=texture.img?.cloneNode(false);
                                if(icon)icon.className='icon';
                                items.push({id,name:texture.name,description:texture.path,icon:icon?.src?icon:'texture',click:()=>choose(id)});
                            }
                            const current=items.find(item=>item.id===(element.texture_override||defaultChoice));
                            if(current)current.marked=true;
                            this.openChoiceMenu('texture',anchor,items,{textureSearch:true});
                        },
                        syncPlayback(){const root=OutlinerNode.uuids?.[this.rootId];this.playbackTime=animationTime(root);this.playing=!!root?._lightflowPlaying;},
                        chooseAnimation(event){setAnimation(selected(),event.target.value);},
                        play(){togglePlayback(selected());},
                        scrub(event){setAnimationTime(selected(),event.target.value);},
                        previewTime(event){const root=rootOf(selected());if(!root)return;root._lightflowPlaying=false;root._lightflowTime=Number(event.target.value)||0;updateAnimatedTree(root);this.syncPlayback();},
                        toggleLoop(){const root=rootOf(selected());if(root)edit(root,{animation_loop:!root.animation_loop},t("change_linked_animation_loop"));},
                        commitAxis(event,key,axis){
                            const element=selected();if(!element||element.uuid!==this.currentId)return;
                            const value=Number(event.target.value);if(!event.target.value.trim()||!Number.isFinite(value)){event.target.value=this.values[key][axis];return;}
                            if(value===element[key][axis])return;
                            const next=element[key].slice();next[axis]=value;
                            edit(element,{[key]:next},t("edit_linked_transform"));
                        },
                        resetField(field){const element=selected();if(element?.uuid!==this.currentId)return;edit(element,{[field.key]:[field.reset,field.reset,field.reset]},t("reset_linked_transform"));},
                        cancelAxis(event,key,axis){event.target.value=this.values[key][axis];event.target.blur();},
                        setPoseMode(mode){const element=selected();if(element?.type==='lightflow_pose_group'&&element.pose_mode!==mode)edit(element,{pose_mode:mode},t("change_pose_mode"));},
                        selectRoot(){const root=OutlinerNode.uuids[this.rootId];root?.clickSelect?.();if(root&&!root.selected)root.select();},
                        openSource(){openAction.trigger();},refresh(){refreshAction.trigger();},relink(){relocateAction.trigger();},resetPose(){resetAction.trigger();},add(){showSourcePicker();}
                    },
                    mounted(){this.syncSelection();},
                    beforeDestroy(){this.closeChoiceMenu();},
                    template:`<div class="lf-links-inspector">
                        <div v-if="!currentId" class="lf-links-inspector-empty"><i class="material-icons">kid_star</i><strong>${t("build_a_scene_with_linked_projects")}</strong><p>${t("choose_an_instance_in_the_outliner_to_place_it_or_open_a_group_t")}</p><button type="button" @click="add"><i class="material-icons">add</i>${t("add_linked_scene")}</button></div>
                        <template v-else>
                            <div class="lf-links-inspector-head">
                                <button v-if="pose" type="button" class="lf-links-back" @click="selectRoot" :title="rootName" :aria-label="'${t("select_instance")}'"><i class="material-icons">arrow_back</i></button>
                                <i v-else class="material-icons lf-links-head-icon">kid_star</i>
                                <div class="lf-links-title"><strong :title="name">{{ name }}</strong></div>
                                <span v-if="!pose" class="lf-links-status" :class="'lf-links-status-'+statusKey"><span class="lf-links-status-dot"></span>{{ status }}</span>
                                <button v-else type="button" class="lf-links-icon-action" @click="resetPose" :title="'${t("reset_group_pose")}'" :aria-label="'${t("reset_group_pose")}'"><i class="material-icons">restart_alt</i></button>
                            </div>
                            <div key="scene-link-owner-controls" ref="parameters" class="lfd-ui"></div>
                            <div v-if="!pose" class="lf-links-source-card">
                                <div class="lf-links-source-title"><i class="material-icons">description</i><span :title="path+(stats ? ' · '+stats.groups.length+' ${t("groups")}, '+stats.elements.length+' ${t("elements")}, '+stats.textures.length+' ${t("textures")}' : '')">{{ file }}</span><span v-if="materialLimit" class="lf-links-material-badge" :title="'${t("source_material_overrides_are_not_linked_yet")}'">${t("textures_only")}</span></div>
                                <div class="lf-links-source-actions" role="group" aria-label="${t("source_actions")}">
                                    <button type="button" class="lf-links-source-update" :class="{pending:statusKey==='changed'}" @click="refresh" :disabled="statusKey==='updating'" :title="'${t("read_the_latest_saved_source")}'" aria-label="${t("update")}"><i class="material-icons">sync</i><span>${t("update")}</span></button>
                                    <button type="button" class="lf-links-icon-action" @click="openSource" :title="'${t("edit_the_source_project")}'" aria-label="${t("open_2")}"><i class="material-icons">open_in_new</i></button>
                                    <button type="button" class="lf-links-icon-action" @click="relink" :title="'${t("find_a_moved_source")}'" aria-label="${t("find")}"><i class="material-icons">folder_open</i></button>
                                </div>
                            </div>
                            <button v-if="hasTextureChoice" type="button" class="lf-links-menu-choice" aria-haspopup="menu" :aria-expanded="String(choiceMenu==='texture')" :aria-label="(pose ? '${t("bone_texture")}' : '${t("instance_texture")}')+' · '+textureLabel" :title="(pose ? '${t("bone_texture")}' : '${t("instance_texture")}')+' · '+textureLabel" @click="openTextureMenu">
                                <i class="material-icons" aria-hidden="true">texture</i><span>{{ textureLabel }}</span><i class="fas fa-caret-down lf-menu-caret" aria-hidden="true"></i>
                            </button>
                            <label v-if="!pose && hasSecondarySkinLayer" class="lf-links-skin-layer">
                                <input type="checkbox" :checked="secondarySkinLayer" @change="toggleSecondarySkinLayer" @keydown.space.stop.prevent="!$event.repeat && $event.target.click()"> ${t("secondary_skin_layer")}
                            </label>
                            <label v-if="!pose && hasFlipbooks" class="lf-links-skin-layer" title="${t("animate_linked_textures_desc")}">
                                <input type="checkbox" :checked="animateFlipbooks" @change="toggleFlipbooks" @keydown.space.stop.prevent="!$event.repeat && $event.target.click()"> ${t("animate_linked_textures")}
                            </label>
                            <div v-if="sceneTexts.length" class="lf-links-terrain-layers lf-subsection-guide lf-component-subsection">
                                <label class="lf-links-section-label" :for="sceneTexts.length > 1 ? 'lf-links-scene-text' : null">${t("scene_text")}</label>
                                <div class="lf-links-terrain-layer-row">
                                    <button v-if="sceneTexts.length > 1" id="lf-links-scene-text" class="lf-links-menu-choice" type="button" aria-haspopup="menu"
                                        :aria-expanded="String(choiceMenu==='scene_text')" :aria-label="'${t("scene_text")}'+': '+(sceneText && sceneText.name)" @click="openSceneTextMenu">
                                        <span>{{ sceneText && sceneText.name }}</span><i class="fas fa-caret-down lf-menu-caret" aria-hidden="true"></i>
                                    </button>
                                    <span v-else id="lf-links-scene-text" class="lf-links-single-choice" :title="sceneTexts[0].name">{{ sceneTexts[0].name }}</span>
                                    <button type="button" class="lf-links-icon-action" :disabled="sceneTextLocked || !sceneTextAvailable" title="${t('edit_scene_text')}" aria-label="${t('edit_scene_text')}" @click="editSceneText"><i class="material-icons" aria-hidden="true">edit</i></button>
                                    <button v-if="sceneText" type="button" class="lf-links-icon-action" :disabled="sceneTextLocked" :title="sceneText.visible ? '${t('hide_scene_text')}' : '${t('show_scene_text')}'" :aria-label="sceneText.visible ? '${t('hide_scene_text')}' : '${t('show_scene_text')}'" @click="toggleSceneText"><i class="material-icons" aria-hidden="true">{{ sceneText.visible ? 'visibility' : 'visibility_off' }}</i></button>
                                    <button v-if="sceneText && sceneText.overridden" type="button" class="lf-links-icon-action" :disabled="sceneTextLocked" title="${t('reset_scene_text')}" aria-label="${t('reset_scene_text')}" @click="resetSceneText"><i class="material-icons" aria-hidden="true">restart_alt</i></button>
                                </div>
                                <p v-if="!sceneTextAvailable" class="lf-links-notice">${t('scene_text_requires_studio')}</p>
                            </div>
                            <div v-if="!pose && statusKey!=='ready'" class="lf-links-notice" role="status"><i class="material-icons">{{ statusKey==='updating' ? 'sync' : 'info_outline' }}</i><span>{{ status }}</span></div>
                            <div v-if="renderMode" class="lf-links-section-label"><span>{{ pose ? '${t("pose_this_group")}' : '${t("place_the_instance")}' }}</span><span v-if="!pose && modified" class="lf-links-pose-count">{{ modified }} ${t("posed")}</span></div>
                            <div v-if="pose" class="lf-links-mode" role="group" :aria-label="'${t("pose_mode")}'"><button type="button" :class="{active:poseMode==='additive'}" :aria-pressed="poseMode==='additive'" :title="'${t("adds_to_the_source_pose_follows_later_source_edits")}'" @click="setPoseMode('additive')">${t("additive")}</button><button type="button" :class="{active:poseMode==='absolute'}" :aria-pressed="poseMode==='absolute'" :title="'${t("keeps_fixed_values_if_the_source_pose_changes")}'" @click="setPoseMode('absolute')">${t("absolute")}</button></div>
                            <template v-if="renderMode"><div class="lf-links-transform" v-for="field in fields" :key="field.key"><div class="lf-links-transform-head"><label><i class="material-icons">{{ field.icon }}</i>{{ pose ? field.poseLabel : field.label }}</label><button type="button" class="lf-links-reset-field" @click="resetField(field)" :title="'${t("reset")}'+' '+field.label" :aria-label="'${t("reset")}'+' '+field.label"><i class="material-icons">restart_alt</i></button></div><lf-scene-vector v-if="sharedVectors" :key="currentId+'_'+field.key" :element-id="currentId" :field="field" :pose="pose" :value="values[field.key]"></lf-scene-vector><div v-else class="lf-links-axis-row"><label v-for="(axis,index) in ['X','Y','Z']" :key="axis" :class="'lf-links-axis-'+axis.toLowerCase()"><span class="lf-links-axis-marker" aria-hidden="true">{{ axis }}</span><input type="number" :step="field.step" :value="values[field.key][index]" :aria-label="(pose ? field.poseLabel : field.label)+' '+axis" @change="commitAxis($event,field.key,index)" @keydown.enter="$event.target.blur()" @keydown.esc.stop.prevent="cancelAxis($event,field.key,index)"></label></div></div></template>
                        </template>
                    </div>`
                }});
            motionPanel=new Panel('lightflow_scene_links_animation',{
                name:t("linked_animation"),icon:'cinematic_blur',growable:true,resizable:true,
                condition:()=>!!Project&&!!Modes.animate&&!!rootOf(selected())?._lightflowManifest?.animations?.length,
                default_position:{slot:'right_bar',height:185,folded:false,sidebar_index:7},
                component:{
                    data(){return {rootId:'',rootName:'',summary:'',locked:false,offset:0,loop:false,time:0,count:0};},
                    methods:{
                        syncSelection(){const root=rootOf(selected());this.rootId=root?.uuid||'';this.rootName=root?.name||'';this.locked=!!root?.animation_locked;this.offset=Number(root?.animation_offset)||0;this.loop=root?.animation_loop_override?!!root.animation_loop:animationFor(root)?.loop==='loop';
                            const clips=animationsFor(root);this.count=clips.length;this.summary=clips.length===1?clips[0].name:clips.length?clips.length+' '+t("animations"):t("original_pose");this.syncPlayback();},
                        syncPlayback(){const root=rootOf(selected());this.time=animationTime(root);},
                        choose(event){showAnimationMenu(rootOf(selected()),event.currentTarget);},
                        setClock(locked){const root=rootOf(selected());if(!root||root.uuid!==this.rootId)return;const time=timelineClock(root);if(!!root.animation_locked===locked&&(!locked||Number(root.animation_time)===time))return;edit(root,{animation_locked:locked,...(locked?{animation_time:time}:{})},t("change_linked_clock"));updateAnimatedTree(root);ensureTimeline();},
                        setOffset(event){const root=rootOf(selected()),raw=event.target.value.trim(),value=Number(raw);if(!root||root.uuid!==this.rootId||!raw||!Number.isFinite(value)){event.target.value=this.offset;return;}if(value===Number(root.animation_offset||0))return;edit(root,{animation_offset:value},t("offset_linked_animation"));ensureTimeline();updateAnimatedTree(root);},
                        cancelOffset(event){event.target.value=this.offset;event.target.blur();},
                        toggleLoop(){const root=rootOf(selected());if(!root||root.uuid!==this.rootId)return;edit(root,{animation_loop:!this.loop,animation_loop_override:true},t("change_linked_loop"));updateAnimatedTree(root);}
                    },
                    mounted(){this.syncSelection();},
                    template:`<div class="lf-links-inspector lf-links-animation-panel">
                        <div class="lf-links-clock-head"><strong :title="rootName">{{ rootName }}</strong><span :title="'${t("evaluated_clip_time")}'">{{ time.toFixed(2) }} s</span></div>
                        <button type="button" class="lf-links-animation-picker" @click="choose" aria-haspopup="menu" aria-label="${t("choose_linked_animations")}" :title="'${t("linked_clips")}: '+summary"><i class="material-icons">movie</i><span>{{ summary }}</span><i class="fas fa-caret-down lf-menu-caret" aria-hidden="true"></i></button>
                        <div class="lf-links-mode lf-links-clock-mode" role="group" :aria-label="'${t("animation_clock")}'"><button type="button" :class="{active:!locked}" :aria-pressed="!locked" @click="setClock(false)" :title="'${t("follow_the_native_timeline_plus_offset")}'"><i class="material-icons">timeline</i>Timeline</button><button type="button" :class="{active:locked}" :aria-pressed="locked" @click="setClock(true)" :title="'${t("keep_the_pose_at_the_current_timeline_time")}'"><i class="material-icons">lock</i>Lock in</button></div>
                        <div class="lf-links-clock-settings"><label class="lf-links-global-offset" :title="'${t("offset_all_linked_clips")}'"><span>${t("time_offset")}</span><input type="number" step="0.05" :value="offset" aria-label="${t("offset_all_linked_clips")}" @change="setOffset" @keydown.enter="$event.target.blur()" @keydown.esc.stop.prevent="cancelOffset"><small>s</small></label><button type="button" class="lf-links-loop-toggle" :class="{active:loop}" :aria-pressed="loop" :title="'${t("default_clip_loop")}'" @click="toggleLoop"><i class="material-icons">{{ loop ? 'check_box' : 'check_box_outline_blank' }}</i><span>${t("loop_animation")}</span></button></div>
                    </div>`
                }
            });
            owned.push(motionPanel);
            const libraryHost=document.createElement('li');
            const libraryVM=new Vue({
                data(){return {instances:[],selectedId:'',folded:{},query:''};},
                methods:{
                    sync(){this.selectedId=rootOf(selected())?.uuid||'';this.instances=(Project?.elements||[]).filter(root=>root.type==='lightflow_scene_instance'&&root._lightflowManifest?.animations?.length).map(root=>({id:root.uuid,name:root.name,color:root.color>=0?markerColors[root.color%markerColors.length]?.pastel:'var(--color-accent)',active:animationIds(root),focus:root.animation_id,layers:root.animation_layers||[],clips:root._lightflowManifest?.animations||[]}));this.query=Panels.animations?.inside_vue?.search_term||'';},
                    root(id){return OutlinerNode.uuids[id];},
                    expand(id){const root=this.root(id);if(this.selectedId!==id){root?.clickSelect?.();this.$set(this.folded,id,false);}else this.$set(this.folded,id,!this.folded[id]);},
                    choose(id,clip,event){const root=this.root(id);if(!root||!clip.supported)return;if(this.selectedId!==id)root.clickSelect();if(event.ctrlKey||event.metaKey)toggleAnimation(root,clip.id);else selectClip(root,clip.id);},
                    toggle(id,clip){const root=this.root(id);if(clip.supported)toggleAnimation(root,clip.id);},
                    menu(id,event){showAnimationMenu(this.root(id),event.currentTarget);},
                    clipMenu(id,clip,event){showClipMenu(this.root(id),clip.id,event.currentTarget);},
                    offset(instance,id){const root=this.root(instance.id);return (Number(root?.animation_offset)||0)+(Number(instance.layers.find(layer=>layer.id===id)?.offset)||0);},
                    offsetLabel(value){return (value>0?'+':'')+value.toFixed(2)+' s';},
                    visibleClips(instance){const q=this.query.trim().toLowerCase();return instance.clips.filter(clip=>!q||clip.name.toLowerCase().includes(q)||instance.name.toLowerCase().includes(q));},
                    state(instance,id){return !instance.active.includes(id)?'off':instance.layers.find(layer=>layer.id===id)?.locked?'locked':'playing';},
                    shortName(name){return name.replace(/^animation\.[^.]+\./,'');}
                },
                template:`<li class="lf-links-animation-library" @mousedown.stop @touchstart.stop><ul class="lf-links-source-groups"><li v-for="instance in instances" :key="instance.id" v-show="!query || visibleClips(instance).length" class="animation_file lf-links-animation-group" :style="{'--lf-link-color':instance.color}">
                    <div class="animation_file_head lf-links-library-head" role="button" tabindex="0" :aria-expanded="selectedId===instance.id && !folded[instance.id]" @click.stop="expand(instance.id)" @keydown.enter.prevent="expand(instance.id)" @keydown.space.prevent="expand(instance.id)" @contextmenu.stop.prevent="menu(instance.id,$event)"><i class="material-icons lf-links-disclosure">{{ selectedId===instance.id && !folded[instance.id] ? 'expand_more':'chevron_right' }}</i><i class="material-icons">cinematic_blur</i><label :title="instance.name">{{ instance.name }}</label><span v-if="instance.active.length" class="lf-links-clip-count">{{ instance.active.length }}</span></div>
                    <ul v-if="selectedId===instance.id && !folded[instance.id]" class="indented lf-links-clip-list"><li v-for="clip in visibleClips(instance)" :key="clip.id" class="animation lf-links-library-clip" :class="{selected:instance.focus===clip.id,unsupported:!clip.supported}" :title="clip.name+(clip.supported?'':' · ${t("unsupported")}')" :aria-disabled="!clip.supported" role="button" tabindex="0" @click.stop="choose(instance.id,clip,$event)" @keydown.enter.prevent="choose(instance.id,clip,$event)" @contextmenu.prevent.stop="clipMenu(instance.id,clip,$event)"><i class="material-icons">movie</i><label>{{ shortName(clip.name) }}</label><small v-if="Math.abs(offset(instance,clip.id))>0.00001" class="lf-links-clip-offset" :title="'${t("clip_time_offset")}'">{{ offsetLabel(offset(instance,clip.id)) }}</small><div class="in_list_button" role="button" tabindex="0" :aria-label="clip.name+' · '+state(instance,clip.id)" :title="state(instance,clip.id)==='locked'?'${t("locked_pose")}':state(instance,clip.id)==='playing'?'${t("playing_click_to_lock")}':'${t("off_click_to_play")}'" @click.stop="toggle(instance.id,clip)" @keydown.enter.stop.prevent="toggle(instance.id,clip)" @dblclick.stop><i v-if="state(instance,clip.id)==='locked'" class="fa_big fas fa-lock"></i><i v-else-if="state(instance,clip.id)==='playing'" class="fa_big far fa-play-circle"></i><i v-else class="fa_big far fa-circle"></i></div></li></ul>
                </li></ul></li>`
            });
            libraryVM.$mount(libraryHost);animationLibrary=libraryVM;
            const mountAnimationLibrary=()=>{if(disposed)return;const list=document.getElementById('animations_list');if(list&&libraryVM.$el.parentNode!==list)list.append(libraryVM.$el);libraryVM.sync();};
            mountAnimationLibrary();
            const stopSearchWatch=Panels.animations?.inside_vue?.$watch('search_term',()=>libraryVM.sync());
            owned.push({delete(){stopSearchWatch?.();libraryVM.$destroy();libraryVM.$el.remove();}});
            const inspectorLayoutKey='lightflow_scene_links_inspector_layout_v2';
            if(localStorage.getItem(inspectorLayoutKey)!=='1'){
                if(inspector.getHostPanel()?.id==='outliner'&&Panels.light_properties){
                    Panels.light_properties.attachPanel(inspector,4);
                    inspector.customizePosition({height:350});
                }
                localStorage.setItem(inspectorLayoutKey,'1');
            }
            arrangeInspector=()=>{
                const outliner=Panels.outliner;
                if(Modes.animate&&motionPanel&&outliner&&motionPanel.position_data.slot==='right_bar'&&outliner.position_data.slot==='right_bar'){
                    const below=motionPanel.container?.compareDocumentPosition(outliner.container)&Node.DOCUMENT_POSITION_PRECEDING;
                    if(below||motionPanel.position_data.sidebar_index>=outliner.position_data.sidebar_index)motionPanel.moveTo('right_bar',outliner,true);
                }
                if(!inspector)return;
                const dock=Modes.edit&&window.LightManagerUI?.workspace?.canDockEditInspector?.();
                const target=Modes.render?Panels.light_properties||Panels.transform:dock?Panels.uv:Panels.transform;
                if(target&&inspector.getHostPanel()!==target)target.attachPanel(inspector,Modes.render?4:1);
                inspector.handle?.setAttribute?.('title',t("scene_links"));
                inspector.handle?.setAttribute?.('aria-label',t("scene_links"));
                const label=inspector.handle?.querySelector('span');
                if(label&&Modes.edit)label.textContent=dock?t("scene_links"):t("links");
                if(Modes.edit)window.LightManagerUI?.workspace?.refreshEditInspector?.();
            };
            arrangeInspector();
            const editTransform=Panels.transform;
            let editTabChoice=Modes.edit&&editTransform?.open_attached_panel===inspector?'links':null;
            let editHadLink=false, editTabQueued=false;
            const rememberEditTab=event=>{
                if(!Modes.edit||event.button!==0)return;
                const id=event.target?.closest?.('.panel_handle')?.getAttribute('panel_id');
                if(!id)return;
                editTabChoice=id===inspector.id?'links':id===editTransform.id?'transform':null;
            };
            const editTabs=editTransform?.tab_bar;
            editTabs?.addEventListener('mousedown',rememberEditTab,true);
            owned.push({delete(){editTabs?.removeEventListener('mousedown',rememberEditTab,true);}});
            const syncEditTab=()=>{
                if(!Modes.edit){editHadLink=false;return;}
                if(editTabQueued)return;
                editTabQueued=true;
                // Native selection and panel layout can update in either order.
                queueMicrotask(()=>{
                    editTabQueued=false;
                    if(disposed||!Modes.edit||!editTransform||inspector.getHostPanel()!==editTransform)return;
                    const hasLink=!!selected();
                    const active=editTransform.open_attached_panel||editTransform;
                    const leftLink=editHadLink&&!hasLink;
                    editHadLink=hasLink;
                    if(!hasLink){
                        if(active===inspector&&leftLink)editTransform.selectTab(editTransform);
                        return;
                    }
                    if(active!==editTransform&&active!==inspector)return;
                    if(!editTabChoice&&active===inspector)editTabChoice='links';
                    const preferred=editTabChoice==='links'?inspector:editTabChoice==='transform'?editTransform:null;
                    if(preferred&&preferred!==active)editTransform.selectTab(preferred);
                });
            };
            if(editTransform?.on)owned.push(editTransform.on('update',syncEditTab));
            owned.push(inspector);
            window.LightManagerUI?.workspace?.register?.(inspector);
            owned.push({delete(){window.LightManagerUI?.workspace?.unregister?.(inspector);}});
            owned.push(Blockbench.on('loaded_plugin',({plugin})=>{
                if(plugin?.id!=='light_manager'||disposed)return;
                arrangeInspector();window.LightManagerUI?.workspace?.register?.(inspector);syncPanel();
            }));
            const outlinerClasses=Blockbench.on('get_outliner_node_classes',({node,classes})=>{
                if(node?.type!=='lightflow_scene_instance')return;
                classes.push('lightflow_scene_link');
                if(Number.isInteger(node.color)&&node.color>=0)classes.push(`lightflow_scene_link_color_${node.color%markerColors.length}`);
            });
            owned.push(outlinerClasses);
            const markerStyles=(window.markerColors||[]).map((color,index)=>`#panel_outliner .outliner_object.lightflow_scene_link_color_${index}{--lightflow-link-ink:${color.pastel};}`).join('');
            owned.push(Blockbench.addCSS(`
                #panel_outliner .outliner_object.lightflow_scene_link{--lightflow-link-ink:var(--color-accent);}
                ${markerStyles}
                #panel_outliner .outliner_object.lightflow_scene_link > .dynamic-icon,
                #panel_outliner .outliner_object.lightflow_scene_link > .icon,
                #panel_outliner .outliner_object.lightflow_scene_link > .cube_name{color:var(--lightflow-link-ink)!important;}
                #panel_outliner .outliner_object.lightflow_scene_link.selected > .cube_name{font-weight:600;color:var(--color-text)!important;}
                #panel_outliner .outliner_object.lightflow_scene_link > input.cube_name.renaming{color:var(--color-text)!important;caret-color:currentColor;}
                #panel_outliner .outliner_object.lightflow_scene_link > input.cube_name.renaming::selection{background-color:var(--color-accent);color:var(--color-accent_text);}
                @supports (color:contrast-color(red)){
                    #panel_outliner .outliner_object.lightflow_scene_link > input.cube_name.renaming::selection{color:contrast-color(var(--color-accent));}
                }
                #panel_outliner .lf-links-outliner-layer > .outliner_object{display:grid;grid-template-columns:minmax(0,1fr) 22px;align-items:center;box-sizing:border-box;width:100%;padding:0 3px 0 calc((var(--indentation, 0) + 1) * 16px + 16px);}
                #panel_outliner .lf-links-outliner-layer button{display:flex;align-items:center;box-sizing:border-box;width:100%;min-width:0;height:24px;min-height:0;margin:0;padding:0;color:inherit;font:inherit;background:transparent;border:0;border-radius:4px;box-shadow:none!important;}
                #panel_outliner .lf-links-outliner-layer button:focus-visible{outline:1px solid var(--color-accent);outline-offset:-1px;}
                #panel_outliner .lf-links-outliner-layer .lf-links-outliner-select{gap:6px;text-align:left;}
                #panel_outliner .lf-links-outliner-select span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
                #panel_outliner .lf-links-outliner-layer .material-icons{flex:none;margin:0;font-size:17px;}
                #panel_outliner .lf-links-outliner-layer .lf-links-outliner-action{justify-content:center;color:var(--color-subtle_text);}
                #panel_outliner .lf-links-outliner-action:hover{background:var(--color-button);}
                #right_bar .panel_tab_list:has(> .panel_handle[panel_id="transform"]):has(> .panel_handle[panel_id="lightflow_scene_links_inspector"]){display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr) 88px!important;}
                #right_bar .panel_tab_list:has(> .panel_handle[panel_id="transform"]) > .panel_handle[panel_id="lightflow_scene_links_inspector"]{display:flex;align-items:center;gap:4px;width:88px!important;min-width:88px!important;max-width:88px!important;padding:0 4px!important;}
                #right_bar .panel_tab_list:has(> .panel_handle[panel_id="transform"]) > .panel_handle[panel_id="lightflow_scene_links_inspector"] > span{font-size:12px;min-width:0;overflow:hidden;text-overflow:ellipsis;}
                #right_bar .panel_tab_list:has(> .panel_handle[panel_id="transform"]) > .panel_handle[panel_id="lightflow_scene_links_inspector"]:before{content:'kid_star';font-family:'Material Icons';font-size:18px;line-height:1;flex:none;width:18px;text-align:center;}
                body.lightflow-scene-link-selected #panel_transform .panel_toolbar_label:has(+ .toolbar[toolbar_id="element_origin"]),
                body.lightflow-scene-link-selected #panel_transform .toolbar[toolbar_id="element_origin"]{display:none!important;}
                #panel_lightflow_scene_links_inspector .panel_vue_wrapper,#panel_lightflow_scene_links_animation .panel_vue_wrapper{min-width:0;overflow:auto;}
                .lf-links-inspector,.lf-links-inspector *{box-sizing:border-box;}
                .lf-links-inspector{--lf-links-control-height:30px;--lf-links-control-radius:8px;--lf-links-action-size:28px;--lf-links-glyph-size:18px;display:block!important;min-width:0;padding:0 10px 8px;color:var(--color-text);font-size:12px;}
                .lf-links-inspector button{color:inherit;font:inherit;cursor:pointer;}
                .lf-links-inspector :is(button,input,select,.nslide_tool),
                :is(#lightflow_scene_link_picker,#lightflow_scene_link_import,#lightflow_scene_link_recovery,#lightflow_linked_clip_offset) :is(.dialog_wrapper,button,input,select){box-shadow:none!important;}
                .lf-links-inspector :is(button,input,select):focus-visible{outline:2px solid var(--lf-focus-color, var(--color-text));outline-offset:1px;}
                .lf-links-terrain-layer-row{display:flex;align-items:center;gap:5px;}
                .lf-links-inspector .lf-links-terrain-layer-row .lf-links-menu-choice{width:auto;flex:1;min-width:0;margin:0;}
                .lf-links-single-choice{flex:1;min-width:0;padding:0 7px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
                .lf-links-inspector .lf-links-menu-choice{display:flex;align-items:center;gap:6px;width:100%;min-width:0;min-height:var(--lf-links-control-height);margin:4px 0;padding:0 7px;border:1px solid var(--color-border);border-radius:var(--lf-links-control-radius);background:var(--color-back);text-align:left;}
                .lf-links-menu-choice:hover{background:var(--color-button);}
                .lf-links-menu-choice span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
                :is(.lf-links-menu-choice,.lf-links-animation-picker,.lfd-ui) .lf-menu-caret { display:inline-grid; place-items:center; align-self:center; flex:0 0 16px; inline-size:16px; block-size:16px; margin:0; padding:0; font:900 16px/1 'Font Awesome 6 Free'; color:inherit; pointer-events:none; }
                .lf-links-menu-choice i.material-icons{flex:none;font-size:18px;margin:0;}
                .lf-links-skin-layer{display:flex;align-items:center;gap:7px;min-height:28px;padding:0 7px;cursor:pointer;}
                .lf-links-skin-layer input{flex:none;margin:0;}
                .contextMenu.lf-links-choice-menu{overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;box-shadow:none!important;border:1px solid var(--color-border);}
                .contextMenu.lf-links-choice-menu.lfd-compact-menu{scrollbar-gutter:auto;overflow-x:hidden}
                .contextMenu.lf-links-choice-menu.lfd-compact-menu:has(>li>ul.contextMenu.sub){overflow:visible}
                .contextMenu.lf-links-choice-menu .contextMenu.sub{box-shadow:none!important}
                .lf-links-inspector-head{display:flex;align-items:center;gap:7px;min-height:36px;border-bottom:1px solid var(--color-border);}
                .lf-links-head-icon{flex:none;color:var(--color-accent);font-size:19px;}
                .lf-links-title{min-width:0;flex:1;}
                .lf-links-title strong{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600;}
                .lf-links-status{display:flex;align-items:center;gap:5px;max-width:102px;font-size:11px;color:var(--color-subtle_text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
                .lf-links-status-dot{width:6px;height:6px;flex:none;border-radius:50%;background:#54b783;}
                .lf-links-status-missing .lf-links-status-dot,.lf-links-status-incompatible .lf-links-status-dot,.lf-links-status-read_error .lf-links-status-dot{background:#e7a35b;}
                .lf-links-status-updating .lf-links-status-dot{background:var(--color-accent);}
                .lf-links-inspector .lf-links-back,.lf-links-inspector .lf-links-icon-action{display:grid;place-items:center;width:28px;min-width:28px;max-width:28px;height:28px;min-height:28px;padding:0;flex:0 0 28px;border-radius:8px;background:var(--color-button);}
                .lf-links-back i,.lf-links-icon-action i{font-size:17px;}
                #panel_lightflow_scene_links_inspector .lf-links-source-actions i.material-icons,
                #panel_lightflow_scene_links_inspector .lf-links-reset-field i.material-icons,
                #panel_lightflow_scene_links_inspector .lf-links-icon-action i.material-icons,
                #panel_lightflow_scene_links_inspector .lf-links-back i.material-icons{display:block;flex:none;width:var(--lf-links-glyph-size);height:var(--lf-links-glyph-size);margin:0!important;font-size:var(--lf-links-glyph-size);line-height:var(--lf-links-glyph-size);text-align:center;transform:translateY(-.5px);}
                .lf-links-icon-action{background:transparent;color:var(--color-subtle_text)!important;}
                .lf-links-icon-action:hover{background:var(--color-button);color:var(--color-text)!important;}
                .lf-links-icon-action:disabled{opacity:.4;cursor:default;}
                .lf-links-icon-action.active{color:var(--color-accent)!important;background:var(--color-button);}
                .lf-links-animation-panel{padding-top:6px;}
                .lf-links-clock-head{display:flex;gap:8px;align-items:center;margin-bottom:5px;min-width:0;}
                .lf-links-clock-head strong{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
                .lf-links-clock-head>span{font-size:11px;color:var(--color-subtle_text);font-variant-numeric:tabular-nums;flex:none;}
                #panel_lightflow_scene_links_animation .lf-links-animation-picker{display:flex;align-items:center;gap:6px;width:100%;min-width:0;min-height:30px;padding:0 8px;background:var(--color-button);border-radius:8px;text-align:left;}
                .lf-links-animation-picker:hover{filter:brightness(1.12);}
                .lf-links-animation-picker span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
                .lf-links-animation-picker .material-icons{font-size:18px;line-height:1;flex:none;}
                .lf-links-clock-mode{margin-top:7px;}
                .lf-links-clock-mode button{display:flex;align-items:center;justify-content:center;gap:5px;}
                .lf-links-clock-mode i{font-size:16px;line-height:1;}
                .lf-links-clock-settings{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:5px;margin-top:7px;}
                .lf-links-global-offset{display:flex;align-items:center;gap:5px;min-width:0;min-height:30px;padding:0 6px;border:1px solid var(--color-border);border-radius:8px;background:var(--color-dark);}
                .lf-links-global-offset>span{min-width:0;flex:1;color:var(--color-subtle_text);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
                .lf-links-global-offset input{width:53px;min-width:0;height:25px;padding:0 3px;background:transparent;border:0;text-align:right;font:inherit;color:var(--color-text);font-variant-numeric:tabular-nums;appearance:textfield;-moz-appearance:textfield;}
                .lf-links-global-offset input::-webkit-outer-spin-button,.lf-links-global-offset input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0;}
                .lf-links-global-offset:focus-within{outline:2px solid var(--lf-focus-color,var(--color-text));outline-offset:1px;}
                .lf-links-global-offset input:focus-visible{outline:none;}
                .lf-links-global-offset small{font-size:11px;color:var(--color-subtle_text);}
                .lf-links-loop-toggle{display:flex;align-items:center;justify-content:center;gap:4px;min-width:0;min-height:30px;padding:0 6px;border:1px solid var(--color-border);border-radius:8px;background:var(--color-dark);}
                .lf-links-loop-toggle i{font-size:17px;line-height:1;color:var(--color-subtle_text);}
                .lf-links-loop-toggle.active i{color:var(--color-accent);}
                .lf-links-loop-toggle:hover{background:var(--color-button);}
                .lf-links-loop-toggle span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
                #animations_list .lf-links-animation-library,#animations_list .lf-links-animation-library>ul{list-style:none;margin:0;padding:0;overflow:visible;max-height:none;}
                #animations_list .lf-links-library-head{display:flex;align-items:center;gap:5px;height:28px;min-width:0;padding:0 5px;color:var(--lf-link-color);cursor:pointer;}
                .lf-links-library-head>.material-icons{font-size:22px;flex:none;}
                .lf-links-library-head>label{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;}
                .lf-links-clip-count{font-size:11px;color:var(--color-subtle_text);flex:none;}
                #animations_list .lf-links-clip-list{margin-left:22px;padding-left:0;}
                #animations_list .lf-links-library-clip{display:flex;align-items:center;gap:5px;padding:0 5px;margin:0;min-width:0;min-height:28px;height:28px;border:0;box-shadow:none!important;background:transparent;cursor:pointer;}
                #animations_list .lf-links-library-clip.selected{background:var(--color-selected);}
                #animations_list .lf-links-library-clip:hover{background:var(--color-button);}
                #animations_list .lf-links-library-clip>i{font-size:18px;flex:none;}
                #animations_list .lf-links-library-clip>label{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;}
                #animations_list .lf-links-library-clip>.in_list_button{width:24px;height:24px;flex:none;display:grid;place-items:center;box-shadow:none;background:transparent;color:var(--color-text);}
                .lf-links-clip-offset{flex:none;color:var(--color-accent);font-size:10px;font-variant-numeric:tabular-nums;white-space:nowrap;margin-right:3px;}
                .lf-links-readonly-track .timeline_animator_name::after{content:'lock';font-family:'Material Icons';font-size:14px;margin-left:6px;vertical-align:middle;color:var(--color-subtle_text);}
                .lf-links-readonly-track .animator_channel_bar .channel_head>.text_button:last-child{visibility:hidden;pointer-events:none;}
                .lf-links-library-clip.unsupported{opacity:.45;}
                .lf-links-library-head:focus-visible,.lf-links-library-clip:focus-visible,.lf-links-library-clip>.in_list_button:focus-visible{outline:2px solid var(--lf-focus-color, var(--color-text));outline-offset:-2px;}
                .lf-links-animation-empty{margin:6px 0;color:var(--color-subtle_text);line-height:1.4;}
                .lf-links-source-card{display:flex;align-items:center;gap:6px;padding:5px 6px;margin:6px 0;background:var(--color-dark);border:1px solid var(--color-border);border-radius:8px;min-width:0;}
                .lf-links-source-title{display:flex;align-items:center;gap:6px;min-width:0;flex:1;}
                .lf-links-source-title i{font-size:17px;color:var(--color-accent);flex:none;}
                .lf-links-source-title span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;}
                .lf-links-source-title .lf-links-material-badge{flex:none;color:#e7a35b;font-size:10px;font-weight:400;cursor:help;}
                .lf-links-source-actions{display:flex;align-items:center;gap:3px;flex:none;}
                .lf-links-source-update{display:flex;align-items:center;justify-content:center;gap:4px;min-height:28px;height:28px;padding:0 7px;border-radius:var(--lf-links-control-radius);background:var(--color-button);white-space:nowrap;line-height:1.2;}
                .lf-links-source-update.pending{background:var(--color-accent);color:var(--lf-on-accent,var(--color-accent_text));}
                .lf-links-source-actions .lf-links-icon-action{background:var(--color-button);}
                .lf-links-source-actions button:hover{filter:brightness(1.12);}
                .lf-links-source-actions button:disabled{opacity:.5;cursor:wait;}
                #panel_lightflow_scene_links_inspector,#panel_lightflow_scene_links_animation{container-type:inline-size;}
                .lf-links-axis-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;}
                @container (max-width:300px){
                    .lf-links-source-card{flex-wrap:wrap;}
                    .lf-links-source-title{flex-basis:100%;}
                    .lf-links-source-actions{width:100%;}
                    .lf-links-source-update{flex:1;}
                    .lf-links-clock-settings{grid-template-columns:minmax(0,1fr);}
                    .lf-links-global-offset>span{overflow:visible;}
                }
                @container (max-width:260px){
                    .lf-links-axis-row {grid-template-columns:1fr;gap:3px;}
                    .lf-links-inspector-head {flex-wrap:wrap;padding-bottom:4px;}
                }
                .lf-links-inspector-empty button{display:flex;align-items:center;justify-content:center;gap:5px;min-width:0;min-height:29px;padding:4px 6px;border-radius:8px;background:var(--color-button);white-space:nowrap;}
                .lf-links-inspector-empty button:hover{filter:brightness(1.17);}
                .lf-links-inspector-empty button i{font-size:16px;flex:none;}
                .lf-links-notice{display:flex;align-items:center;gap:6px;padding:6px 8px;margin-bottom:8px;background:var(--color-button);border-left:2px solid #e7a35b;color:var(--color-text);line-height:1.35;}
                .lf-links-notice i{font-size:15px;flex:none;}
                .lf-links-section-label{display:flex;align-items:center;justify-content:space-between;gap:7px;margin:12px 0 7px;color:var(--color-text);font-size:13px;font-weight:600;}
                .lf-links-pose-count{color:var(--color-accent);text-transform:none;letter-spacing:0;}
                .lf-links-transform{padding:6px 0 8px;border-top:1px solid var(--color-border);}
                .lf-links-transform-head{display:flex;align-items:center;justify-content:space-between;min-height:28px;gap:5px;margin-bottom:4px;}
                /* InputForm owns native NumSliders, while Scene Links already
                   supplies the transform heading: avoid the generic 6px Form
                   padding and 4px FormElement margins around each 28px vector. */
                #panel_lightflow_scene_links_inspector .lf-links-shared-vector > .form{padding:0!important;margin:0!important;}
                #panel_lightflow_scene_links_inspector .lf-links-shared-vector .form_bar{margin:0!important;min-height:28px;}
                .lf-links-transform-head label{display:flex;align-items:center;gap:6px;color:var(--color-text);}
                #panel_lightflow_scene_links_inspector .lf-links-transform-head label i{display:grid;place-items:center;width:18px;height:18px;font-size:16px;line-height:1;color:var(--color-subtle_text);}
                #panel_lightflow_scene_links_inspector .lf-links-reset-field{display:grid;place-items:center;width:var(--lf-links-action-size)!important;min-width:var(--lf-links-action-size)!important;height:var(--lf-links-action-size)!important;min-height:var(--lf-links-action-size)!important;padding:0!important;flex:0 0 var(--lf-links-action-size);border:0;border-radius:var(--lf-links-control-radius);background:transparent;color:var(--color-subtle_text)!important;}
                #panel_lightflow_scene_links_inspector .lf-links-reset-field:hover{background:var(--color-button);color:var(--color-text)!important;}
                #panel_lightflow_scene_links_inspector .lf-links-axis-row label{display:flex;align-items:center;gap:5px;min-width:0;min-height:var(--lf-links-control-height);margin:0;background:transparent;border:0;}
                #panel_lightflow_scene_links_inspector .lf-links-axis-marker{display:grid;place-items:center;flex:0 0 14px;width:14px;height:var(--lf-links-control-height);font-family:monospace;font-size:13px;font-weight:700;line-height:1;}
                #panel_lightflow_scene_links_inspector .lf-links-axis-x .lf-links-axis-marker{color:var(--color-axis-x);}
                #panel_lightflow_scene_links_inspector .lf-links-axis-y .lf-links-axis-marker{color:var(--color-axis-y);}
                #panel_lightflow_scene_links_inspector .lf-links-axis-z .lf-links-axis-marker{color:var(--color-axis-z);}
                #panel_lightflow_scene_links_inspector .lf-links-axis-row input{display:block;width:100%;min-width:0;height:var(--lf-links-control-height);min-height:var(--lf-links-control-height);margin:0;padding:0 4px;background:var(--color-back);border:1px solid var(--color-border);border-radius:var(--lf-links-control-radius);color:var(--color-text);font:inherit;font-size:12px;line-height:28px;text-align:center;font-variant-numeric:tabular-nums;appearance:textfield;-moz-appearance:textfield;}
                #panel_lightflow_scene_links_inspector .lf-links-axis-row label:hover input:not(:focus){background:var(--color-button);}
                #panel_lightflow_scene_links_inspector .lf-links-axis-row input:focus-visible{outline:2px solid var(--lf-focus-color, var(--color-text));outline-offset:1px;}
                #panel_lightflow_scene_links_inspector .lf-links-axis-row input::-webkit-outer-spin-button,#panel_lightflow_scene_links_inspector .lf-links-axis-row input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0;}
                .lf-links-mode{display:grid;grid-template-columns:1fr 1fr;margin-top:7px;border:1px solid var(--color-border);border-radius:8px;overflow:hidden;}
                .lf-links-mode button{min-height:29px;background:var(--color-dark);}
                .lf-links-mode button+button{border-left:1px solid var(--color-border);}
                .lf-links-mode button.active{background:var(--color-accent);color:var(--lf-on-accent,var(--color-accent_text));}
                .lf-links-inspector-empty{display:grid;justify-items:center;gap:8px;padding:30px 10px;text-align:center;}
                .lf-links-inspector-empty>i{display:grid;place-items:center;width:40px;height:40px;line-height:40px;font-size:30px;color:var(--color-accent); justify-content: center; overflow: visible;}
                .lf-links-inspector-empty strong{font-size:13px;}.lf-links-inspector-empty p{margin:0 0 5px;color:var(--color-subtle_text);line-height:1.4;}
                #lightflow_scene_link_picker .dialog_wrapper{width:min(740px,calc(100vw - 28px));max-width:calc(100vw - 28px);}
                #lightflow_scene_link_picker .dialog_content{padding:0!important;overflow:hidden!important;max-height:calc(100vh - 96px)!important;}
                #lightflow_scene_link_picker .button_bar:empty{display:none;}
                .lf-links-picker,.lf-links-picker *{box-sizing:border-box;}
                .lf-links-picker{display:flex;flex-direction:column;min-width:0;max-height:calc(100vh - 96px);background:var(--color-ui);color:var(--color-text);}
                .lf-links-picker button{margin:0;border:0;box-shadow:none;font:inherit;}
                .lf-links-picker button:focus-visible{outline:2px solid var(--lf-focus-color,var(--color-accent));outline-offset:2px;}
                #lightflow_scene_link_picker .lf-links-picker>.lf-links-picker-head{display:flex;align-items:center;justify-content:space-between;gap:18px;height:auto!important;margin:14px 24px 0;padding:16px 18px;background:color-mix(in srgb,var(--color-ui) 78%,var(--color-dark));border:1px solid var(--color-border);border-radius:8px;}
                .lf-links-picker-intro{min-width:0;flex:1;}
                .lf-links-picker h2{font-size:19px;line-height:1.25;font-weight:600;margin:0 0 7px;}
                .lf-links-picker-head p{max-width:520px;font-size:12px;line-height:1.5;color:var(--color-subtle_text);margin:0;white-space:normal!important;}
                .lf-links-browse,.lf-links-skin,.lf-links-picker-foot button,.lf-links-empty button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:34px;height:auto!important;padding:7px 12px;border-radius:8px;white-space:nowrap;cursor:pointer;}
                .lf-links-browse{flex:none;background:var(--color-accent);color:var(--lf-on-accent,var(--color-accent_text,var(--color-text)));font-weight:600!important;}
                .lf-links-browse:hover{filter:brightness(1.08);}
                .lf-links-picker button .material-icons{flex:none;margin:0;font-size:18px;line-height:1;}
                .lf-links-skin,.lf-links-picker-foot button,.lf-links-empty button{background:var(--color-button);color:var(--color-text);}
                .lf-links-skin:hover,.lf-links-picker-foot button:hover,.lf-links-empty button:hover{background:var(--color-dark);}
                .lf-links-picker-tools{display:flex;align-items:center;gap:12px;padding:14px 24px 10px;}
                .lf-links-search{display:flex;flex:1;align-items:center;gap:8px;min-width:0;min-height:34px;padding:0 10px;background:var(--color-dark);border:1px solid var(--color-border);border-radius:8px;color:var(--color-subtle_text);}
                .lf-links-search:focus-within{border-color:var(--color-accent);outline:1px solid var(--color-accent);}
                .lf-links-search .material-icons{font-size:18px;line-height:1;flex:none;}
                .lf-links-search input{flex:1;min-width:0;width:100%;height:32px;margin:0;padding:0;background:transparent;border:0;color:var(--color-text);outline:0!important;box-shadow:none!important;font:inherit;font-size:12px;}
                .lf-links-search input::-webkit-search-cancel-button{cursor:pointer;}
                .lf-links-count{color:var(--color-subtle_text);font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap;}
                .lf-links-picker-scroll{min-height:0;max-height:min(400px,calc(100vh - 320px));overflow-y:auto;overflow-x:hidden;padding:6px 24px 16px;}
                .lf-links-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;align-content:start;}
                .lf-links-card{display:flex;align-items:center;gap:14px;width:100%;min-width:0;min-height:102px;height:auto!important;padding:7px;text-align:left;border:1px solid var(--color-border)!important;border-radius:8px;overflow:hidden;color:var(--color-text);background:var(--color-dark);cursor:pointer;transition:border-color .12s,background .12s;}
                .lf-links-card:hover:not(:disabled){border-color:var(--color-accent)!important;background:var(--color-button);}
                .lf-links-card:focus-visible{border-color:var(--color-accent)!important;background:var(--color-button);}
                .lf-links-card:disabled{opacity:.68;cursor:default;}
                .lf-links-cover{width:148px;height:86px;flex:none;overflow:hidden;border-radius:5px;background:var(--color-button);}
                .lf-links-cover img{width:100%;height:100%;object-fit:cover;display:block;}
                .lf-links-cover-fallback{display:grid;place-items:center;width:100%;height:100%;background:var(--color-button);}
                .lf-links-cover-fallback i{font-size:32px!important;color:var(--color-subtle_text);}
                .lf-links-card-info{flex:1;min-width:0;padding:4px 0;}
                .lf-links-card-heading{display:flex;align-items:center;gap:8px;min-width:0;}
                .lf-links-card-heading strong{display:block;min-width:0;font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
                .lf-links-origin{flex:none;padding:3px 7px;border-radius:6px;background:var(--color-button);color:var(--color-subtle_text);font-size:11px;line-height:1.3;white-space:nowrap;}
                .lf-links-card-info small{display:block;margin-top:8px;color:var(--color-subtle_text);font-size:11px;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
                .lf-links-card-arrow{color:var(--color-subtle_text);margin:0 7px!important;}
                .lf-links-empty{display:grid;justify-items:center;gap:10px;padding:32px 12px;color:var(--color-subtle_text);text-align:center;}
                .lf-links-empty>i{font-size:32px;}.lf-links-empty p{margin:0;line-height:1.45;}.lf-links-empty button{margin-top:4px;}
                .lf-links-picker-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 24px;border-top:1px solid var(--color-border);color:var(--color-subtle_text);font-size:12px;line-height:1.4;}
                @media(max-width:640px){#lightflow_scene_link_picker .lf-links-picker>.lf-links-picker-head{align-items:stretch;flex-direction:column;gap:12px;margin:12px 16px 0;padding:16px;}.lf-links-picker-head .lf-links-browse{align-self:flex-start;}.lf-links-picker-tools{padding:12px 16px 10px;flex-wrap:wrap;gap:8px;}.lf-links-search{flex-basis:100%;}.lf-links-count{margin-right:auto;}.lf-links-picker-scroll{padding:6px 16px 12px;max-height:min(400px,calc(100vh - 380px));}.lf-links-picker-foot{padding:10px 16px;}}
                @media(max-width:430px){.lf-links-cover{width:88px;height:72px;}.lf-links-card{min-height:88px;gap:10px;}.lf-links-card-heading{align-items:flex-start;flex-direction:column;gap:4px;}.lf-links-card-info small{margin-top:5px;}.lf-links-card-arrow{margin:0 2px!important;}.lf-links-picker-foot{align-items:flex-start;}.lf-links-picker-foot span{flex:1;}}
            `));
            let selectedTerrainMaterialScope='';
            syncPanel=()=>{
                const element=selected(),layer=getSelectedTerrainLayer(element);
                const materialScope=layer?JSON.stringify([element.uuid,layer.id,layer.name,layer.material]):'';
                if(materialScope!==selectedTerrainMaterialScope){
                    selectedTerrainMaterialScope=materialScope;
                    Blockbench.dispatchEvent('lightflow_scene_link_material_scope_changed');
                }
                document.body.classList.toggle('lightflow-scene-link-selected',!!element);
                syncTerrainOutlinerRows();
                inspector?.inside_vue?.syncSelection?.();motionPanel?.inside_vue?.syncSelection?.();animationLibrary?.sync?.();
                updateOutline();motionPanel?.update?.();
                arrangeInspector();
                syncEditTab();
                showSourceKeyframes(selected());
                queueMicrotask(()=>{if(!disposed)updateOutline();});
            };
            const hydrate=()=>{
                upgradeLinkedAnimators();
                if(disposed||!Project)return;
                for(const element of Project.elements||[]){
                    if(element?.type==='lightflow_scene_instance'&&!(element instanceof SceneInstanceElement))Object.setPrototypeOf(element,SceneInstanceElement.prototype);
                    if(element?.type==='lightflow_pose_group'&&!(element instanceof ScenePoseElement))Object.setPrototypeOf(element,ScenePoseElement.prototype);
                    if(element?.type!=='lightflow_scene_instance'&&element?.type!=='lightflow_pose_group')continue;
                    const mesh=element.mesh;
                    if(mesh?.userData?.lightflowSceneLinkPlaceholder){mesh.parent?.remove(mesh);mesh.geometry?.dispose?.();delete Project.nodes_3d[element.uuid];}
                    if(!element.mesh)element.preview_controller?.setup?.(element);
                }
                const owners=Array.from(SceneInstanceElement.all);
                const elements=new Set(Project.elements||[]);
                const members=new Set(owners);
                const epoch=++actorHydrateEpoch;
                const batch=owners.length>=4&&members.size===owners.length&&owners.every(owner=>elements.has(owner))?
                    {project:Project,epoch,members,queued:false,mode:Project.view_mode,engine:window.ShaderEngine,manager:window.MaterialManager,
                     renderMode:window.ShaderEngine?.globalRenderMode,recipe:window.ShaderEngine?.materialRecipeRevision}:null;
                for(const element of owners){
                    element._lightflowProject=Project;
                    refreshInstance(element,false,batch);
                }
                syncPanel();
            };
            owned.push(Blockbench.on('select_project',()=>{invalidateLinkedInstances();hydrate();}),Blockbench.on('load_project',hydrate),Blockbench.on('select_mode',()=>setTimeout(()=>{arrangeInspector();syncPanel();mountAnimationLibrary();ensureTimeline();syncTimeline();},0)),Blockbench.on('reset_layout',()=>setTimeout(()=>{arrangeInspector();syncPanel();mountAnimationLibrary();ensureTimeline();syncTimeline();},0)),Blockbench.on('update_selection',syncPanel));
            owned.push(Blockbench.on('lightflow_scene_text_bridge_changed',()=>{
                for(const project of ModelProject.all){
                    for(const element of project.elements||[])if(mountedSceneTexts.has(element))syncSceneText(element);
                }
                syncPanel();
            }));
            owned.push(Codecs.project.on('parsed',()=>{hydrate();queueMicrotask(()=>{if(!disposed)hydrate();});}));
            const restorePlaybackPose=()=>{
                let skinLayerChanged=false,terrainVisibilityChanged=false,terrainMaterialChanged=false;
                for(const root of Project?.elements||[])if(root.type==='lightflow_scene_instance'){
                    root._lightflowPlaying=false;delete root._lightflowTime;
                    const resources=activeMounts.get(root),mounted=mountedInstanceStates.get(root);
                    const historical=revisedMounts.get(root)?.get(root.source_revision);
                    if(historical&&resources?.result.revision!==historical.revision){mountResult(root,historical);continue;}
                    if(!activeMounts.has(root)||!confirmedSource(root)){root._lightflowProject=Project;refreshInstance(root);}
                    else if(mounted&&mounted.flipbooks!==(root.animate_flipbooks!==false))mountResult(root,resources.result);
                    else if(!syncInstanceTexture(root)){
                        syncSceneText(root);
                        skinLayerChanged=updateSecondarySkinLayer(root)||skinLayerChanged;
                        if(mountedTerrainLayers.has(root)){
                            terrainVisibilityChanged=syncTerrainLayerVisibility(root)||terrainVisibilityChanged;
                            terrainMaterialChanged=terrainLayerMaterialKey(readTerrainLayerOverrides(root))!==appliedTerrainLayerMaterials.get(root)||terrainMaterialChanged;
                        }
                        updateAnimatedTree(root);
                    }
                }
                if(skinLayerChanged){
                    window.ShaderEngine?.invalidateExternalMeshIntegrationCaches?.();
                    window.ShaderEngine?.requestPreviewRender?.({cause:'scene_link_skin_layer'});
                }
                if(terrainMaterialChanged){
                    refreshLinkedMaterials();
                    window.LightManagerMarkShadowsDirty?.({scene:true});
                }
                if(terrainVisibilityChanged)window.ShaderEngine?.requestPreviewRender?.({cause:'scene_link_terrain_layer'});
                syncPanel();
            };
            owned.push(Blockbench.on('undo',restorePlaybackPose),Blockbench.on('redo',restorePlaybackPose));
            const onProjectTexturesChanged=()=>{
                if(disposed||!Project)return;
                for(const root of SceneInstanceElement.all){
                    const textures=mountedInstanceStates.get(root)?.textures;
                    if(textures&&[...textures.values()].some(({id})=>id.startsWith('project:')))syncInstanceTexture(root);
                }
                inspector?.inside_vue?.syncSelection?.();
            };
            owned.push(Blockbench.on('add_texture',onProjectTexturesChanged),Blockbench.on('update_texture_selection',onProjectTexturesChanged),
                Blockbench.on('edit_texture',onProjectTexturesChanged));
            let pointerStart=null;
            const previewForEvent=event=>window.Preview?.all?.find(preview=>preview.canvas===event.target)||null;
            const worldVisible=object=>{
                for(let node=object;node;node=node.parent)if(!node.visible)return false;
                return true;
            };
            const linkedHit=(event,preview)=>{
                const rect=preview.canvas.getBoundingClientRect();
                if(!rect.width||!rect.height)return null;
                const mouse=new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
                const ray=new THREE.Raycaster();ray.setFromCamera(mouse,preview.camera);
                if(preview.camera.isOrthographicCamera){
                    ray.ray.origin.set(mouse.x,mouse.y,-1).unproject(preview.camera);
                    ray.far=preview.camera.far-preview.camera.near;
                }
                const linked=[],textHits=new Map();
                for(const root of SceneInstanceElement.all){
                    if(root.visibility===false||root.locked||!root.mesh||!worldVisible(root.mesh))continue;
                    for(const holder of mountedCubes.get(root)||[]){
                        if(!worldVisible(holder))continue;
                        holder.traverseVisible(object=>{
                            if(object.isMesh&&!object.userData.lightflowTerrainBufferOwner&&
                                !object.userData.saOpaqueCoveragePass&&!object.userData.saToonOutlinePass)linked.push(object);
                        });
                    }
                    for(const [textId,record] of mountedSceneTexts.get(root)||[]){
                        const object=record.node.userData.sceneTextRenderable;
                        if(!object||!worldVisible(object))continue;
                        linked.push(object);
                        textHits.set(object,{root,textId,pose:record.pose});
                    }
                }
                if(!linked.length)return null;
                const native=Outliner.elements.filter(element=>element.visibility!==false&&
                    (!element.locked||Toolbox.selected?.click_locked_elements))
                    .map(element=>element.mesh).filter(mesh=>mesh?.geometry&&worldVisible(mesh));
                const hit=ray.intersectObjects([...linked,...native],false).find(({object,face})=>{
                    const material=Array.isArray(object.material)?object.material[face?.materialIndex]:object.material;
                    return material?.visible!==false&&material?.opacity!==0;
                });
                if(textHits.has(hit?.object))return textHits.get(hit.object);
                if(!hit?.object?.userData?.lightflowSceneInstance)return null;
                const root=OutlinerNode.uuids[hit.object.userData.lightflowSceneInstance];
                const pose=OutlinerNode.uuids[hit.object.userData.lightflowPose];
                if(!root||root.visibility===false||pose?.visibility===false)return null;
                return {root,pose,layerId:hit.object.userData.lightflowTerrainLayer};
            };
            const nativePreviewClick=window.Preview?.prototype.click;
            const previewClick=function(event,...args){
                if(disposed)return nativePreviewClick.call(this,event,...args);
                pointerStart=null;
                if(event?.button===0&&event.isPrimary!==false&&!event.altKey&&previewForEvent(event)===this&&
                    !Modes.paint&&!Modes.display&&Toolbox.selected?.selectElements!==false&&
                    !window.Transformer?.dragging&&!window.Transformer?.hoverAxis&&
                    !window.Keybinds?.extra?.preview_area_select?.keybind?.isTriggered?.(event)){
                    const hit=linkedHit(event,this);
                    if(hit){
                        // Keep the host click lifecycle (focus, menus and orbit),
                        // but do not select a native object behind this link.
                        const raycast=this.raycast,hadOwn=Object.hasOwn(this,'raycast');
                        this.raycast=()=>false;
                        try{nativePreviewClick.call(this,event,...args);}
                        finally{if(hadOwn)this.raycast=raycast;else delete this.raycast;}
                        pointerStart={preview:this,project:Project,x:event.clientX,y:event.clientY,id:event.pointerId,root:hit.root};
                        return;
                    }
                }
                return nativePreviewClick.call(this,event,...args);
            };
            if(nativePreviewClick)window.Preview.prototype.click=previewClick;
            const pastClickDistance=(event,start)=>Math.hypot(event.clientX-start.x,event.clientY-start.y)>5;
            const onPointerMove=event=>{
                if(pointerStart?.id===event.pointerId&&pastClickDistance(event,pointerStart))pointerStart.dragged=true;
            };
            const cancelPointer=()=>{pointerStart=null;};
            const onPointerUp=event=>{
                const start=pointerStart;
                if(!start||event.pointerId!==start.id)return;
                cancelPointer();
                if(start.project!==Project||start.dragged||pastClickDistance(event,start)||
                    start.preview!==previewForEvent(event)||window.Transformer?.dragging||Blockbench.hasFlag('renaming'))return;
                const hit=linkedHit(event,start.preview);
                if(!hit||hit.root!==start.root)return;
                if(hit.layerId)selectedTerrainLayers.set(hit.root,hit.layerId);
                if(hit.textId)selectedSceneTexts.set(hit.pose??hit.root,hit.textId);
                hit.root.clickSelect(event,false);
                if(!hit.root.selected&&!event.shiftKey&&!event.ctrlKey&&!event.metaKey)hit.root.select();
                // Native mouseup runs after pointerup and otherwise interprets
                // a successful Scene Link selection as an empty canvas click.
                if(start.preview.selection)start.preview.selection.click_target={element:hit.root,type:'element'};
                if(hit.layerId||hit.textId)syncPanel();
            };
            const onViewportDoubleClick=event=>{
                const preview=previewForEvent(event);
                if(!preview||event.button!==0||event.altKey||Modes.paint||Modes.display||
                    Toolbox.selected?.selectElements===false||window.Transformer?.hoverAxis||Blockbench.hasFlag('renaming'))return;
                const hit=linkedHit(event,preview);
                if(!hit||!hit.root.selected)return;
                if(!hit.layerId&&hit.pose&&!hit.pose.locked){
                    hit.root.openUp();hit.pose.parent?.openUp?.();
                    hit.pose.clickSelect(event,false);
                    hit.pose.showInOutliner?.();
                }
                event.stopPropagation();event.preventDefault();
            };
            document.addEventListener('pointermove',onPointerMove,true);
            document.addEventListener('pointerup',onPointerUp,true);
            document.addEventListener('pointercancel',cancelPointer,true);
            document.addEventListener('dblclick',onViewportDoubleClick,true);
            window.addEventListener('blur',cancelPointer);
            owned.push({delete(){
                if(window.Preview?.prototype.click===previewClick)window.Preview.prototype.click=nativePreviewClick;
                document.removeEventListener('pointermove',onPointerMove,true);
                document.removeEventListener('pointerup',onPointerUp,true);
                document.removeEventListener('pointercancel',cancelPointer,true);
                document.removeEventListener('dblclick',onViewportDoubleClick,true);
                window.removeEventListener('blur',cancelPointer);cancelPointer();
            }});
            const onDoubleClick=event=>{
                const row=event.target.closest?.('.outliner_node');
                const object=event.target.closest?.('.outliner_object');
                const button=event.target.closest?.('.outliner_button, .outliner_buttons, button');
                if(!row||!object||button||!object.contains(event.target))return;
                const element=selected();
                if(element?.type==='lightflow_scene_instance'&&row.id===element.uuid&&row.contains(event.target)){event.preventDefault();event.stopPropagation();openSource(element);}
            };
            document.addEventListener('dblclick',onDoubleClick,true);
            owned.push({delete(){document.removeEventListener('dblclick',onDoubleClick,true);}});
            const setRigidBatching=enabled=>{
                rigidBatchingEnabled=!!enabled;
                const resources=[...renderResources.values()].filter(resource=>!resource.retired);
                // An explicit enable retries the optional batch even if a
                // previous multi-instance budget had suppressed it.
                if(rigidBatchingEnabled)resources.forEach(resource=>{resource.terrainBatchSuppressed=false;});
                for(const resource of resources)for(const owner of [...resource.users])
                    if(owner._lightflowProject===Project)mountResult(owner,resource.result);
                if(!rigidBatchingEnabled)resources.forEach(releaseDormantBatchBuffers);
                updateOutline();
                window.ShaderEngine?.requestPreviewRender?.({cause:'scene_link_batching'});
            };
            window.LightflowSceneLinks={visitInstancingCandidates,propertyKeyItems:()=>scenePropertyKeyItems(rootOf(selected())),resolveSourceMaterialSlots,importPath,createSkinLink,prepareSourceModel,applySkinPose,buildSkinPoseSnapshot,insertSkinPoseKeys,poseKeyContext,showSourcePicker,refresh:refreshInstance,refreshMaterials:refreshLinkedMaterials,ensureMaterialsCurrent:ensureLinkedMaterialsCurrent,openSource,setAnimation,setAnimationTime,togglePlayback,setAnimations,toggleAnimation,showAnimationMenu,showClipMenu,setClipOffset,setRigidBatching,core,
                designer:Object.freeze({
                    read(){return readDesign();},
                    describe(){return {types:Object.keys(typesD),channels:[...Object.keys(channelsD).filter(id=>id!=='uniform'),'uniform.<name>']};},
                    lint(expression,channel,definition=readDesign()){
                        const axis=/^(rotation|position|scale)_/.test(channel);
                        verifyExpression(definition,expression,axis,channel==='texture'?sourceTextureCatalog(Project):null);
                        return true;
                    },
                    complete(source,position,channel){
                        return core.sceneExpressionSuggestions(readDesign(),source,position,/^(rotation|position|scale)_/.test(channel),
                            channel==='texture'?sourceTextureCatalog(Project):null);
                    },
                    write(definition){
                        if(!Project||Undo.current_save||disposed)throw Error('Finish the active edit first.');
                        if(closeBindingEditor)throw Error('Save or cancel the open binding draft first.');
                        if(!core.sceneDefinition({[designKey]:definition}))throw Error('Invalid Designer definition.');
                        saveDesign(cloneD(definition));
                        return readDesign();
                    },
                    evaluate(values){const state=previewValues(readDesign(),values);return {values:state.values,errors:state.errors};},
                    open(tab,values){
                        if(!Project||!designMode||disposed)throw Error('Designer is unavailable.');
                        const index=['controls','bindings','preview'].indexOf(tab);
                        if(index<0)throw Error('Unknown Designer tab.');
                        if(values&&index!==2)throw Error('Preview values require the Preview tab.');
                        if(values)previewData.set(Project,cloneD(values));
                        // Selecting the mode resets the tab to Controls. Apply the requested tab afterwards.
                        if(!designMode.selected)designMode.select();
                        designTab=index;designQuery='';
                        renderDesigner();
                    }
                }),
                controls:Object.freeze({
                    read(root){
                        const state=designs.get(root);
                        if(!state||root._lightflowProject!==Project)throw Error('This link has no mounted Designer controls.');
                        const data=instanceData(root),model=state.result.model;
                        return {status:root._lightflowStatus,definition:cloneD(state.def),values:cloneD(state.values),
                            overrides:cloneD(data.values||{}),presets:cloneD(data.presets||[]),
                            availability:state.controls.map(({p,show,enabled})=>({id:p.id,show,enabled})),
                            textures:sourceTextureCatalog(model).entries.map(({id,name,reference,duplicate})=>({id,name,reference,duplicate})),
                            poses:(window.LightflowSkinPoses?.read(model).poses||[]).map(({id,name,group})=>({id,name,group})),
                            errors:[...state.errors]};
                    },
                    write(root,fields){
                        if(root?._lightflowProject!==Project||root.locked||!designs.has(root)||Undo.current_save||disposed)
                            throw Error('Unlock a mounted link and finish the active edit first.');
                        setParameters(root,{...instanceData(root),...cloneD(fields)});
                    },
                    key(root,control){
                        if(!scenePropertyAnimation(root)||Undo.current_save)throw Error('Choose a local animation in Animate first.');
                        if(!controlDefinition(root,control))throw Error('Unknown control: '+control);
                        addScenePropertyKey(root,control);
                    },
                    open(root){
                        if(root?._lightflowProject!==Project||!designs.get(root)?.controls.length)throw Error('This link has no mounted Designer controls.');
                        root.select();expandDesign(root);
                    }
                }),
                rosterEntry(root){
                    const resources=activeMounts.get(root),texture=resources&&instanceTexture(root,resources);
                    const attachments=[];
                    for(const pose of treeFor(root).values()){
                        for(const node of pose.children||[])if(node.type==='lightflow_scene_instance')attachments.push(`${pose.name} · ${node.name}`);
                    }
                    return {texture:texture?.name||'',secondarySkinLayer:root.secondary_skin_layer===true,
                        animations:animationsFor(root).filter(clip=>animationIds(root).includes(sourceAnimationId(clip))).map(clip=>clip.name),
                        attachments,status:root._lightflowStatus||'empty'};
                },
                canShareTerrainCoverageProgram,terrainCoverageIsEmpty,visibleSceneTextOverlays,
                getSelectedTerrainLayer,getTerrainLayerMaterialAssignments,clearTerrainLayerMaterialAssignments,refreshTerrainMaterialBatching,
                setTerrainLayerMaterial:(root,id,material)=>editTerrainLayer(root,id,{material},{undo:false}),
                listAnimationGroups,
                getLinkedAnimation:(instanceId,animationId)=>findSourceAnimation(mountedAnimationRoot(instanceId),animationId),
                openAnimationSource:instanceId=>openSource(mountedAnimationRoot(instanceId))};
            let lifecycleOwner,lifecycleEntry;
            const connectLifecycle=()=>{
                const lifecycle=window.LightflowLifecycle;
                if(disposed||!lifecycle||lifecycleOwner===lifecycle)return;
                lifecycleEntry?.delete();
                lifecycleOwner=lifecycle;
                lifecycleEntry=lifecycle.registerHydrator('lightflow_scene_links',({project,model,isCurrent,deferred})=>{
                    if(disposed||deferred||!project||!isCurrent())return;
                    const recovery={preserveLive:true,onlyFallbacks:true};
                    lifecycle.restoreCustomElements(model,'lightflow_scene_instance',SceneInstanceElement,recovery);
                    lifecycle.restoreCustomElements(model,'lightflow_pose_group',ScenePoseElement,recovery);
                    hydrate();
                });
            };
            connectLifecycle();
            window.addEventListener('light_manager_initialized',connectLifecycle);
            owned.push({delete(){window.removeEventListener('light_manager_initialized',connectLifecycle);lifecycleEntry?.delete();}});
            hydrate();
            this._lightflowSceneLinksDispose=()=>{
                if(disposed)return;
                sceneProperties(SceneInstanceElement);sceneProperties(ScenePoseElement);
                for(const animator of Timeline.animators.slice())if(['lightflow_scene_instance','lightflow_pose_group'].includes(animator.getGroup?.()?.type)){
                    for(const key of animator.keyframes)key.unselect?.();Timeline.animators.remove(animator);if(Timeline.selected_animator===animator)Timeline.selected_animator=null;
                }
                if(Animation.selected?._lightflowSceneLinkClock){if(Timeline.playing)Timeline.pause();Animation.selected=null;Timeline.clear();}
                delete SceneInstanceElement.animator;delete ScenePoseElement.animator;
                disposed=true;
                for(const project of window.ModelProject?.all||[]){
                    for(const element of project.elements||[]){
                        if(element?.type==='lightflow_scene_instance')clearMounted(element);
                        if(element?.type!=='lightflow_scene_instance'&&element?.type!=='lightflow_pose_group')continue;
                        const mesh=project.nodes_3d?.[element.uuid];
                        mesh?.parent?.remove(mesh);
                        if(mesh?.userData?.lightflowSceneLinkPlaceholder)mesh.geometry?.dispose?.();
                        if(project.nodes_3d?.[element.uuid]===mesh){
                            // Native hover highlighting dereferences every live element's mesh.
                            // Keep a resource-free placeholder until the next load hydrates it.
                            const placeholder=new THREE.Group();placeholder.name=element.uuid;placeholder.visible=false;
                            placeholder.userData.lightflowSceneLinkPlaceholder=true;
                            project.nodes_3d[element.uuid]=placeholder;
                        }
                    }
                }
                for(const resources of renderResources.values())resources.owned.forEach(resource=>resource.dispose?.());
                renderResources.clear();assetCache.clear();
                for(const item of owned.reverse())item?.delete?.();
                document.body.classList.remove('lightflow-scene-link-selected');
                fallbackMaterials.forEach(material=>material.dispose());hiddenFaceMaterial.dispose();
                delete window.LightflowSceneLinks;
                if(selectedTerrainMaterialScope)Blockbench.dispatchEvent('lightflow_scene_link_material_scope_changed');
                delete window.LightflowSceneInstanceElement;delete window.LightflowScenePoseElement;
                if(OutlinerElement.types.lightflow_scene_instance===SceneInstanceElement)delete OutlinerElement.types.lightflow_scene_instance;
                if(OutlinerElement.types.lightflow_pose_group===ScenePoseElement)delete OutlinerElement.types.lightflow_pose_group;
                const sceneForm=Panels.lightflow_scene?.form;
                if(injectedSceneControl&&sceneForm?.form_config?._scene_link===injectedSceneControl)delete sceneForm.form_config._scene_link;
                Panels.lightflow_scene?.form?.buildForm?.();
            };
        },
        onunload(){this._lightflowSceneLinksDispose?.();}
    });
}
