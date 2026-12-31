// How the film looks. The game must draw 60 pictures a second on a phone, but a film has all the time it needs, so it draws the same scene in a slower and better way. The game's own files are not touched: screen.js calls Look.dress when a hole is loaded, and then begin, sample and finish for each picture.
// A picture is the mean of many, taken while the shutter is open and each a fraction of a pixel to the side. That gives motion blur and smooth edges, and evens out the grain in soft shadows and light in the air.
{
const T = THREE, S = G.scene, Go = G.golfer, U = S.u, V = (x, y, z) => new T.Vector3(x, y, z), L = h => new T.Color(h).convertSRGBToLinear(), K = window.Look = {}, half = { type:T.HalfFloatType, minFilter:T.LinearFilter, magFilter:T.LinearFilter };
let raw, W, H, hdr, sum, haze, glow, n = 0, seed = 0, on = false, mirrored = false;

// ---- Shade ---- one large shadow map for all of the hole, drawn once, as the sun stands still. The edge of a shadow is sharp by the foot of a tree and softer the farther it falls, as the sun is a disc
const Q = { uSh:{ value:null }, uShM:{ value:new T.Matrix4() }, uShK:{ value:new T.Vector3() }, uToSun:U.uSun, uSeed:{ value:0 } };   // uShK: how much of the map is one metre, across and up, and how many metres deep it is
const GRIT = 'uniform float uSeed; float grit(vec2 p){ return fract(52.9829189*fract(dot(p+uSeed*5.588238,vec2(.06711056,.00583715)))); } vec2 disc(int i,float n,float s){ float a=float(i)*2.39996+s*6.28319; return sqrt((float(i)+.5)/n)*vec2(cos(a),sin(a)); }\n';
const SHADE = GRIT + `uniform sampler2D uSh; uniform mat4 uShM; uniform vec3 uShK,uToSun;
  float shade(vec3 w,float off,float s){ vec3 q=(uShM*vec4(w+uToSun*off,1.)).xyz; if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.)))) return 1.; float d=0.,n=0.,l=0.;
    for(int i=0;i<10;i++){ float z=texture2D(uSh,q.xy+disc(i,10.,s)*.35*uShK.xy).r; if(z<q.z){ d+=z; n++; } } if(n<.5) return 1.;
    float r=clamp((q.z-d/n)*uShK.z*.0055,.03,.4); for(int i=0;i<14;i++) l+=step(q.z,texture2D(uSh,q.xy+disc(i,14.,s+.37)*r*uShK.xy).r); return l/14.; }\n`;
const treeSet = (t, k) => t.broad ? 8 : (t.pine ? 2 : 0) + k % 2;
const makeShade = h => {
  const sc = new T.Scene(), m = new T.Matrix4(), dark = map => new T.MeshBasicMaterial({ map, alphaTest:map ? .38 : 0, side:T.DoubleSide, fog:false }), wood = dark(null), kinds = new Map(), at = S.treeSets.map(() => []); S.wood.all.forEach((t, k) => at[treeSet(t, k)].push(k));
  at.forEach((l, i) => { if (!l.length) return; const { a, b } = S.treeSets[i]; if (!kinds.has(a.material)) kinds.set(a.material, dark(a.material.map)); for (const [g, mat] of [[a.geometry, kinds.get(a.material)], [b.geometry, wood]]) { const o = new T.InstancedMesh(g, mat, l.length); l.forEach((k, j) => o.setMatrixAt(j, m.fromArray(S.wood.m, k * 16))); o.frustumCulled = false; sc.add(o); } });
  for (const o of S.extra.children) if (o.isInstancedMesh) { const c = new T.InstancedMesh(o.geometry, wood, o.count); c.instanceMatrix = o.instanceMatrix; c.frustumCulled = false; sc.add(c); }
  const c = new T.OrthographicCamera(), mid = V(h.x0 + h.w / 2, 0, h.z0 + h.d / 2), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], p = V(); let low = 1e9, top = -1e9; for (const y of h.H) { low = Math.min(low, y); top = Math.max(top, y); }
  c.position.copy(mid).addScaledVector(U.uSun.value, 900); c.lookAt(mid); c.updateMatrixWorld(); for (const x of [h.x0, h.x0 + h.w]) for (const z of [h.z0, h.z0 + h.d]) for (const y of [low - 2, top + 26]) p.set(x, y, z).applyMatrix4(c.matrixWorldInverse).toArray().forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); });
  Object.assign(c, { left:lo[0], right:hi[0], bottom:lo[1], top:hi[1], near:-hi[2] - 150, far:-lo[2] + 5 }); c.updateProjectionMatrix(); const most = Math.min(8192, S.r.capabilities.maxTextureSize), size = d => Math.min(most, Math.ceil(d / .06)), w = size(hi[0] - lo[0]), d = size(hi[1] - lo[1]);
  const rt = new T.WebGLRenderTarget(w, d, { format:T.RedFormat, minFilter:T.NearestFilter, magFilter:T.NearestFilter }); rt.depthTexture = new T.DepthTexture(w, d, T.FloatType); S.r.setRenderTarget(rt); raw(sc, c); S.r.setRenderTarget(null);
  Q.uSh.value = rt.depthTexture; Q.uShM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); Q.uShK.value.set(1 / (hi[0] - lo[0]), 1 / (hi[1] - lo[1]), c.far - c.near);
};
// The small, sharp shadow map of the game follows the ball and the player. Its edges get soft in the same way
const NEAR = `float getShadow(sampler2D m,vec2 size,float bias,float radius,vec4 c){ vec3 q=c.xyz/c.w; q.z+=bias; if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.)))) return 1.; float s=grit(gl_FragCoord.xy+17.),d=0.,n=0.,l=0.;
  for(int i=0;i<10;i++){ float z=unpackRGBAToDepth(texture2D(m,q.xy+disc(i,10.,s)*.0032)); if(z<q.z){ d+=z; n++; } } if(n<.5) return 1.; float r=clamp((q.z-d/n)*59.*.0055/14.,.00025,.0032); for(int i=0;i<16;i++) l+=step(q.z,unpackRGBAToDepth(texture2D(m,q.xy+disc(i,16.,s+.37)*r))); return l/16.; }\n`;

// ---- Materials ---- the game's plain ones become physical: how rough they are, how they mirror the sky, and light that shines through leaves and grass. What the game paints on them stays
// rough, metal: as in three.js. edge: how much is mirrored at a flat angle. off: metres towards the sun before looking for shade, so that nothing shades itself. thin: how much sun comes through from behind
const kind = m => m.userData.kind ? m.userData.kind : m === S.landM ? { rough:1, edge:.22, off:.05, land:1 } : m === S.treeSets[0].a.material || m === S.treeSets[2].a.material ? { rough:.66, edge:.2, off:.45, leaf:1, thin:m === S.treeSets[2].a.material ? .25 : .55 } : m === S.tuftL[0].material ? { rough:.7, edge:.2, off:.06, thin:.3, turf:1 } : m === Go.mesh.material ? { rough:.92, edge:.5, off:.4, skin:1 }
  : m === S.ball.material ? { rough:.32, edge:1, off:.1 } : m.isMeshPhongMaterial ? m.shininess >= 80 ? { rough:.24, metal:1, edge:1, off:.4 } : { rough:.16, edge:1, off:.4 } : { rough:.9, edge:.35, off:.4 };
const made = new Map(); let ids = 0;
const better = old => {
  if (made.has(old)) return made.get(old); const k = kind(old), m = new T.MeshStandardMaterial(), id = 'film' + ids++, was = old.onBeforeCompile; T.Material.prototype.copy.call(m, old); m.color = old.color; m.emissive = old.emissive; Object.assign(m, { map:old.map, flatShading:old.flatShading, roughness:k.rough, metalness:k.metal || 0, envMapIntensity:1 });
  m.customProgramCacheKey = () => id; m.onBeforeCompile = (s, r) => {
    was.call(old, s, r); Object.assign(s.uniforms, Q); const put = (a, b) => { if (!s.fragmentShader.includes(a)) throw new Error('The look of the film does not fit the game any more: ' + a); s.fragmentShader = s.fragmentShader.replace(a, b); }, C = T.ShaderChunk;
    put('#include <shadowmap_pars_fragment>', 'float gSh=1.;\n' + SHADE + C.shadowmap_pars_fragment.replace('float getShadow(', 'float getShadowOld(').replace('vec2 cubeToUV(', NEAR + 'vec2 cubeToUV('));
    put('#include <lights_fragment_begin>', `gSh=shade(cameraPosition-vViewPosition*mat3(viewMatrix),${k.off.toFixed(2)},grit(gl_FragCoord.xy));\n` + C.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, geometry, directLight );', '$& directLight.color*=gSh;'));
    put('#include <lights_fragment_maps>', C.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometry.normal );', ''));   // the light probe of the game gives that part
    put('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nmaterial.specularF90=${k.edge.toFixed(2)};${k.land ? ' material.specularColor*=.45;' : ''}`);
    if (k.land) { put('#include <roughnessmap_fragment>', 'diffuseColor.rgb*=.8; float roughnessFactor=mix(.68,1.,smoothstep(0.,.5,gRough));'); put('mix(vec3(.4,.47,.58),vec3(.78),uDull)', 'mix(vec3(.74,.8,.87),vec3(.78),uDull)'); }   // the shade painted on the ground is now only the sky that the trees hide
    if (k.turf) put('#include <roughnessmap_fragment>', 'diffuseColor.rgb*=vec3(.6,.64,.52); float roughnessFactor=roughness;');
    if (k.skin) put('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.92,.48,gSk);');
    if (k.leaf) { put('#include <map_fragment>', 'diffuseColor*=texture2D(map,vUv,-1.2)*vec4(vec3(.86),1.);'); put('#include <normal_fragment_maps>', '{ vec2 a=texture2D(uNoise,vUv*1.7+vViewPosition.xy*.01).ba-.5; normal=normalize(normal+vec3(a*1.5,0.)); }'); s.fragmentShader = 'uniform sampler2D uNoise;\n' + s.fragmentShader; }   // each leaf is turned a little its own way
    if (k.thin) put('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ vec3 l=(viewMatrix*vec4(uToSun,0.)).xyz; float a=max(dot(-geometry.viewDir,l),0.), b=max(-dot(geometry.normal,l),0.); reflectedLight.directDiffuse+=directionalLights[0].color*RECIPROCAL_PI*gSh*diffuseColor.rgb*vec3(1.05,1.15,.5)*${k.thin.toFixed(2)}*(.3*b+.12+.85*a*a*a); }`);
  }; made.set(old, m); return m;
};

// ---- The sky ---- finer clouds, which shade themselves and glow at the edge towards the sun. Everything that shines mirrors this sky
const CLOUDS = `if(d.y>.012){ vec2 p=d.xz/(d.y+.09)*.11+uTime*.0011*uWind, to=uSun.xz/(max(uSun.y,.1)+.35)*.011; float a=puff(p)*smoothstep(.012,.16,d.y), t=0.; for(int i=1;i<=6;i++) t+=puff(p+to*float(i)*.5)/6.; float lit=exp(-t*a*1.9);
    vec3 k=mix(mix(uZen,uHor,.7)*.62+.1,vec3(.42)+uSunC*.78,lit); k=mix(k,uHor*(.72+.45*lit),uDull); c=mix(c,k+uSunC*(pow(s,10.)*.4+pow(s,60.)*2.2*(1.-a))*lit*(1.-uDull),a*.93); }`;
const PUFF = 'float puff(vec2 p){ float n=texture2D(uNoise,p).r*.5+texture2D(uNoise,p*2.7+.3).g*.27+texture2D(uNoise,p*7.1).b*.14+texture2D(uNoise,p*17.3+.1).b*.065+texture2D(uNoise,p*41.).a*.035; return smoothstep(.65-uCover*.5,.86-uCover*.4,n); }\n';
const makeSky = () => {
  const m = S.sky.material, old = m.fragmentShader, a = old.indexOf('if(d.y>.012){'), b = old.indexOf('a*.88); }'); if (a < 0 || b < 0) throw new Error('The look of the film does not fit the sky of the game any more'); const f = (old.slice(0, a) + CLOUDS + old.slice(b + 9)).replace('vec3 skyFull', PUFF + 'vec3 skyFull'), sky = f => new T.ShaderMaterial({ side:T.BackSide, depthWrite:false, uniforms:U, vertexShader:m.vertexShader, fragmentShader:f }); S.sky.material = sky(f.replace('uSunC*9.', 'uSunC*26.'));
  const sc = new T.Scene(), o = new T.Mesh(new T.SphereGeometry(50, 48, 24), sky(f.replace('uSunC*9.', 'uSunC*0.'))), g = new T.Mesh(new T.CircleGeometry(49, 48).rotateX(-Math.PI / 2).translate(0, -1.2, 0), new T.MeshBasicMaterial({ color:L('#5d7436').multiplyScalar(.9) })); sc.add(o, g); const pm = new T.PMREMGenerator(S.r); S.sc.environment = pm.fromScene(sc, 0, .1, 100).texture; pm.dispose();
};

// ---- Leaves and grass ----
const paper = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.lineCap = 'round'; f(x); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };
const leaves = () => paper(1024, 1024, x => {   // drawn four times as fine as in the game: twigs with leaves along them, and air between
  const r = G.rng(21); x.translate(512, 512);
  const leaf = (px, py, a, l) => { const u = 25 + r() * 15, v = u * (.4 + r() * .16), h = 76 + r() * 22, s = 32 + r() * 15; x.save(); x.translate(px, py); x.rotate(a); x.translate(u, 0); for (const k of [-1, 1]) { x.fillStyle = `hsl(${h} ${s}% ${l * (k < 0 ? .74 : .88)}%)`; x.beginPath(); x.moveTo(-u, 0); x.quadraticCurveTo(-u * .1, k * v * 1.8, u, 0); x.closePath(); x.fill(); } x.strokeStyle = `hsl(${h} ${s * .7}% ${l * 1.05}%)`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-u, 0); x.lineTo(u * .8, 0); x.stroke(); x.restore(); };
  const twig = (px, py, a, len, deep) => { const l = 27 + 25 * r(), step = 21; for (let d = 0; d < len; d += step) { a += (r() - .5) * .22; const qx = px + Math.cos(a) * step, qy = py + Math.sin(a) * step; x.strokeStyle = '#5b5a34'; x.lineWidth = 1.5 + 3 * (1 - d / len); x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); px = qx; py = qy; if (Math.hypot(px, py) > 440) return;
    if (deep && r() < .3) twig(px, py, a + (r() < .5 ? -1 : 1) * (.5 + r() * .5), len * (.3 + r() * .3), 0); for (const k of [-1, 1]) if (r() < .86) leaf(px, py, a + k * (.7 + r() * .6), l * (.85 + r() * .3)); } };
  for (let i = 0; i < 15; i++) { const a = i * 2.4 + r() * .5, q = r() * 110; twig(Math.cos(a) * q, Math.sin(a) * q, a, 210 + r() * 250, 1); }
});
// A conifer has whole branches, which leave the trunk in rings, hang a little and turn up at the tip. The tree fills the same space as in the game, so a ball hits it where it seems to
const branch = () => paper(1024, 512, x => {   // one branch from the trunk at the left to its tip at the right: twigs on both sides, with short needles all along them
  const r = G.rng(22), twig = (px, py, a, len, l) => { const h = 88 + r() * 22, s = 26 + r() * 12; for (let d = 0; d < len; d += 4.5) { const u = d / len; a += (r() - .5) * .05; px += Math.cos(a) * 4.5; py += Math.sin(a) * 4.5; x.strokeStyle = '#54402c'; x.lineWidth = 3.2 - 2 * u; x.beginPath(); x.moveTo(px - Math.cos(a) * 4.5, py - Math.sin(a) * 4.5); x.lineTo(px, py); x.stroke();
    for (const k of [-1, 1]) { const b = a + k * (.75 + r() * .45), m = (15 + r() * 9) * (1 - .35 * u); x.lineWidth = 2.4 + r() * 1.3; x.strokeStyle = `hsl(${h + r() * 8} ${s}% ${l * (.62 + .3 * u + r() * .22)}%)`; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(b) * m, py + Math.sin(b) * m); x.stroke(); } } };
  for (let i = 0; i < 27; i++) { const u = i / 27, l = 30 + 18 * r(); for (const k of [-1, 1]) twig(14 + 930 * u + r() * 14, 256, k * (.95 - .35 * u + (r() - .5) * .3), (90 + 175 * Math.sin(Math.PI * Math.min(1, .28 + u * .82))) * (.75 + r() * .35), l); } twig(6, 256, 0, 980, 42);
});
const conifer = (seed, n, far) => {   // 10 m tall, with n branches
  const r = G.rng(seed), o = { position:[], normal:[], uv:[], color:[] }, idx = [], N = V(), up = V(0, 1, 0), L = far ? [0, 1] : [0, .5, 1];
  for (let i = 0; i < n; i++) {
    const u = .13 + .86 * (i / n) ** .74, a = i * 2.39996 + r() * .5, R = Math.max(.4, (1.09 - u) * 2.75 * (.78 + .3 * r())), hang = (.42 - .5 * u + r() * .3) * R, wide = Math.min(R, .5 + R * .5) * (far ? .62 : .42), roll = (r() - .5) * 1.3, cx = Math.cos(a), cz = Math.sin(a), at = o.position.length / 3;
    for (const s of L) for (const k of [-1, 0, 1]) { const q = s * R, side = k * wide, y = u * 10 - hang * (1.5 * s - .55 * s * s) - Math.abs(k) * wide * .34 + side * roll; o.position.push(cx * q - cz * side, y, cz * q + cx * side); N.set(cx * (.35 + .5 * s) - cz * k * .45, 0, cz * (.35 + .5 * s) + cx * k * .45).addScaledVector(up, .75).normalize(); o.normal.push(N.x, N.y, N.z); o.uv.push(s, k * .5 + .5); const c = (.34 + .66 * s) * (.78 + .22 * u); o.color.push(c, c, c); }
    for (let j = 0; j < L.length - 1; j++) for (const k of [0, 1]) { const p = at + j * 3 + k; idx.push(p, p + 3, p + 1, p + 1, p + 3, p + 4); }
  }
  const g = new T.BufferGeometry(); for (const k in o) g.setAttribute(k, new T.Float32BufferAttribute(o[k], k === 'uv' ? 2 : 3)); g.setIndex(idx); return g;
};
const makeTrees = () => {            // the finest trees far out, and the middle ones to the horizon
  S.treeSets[0].a.material.map = leaves(); S.treeSets[2].a.material.map = branch(); for (const [to, from] of [[6, 4], [7, 5], [4, 0], [5, 2], [10, 9], [9, 8]]) for (const k of ['a', 'b']) S.treeSets[to][k].geometry = S.treeSets[from][k].geometry;
  S.treeSets[2].a.geometry = conifer(31, 230); S.treeSets[3].a.geometry = conifer(32, 230); S.treeSets[5].a.geometry = conifer(33, 170); S.treeSets[7].a.geometry = conifer(34, 90, true); for (const i of [2, 3, 5, 7]) { const c = S.treeSets[i].b.geometry = S.treeSets[i].b.geometry.clone(); c.attributes.color.array.forEach((v, k, l) => { l[k] = v * .55; }); }   // and a darker trunk
};
const MOST = 90000, SHORT = { semi:.035, rough:.075, deep:.17, woods:.09 }; let turf;
K.plant = (h, spots, clear) => {     // long grass around where a shot is played and where it ends, much farther out than in the game. clear: cameras that must not have it in front of them
  if (!turf) { turf = [0, 1].map(i => { const m = new T.InstancedMesh(S.tuftL[i].geometry, S.tuftL[i].material, i ? MOST : 20000); m.setColorAt(0, new T.Color()); m.frustumCulled = false; m.receiveShadow = true; S.tufts.add(m); return m; }); }
  const N = [0, 0], r = G.rng(15), m = new T.Matrix4(), q = new T.Quaternion(), up = V(0, 1, 0), at = V(), sc = V(), c = new T.Color(), A = [L('#66802f'), L('#8a9147'), L('#6f8f38')];
  for (const p of spots) for (let i = 0; i < MOST / spots.length; i++) { const a = r() * 6.2832, d = 1 + 54 * r() ** .75, x = p.x + Math.sin(a) * d, z = p.z - Math.cos(a) * d, s = h.surf(x, z), t = SHORT[s], j = d < 9 ? 0 : 1; if (!t || N[j] >= turf[j].instanceMatrix.count || clear.some(e => Math.hypot(e.x - x, e.z - z) < 1.6)) continue;
    const e = t * (.7 + r() * .6) * (d < 2 ? .7 : 1), w = (s === 'deep' ? 1.5 : 1.15) * (j ? 1.15 : .9); turf[j].setMatrixAt(N[j], m.compose(at.set(x, h.hAt(x, z) - .008, z), q.setFromAxisAngle(up, r() * 6.28), sc.set(w, e, w))); turf[j].setColorAt(N[j]++, c.copy(A[0]).lerp(A[s === 'deep' ? 1 : 2], r())); }
  turf.forEach((o, i) => { o.count = N[i]; o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; });
};

// ---- Blades of grass ---- real ones wherever the camera sees the ground, in small mats laid on a grid that stands still. Fine and close where the picture is near, sparse and wide farther off, until the painted ground takes over
// cell: metres between the mats. n: blades in each. bend: blades with a joint. from, to: metres from the camera, as seen through a normal lens. most: mats. w: how wide a blade is
const LAWN = [{ cell:.11, n:210, bend:1, from:0, to:10, most:12000, w:.0027 }, { cell:.24, n:230, from:10, to:28, most:14000, w:.0046 }, { cell:.7, n:260, from:28, to:90, most:14000, w:.012 }], TALL = { fairway:.016, tee:.013, fringe:.011, green:.007, semi:.034, rough:.062, deep:.115, woods:.075 }, SEEN = Math.tan(26 * Math.PI / 180);
let lawn, known;
const mat = (o, r) => {              // position: the foot of a blade. aB: how far up it a point is, to which side, and how much it leans. aD: which way it leans, and its own shade
  const pos = [], b = [], d = [], idx = []; for (let i = 0; i < o.n; i++) { const x = (r() - .5) * o.cell * 1.3, z = (r() - .5) * o.cell * 1.3, a = r() * 6.2832, lean = .25 + r() * .75, h = .5 + r() * .65, s = .62 + r() * .76, k = pos.length / 3, l = o.bend ? [[0, -1], [0, 1], [.55, -.75], [.55, .75], [1, 0]] : [[0, -1], [0, 1], [1, 0]]; for (const [u, e] of l) { pos.push(x, h, z); b.push(u, e, lean); d.push(Math.cos(a), Math.sin(a), s); } idx.push(k, k + 1, l.length - 1 + k); if (o.bend) idx.splice(-3, 3, k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(pos.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('aB', new T.Float32BufferAttribute(b, 3)); g.setAttribute('aD', new T.Float32BufferAttribute(d, 3)); g.setIndex(idx); return g;
};
const above = (h, px) => {           // the colours of the ground, painted once from above, so that each blade has the colour of the place where it stands
  const m = new T.MeshBasicMaterial({ fog:false, toneMapped:false }); m.onBeforeCompile = s => { S.landM.onBeforeCompile(s); const cut = 'mix(vec3(1.),vec3(.5,.57,.68),cloudy(vW.xz))'; if (!s.fragmentShader.includes(cut)) throw new Error('The look of the film does not fit the ground of the game any more'); s.fragmentShader = s.fragmentShader.replace(cut, 'vec3(1.)').replace('mix(vec3(.4,.47,.58),vec3(.78),uDull)', 'mix(vec3(.74,.8,.87),vec3(.78),uDull)').replace('#include <encodings_fragment>', 'gl_FragColor=vec4(sqrt(max(diffuseColor.rgb,0.)),1.);'); };
  const sc = new T.Scene(), o = new T.Mesh(S.land.geometry, m), c = new T.OrthographicCamera(-h.w / 2, h.w / 2, h.d / 2, -h.d / 2, -900, 900), k = px / Math.max(h.w, h.d), rt = new T.WebGLRenderTarget(Math.round(h.w * k), Math.round(h.d * k), { minFilter:T.LinearMipmapLinearFilter, generateMipmaps:true }), tm = S.r.toneMapping; o.frustumCulled = false; sc.add(o); c.position.set(h.x0 + h.w / 2, 60, h.z0 + h.d / 2); c.rotation.x = -Math.PI / 2; c.updateMatrixWorld(); S.r.toneMapping = T.NoToneMapping; S.r.setRenderTarget(rt); raw(sc, c); S.r.setRenderTarget(null); S.r.toneMapping = tm; return rt.texture;
};
const LAWNU = { uGround:{ value:null }, uField:{ value:new T.Vector4() }, uBall:{ value:V() }, uHole:{ value:new T.Vector2() }, uFine:{ value:1 } };
const makeLawn = h => {
  LAWNU.uGround.value = above(h, 4096); LAWNU.uField.value.set(h.x0, h.z0 + h.d, h.w, h.d); known = LAWN.map(() => new Map()); const r = G.rng(23), clouds = /float cloudy\(vec2 p\)\{[^}]*\}/; let cloud = ''; { const s = { uniforms:{}, vertexShader:'', fragmentShader:'#include <common>' }; S.landM.onBeforeCompile(s); cloud = clouds.exec(s.fragmentShader)?.[0]; if (!cloud) throw new Error('The look of the film does not fit the clouds of the game any more'); }
  lawn = LAWN.map(o => {
    const m = new T.MeshLambertMaterial({ side:T.DoubleSide }); m.userData.kind = { rough:.8, edge:.06, off:.05, thin:.1 }; m.onBeforeCompile = s => {
      Object.assign(s.uniforms, LAWNU, { uTime:U.uTime, uWind:U.uWind, uNoise:U.uNoise, uCover:U.uCover, uDull:U.uDull }); s.vertexShader = 'attribute vec3 aB,aD; uniform sampler2D uGround; uniform vec4 uField; uniform vec3 uBall; uniform vec2 uHole,uWind; uniform float uTime,uFine; centroid varying vec3 vGrass; varying vec2 vAt;\n' + s.vertexShader.replace('#include <begin_vertex>', `
        vec3 foot=(instanceMatrix*vec4(position.x,0.,position.z,1.)).xyz; float tall=length(instanceMatrix[1].xyz)*position.y, far=length(cameraPosition-foot);
        float near=distance(foot.xz,uBall.xz); tall*=mix(1.,smoothstep(.02,.2,near)*.8+.2,step(.03,tall)*step(abs(uBall.y-foot.y),.2)); if(distance(foot.xz,uHole)<.06) tall=0.;   // a ball in long grass can still be seen
        vec2 lean=aD.xy*aB.z*tall*.6*aB.x*aB.x+uWind*(.5+sin(uTime*2.1+foot.x*1.1+foot.z*.8)*.5+sin(uTime*5.3+foot.x*3.7))*tall*.09*aB.x*aB.x; float deep=smoothstep(.035,.1,tall), wide=(1.+deep*.9)*max(${o.w.toFixed(4)},far*uFine)*(1.-aB.x*.35);
        vec3 transformed=foot+vec3(lean.x,tall*aB.x*(1.-.2*aB.z*aB.x),lean.y)+vec3(-aD.y,0.,aD.x)*aB.y*wide*.5;
        vec3 g=texture2D(uGround,vec2((foot.x-uField.x)/uField.z,(uField.y-foot.z)/uField.w)).rgb; float seen=smoothstep(.6,3.5,tall/(far*uFine))*mix(.28,1.,smoothstep(.008,.013,tall)); vGrass=g*g*mix(vec3(1.),mix(aD.z,aD.z*aD.z*.86,deep)*mix(.3-.16*deep,1.62-.3*deep,aB.x)*mix(vec3(.9,1.,.95),vec3(1.12,1.02,.8),fract(aD.z*37.)),seen);   // too small to be seen one by one: the colour of the ground vAt=foot.xz;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vec3(aD.x*.28,1.,aD.y*.28));').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal=normalMatrix*objectNormal;').replace('#include <project_vertex>', 'vec4 mvPosition=viewMatrix*vec4(transformed,1.); gl_Position=projectionMatrix*mvPosition;').replace('#include <worldpos_vertex>', 'vec4 worldPosition=vec4(transformed,1.);');
      s.fragmentShader = 'centroid varying vec3 vGrass; varying vec2 vAt; uniform sampler2D uNoise; uniform vec2 uWind; uniform float uTime,uCover,uDull;\n' + cloud + '\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb=vGrass*mix(vec3(1.),vec3(.5,.57,.68),cloudy(vAt));').replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 geometryNormal=normal;');
    }; const b = new T.InstancedMesh(mat(o, r), better(m), o.most); b.frustumCulled = false; b.receiveShadow = true; b.count = 0; S.tufts.add(b); return b;
  });
};
const lay = () => {                  // for this picture: the mats that the camera sees
  const h = S.hole, c = S.cam, f = c.getWorldDirection(V()), up = c.fov * Math.PI / 360, lens = Math.tan(up) / SEEN, tall = Math.atan(Math.tan(up)) + .06, e = c.position, wide = Math.atan(Math.tan(up) * c.aspect / Math.max(.25, Math.cos(Math.min(1.2, Math.abs(Math.asin(f.y)))))) + .08, yaw = Math.atan2(f.x, -f.z), low = Math.max(.3, e.y - h.hAt(e.x, e.z)), pitch = Math.asin(f.y) - tall;
  LAWNU.uBall.value.copy(S.ball.position); LAWNU.uHole.value.set(h.pin.x, h.pin.z); LAWNU.uFine.value = 2 * Math.tan(up) / H * .8; const first = pitch < -1.5 ? 0 : pitch < 0 ? low / Math.tan(-pitch) * .75 : 1e9;   // the nearest ground in the picture
  let was = 0; LAWN.forEach((o, i) => {   // was: where the finer mats end. A camera that zooms in sees far more ground, so each kind ends where its mats would run out
    const m = lawn[i], A = m.instanceMatrix.array, K = known[i], g = o.cell, s = Math.min(wide, 1.45), from = was, a = Math.max(from * .8, Math.min(first, 1e6)), b = Math.min(o.to / lens, Math.sqrt(a * a + .8 * o.most * g * g / s)); let n = 0; if (a < b) was = b; if (a < b) {
      const P = [[a, -s], [a, s], [b / Math.cos(s * .5), s], [b * 1.02, 0], [b / Math.cos(s * .5), -s]].map(([d, w]) => [e.x + Math.sin(yaw + w) * d, e.z - Math.cos(yaw + w) * d]); if (a < 1) P.splice(0, 2, [e.x - Math.sin(yaw) * .5, e.z + Math.cos(yaw) * .5]);
      const z0 = Math.ceil(Math.max(h.z0 + 2, Math.min(...P.map(p => p[1]))) / g), z1 = Math.floor(Math.min(h.z0 + h.d - 3, Math.max(...P.map(p => p[1]))) / g);
      for (let v = z0; v <= z1; v++) { const z = v * g; let x0 = 1e9, x1 = -1e9; P.forEach((p, k) => { const q = P[(k + 1) % P.length]; if (p[1] > z === q[1] > z) return; const x = p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); });
        for (let u = Math.ceil(Math.max(h.x0 + 2, x0) / g), U1 = Math.floor(Math.min(h.x0 + h.w - 3, x1) / g); u <= U1 && n < o.most; u++) {
          const key = u * 65536 + v; let q = K.get(key); if (q === undefined) { const r = Math.abs(Math.sin(u * 127.1 + v * 311.7) * 43758.5453) % 1, r2 = r * 917 % 1, r3 = r * 5381 % 1, x = (u + (r2 - .5) * .95) * g, y = (v + (r3 - .5) * .95) * g, t = TALL[h.surf(x, y)]; if (t) { const C = Math.cos(r * 6.2832), s = Math.sin(r * 6.2832), [gx, gz] = h.grad(x, y); q = [x, h.hAt(x, y) + .001, y, t * (.72 + .56 * r2), C, s, gx * C + gz * s, gz * C - gx * s, r * 7919 % 1]; } else q = null; K.set(key, q); }   // it leans with the ground
          if (!q) continue; const d = Math.hypot(q[0] - e.x, q[2] - e.z), k = (from ? G.smooth(from * .8, from, d) : 1) * G.smooth(b, b * (i === 2 ? .5 : .8), d); if (q[8] >= k) continue;   // fewer and fewer towards the edge, so that none is seen
          A.set([q[4], q[6], q[5], 0, 0, q[3], 0, 0, -q[5], q[7], q[4], 0, q[0], q[1], q[2], 1], n++ * 16);
        } }
      if (K.size > 400000) K.clear(); }
    m.count = n; m.visible = n > 0; m.instanceMatrix.updateRange = { offset:0, count:n * 16 }; m.instanceMatrix.needsUpdate = true;
  });
};

// ---- Sand, turf, water and leaves that fly ---- each grain is worked out from when and how it left the ground, with the drag of the air
const GRAINS = 4000, FLY = { sand:{ n:900, size:[.004, .013], up:2.4, wide:.75, drag:1.6, c:['#ecd9ac', '#b89c68'], puff:26, life:1.7 }, turf:{ n:130, size:[.006, .026], up:2.4, wide:.6, drag:.9, c:['#64792f', '#4a3521'], puff:3, life:1.6 }, water:{ n:900, size:[.006, .03], up:2.7, wide:.55, drag:.7, c:['#e8f4fa', '#b9d3e0'], puff:20, life:1.8 }, leaf:{ n:34, size:[.03, .06], up:.5, wide:.7, drag:3.4, c:['#6f8f38', '#97a24c'], puff:0, life:3.5 } };
let air, next = 0;
const makeAir = () => {
  const g = new T.BufferGeometry(); for (const [k, s] of [['position', 3], ['aV', 3], ['aC', 3], ['aK', 4]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(GRAINS * s), s)); g.attributes.aK.array.fill(-99);   // aK: when, how large, drag, and life, which is below 0 for a cloud of dust or spray
  air = new T.Points(g, new T.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ uTime:U.uTime, uSunC:U.uSunC, uHor:U.uHor, uDull:U.uDull, uWind:U.uWind, uHigh:{ value:1 } }, vertexShader:`attribute vec3 aV,aC; attribute vec4 aK; uniform float uTime,uHigh,uDull; uniform vec3 uSunC,uHor; uniform vec2 uWind; varying vec4 vC; varying float vS;
    void main(){ float t=uTime-aK.x, life=abs(aK.w), e=1.-exp(-aK.z*t), w=9.8*step(0.,aK.w)+.25*step(aK.w,0.); vec3 p=position+aV*e/aK.z; p.y-=w/aK.z*(t-e/aK.z); p.xz+=uWind*.8*(t-e/aK.z); vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; bool soft=aK.w<0.; float size=aK.y*(soft?1.+4.*e:1.);
      gl_PointSize=size*uHigh*projectionMatrix[1][1]/max(-v.z,.05); float thin=min(1.,gl_PointSize/1.5); gl_PointSize=max(gl_PointSize,1.5); vS=soft?1.:0.; vC=vec4(aC*(uSunC*(.95-.6*uDull)+uHor*.35),(soft?.06*(1.-t/life):smoothstep(life,life*.8,t))*thin); if(t<0.||t>life||(!soft&&p.y<position.y-.03)) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader:'varying vec4 vC; varying float vS; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); if(r>1.) discard; gl_FragColor=vec4(vC.rgb*mix(1.05-.35*(p.y+.5),1.,vS),vC.a*mix(1.,(1.-r)*(1.-r),vS)); }' })); air.frustumCulled = false; air.renderOrder = 6; S.sc.add(air);
};
K.burst = (p, what, v = 1) => {
  const e = FLY[what], g = air.geometry.attributes, r = Math.random, [a, b] = e.c.map(L), t = U.uTime.value; for (let i = 0; i < e.n + e.puff; i++) { const j = next++ % GRAINS, soft = i >= e.n, q = r() * 6.28, s = r() ** .7 * v, k = r(), u = soft ? .35 : 1; g.position.setXYZ(j, p.x + (r() - .5) * .06, p.y + .012, p.z + (r() - .5) * .06);
    g.aV.setXYZ(j, (Math.cos(q) * s * e.wide + (p.fx || 0) * (.5 + .7 * r())) * u, (.35 + r() ** 1.6 * e.up) * v * u, (Math.sin(q) * s * e.wide + (p.fz || 0) * (.5 + .7 * r())) * u); g.aC.setXYZ(j, G.lerp(a.r, b.r, k), G.lerp(a.g, b.g, k), G.lerp(a.b, b.b, k)); g.aK.setXYZW(j, t, soft ? .12 + r() * .16 : e.size[0] + (e.size[1] - e.size[0]) * r() ** 3, soft ? 2.6 : e.drag * (.7 + r() * .7), soft ? -1.4 - r() * .8 : e.life); }
  for (const k in g) g[k].needsUpdate = true;
};

// ---- Light in the air, glow and colour ---- drawn over the whole picture
const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), page = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), null), wall = new T.Scene(); page.frustumCulled = false; wall.add(page);
const pass = (uniforms, f, o) => new T.ShaderMaterial({ uniforms, depthTest:false, depthWrite:false, ...o, vertexShader:'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader:'varying vec2 vUv;\n' + f }), draw = (m, to) => { page.material = m; S.r.setRenderTarget(to); raw(wall, flat); };
const tex = () => ({ value:null }), F = {
  haze:pass({ ...Q, uDepth:tex(), uInv:{ value:new T.Matrix4() }, uEye:{ value:V() }, uSunC:U.uSunC, uThick:{ value:0 }, uLow:{ value:0 } }, SHADE + `uniform sampler2D uDepth; uniform mat4 uInv; uniform vec3 uEye,uSunC; uniform float uThick,uLow;
    void main(){ vec4 p=uInv*vec4(vec3(vUv,texture2D(uDepth,vUv).r)*2.-1.,1.); vec3 r=p.xyz/p.w-uEye; float l=length(r); r/=l; l=min(l,240.); float m=max(dot(r,uToSun),0.), g=grit(gl_FragCoord.xy), s=0.;
      for(int i=0;i<24;i++){ float t=(float(i)+g)/24., d=t*t*l; vec3 w=uEye+r*d, q=(uShM*vec4(w,1.)).xyz; float v=any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.)))?1.:step(q.z,texture2D(uSh,q.xy).r); s+=v*exp(-max(w.y-uLow,0.)*.045)*2.*t*l/24.; }
      gl_FragColor=vec4(uSunC*s*uThick*(.22+1.1*pow(m,5.)+1.8*pow(m,28.)),1.); }`),
  add:pass({ uPic:tex(), uHaze:tex() }, 'uniform sampler2D uPic,uHaze; void main(){ gl_FragColor=vec4(min(max(texture2D(uPic,vUv).rgb+texture2D(uHaze,vUv).rgb,0.),vec3(24.)),1.); }', { transparent:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor }),
  down:pass({ uPic:tex(), uPx:{ value:new T.Vector2() }, uGain:{ value:1 }, uCut:{ value:0 } }, 'uniform sampler2D uPic; uniform vec2 uPx; uniform float uGain,uCut; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++) c+=texture2D(uPic,vUv+(vec2(x,y)-.5)*uPx).rgb; c*=uGain/16.; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*max(l-uCut,0.)/max(l,1e-4),1.); }'),
  up:pass({ uPic:tex(), uPx:{ value:new T.Vector2() } }, 'uniform sampler2D uPic; uniform vec2 uPx; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) c+=texture2D(uPic,vUv+vec2(x,y)*uPx).rgb*(2.-abs(float(x)))*(2.-abs(float(y))); gl_FragColor=vec4(c/16.,1.); }', { transparent:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor }),
  // the film stock: a little more contrast, greens as in a photograph, which are browner and calmer than on a screen, warm light and cool shade, darker corners, and a trace of noise so that the sky has no steps in it
  last:pass({ uPic:tex(), uGlow:tex(), uN:{ value:1 }, uSeed:Q.uSeed, uWide:{ value:1 } }, GRIT + `uniform sampler2D uPic,uGlow; uniform float uN,uWide;
    void main(){ gl_FragColor=vec4(texture2D(uPic,vUv).rgb*uN+texture2D(uGlow,vUv).rgb*.05,1.); vec2 p=(vUv-.5)*vec2(uWide,1.); gl_FragColor.rgb*=1.-.3*smoothstep(.35,1.15,length(p));
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      vec3 c=gl_FragColor.rgb; c=mix(c,c*c*(3.-2.*c),.22); float l=dot(c,vec3(.2126,.7152,.0722)); float gr=max(0.,c.g-max(c.r,c.b)); c+=gr*vec3(.2,-.17,.1); c=mix(vec3(l),c,.95); c+=(vec3(.016,.004,-.014)*smoothstep(.35,.9,l)+vec3(-.008,.0,.012)*smoothstep(.4,.05,l)); gl_FragColor=vec4(c+(grit(gl_FragCoord.xy)-.5)/200.,1.); }`),
};
const view = (sc, c) => {            // one sample: the scene, the light in the air, and both added to the picture
  const r = S.r, tm = r.toneMapping; if (!n) lay(); r.toneMapping = T.NoToneMapping; r.setRenderTarget(hdr); raw(sc, c); const u = F.haze.uniforms; u.uDepth.value = hdr.depthTexture; u.uInv.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).invert(); u.uEye.value.copy(c.position); draw(F.haze, haze);
  F.add.uniforms.uPic.value = hdr.texture; F.add.uniforms.uHaze.value = haze.texture; r.autoClear = false; draw(F.add, sum); r.autoClear = true; r.setRenderTarget(null); r.toneMapping = tm; n++;
};

// ---- One picture ----
const halton = (i, b) => { let f = 1, r = 0; for (; i; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; }, was = { m:new T.Matrix4(), l:[] }, now = new T.Matrix4(), a = V(), b = V(); let fast = 0;
K.count = (fine, hot) => Math.min(24, Math.max(2, fine * fine, hot ? 16 : 0, Math.ceil(fast * 1.3 / 5)));   // samples for the next picture: more when something moves fast, so that a club is a smear and not a row of clubs
K.begin = () => { n = 0; mirrored = false; S.r.setRenderTarget(sum); S.r.setClearColor(0, 0); S.r.clear(); S.r.setRenderTarget(null); };
K.sample = (dt, wind) => { seed++; Q.uSeed.value = seed % 256; { const b = S.ball.position; S.ball.material.emissive.setScalar(.023 + 1.6 * G.smooth(.5, 4, b.y - G.play.hole.hAt(b.x, b.z))); } S.cam.setViewOffset(W, H, halton(1 + seed % 64, 2) - .5, halton(1 + seed % 64, 3) - .5, W, H); S.render(dt, wind); };   // high up the ball shines, or its shaded side would be lost against the clouds
K.finish = () => {
  const r = S.r, d = F.down.uniforms, u = F.up.uniforms, e = F.last.uniforms; let from = sum; glow.forEach((t, i) => { d.uPic.value = from.texture; d.uPx.value.set(1 / from.width, 1 / from.height); d.uGain.value = i ? 1 : 1 / n; d.uCut.value = i ? 0 : .9; draw(F.down, t); from = t; });
  r.autoClear = false; for (let i = glow.length - 1; i > 0; i--) { u.uPic.value = glow[i].texture; u.uPx.value.set(1 / glow[i].width, 1 / glow[i].height); draw(F.up, glow[i - 1]); } r.autoClear = true; e.uPic.value = sum.texture; e.uGlow.value = glow[0].texture; e.uN.value = 1 / n; e.uWide.value = W / H; draw(F.last, done);
  // how far things moved on the screen since the last picture, in points as if it were 1080 high, while the shutter was open
  const c = S.cam, head = Go.heads.find(o => o.visible), l = [head && Go.club.visible ? head.getWorldPosition(V()) : null, S.ball.visible ? S.ball.position.clone() : null, ...[5, 40].map(q => c.getWorldDirection(V()).multiplyScalar(q).add(c.position))]; now.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); fast = 0;
  l.forEach((p, i) => { const o = was.l[i]; if (!o || !p) return; a.copy(i > 1 ? o : p).applyMatrix4(now); b.copy(o).applyMatrix4(was.m); if (Math.abs(b.x) < 1.2 && Math.abs(b.y) < 1.2) fast = Math.max(fast, Math.hypot((a.x - b.x) * W / H, a.y - b.y) * 270); }); was.l = l; was.m.copy(now);
};
// The finished picture, read from the graphics card itself. The canvas of the page now and then gives the picture before, or one that is half done. The card has the lowest row first
// It takes its time, so ask() only orders the picture, and the card goes on with the next one meanwhile. What it answers is called with where to put the picture, and waits until it is there. In the order they were asked for, one at a time
let done, bytes; const spare = []; K.ask = () => {
  const r = S.r, g = r.getContext(), pack = g.PIXEL_PACK_BUFFER; let b = spare.pop(); if (b) g.bindBuffer(pack, b); else { g.bindBuffer(pack, b = g.createBuffer()); g.bufferData(pack, W * H * 4, g.STREAM_READ); } r.setRenderTarget(done); g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, 0); g.bindBuffer(pack, null); r.setRenderTarget(null); const s = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush();
  return async to => {
    for (let k; (k = g.clientWaitSync(s, 0, 0)) !== g.ALREADY_SIGNALED && k !== g.CONDITION_SATISFIED;) { if (k === g.WAIT_FAILED || g.isContextLost()) throw new Error('The graphics card gave up. Try a lower --fine or --size'); await new Promise(f => setTimeout(f, 1)); } g.deleteSync(s);
    g.bindBuffer(pack, b); g.getBufferSubData(pack, 0, bytes); g.bindBuffer(pack, null); spare.push(b); const row = W * 4; for (let y = 0; y < H; y++) to.set(bytes.subarray(y * row, (y + 1) * row), (H - 1 - y) * row);
  };
};
K.dress = (h, wide, high) => {       // once, when the hole is there
  const r = S.r; W = wide; H = high; raw = r.render.bind(r); const target = (w, d, o) => new T.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, d | 0), { ...half, depthBuffer:false, ...o });
  hdr = target(W, H, { depthBuffer:true, stencilBuffer:true, samples:4 }); hdr.depthTexture = new T.DepthTexture(W, H, T.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, T.DepthStencilFormat); sum = target(W, H, { type:T.FloatType }); done = target(W, H, { type:T.UnsignedByteType }); done.texture.encoding = T.sRGBEncoding; bytes = new Uint8Array(W * H * 4); haze = target(W / 2, H / 2); glow = [2, 4, 8, 16, 32, 64].map(k => target(W / k, H / k));
  makeTrees(); makeShade(h); makeSky(); makeAir(); S.sc.traverse(o => { if (o.material?.isMeshLambertMaterial || o.material?.isMeshPhongMaterial) o.material = better(o.material); }); S.scarM = better(S.scarM); const q = S.sun.shadow; q.map?.dispose(); q.map = null; q.mapSize.set(4096, 4096); q.bias = -.00012; q.normalBias = .006; Object.assign(q.camera, { left:-7, right:7, top:7, bottom:-7 }); q.camera.updateProjectionMatrix();
  makeLawn(h); S.carpet.visible = false; const mats = S.carpet.material; mats.fragmentShader = 'varying float vT; void main(){ gl_FragColor=vec4(vec3(.5*pow(2.*clamp(vT,.36,.65),2.2)),1.); }'; mats.needsUpdate = true;   // it darkens what is behind it, and here that is light and not yet a picture
  S.ball.geometry = new T.SphereGeometry(G.BALL_R, 64, 40); S.ball.scale.setScalar = () => S.ball.scale.set(1, 1, 1);   // as large as it really is, also far away. The cameras come closer instead
  S.rt.setSize(W, H); S.rt.samples = 4; S.burst = K.burst; air.material.uniforms.uHigh.value = H / 2; const m = S.mood; F.haze.uniforms.uThick.value = (.0007 + .004 * m.mist + .0011 * G.smooth(.55, .2, U.uSun.value.y)) * (1 - m.dull); F.haze.uniforms.uLow.value = S.air[1];
  // What the water mirrors is drawn once for each picture and not for each sample, as it is a whole landscape more and is only seen through ripples. The next samples look at it from where it was drawn
  const clear = r.clear.bind(r), from = new T.Matrix4(); r.clear = (...a) => { if (!mirrored || r.getRenderTarget() !== S.rt) clear(...a); };
  r.render = (sc, c) => { if (c === S.cam) return view(sc, c); if (c === S.vcam) { if (mirrored) return S.texM.copy(from); mirrored = true; from.copy(S.texM); } raw(sc, c); };
};
}
