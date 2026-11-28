import * as T from "three";
import SunCalc from "suncalc";
import {canopyAt,heightAt} from "../sim/growth";
import type {Species} from "../../../shared/types";
import {sites,cellAssessor,columnsBehind,duration,type Cell,type Verdict} from "./geography";
import {drawSite} from "./mappedWorld";


export function createFlight(host:HTMLElement,id:string,report:(time:number,columns:number,areas:Record<Verdict,number>)=>void,inspect:(cell:Cell)=>void){
  const site=sites[id],classify=cellAssessor(site),cells:Cell[]=[];
  let areas={candidate:0,blocked:0,review:0};
  const renderer = new T.WebGLRenderer({antialias: true, powerPreference: "high-performance"});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .94;
  host.appendChild(renderer.domElement);
  const scene = new T.Scene();
  scene.background = new T.Color("#344648");
  scene.fog = new T.Fog("#667b7b", 500, 1100);
  const camera = new T.PerspectiveCamera(51, 1, 1.5, 500);
  scene.add(new T.HemisphereLight(0xeaf4ff, 0xb2b8ab, 1.65));
  const sun = new T.DirectionalLight(0xffefd8, 2.4);
  sun.position.set(-45,56,18); sun.target.position.set(0,0,-40);
  sun.castShadow = true; sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-95,right:95,top:85,bottom:-85,far:190});
  sun.shadow.normalBias=.05; scene.add(sun,sun.target);

  const cube=new T.BoxGeometry(), ball=new T.IcosahedronGeometry(1,1);
  const column=new T.CylinderGeometry(1,1,1,12);
  const stopTiles=drawSite(scene,site);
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
  const colors={candidate:"#35dc76",blocked:"#ff695c",review:"#ffb521"};
  const paint=new T.InstancedMesh(new T.PlaneGeometry(3.92,3.92),new T.MeshBasicMaterial({transparent:true,opacity:.65,depthWrite:false,side:T.DoubleSide}),1000);
  paint.count=0;paint.frustumCulled=false;scene.add(paint);
  const pose=new T.Object3D();pose.rotation.x=-Math.PI/2;

  const bound=new T.LineLoop(new T.BufferGeometry().setFromPoints([[-80,-50],[80,-50],[80,50],[-80,50]].map(([x,z])=>new T.Vector3(x,.65,z))),new T.LineBasicMaterial({color:0xffffff}));
  scene.add(bound);
  const resize=new ResizeObserver(()=>{const {width,height}=host.getBoundingClientRect();renderer.setSize(width,height);camera.aspect=width/Math.max(1,height);camera.updateProjectionMatrix();});resize.observe(host);
  let time=0,last=performance.now(),running=false,frame=0,columns=-1;
  const born=performance.now(); // camera starts high and descends, so arriving from the city map isn't a jump cut
  const ceiling=Math.max(14,...site.ways.filter(w=>w.tags.building).map(w=>(parseFloat(w.tags.height??"")||3*(parseFloat(w.tags["building:levels"]??"")||3))+8));
  const group=[{aircraft:drone,blades:rotors,scan:beam},...followers];
  const ray=new T.Raycaster();
  function pick(e:PointerEvent){
    const rect=host.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera);
    const hit=ray.intersectObject(paint)[0];
    if(hit?.instanceId!==undefined&&cells[hit.instanceId].col<columns)inspect(cells[hit.instanceId]);
  }
  renderer.domElement.addEventListener("pointerup",pick);
  function render(now:number){
    if(running)time=Math.min(duration,time+Math.max(0,(now-last)/1000));last=now;
    const x=-80+160*time/duration;
    // Five 20 m swaths span the full boundary. Process only columns the
    // trailing edge has crossed, including any skipped between render frames.
    const next=columnsBehind(x);
    if(next!==columns){
      if(next<columns){cells.length=0;areas={candidate:0,blocked:0,review:0};}
      const totals={...areas};
      for(let col=cells.length/25;col<next;col++)for(let lane=0;lane<5;lane++)for(let r=0;r<5;r++){
        const c=classify(lane*5+r,col),i=cells.length;
        cells.push(c);totals[c.verdict]+=16;
        pose.position.set(c.x,c.roof+.48,c.z);pose.updateMatrix();
        paint.setMatrixAt(i,pose.matrix);paint.setColorAt(i,new T.Color(colors[c.verdict]));
      }
      areas=totals;columns=next;paint.count=cells.length;paint.instanceMatrix.needsUpdate=true;
      if(paint.instanceColor)paint.instanceColor.needsUpdate=true;
      paint.boundingSphere=null;
    }
    group.forEach(({aircraft,blades,scan},i)=>{
      const z=-40+i*20;aircraft.position.set(x,ceiling,z);aircraft.scale.setScalar(1.7);
      blades.forEach((blade,j)=>blade.rotation.y=time*31*(j%2?1:-1));
      scan.visible=time>0&&time<duration;scan.position.set(x,ceiling/2,z);
      scan.scale.set(1,ceiling/5,5);
    });
    ring.visible=false;
    const settle=Math.min(1,(now-born)/2600),intro=1.45+1.8*(1-settle)**3; // rest 1.45x further out so the streets around the site stay in view
    const dist=Math.max(150,138/camera.aspect)*intro;
    camera.position.set(-18,dist+ceiling*.4,dist*.55);camera.lookAt(0,0,0);camera.far=Math.max(500,dist*5);camera.updateProjectionMatrix();
    renderer.render(scene,camera);report(Math.floor(time),columns,areas);
    frame=requestAnimationFrame(render);
  }
  frame=requestAnimationFrame(render);
  // Planned trees and the real sun, set from the site report.
  const forest=new T.Group();scene.add(forest);
  const leafMaterials=new Map<string,T.MeshStandardMaterial>();
  const bark=new T.MeshStandardMaterial({color:"#6a5a4a",roughness:.9});
  const crownGeometry=new T.IcosahedronGeometry(1,2),trunkGeometry=new T.CylinderGeometry(.7,1,1,8);
  function setTrees(trees:{x:number;z:number;species:Species}[],years:number){
    forest.clear();
    for(const t of trees){
      const h=heightAt(t.species,years),r=canopyAt(t.species,years);
      if(h<.3||r<.15)continue;
      const tone=t.species.id.length%3;
      const leaf=leafMaterials.get(t.species.id)??new T.MeshStandardMaterial({color:["#3f6330","#4f7337","#46683a"][tone],roughness:.85,flatShading:true});
      leafMaterials.set(t.species.id,leaf);
      const trunk=new T.Mesh(trunkGeometry,bark);trunk.scale.set(Math.max(.12,r*.06),h*.5,Math.max(.12,r*.06));trunk.position.set(t.x,h*.25,t.z);
      const crown=new T.Mesh(crownGeometry,leaf);crown.scale.set(r,(h*.62)/2,r);crown.position.set(t.x,h*.66,t.z);
      for(const m of [trunk,crown]){m.castShadow=true;m.receiveShadow=true;forest.add(m);}
    }
  }
  function setSun(date:Date){
    const p=SunCalc.getPosition(date,site.center[1],site.center[0]);
    const bearing=p.azimuth+Math.PI,alt=Math.max(.02,p.altitude),d=150;
    sun.position.set(Math.cos(alt)*Math.sin(bearing)*d,Math.sin(alt)*d,-Math.cos(alt)*Math.cos(bearing)*d);
    sun.target.position.set(0,0,0);
    sun.intensity=p.altitude>0?2.6:.15;
    sun.color.set(p.altitude<.26?"#ffc896":"#fff2df");
    Object.assign(sun.shadow.camera,{left:-120,right:120,top:120,bottom:-120,near:1,far:400});sun.shadow.camera.updateProjectionMatrix();
  }
  return {setTrees,setSun,start(){time=0;running=true;last=performance.now();},pause(){running=false;},resume(){running=true;last=performance.now();},
    dispose(){stopTiles();renderer.domElement.removeEventListener("pointerup",pick);cancelAnimationFrame(frame);resize.disconnect();scene.traverse(obj=>{if(obj instanceof T.Mesh || obj instanceof T.Line){obj.geometry.dispose();const mats=Array.isArray(obj.material)?obj.material:[obj.material];mats.forEach(m=>{if("map" in m)m.map?.dispose();m.dispose();});}});renderer.dispose();renderer.domElement.remove();}};
}
