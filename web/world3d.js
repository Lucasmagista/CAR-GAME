import * as THREE from 'three';

// The same voxel volumes and world coordinates used to draw the 2D stage.
export function voxelGeometry(v) {
  const positions=[], colors=[], normals=[];
  const faces=[
    [1,0,0, [[1,0,0],[1,0,1],[1,1,1],[1,1,0]]],
    [-1,0,0,[[0,0,1],[0,0,0],[0,1,0],[0,1,1]]],
    [0,1,0, [[0,1,0],[1,1,0],[1,1,1],[0,1,1]]],
    [0,-1,0,[[0,0,1],[1,0,1],[1,0,0],[0,0,0]]],
    [0,0,1, [[0,0,1],[0,1,1],[1,1,1],[1,0,1]]],
    [0,0,-1,[[1,0,0],[1,1,0],[0,1,0],[0,0,0]]]
  ];
  const c = new THREE.Color();
  for(let z=0;z<v.sz;z++)for(let y=0;y<v.sy;y++)for(let x=0;x<v.sx;x++){
    if(!v.get(x,y,z))continue;
    c.setHex(v.col(x,y,z));
    for(const [dx,dy,dz,quad] of faces){
      if(v.get(x+dx,y+dy,z+dz))continue;
      const normal=[dx,dz,dy];
      for(const k of [0,1,2,0,2,3]){
        const p=quad[k];
        positions.push(x+p[0]-v.sx/2,z+p[2],y+p[1]-v.sy/2);
        normals.push(...normal);colors.push(c.r,c.g,c.b);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeBoundingSphere();
  return geometry;
}

export function visibleObjects(W,x,y,radius,limit=340){
  const result=[], cell=W.GC||96;
  const x0=Math.max(0,Math.floor((x-radius-W.gx0)/cell));
  const x1=Math.min(W.ggw-1,Math.floor((x+radius-W.gx0)/cell));
  const y0=Math.max(0,Math.floor((y-radius-W.gy0)/cell));
  const y1=Math.min(W.ggh-1,Math.floor((y+radius-W.gy0)/cell));
  const r2=radius*radius;
  for(let gy=y0;gy<=y1;gy++)for(let gx=x0;gx<=x1;gx++){
    const cellIndex=gy*W.ggw+gx;
    for(let j=W.gstart[cellIndex];j<W.gstart[cellIndex+1];j++){
      const i=W.gitems[j],dx=W.ox[i]-x,dy=W.oy[i]-y;
      if(W.om[i]<0 || W.ofl[i]&16 || dx*dx+dy*dy>r2)continue;
      result.push([dx*dx+dy*dy,i]);
    }
  }
  result.sort((a,b)=>a[0]-b[0]);
  return result.slice(0,limit).map(item=>item[1]);
}
