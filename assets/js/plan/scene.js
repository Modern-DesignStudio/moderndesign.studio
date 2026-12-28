// Photo to floor plan, driven by scrolling. Loaded by ../plan.js once the visitor starts to scroll.
// Everything on screen is a function of one number, p (0 = photo, 1 = plan), so it runs both ways.
import * as THREE from './three.module.min.js';
import { build, PHOTO, DOOR, LAWN, SLATS, G, F0, F1, CUT } from './house.js';

THREE.ColorManagement.enabled = false;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const span = (p, a, b) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t, D2R = Math.PI / 180;
const num = v => v.map(n => n.toFixed(3)).join(',');
const DONE = 0.88;                                   // how far down the section the plan is finished; it then holds still

export async function start(stage) {
  const canvas = stage.querySelector('canvas'), photoEl = stage.querySelector('img'), track = stage.closest('[data-plan-track]'), caption = stage.querySelector('.plan__caption');
  const breath = () => new Promise(done => setTimeout(done, 24));   // lets the page scroll on between the heavy steps
  const PAPER = getComputedStyle(stage).getPropertyValue('--paper').trim() || '#f6f2ea';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(PAPER, 1); renderer.autoClear = true;
  await breath(); const { S, N } = build(); await breath();
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera();
  cam.matrixAutoUpdate = false;

  // ---------- textures
  const manager = new THREE.LoadingManager(), loaded = new Promise((yes, no) => { manager.onLoad = yes; manager.onError = no; }), loader = new THREE.TextureLoader(manager);
  const tex = (f, mip = true) => { const t = loader.load(stage.dataset.plan + f); t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };
  const T = { plate: tex('plate.webp'), photo: tex('photo.webp'), back: tex('backdrop.webp'), matte: tex('matte.webp'), noise: tex('noise.png', false), litter: tex('litter.webp') };
  T.litter.wrapS = T.litter.wrapT = THREE.RepeatWrapping;
  T.noise.wrapS = T.noise.wrapT = THREE.RepeatWrapping; T.noise.magFilter = T.noise.minFilter = THREE.NearestFilter;

  // ---------- the camera that took the photograph
  const eye0 = new THREE.Vector3(...PHOTO.pos), q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(PHOTO.pitch * D2R, PHOTO.yaw * D2R, PHOTO.roll * D2R, 'YXZ'));
  const photoCam = new THREE.PerspectiveCamera(2 * Math.atan(PHOTO.H / 2 / PHOTO.f) / D2R, PHOTO.W / PHOTO.H, 1, 160);
  photoCam.position.copy(eye0); photoCam.quaternion.copy(q0); photoCam.updateMatrixWorld(); photoCam.updateProjectionMatrix();
  const photoVP = new THREE.Matrix4().multiplyMatrices(photoCam.projectionMatrix, photoCam.matrixWorldInverse);
  const doorUV = new THREE.Vector3(...DOOR).applyMatrix4(photoVP);

  const U = {
    uPlate: { value: T.plate }, uPhoto: { value: T.photo }, uBack: { value: T.back }, uMatte: { value: T.matte }, uNoise: { value: T.noise }, uLitter: { value: T.litter },
    uPhotoDepth: { value: null }, uShadow: { value: null }, uPhotoVP: { value: photoVP }, uLightVP: { value: new THREE.Matrix4() }, uLight: { value: new THREE.Vector3() }, uEye0: { value: eye0 },
    uDoor: { value: new THREE.Vector2(doorUV.x * 0.5 + 0.5, doorUV.y * 0.5 + 0.5) },
    uOff: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector3()) }, uCut: { value: [99, 99, 99, 99, 99] }, uFade: { value: [1, 1, 1, 1, 1] },
    uR: { value: 3 }, uEdge: { value: 0 }, uFg: { value: 0 }, uCell: { value: 1.5 }, uShade: { value: 1 }, uPattern: { value: 1 }, uPaper: { value: new THREE.Color(PAPER) }, uInk: { value: new THREE.Color(0x111111) },
    uRes: { value: new THREE.Vector2() }, uDpr: { value: 1 }, uDraw: { value: [0, 0, 0, 0, 0, 0, 0, 0] }, uThin: { value: 1 }, uTree: { value: 1 }, uFocal: { value: 1 },
  };

  // ---------- shared shader code
  const MOVE = `uniform vec3 uOff[5]; uniform float uCut[5]; uniform float uFade[5];`;
  const PHOTOLIB = `
    uniform sampler2D uPlate,uNoise,uPhotoDepth; uniform mat4 uPhotoVP; uniform vec2 uDoor; uniform vec3 uEye0,uPaper,uInk; uniform float uR,uCell,uEdge;
    float bn(vec2 o){ return texture(uNoise,(floor(gl_FragCoord.xy/uCell)+o)/64.).r*.996+.002; }
    // 0 while still photograph, 1 once drawn; the photograph shrinks toward the orange door
    float gone(vec4 q){ if(q.w<=0.) return 1.; vec2 d=(q.xy/q.w*.5+.5-uDoor)*vec2(1.3333,1.); vec2 e=abs(q.xy/q.w); return max(smoothstep(uR,uR+.26,length(d)),uEdge*smoothstep(.80,.99,max(e.x,e.y))); }
    bool inFrame(vec4 q){ vec2 u=abs(q.xy/q.w); return q.w>0.&&u.x<1.&&u.y<1.; }
    float lum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
    // photo -> ink stipple -> clean drawing
    vec3 dissolve(vec3 photo,vec3 model,float s){
      if(s<=0.) return photo; if(s>=1.) return model;
      float n=bn(vec2(0.)),m=bn(vec2(23.,41.)); vec3 dots=(lum(photo)*1.15+smoothstep(.35,1.,s)*1.1>m*.92+.06)?model:mix(uInk,photo,.25);
      return n<smoothstep(0.,.5,s)?dots:photo; }`;

  // ---------- solids
  const geo = new THREE.BufferGeometry(), f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
  geo.setAttribute('position', f32(S.pos, 3)); geo.setAttribute('normal', f32(S.nor, 3)); geo.setAttribute('aReal', f32(S.real, 3)); geo.setAttribute('aTint', f32(S.tint, 3)); geo.setAttribute('aInfo', f32(S.info, 2)); geo.setAttribute('aFloor', f32(S.floor, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const solidV = `${MOVE} attribute vec3 aReal,aTint; attribute vec2 aInfo; attribute vec4 aFloor; varying vec3 vP,vW,vN,vReal,vTint; varying vec4 vF; flat varying float vK,vCut,vFade; flat varying int vG;
    void main(){ int g=int(aInfo.x+.5); vG=g; vP=position; vW=position+uOff[g]; vN=normal; vReal=aReal; vTint=aTint; vF=aFloor; vK=aInfo.y; vCut=uCut[g]; vFade=uFade[g]; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
  const solidMat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 1, vertexShader: solidV, fragmentShader: `
    ${PHOTOLIB} uniform sampler2D uShadow,uLitter; uniform mat4 uLightVP; uniform vec3 uLight; uniform float uShade,uPattern,uDpr;
    varying vec3 vP,vW,vN,vReal,vTint; varying vec4 vF; flat varying float vK,vCut,vFade; flat varying int vG;
    float ln(float x,float w){ float f=fwidth(x),d=abs(fract(x-.5)-.5)/max(f,1e-5); return (1.-smoothstep(w*.5-.5,w*.5+.7,d))*smoothstep(.42,.12,f); }
    // drafting stipple: one jittered round dot per cell, a fixed size on screen
    float dots(vec2 p,float cell,float r,float keep){ vec2 u=p/cell,c=floor(u),h=fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5453); float f=max(length(dFdx(p)),length(dFdy(p)))/cell,d=length(u-c-.22-.56*h)/max(f,1e-5)/uDpr;
      return step(fract(h.x*7.31+h.y*3.17),keep)*(1.-smoothstep(r-.45,r+.45,d))*smoothstep(.5,.24,f*uDpr)*.85; }
    float shadow(vec3 N){ vec4 q=uLightVP*vec4(vW+N*.05,1.); vec3 c=q.xyz*.5+.5; if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.)))) return 1.;
      mat3 M=mat3(uLightVP); vec3 t=normalize(cross(N,vec3(.31,.2,.93))),b=cross(N,t),p=M*t,r2=M*b; float det=p.x*r2.y-p.y*r2.x; vec2 gr=abs(det)<1e-7?vec2(0.):vec2(p.z*r2.y-r2.z*p.y,r2.z*p.x-p.z*r2.x)/det; gr=clamp(gr,-3.,3.);
      float a=bn(vec2(7.,3.))*6.283,s=0.; mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));
      for(int i=0;i<12;i++){ float k=(float(i)+.5)/12.,t=float(i)*2.4; vec2 o=r*vec2(cos(t),sin(t))*sqrt(k)*.0052; s+=step(c.z+dot(gr,o)-.0006,texture(uShadow,c.xy+o).r); } return s/12.; }
    void main(){
      if(vP.y>vCut) discard; if(vFade<1.&&bn(vec2(11.,5.))>=vFade) discard;
      vec4 q=uPhotoVP*vec4(vP,1.); float s=gone(q); int k=int(vK+.5);
      vec3 N=normalize(vN); bool back=!gl_FrontFacing,seen=false;
      // ---- photograph
      vec3 lit=vReal*(.52+.34*max(N.y,0.)+.28*max(dot(N,normalize(vec3(-.6,.4,.7))),0.)), ph=lit;
      if(s<1.&&inFrame(q)&&dot(N,uEye0-vP)>0.){ vec3 c=q.xyz/q.w*.5+.5; float z=texture(uPhotoDepth,c.xy).r; float lin=160./(160.-z*159.),me=160./(160.-c.z*159.); if(me<lin*1.012+.12){ ph=texture(uPlate,c.xy).rgb; seen=true; } }
      if(k==11&&!seen) ph*=1.-.22*ln((abs(N.x)>.5?vP.z:vP.x)/.14,1.);
      if(!inFrame(q)&&(k==9||N.y>.9&&vP.y<.2)) s=1.;
      if(k==9&&!seen) ph=mix(texture(uLitter,vP.xz/1.9).rgb,texture(uLitter,mat2(.8,.6,-.6,.8)*vP.xz/3.7).rgb,.5)*(.72+.5*texture(uLitter,vP.xz/23.).g);
      // ---- drawing
      vec3 m=vTint*uPaper; float L=dot(N,uLight),sh=1.; if(L>0.) sh=shadow(N); else sh=0.;
      float face=N.y>.9?1.:N.y<-.5?.72:.93-.12*abs(N.z)+.05*max(L,0.);
      float ao=1.; if(vF.z>0.){ vec2 d=min(vF.xy,vF.zw-vF.xy); ao=1.-.16*exp(-min(d.x,d.y)/.3)-.05*exp(-min(d.x,d.y)/1.1); }
      if(k==15) ao=1.-.13*exp(-max(vP.y-vF.w,0.)/.45);
      float pat=0.;
      if(k==1) pat=(ln(vP.x/.2,1.)*.15+ln(vP.z/2.4+floor(vP.x/.2)*.37,1.)*.1)*uShade;
      else if(k==2) pat=max(ln(vP.x/.45,1.),ln(vP.z/.45,1.))*.26;
      else if(k==17) pat=max(ln(vP.x/.61,1.),ln(vP.z/1.22,1.))*.13;
      else if(k==10) pat=ln(vP.z/.32,1.)*.24;
      else if(k==4) pat=ln((vP.x+sin(vP.z*2.2)*.09)/.42,1.)*.6*step(.35,fract(vP.z*.31+floor((vP.x+sin(vP.z*2.2)*.09)/.42-.5)*.37));
      else if(k==7) pat=max(dots(vP.xz,.27,.8,.62),dots(vP.zx+7.3,.41,1.05,.4));
      else if(k==8){ float e=length(vP.xz-vec2(${num(LAWN.slice(0, 2))}))/${num([LAWN[2]])}; pat=max(dots(vP.xz,.3,.8,smoothstep(.45,1.05,e)*.85),dots(vP.zx+3.1,.62,.85,.5)); }
      else if(k==11) pat=ln((abs(N.x)>.5?vP.z:vP.x)/.28,1.)*.2;
      else if(k==14) pat=(vP.x>${num([SLATS[0]])}&&vP.x<${num([SLATS[1]])}&&vP.y<${num([SLATS[2]])})?ln(vP.x/.11,1.)*.34:ln((abs(N.x)>.5?vP.z:vP.x)/.28,1.)*.2;
      else if(k==12){ float r=vP.y/.12; pat=max(ln(r,1.),0.)*.15; }
      else if(k==13&&N.y>.5) pat=ln(vP.z/.55,1.)*.3;
      m*=mix(1.,face*ao,uShade); m*=mix(vec3(1.),mix(vec3(.80),vec3(1.),sh),(k==9?.62:.8)*uShade); m=mix(m,uInk,pat*uPattern);
      if(k==9) m=uPaper*mix(vec3(.80),vec3(1.),mix(1.,sh,.62*uShade));
      if(k==5) m=mix(uPaper,vTint*mix(1.,.93,1.-sh),uShade);
      if(k==6) m=vTint*mix(1.,face,uShade);
      if(back) m=k==5?mix(uPaper,vTint*.8,uShade):uInk;                        // looking into a sliced wall: solid ink
      vec3 c=dissolve(back?uInk:ph,m,s); if(k==5&&!back) c=mix(ph,m,smoothstep(.2,.9,s));
      gl_FragColor=vec4(c,1.);
    }` });
  const solids = new THREE.Mesh(geo, solidMat); solids.frustumCulled = false; scene.add(solids);

  // ---------- backdrop: sky, trees, neighbours, far behind the house
  const BD = 74, bw = BD * PHOTO.W / 2 / PHOTO.f, bh = BD * PHOTO.H / 2 / PHOTO.f;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(bw * 2, bh * 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: `varying vec4 q; uniform mat4 uPhotoVP; void main(){ vec4 w=modelMatrix*vec4(position,1.); q=uPhotoVP*w; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `${PHOTOLIB} uniform sampler2D uBack; uniform float uFg; varying vec4 q;
    void main(){ float s=gone(q); if(s>=1.) discard; vec2 u=q.xy/q.w*.5+.5; float z=1.; for(int i=0;i<8;i++){ float a=float(i)*.785; z=min(z,texture(uPhotoDepth,u+vec2(cos(a),sin(a)*1.33)*.0028).r); }
      vec3 c=texture(uBack,u).rgb; if(z>=.9999) c=mix(texture(uPlate,u).rgb,c,smoothstep(.15,.8,uFg)); gl_FragColor=vec4(dissolve(c,uPaper,s),1.); }` }));
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q0); back.position.copy(eye0).addScaledVector(fwd, BD); back.quaternion.copy(q0); scene.add(back);
  // the ground must not hide the backdrop where the photo shows trees: draw backdrop first, ground over it
  back.renderOrder = -1;

  // ---------- foreground cut-outs, each standing at its own depth
  const cut = (x0, y0, x1, y1, dist, ch) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { ...U, uCh: { value: ch } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `varying vec4 q; uniform mat4 uPhotoVP; void main(){ vec4 w=modelMatrix*vec4(position,1.); q=uPhotoVP*w; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `${PHOTOLIB} uniform sampler2D uPhoto,uMatte; uniform float uCh,uFg; varying vec4 q;
      void main(){ float s=gone(q); vec2 u=q.xy/q.w*.5+.5; vec2 a=vec2(texture(uMatte,vec2(u.x,.5+u.y*.5)).r,texture(uMatte,vec2(u.x,u.y*.5)).r); float al=smoothstep(.12,.8,uCh<.5?a.r:a.g); float n=bn(vec2(3.,17.)); al*=1.-smoothstep(.15,.6,s+n*.25); al*=step(uFg*1.25-.25*lum(texture(uPhoto,u).rgb),n); if(al<.01) discard; gl_FragColor=vec4(texture(uPhoto,u).rgb,al); }` }));
    const k = dist / PHOTO.f, cx = ((x0 + x1) / 2 - PHOTO.W / 2) * k, cy = (PHOTO.H / 2 - (y0 + y1) / 2) * k;
    mesh.position.copy(new THREE.Vector3(cx, cy, -dist).applyQuaternion(q0).add(eye0)); mesh.quaternion.copy(q0); mesh.scale.set((x1 - x0) * k, (y1 - y0) * k, 1); mesh.renderOrder = 5 + 100 / dist; scene.add(mesh); return mesh;
  };
  const cuts = [cut(0, 0, 2016, 915, 8.6, 0), cut(330, 820, 610, 1310, 7.5, 1), cut(725, 895, 1012, 1295, 7.9, 1), cut(885, 650, 1212, 1205, 10.4, 1), cut(1420, 915, 1550, 1095, 16.8, 1)];

  // ---------- ink lines: camera-facing quads with soft edges
  const lg = new THREE.InstancedBufferGeometry(); lg.setAttribute('position', f32([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); lg.setIndex([0, 1, 2, 0, 2, 3]);
  const inst = (n, a, k) => lg.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a), k)); inst('iA', N.a, 3); inst('iB', N.b, 3); inst('iI', N.info, 3); lg.instanceCount = N.a.length / 3; lg.boundingSphere = geo.boundingSphere;
  const lineMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `${MOVE} attribute vec3 iA,iB,iI; uniform vec2 uRes; uniform float uDpr,uDraw[8],uTree,uFocal,uThin; uniform vec2 uDoor; varying vec3 vP; varying float vE,vA,vL; flat varying float vHW,vCut,vFade,vC;
    void main(){ int g=int(iI.x+.5),c=int(iI.y+.5); vCut=uCut[g]; vFade=uFade[g]; vC=iI.y; float far=length((iA-vec3(${num(DOOR)}))*vec3(1.,1.,.8)); float t0=c==0?clamp(far/34.,0.,1.)*.72:c==3?clamp(iA.y/14.,0.,1.)*.7:c==6?0.:c==2||c>3?clamp(far/40.,0.,1.)*.6:0.;
      float t=clamp((uDraw[c]-t0)/.28,0.,1.); vec3 a=iA,b=mix(iA,iB,t); if(c==6){ if(vCut>iI.z-.02||vCut<iA.y-.02) t=0.; a.y=b.y=vCut-.006; } if(t<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
      vec4 va=viewMatrix*vec4(a+uOff[g],1.),vb=viewMatrix*vec4(b+uOff[g],1.); float nr=-.3; if(va.z>nr&&vb.z>nr){ gl_Position=vec4(2.,2.,2.,1.); return; }
      float ta=0.,tb=1.; if(va.z>nr) ta=(nr-va.z)/(vb.z-va.z); if(vb.z>nr) tb=(nr-va.z)/(vb.z-va.z); vec4 A=mix(va,vb,ta),B=mix(va,vb,tb);
      float px=uRes.y*uFocal*.5/max(-mix(A.z,B.z,.5),.1);                    // pixels per metre, so far lines thin out
      A.xyz-=normalize(A.xyz)*.045; B.xyz-=normalize(B.xyz)*.045; vec4 ca=projectionMatrix*A,cb=projectionMatrix*B; vec2 sa=ca.xy/ca.w*uRes*.5,sb=cb.xy/cb.w*uRes*.5,d=sb-sa; float l=length(d); d=l>1e-4?d/l:vec2(1.,0.);
      float w=(c==6?1.7:iI.z)*uDpr*1.05; w*=c==3?clamp(px/(26.*uDpr),.45,1.):c==1?uThin:1.; w=max(w,.8); vHW=w*.5; float e=vHW+1.; vec4 C=position.x<.5?ca:cb; vec2 o=vec2(-d.y,d.x)*position.y*e+d*(position.x<.5?-.5:.5); C.xy+=o/uRes*2.*C.w; gl_Position=C; vE=position.y*e; vP=position.x<.5?mix(a,b,ta):mix(a,b,tb); vL=length(vP-iA);
      vA=c==3?uTree*clamp(px/(30.*uDpr),.35,1.):c==0||c==4?1.:c==1?clamp(px/(16.*uDpr),.25,.95)*mix(.86,1.,uThin):.95; }`, fragmentShader: `${PHOTOLIB} varying vec3 vP; uniform float uShade; varying float vE,vA,vL; flat varying float vHW,vCut,vFade,vC;
    void main(){ if(vP.y>vCut+.02) discard; float a=(1.-smoothstep(vHW-.5,vHW+.6,abs(vE)))*vA*vFade; vec4 q=uPhotoVP*vec4(vP,1.); float s=gone(q); int c=int(vC+.5); if(c==1||c==3) a*=smoothstep(.35,.9,s); if(c==5&&fract(vL/.62)>.6) discard;
      vec3 col=mix(vec3(1.),c==3?mix(uInk,uPaper,.32):c==2||c==7?mix(uInk,uPaper,.42):uInk,smoothstep(.15,.55,s)); if(c==4) col=mix(uInk,vec3(.823,.349,.11),uShade); if(a<.01) discard; gl_FragColor=vec4(col,a); }` });
  const lines = new THREE.Mesh(lg, lineMat); lines.frustumCulled = false; lines.renderOrder = 3; scene.add(lines);

  // ---------- depth maps (what the photo could see; what the sun can see)
  const depthRT = (w, h) => { const r = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); r.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); return r; };
  const photoRT = depthRT(2016, 1512), sunRT = depthRT(2048, 2048); U.uPhotoDepth.value = photoRT.depthTexture; U.uShadow.value = sunRT.depthTexture;
  const dU = { uOff: U.uOff, uCut: U.uCut, uFade: U.uFade, uSkip: { value: 0 } };
  const depthMat = new THREE.ShaderMaterial({ uniforms: dU, side: THREE.DoubleSide, vertexShader: `${MOVE} attribute vec2 aInfo; flat varying float vCut,vK,vFade; varying float vY; void main(){ int g=int(aInfo.x+.5); vCut=uCut[g]; vFade=uFade[g]; vK=aInfo.y; vY=position.y; gl_Position=projectionMatrix*viewMatrix*vec4(position+uOff[g],1.); }`, fragmentShader: `uniform float uSkip; flat varying float vCut,vK,vFade; varying float vY; float h(vec2 p){ return fract(52.98*fract(dot(p,vec2(.0671,.00584)))); } void main(){ if(vY>vCut||h(gl_FragCoord.xy)>=vFade||(uSkip>.5&&vK>8.5&&vK<9.5)) discard; gl_FragColor=vec4(1.); }` });
  const depthMesh = new THREE.Mesh(geo, depthMat); depthMesh.frustumCulled = false; const depthScene = new THREE.Scene(); depthScene.add(depthMesh);
  const sun = new THREE.OrthographicCamera(-31, 31, 31, -31, 1, 120), sunAt = new THREE.Vector3(3, 0, -9);
  dU.uSkip.value = 1; renderer.setRenderTarget(photoRT); renderer.clear(); renderer.render(depthScene, photoCam); dU.uSkip.value = 0;

  // ---------- timeline
  let W = 1, H = 1, wide = true, crop, keys, detail = Math.min(devicePixelRatio || 1, 2);
  let SLIDE = 9.7;                                     // how far the upper floor moves aside
  function layout() {
    W = stage.clientWidth; H = stage.clientHeight; const dpr = detail;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); U.uRes.value.set(W * dpr, H * dpr); U.uDpr.value = dpr; U.uCell.value = Math.max(1, Math.round(0.9 * dpr));
    const a = W / H; wide = a > 1.5;                   // the plans lie side by side on a wide panel, and stand upright on a tall one
    // same crop as the <img> underneath (object-fit: cover)
    const pa = PHOTO.W / PHOTO.H, ox = a < 1 ? 0.62 : 0.5, oy = 0.62; photoEl.style.objectPosition = `${ox * 100}% ${oy * 100}%`;
    const w = a > pa ? PHOTO.W : PHOTO.H * a, h = a > pa ? PHOTO.W / a : PHOTO.H, x0 = (PHOTO.W - w) * ox, y0 = (PHOTO.H - h) * oy;
    crop = { th: h / 2 / PHOTO.f, sx: (x0 + w / 2 - PHOTO.W / 2) / (h / 2), sy: -(y0 + h / 2 - PHOTO.H / 2) / (h / 2) };
    SLIDE = wide ? 10.7 : 9.7;
    const box = wide ? { w: 57.8, h: 32.5, x: 4.15, z: -9.6 } : { w: 29.6, h: 40, x: 4.55, z: -10.4 };   // what the last view has to fit, in metres
    let end = Math.max(box.h, box.w / a);
    if (wide) { const low = Math.min(0.3, (caption ? caption.offsetHeight * 0.6 : 0) / H); end = Math.max(box.h / (1 - low), box.w / a); box.x -= end * low / 2; }   // and clear of the caption
    const mid = Math.max(20.5, 28.5 / a), D0 = 25, at = eye0.clone().addScaledVector(fwd, D0);
    const yaw = PHOTO.yaw, far = wide ? -90 : 0, s0 = 2 * D0 * crop.th;
    // p, target x y z, frame height in metres, yaw, pitch, lens (half-angle tangent), offsets
    keys = [
      [0.00, at.x, at.y, at.z, s0, yaw, PHOTO.pitch, crop.th, crop.sx, crop.sy, PHOTO.roll],
      [0.07, at.x - 0.1, at.y - 0.1, at.z, s0 * 0.985, yaw - 0.8, PHOTO.pitch - 1.2, crop.th, crop.sx, crop.sy, PHOTO.roll],
      [0.20, lerp(at.x, 0, 0.45), 3.2, lerp(at.z, -9.6, 0.5), lerp(s0, mid, 0.35), yaw - 9, -9, crop.th * 0.95, crop.sx * 0.5, crop.sy * 0.5, 0],
      [0.36, -0.6, 2.4, -10.6, mid * 1.12, yaw - 26, -29, 0.36, 0, 0, 0],
      [0.54, 0.6, 4.6, -11.6, mid * 1.4, wide ? -62 : -50, -44, 0.28, 0, 0, 0],
      [0.70, 2.6, 2.4, -11.4, lerp(mid * 1.55, end, 0.5), wide ? -80 : -24, -63, 0.17, 0, 0, 0],
      [0.88, box.x, 0, box.z, end, far, -90, 0.05, 0, 0, 0],
      [1.00, box.x, 0, box.z, end, far, -90, 0.05, 0, 0, 0],
    ];
  }
  // monotone cubic through the keys, so nothing overshoots
  function pose(p) {
    let i = 0; while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
    const A = keys[Math.max(0, i - 1)], B = keys[i], C = keys[i + 1], E = keys[Math.min(keys.length - 1, i + 2)], h = C[0] - B[0], t = clamp((p - B[0]) / h), out = [];
    for (let j = 1; j < B.length; j++) {
      const d = (C[j] - B[j]) / h, dl = B === A ? 0 : (B[j] - A[j]) / (B[0] - A[0]), dr = C === E ? 0 : (E[j] - C[j]) / (E[0] - C[0]), m = (a, b) => a * b <= 0 ? 0 : 2 * a * b / (a + b), m0 = m(dl, d), m1 = m(d, dr), t2 = t * t, t3 = t2 * t;
      out.push((2 * t3 - 3 * t2 + 1) * B[j] + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * C[j] + (t3 - t2) * h * m1);
    }
    return out;
  }
  const e = new THREE.Euler(), qq = new THREE.Quaternion(), dir = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), v3 = new THREE.Vector3();
  function update(p) {
    const [tx, ty, tz, size, yaw, pitch, th, sx, sy, roll] = pose(p), D = size / 2 / th, a = W / H;
    qq.setFromEuler(e.set(pitch * D2R, yaw * D2R, roll * D2R, 'YXZ')); dir.set(0, 0, -1).applyQuaternion(qq);
    cam.position.set(tx, ty, tz).addScaledVector(dir, -D); cam.matrix.compose(cam.position, qq, one); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrix).invert(); cam.matrixWorldAutoUpdate = false;
    const n = Math.max(0.5, D - 75), f = D + 130; cam.projectionMatrix.makePerspective(n * (-th * a + sx * th), n * (th * a + sx * th), n * (th + sy * th), n * (-th + sy * th), n, f); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); U.uFocal.value = 1 / th;

    U.uR.value = lerp(1.0, -0.3, Math.pow(clamp((p - 0.06) / 0.31), 0.9)); U.uEdge.value = span(p, 0.03, 0.10); U.uFg.value = span(p, 0.045, 0.135);      // the photograph contracting to the door
    const O = U.uOff.value, C = U.uCut.value, F = U.uFade.value;
    const lift = span(p, 0.40, 0.55), away = span(p, 0.62, 0.80);
    O[G.ROOF].set(0, lift * 9 + span(p, 0.52, 0.66) * 7, 0); F[G.ROOF] = 1 - span(p, 0.52, 0.63);
    O[G.LOW].set(0, span(p, 0.45, 0.60) * 6, 0); F[G.LOW] = 1 - span(p, 0.52, 0.62);
    O[G.UPPER].set(away * SLIDE, span(p, 0.45, 0.60) * 5.5 - away * (5.5 + F1 - F0) , 0);
    C[G.UPPER] = lerp(7.6, F1 + CUT, span(p, 0.48, 0.64)); C[G.GROUND] = lerp(4.8, F0 + CUT, span(p, 0.60, 0.76));
    const flat = span(p, 0.74, 0.92); U.uShade.value = 1 - flat; U.uPattern.value = 1;
    U.uDraw.value[0] = clamp((p - 0.012) / 0.13) * 1.001; U.uDraw.value[1] = 1; U.uDraw.value[3] = clamp((p - 0.12) / 0.2); U.uDraw.value[2] = U.uDraw.value[5] = clamp((p - 0.84) / 0.1); U.uDraw.value[7] = 0; U.uDraw.value[6] = 1; U.uThin.value = lerp(1, 0.62, flat); U.uDraw.value[4] = clamp((p - 0.80) / 0.1); U.uTree.value = lerp(0.9, 0.5, flat);

    // sun drifts from the street side round to the drawing convention: light from the top left of the sheet
    const sw = span(p, 0.35, 0.9), az = lerp(-2.3, wide ? 0.75 : -2.35 + 3.9, sw); v3.set(Math.sin(az) * 0.62, 1, -Math.cos(az) * 0.62 * 1).normalize(); if (!wide) v3.set(lerp(-0.5, -0.55, sw), 1, lerp(0.45, -0.5, sw)).normalize(); U.uLight.value.copy(v3);
    sun.position.copy(sunAt).addScaledVector(v3, 60); sun.lookAt(sunAt); sun.updateMatrixWorld(); U.uLightVP.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
    if (p > 0.05) { renderer.setRenderTarget(sunRT); renderer.clear(); renderer.render(depthScene, sun); }
    for (const m of cuts) m.visible = p < 0.136; back.visible = p < 0.4;
    renderer.setRenderTarget(null); renderer.render(scene, cam);

    canvas.style.opacity = clamp((p - 0.002) / 0.016); stage.classList.toggle('is-drawn', p > 0.17);
  }

  // ---------- scroll
  let now = 0, last = 0, frame = 0, near = true, slow = 0;
  const want = () => { const r = track.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - H) / DONE) * 0.95; };
  const tick = t => {
    frame = 0; const gap = last ? t - last : 16, w = want(); last = t;
    now += (w - now) * (1 - Math.exp(-Math.min(0.1, gap / 1000) * 6.5)); if (Math.abs(w - now) < 2e-5) now = w;
    update(now);
    slow = gap < 250 ? slow * 0.95 + gap * 0.05 : slow; if (slow > 32 && detail > 1) { detail = Math.max(1, detail * 0.7); slow = 16; layout(); }   // less detail if the computer can't keep up
    if (now !== w && near) frame = requestAnimationFrame(tick); else last = 0;
  };
  const wake = () => { if (!frame && near && !document.hidden) frame = requestAnimationFrame(tick); };
  layout(); await loaded;
  for (const t of Object.values(T)) { await t.image.decode?.().catch(() => {}); await breath(); renderer.initTexture(t); }
  await breath(); await renderer.compileAsync(scene, cam); await breath(); update(0);
  new ResizeObserver(() => { layout(); update(now); wake(); }).observe(stage);
  new ResizeObserver(wake).observe(track);
  new IntersectionObserver(([entry]) => { near = entry.isIntersecting; wake(); }).observe(stage);
  addEventListener('scroll', wake, { passive: true }); document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', () => { near = false; canvas.style.opacity = 0; });
  stage.classList.add('is-ready'); wake();
}
