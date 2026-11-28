import * as T from "three";
import {category,closed,height,width,type Site} from "./geography";

import {facades, surfaceTile} from "./buildingSurfaces";

export function drawSite(scene:T.Scene,site:Site){
  const surface=new T.Mesh(new T.PlaneGeometry(900,900),new T.MeshStandardMaterial({color:"#9aa699"}));
  surface.rotation.x=-Math.PI/2;scene.add(surface);
  const materials=new Map<string,T.MeshStandardMaterial>();
  function material(color:string,opacity=1){
    const key=color+opacity;
    if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color,side:T.DoubleSide,transparent:opacity<1,opacity,depthWrite:opacity===1}));
    return materials.get(key)!;
  }
  const finishes = facades.map((_, index) => [true, false].map(roof => {
    const texture = new T.CanvasTexture(surfaceTile(index, roof));
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = 4;
    return new T.MeshStandardMaterial({map:texture, roughness:roof ? .92 : .72});
  }));
  const roofEdges: number[] = [];
  const skylights: T.Matrix4[] = [], upstands: T.Matrix4[] = [];
  const fitting = new T.Object3D();
  for(const w of site.ways){
    const kind=category(w),p=w.points;
    if(kind==="other")continue;
    if(closed(w)&&kind!=="road"&&kind!=="rail"){
      const shape=new T.Shape(p.map(([x,z])=>new T.Vector2(x,-z)));
      shape.holes = (w.holes ?? []).map(ring => new T.Path(ring.map(([x,z]) => new T.Vector2(x,-z))));
      const solid=kind==="building";
      const geometry=solid?new T.ExtrudeGeometry(shape,{depth:height(w),bevelEnabled:false}):new T.ShapeGeometry(shape);
      geometry.rotateX(-Math.PI/2);
      const finish = height(w) >= 35 ? 3 : Math.abs(w.id) % 3;
      if (solid) {
        // Project in metres along each wall so windows keep their scale on angled streets.
        const pos = geometry.getAttribute("position"), norm = geometry.getAttribute("normal"), uv = geometry.getAttribute("uv");
        const angle = Math.atan2(p[1][1]-p[0][1], p[1][0]-p[0][0]);
        const u = Math.cos(angle), v = Math.sin(angle);
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), z = pos.getZ(i);
          if (Math.abs(norm.getY(i)) > .5) uv.setXY(i, (x*u+z*v)/4, (z*u-x*v)/4);
          else uv.setXY(i, (x*norm.getZ(i)-z*norm.getX(i))/3.6, pos.getY(i)/3.2);
        }
        // Fit a low roof lantern into an actual cap triangle, including on concave roofs.
        let clearance = 0, centerX = 0, centerZ = 0;
        const cap = geometry.groups[0];
        for (let i = cap.start; i < cap.start + cap.count; i += 3) {
          if (norm.getY(i) < .9) continue;
          const ax = pos.getX(i), az = pos.getZ(i), bx = pos.getX(i+1), bz = pos.getZ(i+1);
          const cx = pos.getX(i+2), cz = pos.getZ(i+2);
          const a = Math.hypot(cx-bx,cz-bz), b = Math.hypot(cx-ax,cz-az), c = Math.hypot(bx-ax,bz-az);
          const perimeter = a+b+c;
          const radius = Math.abs((bx-ax)*(cz-az)-(bz-az)*(cx-ax))/perimeter;
          if (radius > clearance) {
            clearance = radius;
            centerX = (a*ax+b*bx+c*cx)/perimeter;
            centerZ = (a*az+b*bz+c*cz)/perimeter;
          }
        }
        const y = height(w) + .21;
        if (clearance > 2.8 && w.id % 4 !== 0) {
          const length = Math.min(12,clearance*1.4), breadth = length*.48;
          fitting.position.set(centerX,y+.08,centerZ);
          fitting.rotation.y = -angle;
          fitting.scale.set(length,.16,breadth);
          fitting.updateMatrix(); upstands.push(fitting.matrix.clone());
          // Individual panes leave raised metal crossbars visible from above.
          for (const offset of [-1,0,1]) {
            fitting.position.set(centerX+offset*length*.31*u,y+.19,centerZ+offset*length*.31*v);
            fitting.scale.set(length*.285,.08,breadth*.84);
            fitting.updateMatrix(); skylights.push(fitting.matrix.clone());
          }
        }
        for (const ring of [p, ...(w.holes ?? [])]) {
          for (let i = 1; i < ring.length; i++) roofEdges.push(ring[i-1][0],y,ring[i-1][1],ring[i][0],y,ring[i][1]);
        }
      }
      const mesh=new T.Mesh(geometry,solid ? finishes[finish] : material(kind==="water"?"#567e88":kind==="wood"?"#668261":kind==="farm"?"#bbaa81":"#9fb684",solid?1:.22));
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

  for (const [poses, color] of [[upstands,"#cac6b7"],[skylights,"#516e78"]] as const) {
    if (!poses.length) continue;
    const batch = new T.InstancedMesh(new T.BoxGeometry(),material(color),poses.length);
    poses.forEach((matrix,i)=>batch.setMatrixAt(i,matrix));
    batch.receiveShadow = true;
    scene.add(batch);
  }
  if (roofEdges.length) {
    const outlines = new T.BufferGeometry();
    outlines.setAttribute("position",new T.Float32BufferAttribute(roofEdges,3));
    scene.add(new T.LineSegments(outlines,new T.LineBasicMaterial({color:"#e6ddcc"})));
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
  return ()=>{alive=false; for (const pair of finishes) for (const mat of pair) {mat.map?.dispose(); mat.dispose();}};
}
