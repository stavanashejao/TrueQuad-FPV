import { packOhms } from "../motor-losses.js";
// Fictional workshop examples. Geometry in mm, prop dimensions in inches,
// weights in g. Motors and prop weights are for a set of four.
// base, diameter, span, frame, stator, KV, motors, mAh, pack, pitch, name,
// cells, props, board pair (suffix only).
const kits = [
  [3, 1.2, 58, 5, "0702", 26000, 5.8, 260, 7, .8, "Sprig", 1, .74, "3-0"],
  [3, 2, 96, 13, "1103", 9200, 14, 520, 27, 1.6, "Wisp", 2, 1.6, "3-1"],
  [4, 2.5, 116, 21, "1204", 6500, 21, 460, 39, 1.9, "Flick", 3, 3.6, "4-0"],
  [4, 4, 182, 37, "1604", 3820, 37, 860, 76, 2.6, "Sparrow", 3, 8.5, "4-1"],
  [0, 4.5, 206, 98, "2005", 2050, 92, 1050, 167, 3.2, "Slate", 6, 13, "0-0"],
  [0, 5.5, 254, 149, "2407", 1620, 154, 1560, 256, 4.2, "Flux", 6, 20, "0-1"],
  [2, 6, 276, 164, "2507", 1490, 163, 1950, 305, 3.9, "Drift", 6, 24, "2-0"],
  [2, 8, 363, 263, "3008", 1120, 240, 3350, 481, 4.6, "Nimbus XL", 6, 46, "2-1"],
  [6, 9, 400, 385, "3109", 980, 321, 4900, 690, 4.8, "Range", 6, 56, "6-0"],
  [6, 12, 538, 610, "3511", 715, 475, 8200, 1120, 5.6, "Mesa", 6, 111, "6-2"],
  [5, 5.25, 246, 101, "2307", 2040, 133, 1300, 182, 4.1, "Pulse", 5, 16, "5-0"],
  [6, 11, 506, 570, "3410", 612, 416, 6400, 1110, 5.3, "Cirrus", 8, 86, "extra7-1"],
];
export function expand(db, add, frames) {
  for (const x of db.frame) x.diam = frames[x.base].diam;
  for (const x of db.prop) x.diam = frames[x.base].diam;
  for (const x of db.motor) x.diam = frames[x.base].diam;
  for (const x of [...db.fc, ...db.esc]) {
    x.minCells = [2,2,3,1,2,2,3][x.base];
    x.maxCells = [6,6,6,2,4,6,6][x.base];
    x.mount = [30,20,30,25.5,20,30,30][x.base];
    x.details += " · " + x.minCells + "–" + x.maxCells + "S input";
  }
  // Each pair shares an ID suffix. The independent board slots can also mix.
  const boards = [
    [3,16,1,2,8,1.6,1.8,"Pico F4"], [3,25.5,1,2,15,2.3,2.6,"Halo AIO"],
    [4,16,2,4,20,2.8,3.1,"Micro F7"], [4,20,2,6,32,3.5,5.4,"Mini HV"],
    [1,25.5,2,6,40,4.2,6,"Cine HD"], [5,20,3,6,55,5.5,9.5,"Sprint H7"],
    [2,30,3,8,65,7.1,14,"Summit HV"], [6,30,4,8,80,8.1,17,"Atlas HV"],
  ];
  boards.forEach(([base,mount,minCells,maxCells,current,m1,m2,name], i)=>{
    const variant = i % 3;
    const id = "extra" + i + "-" + variant;
    const spec = {base, mount, minCells, maxCells};
    const detail = mount + " mm · " + minCells + "–" + maxCells + "S";
    add("fc", id, name, 80+i*9, m1, detail, {...spec,processing:1.7-.12*i,noise:26-i*2});
    add("esc", id, name+" · "+current+" A", 65+i*12, m2, detail+" · per motor", {...spec,current,esc:2.4-.2*i});
  });
  kits.forEach(([base,diam,span,g,size,kv,motorSet,capacity,packMass,pitch,name,cells,propSet,pair], i)=>{
    const id="series"+i, design=i%3, family=db.frame[base];
    const ref={base,series:id,cells};
    add("frame",id,name+" "+diam+"″",65+Math.round(span*.43),g,
      family.details+" · "+span+" mm", {...ref,diam,design,span,motorSet,propSet,packMass,pair});
    for(let j=0;j<2;j++){
      const key=id+"-"+j, rpm=Math.round(kv*(j?.9:1));
      add("motor",key,size+" · "+rpm+" KV",80+Math.round(motorSet*.45)+j*14,
        motorSet*(j?.95:1),diam+"″ · "+cells+"S · "+(j?"Cruise":"Standard"),
        {...ref,kv:rpm,diam,lag:j?111:100});
      const blades=j?2:3;
      add("prop",key,diam+" × "+pitch+" × "+blades,20+Math.ceil(diam*2),
        propSet*(j?.74:1),j?"Two-blade":"Three-blade",{base,series:id,diam,blades,nominalPitch:pitch,pitch:100});
      const cap=j?Math.round(capacity*1.4/10)*10:capacity;
      const chemistry=j?"Li-ion":"LiPo";
      add("pack",key,cells+"S · "+cap+" mAh",45+Math.round(cap/20),
        j?Math.round(packMass*1.17):packMass,chemistry+" · "+name,
        {...ref,capacity:cap,chemistry,resistance:Math.round(packOhms(j?14:6,cap,j?1885:1300)*10)/10});
    }
  });
}
