import * as T from "three";
import {category,closed,height,width,type Site} from "./geography";

export function drawSite(scene:T.Scene,site:Site){
  const surface=new T.Mesh(new T.PlaneGeometry(900,900),new T.MeshStandardMaterial({color:"#9aa699"}));
  surface.rotation.x=-Math.PI/2;scene.add(surface);
  const materials=new Map<string,T.MeshStandardMaterial>();
  function material(color:string,opacity=1){
    const key=color+opacity;
    if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color,side:T.DoubleSide,transparent:opacity<1,opacity,depthWrite:opacity===1}));
    return materials.get(key)!;
  }
  for(const w of site.ways){
    const kind=category(w),p=w.points;
    if(kind==="other")continue;
    if(closed(w)&&kind!=="road"&&kind!=="rail"){
      const shape=new T.Shape(p.map(([x,z])=>new T.Vector2(x,-z)));
      const solid=kind==="building";
      const geometry=solid?new T.ExtrudeGeometry(shape,{depth:height(w),bevelEnabled:false}):new T.ShapeGeometry(shape);
      geometry.rotateX(-Math.PI/2);
      const mesh=new T.Mesh(geometry,material(solid?"#9aa8aa":kind==="water"?"#567e88":kind==="wood"?"#668261":kind==="farm"?"#bbaa81":"#9fb684",solid?1:.22));
      mesh.position.y=solid?.16:.1;mesh.castShadow=solid;mesh.receiveShadow=true;scene.add(mesh);
    }else if(["water","road","rail"].includes(kind)){
      const vertices:number[]=[];
      for(let i=1;i<p.length;i++){
        const [x,z]=p[i-1],[xx,zz]=p[i],dx=xx-x,dz=zz-z,length=Math.hypot(dx,dz);
        if(!length)continue;
        const nx=-dz/length*width(w)/2,nz=dx/length*width(w)/2,y=kind==="rail"?.32:.22;
        const a=[x+nx,y,z+nz],b=[x-nx,y,z-nz],c=[xx+nx,y,zz+nz],d=[xx-nx,y,zz-nz];
        vertices.push(...a,...b,...c,...b,...d,...c);
      }
      const geometry=new T.BufferGeometry();geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();
      scene.add(new T.Mesh(geometry,material(kind==="water"?"#567e88":kind==="rail"?"#77756b":"#545d61")));
    }
  }

  // Georeferenced satellite context streams independently of the offline OSM assessment.
  const [lng,lat]=site.center,n=2**17,r=Math.PI/180;
  const cx=(lng+180)/360*n,cy=(1-Math.asinh(Math.tan(lat*r))/Math.PI)/2*n;
  const size=40075016.686*Math.cos(lat*r)/n;
  const loader=new T.TextureLoader();
  let alive=true;
  for(let x=Math.floor(cx)-1;x<=Math.floor(cx)+1;x++)for(let y=Math.floor(cy)-1;y<=Math.floor(cy)+1;y++){
    loader.load(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/17/${y}/${x}`,texture=>{
      if(!alive){texture.dispose();return;}
      texture.colorSpace=T.SRGBColorSpace;
      const mesh=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({map:texture}));
      mesh.rotation.x=-Math.PI/2;mesh.position.set((x+.5-cx)*size,.05,(y+.5-cy)*size);scene.add(mesh);
    },undefined,()=>{ /* Local map geometry remains visible. */ });
  }
  return ()=>{alive=false;};
}
