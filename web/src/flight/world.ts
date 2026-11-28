import * as T from "three";
import {surveyZones} from "./zones";

const stops = [0, -38, -76];
const leg = 7;
export function createFlight(host: HTMLElement, report: (site: number, elapsed: number) => void, tag: HTMLElement, terrain: "Street" | "Open land" = "Street", seed = 602) {
  const renderer = new T.WebGLRenderer({antialias: true, powerPreference: "high-performance"});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  host.appendChild(renderer.domElement);
  const scene = new T.Scene();
  scene.background = new T.Color("#dfcdb3");
  scene.fog = new T.FogExp2("#dcc8ac", .0065);
  const camera = new T.PerspectiveCamera(51, 1, .1, 420);
  scene.add(new T.HemisphereLight(0xeaf4ff, 0xa78165, 2.25));
  const sun = new T.DirectionalLight(0xffdec0, 3.4);
  sun.position.set(-45,56,18); sun.target.position.set(0,0,-40);
  sun.castShadow = true; sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-95,right:95,top:85,bottom:-85,far:190});
  sun.shadow.normalBias=.05; scene.add(sun,sun.target);

  const cube=new T.BoxGeometry(), ball=new T.IcosahedronGeometry(1,1);
  const column=new T.CylinderGeometry(1,1,1,12);
  const batches=new Map<T.BufferGeometry,{matrix:T.Matrix4;color:T.Color}[]>();
  const pose=new T.Object3D();
  function shape(g:T.BufferGeometry,x:number,y:number,z:number,w:number,h:number,d:number,color:string,rx=0,ry=0,rz=0) {
    pose.position.set(x,y,z);pose.rotation.set(rx,ry,rz);pose.scale.set(w,h,d);pose.updateMatrix();
    if(!batches.has(g)) batches.set(g,[]);
    batches.get(g)!.push({matrix:pose.matrix.clone(),color:new T.Color(color)});
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,c:string) {shape(cube,x,y,z,w,h,d,c);}

  function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
  // Tileable, seeded material textures keep the flight self-contained.
  function surface(draw:(ctx:CanvasRenderingContext2D)=>void){
    const tile=document.createElement("canvas");tile.width=tile.height=256;
    const ctx=tile.getContext("2d")!;draw(ctx);
    const texture=new T.CanvasTexture(tile);texture.colorSpace=T.SRGBColorSpace;
    texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=4;return texture;
  }
  const grain=surface(ctx=>{
    ctx.fillStyle="#dad6cd";ctx.fillRect(0,0,256,256);
    for(let i=0;i<14500;i++){ctx.fillStyle=random()>.5?"#ffffff35":"#352f282a";ctx.fillRect(random()*256,random()*256,1+random()*2,1);}
    for(let i=0;i<65;i++){ctx.fillStyle="#3d302409";ctx.fillRect(random()*256,0,1+random()*2,256);}
  });
  const glazing=surface(ctx=>{
    const sky=ctx.createLinearGradient(0,0,35,256);
    sky.addColorStop(0,"#9db3b8");sky.addColorStop(.53,"#c1c0ad");sky.addColorStop(1,"#364849");
    ctx.fillStyle=sky;ctx.fillRect(0,0,256,256);
    for(let x=0;x<256;x+=19){const h=35+random()*75;ctx.fillStyle="#334a4b99";ctx.fillRect(x,256-h,19,h);}
    for(let y=6;y<256;y+=11){ctx.fillStyle="#e8dac732";ctx.fillRect(0,y,256,2);}
    ctx.fillStyle="#1a32374d";ctx.fillRect(121,0,5,256);
  });
  const glass=new T.BoxGeometry(), asphalt=new T.BoxGeometry();
  const roadGrain=grain.clone();roadGrain.repeat.set(6,70);

  const labels=["สยาม  •  SIAM","กาแฟ  /  COFFEE","ร้านดอกไม้","ข้าวแกง","RAMA I  •  BOOKS"];
  const shops=["#c19977","#aaa89b","#b98a75","#9aa9a1","#dbb99a"];
  const awnings=["#2c7974","#a9503f","#daa94c","#4c6972"];
  function sign(text:string,z:number,width:number,color:string) {
    const canvas=document.createElement("canvas");canvas.width=768;canvas.height=96;
    const ctx=canvas.getContext("2d")!;ctx.fillStyle=color;ctx.fillRect(0,0,768,96);ctx.fillStyle="#fff3dc";
    ctx.font="600 47px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(text,384,50);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const panel=new T.Mesh(new T.PlaneGeometry(width,1.05),new T.MeshStandardMaterial({map:texture}));
    panel.rotation.y=-Math.PI/2;panel.position.set(9.43,3.55,z);scene.add(panel);
  }
  if(terrain==="Street"){
  box(0,-.26,-45,220,.5,300,"#aeaa91");
  shape(asphalt,-6,.02,-48,18,.12,250,"#4f5152");
  box(6.2,.15,-48,6.3,.3,250,"#b7afa1");
  for(let z=-165;z<65;z+=3){
    box(3.02,.16,z,.25,.3,2.96,Math.round((z+165)/3)%2?"#ae6655":"#d2c8b6");
    box(6.1,.306,z,6,.012,.025,"#908777");
    if(z%2)box(-5,.095,z,.12,.02,2.2,"#e4d2a2");
  }
  for(let i=0;i<36;i++)box(-14+i*.46,.102,-24,.27,.01,3.2,"#d4cdb9");
  for(let z=40;z>-120;z-=1.5)box(5.5,.318,z,.38,.025,1.48,"#bb9848");
  for(let i=0;i<22;i++){
    const z=55-i*10.1,h=11+Math.floor(random()*3)*3;
    box(14.7,h/2,z,10,h,9.9,shops[i%5]);box(14.7,h+.13,z,10.4,.32,10.1,"#d4cab9");
    sign(labels[i%5],z,8.7,awnings[i%4]);
    for(let floor=5;floor<h-1;floor+=3){
      box(9.4,floor-.65,z,.65,.2,9.8,"#d8cbb8");
      for(let j=-3;j<=3;j+=3){
        box(9.63,floor+.45,z+j,.2,1.7,2.2,"#dfd4bc");
        shape(glass,9.49,floor+.45,z+j,.12,1.48,1.95,"#d3e0db");
        box(9.41,floor+.45,z+j,.08,1.5,.08,"#c5bca9");
      }
      box(9.02,floor+.05,z+4,.9,.72,1.12,"#aca89b");
    }
    for(let j=-3;j<=3;j+=3){shape(glass,9.58,1.55,z+j,.24,2.4,2.7,"#99afaa");box(9.42,1.5,z+j,.08,2.4,.11,"#c6ba9f");}
    for(let j=0;j<10;j++)shape(cube,8.75,2.96,z-4.5+j,1.9,.16,.99,j%2?awnings[i%4]:"#e9d8b5",0,0,.18);
    if(i%3===1){
      for(const offset of [-2.8,2.8]){
        shape(column,8.1,.68,z+offset,.43,.74,.43,"#a3674d");
        for(let leaf=0;leaf<9;leaf++)shape(ball,8.1+(random()-.5)*.5,1.2+random()*.65,z+offset+(random()-.5)*.5,.22,.46,.21,"#4f794c");
      }
    }
    box(9.5, .42,z,1.4,.22,9.7,"#948f83");
  }
  // Receding towers give the street a layered skyline.
  for(let i=0;i<82;i++){
    const x=(i%2?-1:1)*(28+random()*75), z=56-random()*247, h=14+random()*49;
    box(x,h/2,z,9,h,11,i%3?"#aab0aa":"#b7a495");
    for(let y=3;y<h;y+=3.3)box(x,y,z,9.15,.85,11.15,"#75888a");
  }
  // Elevated rail viaduct and commuter train.
  box(-17,8.6,-46,7,1.3,250,"#9d998e");
  for(const x of [-20.4,-13.6])box(x,9.45,-46,.35,1,250,"#b8b2a5");
  for(let z=55;z>-165;z-=18){box(-17,4.15,z,1.7,8.3,2.4,"#aaa79b");box(-17,7.65,z,5.7,1.4,2.7,"#b4aea0");}
  for(let z=-44;z>-94;z-=12.4){
    box(-16,11,z,3.15,3.1,11.9,"#ded8c9"); box(-14.38,10.34,z,.1,.26,11.8,"#a3483d");
    for(let j=-4.6;j<5;j+=1.9)box(-14.38,11.35,z+j,.12,.93,1.5,"#384f5a");
  }
  for(let i=0;i<14;i++){
    const x=i%2?-9:-1.6,z=30-i*10+random()*3;
    box(x,.73,z,1.82,.76,4.3,i%3?"#929c99":"#af6859");
    box(x,1.32,z,1.55,.65,2.45,"#51666c");
    for(const side of [-1,1])for(const axle of [-1.35,1.35])shape(column,x+side*.82,.46,z+axle,.36,.26,.36,"#303332",0,0,Math.PI/2);
  }
  for(let z=29;z>-113;z-=19){
    if(Math.abs(z+38)<10)continue;
    shape(column,3.95,2.7,z,.2,5.4,.2,"#75644b");
    for(let j=0;j<16;j++){const a=random()*6.28,r=random()*1.9;
      shape(ball,3.95+Math.cos(a)*r,5.6+random()*1.6,z+Math.sin(a)*r,1.35,1.2,1.6,j%3?"#69865a":"#87975f");}
  }
  for(const z of [-24,-52])shape(column,7.4,3.8,z,.13,7.6,.13,"#83796b");
  for(let j=0;j<3;j++){
    const curve=new T.CatmullRomCurve3([new T.Vector3(7+j*.36,7.4,-24),new T.Vector3(7+j*.36,6.5,-38),new T.Vector3(7+j*.36,7.4,-52)]);
    scene.add(new T.Mesh(new T.TubeGeometry(curve,14,.035,5,false),new T.MeshStandardMaterial({color:"#292d2c"})));
  }
  box(6.9,1.03,-76,2.3,1.55,3.8,"#877a6b");box(6.9,2,-76,2.8,.2,4.4,"#b46f4e");
  } else {
    // Illustrative undeveloped land with scrub, a drainage depression and an access lane.
    box(0,-.24,-45,300,.5,330,"#b8a57d");
    box(-12,.045,-45,4,.06,220,"#ae9472");
    box(3,.05,-76,42,.07,4,"#ac926d");
    const water=new T.Mesh(new T.CircleGeometry(1,42),new T.MeshStandardMaterial({color:"#778c82",roughness:.23}));
    water.rotation.x=-Math.PI/2;water.scale.set(5,9,1);water.position.set(6,.09,-38);scene.add(water);
    for(let i=0;i<1300;i++){
      const x=random()*175-85,z=random()*200-140;
      if(Math.abs(x+12)<3||Math.abs(z+76)<3||(Math.abs(x-6)<6&&Math.abs(z+38)<10))continue;
      const height=.14+random()*.7;
      shape(ball,x,height*.42,z,.25+random()*.65,height,.3+random()*.6,i%4?"#8f9365":"#afa27b");
    }
    for(let i=0;i<38;i++){
      const x=(i%2?1:-1)*(25+random()*45),z=random()*165-125,h=3+random()*5;
      shape(column,x,h/2,z,.25,h,.25,"#72664d");
      for(let j=0;j<7;j++)shape(ball,x+random()*2-1,h+random()*1.6,z+random()*2-1,1.7,1.5,1.8,"#70835a");
    }
    for(let i=0;i<16;i++)box(-49,1.1,30-i*8,.18,2.2,.18,"#7d7564");
    for(const y of [.65,1.4])box(-49,y,-30,.04,.05,120,"#716b5f");
    for(let i=0;i<14;i++)box(-76+random()*150,3,-145-random()*26,8+random()*12,6+random()*8,10,"#aaafa7");
  }
  for(const [geometry,items] of batches){
    const mesh=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({roughness:geometry===glass?.3:.82,map:geometry===glass?glazing:geometry===asphalt?roadGrain:grain}),items.length);
    items.forEach((it,i)=>{mesh.setMatrixAt(i,it.matrix);mesh.setColorAt(i,it.color);});mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
  }
  const drone=new T.Group();scene.add(drone);
  function part(g:T.BufferGeometry,c:number,x:number,y:number,z:number,w:number,h:number,d:number){
    const m=new T.Mesh(g,new T.MeshStandardMaterial({color:c,metalness:.42,roughness:.36}));
    m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=true;drone.add(m);return m;
  }
  part(ball,0xe6e8dc,0,0,0,.68,.31,.92);part(ball,0x253339,0,-.24,-.48,.26,.23,.25);
  part(ball,0x29343a,0,.18,.06,.49,.18,.63);
  part(ball,0x236471,0,-.26,-.67,.12,.12,.1);
  for(const x of [-.42,.42]){
    part(cube,0x283238,x,-.35,.12,.07,.53,.09);
    part(cube,0x283238,x,-.6,.12,.11,.08,.71);
  }
  const rotors:T.Mesh[]=[];
  for(const x of [-.94,.94])for(const z of [-.78,.78]){
    const arm=part(cube,0x343e42,x/2,0,z/2,.14,.13,1.26);arm.rotation.y=Math.atan2(x,z);
    part(column,0xc1c8bd,x,.12,z,.15,.24,.15);
    rotors.push(part(cube,0x263035,x,.27,z,1.08,.035,.13));
  }
  const beam=new T.Mesh(new T.ConeGeometry(2,5,48,1,true),new T.MeshBasicMaterial({color:0x7dffbb,transparent:true,opacity:.16,side:T.DoubleSide,depthWrite:false}));
  const ring=new T.Mesh(new T.RingGeometry(1.85,2,48),new T.MeshBasicMaterial({color:0x63f5a8,side:T.DoubleSide}));
  ring.rotation.x=-Math.PI/2;scene.add(beam,ring);
  const followers=[[-2.5,2.5],[2.5,2.5],[-3.5,6],[3.5,6]].map(([dx,dz])=>{
    const aircraft=drone.clone();
    const blades=rotors.map(rotor=>aircraft.children[drone.children.indexOf(rotor)]);
    const scan=beam.clone();scene.add(aircraft,scan);
    return {aircraft,blades,scan,dx,dz};
  });
  const zones=surveyZones(terrain).map((zone,i)=>{
    const color=zone.status==="candidate"?0x57f3a4:zone.status==="review"?0xffbb62:0xfd877a;
    const overlay=new T.Mesh(new T.PlaneGeometry(zone.width,zone.length),new T.MeshBasicMaterial({color,transparent:true,opacity:.32,depthWrite:false}));
    overlay.rotation.x=-Math.PI/2;
    overlay.position.set(terrain==="Street"?6.75:5,terrain==="Street"?.37:.14,stops[i]);
    const border=new T.LineSegments(new T.EdgesGeometry(overlay.geometry),new T.LineBasicMaterial({color}));
    overlay.add(border);scene.add(overlay);return overlay;
  });
  const resize=new ResizeObserver(()=>{const {width,height}=host.getBoundingClientRect();renderer.setSize(width,height);camera.aspect=width/Math.max(1,height);camera.updateProjectionMatrix();});resize.observe(host);
  let time=0,last=performance.now(),running=false,frame=0;
  const target=new T.Vector3(),anchor=new T.Vector3();
  function render(now:number){
    if(running)time=Math.min(21,time+Math.min(.2,(now-last)/1000));last=now;
    const site=Math.min(2,Math.floor(time/leg)), phase=time-site*leg;
    const t=T.MathUtils.smoothstep(phase,0,3.8),from=site?stops[site-1]:15;
    const z=T.MathUtils.lerp(from,stops[site],t);
    drone.position.set(4,8.7+.1*Math.sin(time*2),z);drone.rotation.z=.05*Math.sin(time*1.6);
    rotors.forEach((r,i)=>r.rotation.y=time*31*(i%2?1:-1));
    beam.scale.y=1.64;beam.position.set(4,4.55,z);ring.position.set(4,.33,z);
    beam.visible=ring.visible=time>0 && phase>=3.4 && time<21;
    ring.scale.setScalar(.88+.12*Math.sin(time*5));
    followers.forEach(({aircraft,blades,scan,dx,dz},i)=>{
      const sweep=Math.sin(time*1.3+i)*.38;
      aircraft.position.set(4+dx+sweep,8.7+i*.15,z+dz);
      aircraft.rotation.z=sweep*.08;
      blades.forEach((blade,j)=>blade.rotation.y=time*31*(j%2?1:-1));
      scan.visible=beam.visible;scan.scale.y=1.64;
      scan.position.set(aircraft.position.x,4.55,z+dz);
    });
    zones.forEach((overlay,i)=>overlay.visible=i<site||(i===site&&phase>=3.4));
    camera.position.set(-6.5+Math.sin(time*.27)*1.6,12.4,z+17.4);
    target.set(4,5.6,z);camera.lookAt(target);
    renderer.render(scene,camera);
    anchor.set(5,.9,z).project(camera);
    tag.style.left=((anchor.x+1)*50)+"%";tag.style.top=((1-anchor.y)*50)+"%";
    report(phase>=3.4?site:-1,Math.floor(time));
    frame=requestAnimationFrame(render);
  }
  frame=requestAnimationFrame(render);
  return {start(){time=0;running=true;last=performance.now();},pause(){running=false;},resume(){running=true;last=performance.now();},
    dispose(){cancelAnimationFrame(frame);resize.disconnect();scene.traverse(obj=>{if(obj instanceof T.Mesh){obj.geometry.dispose();const mats=Array.isArray(obj.material)?obj.material:[obj.material];mats.forEach(m=>{if("map" in m)m.map?.dispose();m.dispose();});}});renderer.dispose();renderer.domElement.remove();}};
}
