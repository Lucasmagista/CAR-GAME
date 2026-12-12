import * as THREE from 'three';

const surfaceIds = [
  'asphalt_01', 'gravel_ground_01', 'terrain_red_01', 'sand_01',
  'snow_01', 'snow_01', 'brown_mud_02', 'cobblestone_01',
  'wooden_planks', 'gravel_ground_01', null,
];
const assets = [...new Set([...surfaceIds, 'leafy_grass', 'withered_grass'])].filter(Boolean);
const fallbackColors = [0x696e76,0x938872,0xa85e3a,0xc6a875,0xb6c9d9,0xb2d2e7,0x574a3c,0x77736c,0x76593c,0x666450,0x50718a];

export function createStageMaterials(grainGround, grainRoad) {
  const ground = new THREE.MeshStandardMaterial({color:0x55744b,map:grainGround,roughness:1});
  const road = fallbackColors.map(color=>new THREE.MeshStandardMaterial({color,map:grainRoad,roughness:.94,side:THREE.DoubleSide}));
  const shoulder = new THREE.MeshStandardMaterial({color:0x958571,map:grainRoad,roughness:1,side:THREE.DoubleSide});
  const water = new THREE.MeshPhysicalMaterial({color:0x33869d,metalness:.08,roughness:.21,transparent:true,opacity:.82,side:THREE.DoubleSide,depthWrite:false});
  const line = new THREE.MeshBasicMaterial({color:0xf5edcf,transparent:true,opacity:.75,depthWrite:false,side:THREE.DoubleSide});
  const loader = new THREE.TextureLoader();
  const maps = new Map();
  let loading=null, country='fi', weather='clear';

  const biome = id => id==='se'?'snow_01':id==='ma'?'sand_01':id==='ke'?'withered_grass':'leafy_grass';
  function apply() {
    for(let i=0;i<road.length;i++){
      const pair=maps.get(surfaceIds[i]);
      if(!pair)continue;
      road[i].map=pair.diff;
      road[i].normalMap=pair.normal;
      road[i].normalScale.set(.42,.42);
      road[i].color.setHex(i===5?0xc7e7f0:i===9?0xd9d4c8:0xffffff);
      road[i].roughness=i===5?.28:weather==='rain'?.55:.89;
      road[i].needsUpdate=true;
    }
    const terrain=maps.get(biome(country));
    if(terrain){
      ground.map=terrain.groundDiff;ground.normalMap=terrain.groundNormal;
      ground.normalScale.set(.5,.5);ground.color.setHex(0xffffff);ground.needsUpdate=true;
    }
    const edge=maps.get(country==='se'?'snow_01':country==='ma'?'sand_01':'gravel_ground_01');
    if(edge){shoulder.map=edge.diff;shoulder.normalMap=edge.normal;shoulder.color.setHex(0xffffff);shoulder.needsUpdate=true;}
  }
  function configure(id, stageWeather) {
    country=id;weather=stageWeather;
    ground.color.setHex(maps.has(biome(id))?0xffffff:id==='se'?0xdbe6ee:id==='ma'?0xc7a16c:id==='ke'?0xaa874f:0x55744b);
    road.forEach((mat,i)=>{mat.roughness=i===5?.28:weather==='rain'?.55:.94;});
    apply();
  }
  function updateGround(x,z){
    const offsetX=x/66,offsetY=-z/66;
    grainGround.offset.set(offsetX,offsetY);
    const pair=maps.get(biome(country));
    if(pair){pair.groundDiff.offset.set(offsetX,offsetY);pair.groundNormal.offset.set(offsetX,offsetY);}
  }
  async function preload() {
    if(loading)return loading;
    loading=Promise.allSettled(assets.map(async id=>{
      const base=`${window.dustlinePackBase||'./'}assets/polyhaven/${id}_`;
      const [diff,normal]=await Promise.all([loader.loadAsync(base+'diff.jpg'),loader.loadAsync(base+'normal.jpg')]);
      diff.colorSpace=THREE.SRGBColorSpace;
      for(const texture of [diff,normal]){texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=4;}
      const groundDiff=diff.clone(),groundNormal=normal.clone();
      for(const texture of [groundDiff,groundNormal]){texture.repeat.set(36,36);texture.needsUpdate=true;}
      maps.set(id,{diff,normal,groundDiff,groundNormal});
      apply();
    }));
    return loading;
  }
  return {ground,road,shoulder,water,line,configure,updateGround,preload,loaded:()=>maps.size};
}
