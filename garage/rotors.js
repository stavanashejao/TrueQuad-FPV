// Physical order is FL, FR, RR, RL above a quad facing up on the page.
const integer = (v, d) => Number.isInteger(v) && v >= 0 && v <= 15 ? v : d;
export function rotorMap(family, raw = {}) {
  raw = raw ?? {};
  const standard = family === "ap" ? [3,1,4,2] : [4,2,1,3];
  const order = Array.isArray(raw.order) && raw.order.length === 4 &&
    standard.every(v=>raw.order.includes(v)) ? raw.order.slice() : standard.slice();
  const reversed = integer(raw.reversed,0), hand = integer(raw.hand,0),
    inverted = integer(raw.inverted,0);
  return {order, reversed, hand, inverted,
    channel: order.map(n=>standard.indexOf(n)),
    spin: order.map((_,i)=>reversed & (1<<i) ? -1 : 1),
    force: order.map((_,i)=>(((reversed ^ hand) & (1<<i)) ? -.62 : 1) *
      (inverted & (1<<i) ? .42 : 1)),
  };
}
export function activeRotors(o) {
  const f = o.bf ? "bf" : o.altTune?.family ?? "basic";
  return rotorMap(f, o.navigation?.[f]?.rotors);
}
// Convert the stored direction and hand into the signs used by both renderers.
export function rotorLayout(o) {
  const map = activeRotors(o);
  const reverse = o.bf?.yaw_motors_reversed === "ON" || o.altTune?.values?.motor_direction_inverted;
  const nominal = (i) => (i % 2 === 0 ? 1 : -1) * (reverse ? -1 : 1);
  return {
    direction: map.spin.map((spin, i) => nominal(i) * spin),
    props: map.order.map((_, i) => nominal(i) * ((map.hand >> i) & 1 ? -1 : 1)
      * ((map.inverted >> i) & 1 ? 2 : 1)),
  };
}
export function motorEditor(o, save) {
  const f = o.bf ? "bf" : o.altTune?.family ?? "basic";
  const data = activeRotors(o);
  const reversed = o.bf?.yaw_motors_reversed === "ON" ||
    !!o.altTune?.values?.motor_direction_inverted;
  const modal = document.createElement("dialog");
  modal.className = "layoutEditor motorEditor";
  document.body.append(modal);
  function draw(){
    const fields = ["Front left","Front right","Rear right","Rear left"].map((label,i)=>{
      const cw = (i%2===0) !== reversed;
      const sel = (k,list,n)=>'<label>'+k+'<select data-i="'+i+'" aria-label="'+label+' '+k+'">'+
        list.map((x,j)=>'<option value="'+x+'" '+(j===n?'selected':'')+'>'+x+'</option>').join("")+'</select></label>';
      const pair = cw ? ["CW","CCW"] : ["CCW","CW"];
      return '<fieldset><legend>'+label+'</legend>'+sel("Output",[1,2,3,4],data.order[i]-1)+
        sel("Spin",pair,(data.reversed>>i)&1)+sel("Prop",pair,(data.hand>>i)&1)+
        sel("Face",["Up","Inverted"],(data.inverted>>i)&1)+'</fieldset>';
    });
    modal.innerHTML = '<form><h3>Motor layout · ↑ front</h3><p>Top view · Simulation only. Moving an output swaps its previous assignment. A reversed blade can flip the quad.</p><section>'+
      [fields[0],fields[1],fields[3],fields[2]].join("")+'</section>'+
      '<footer><button type="button">Cancel</button><button type="reset">Defaults</button><button>Apply</button></footer></form>';
    const form=modal.querySelector("form");
    form.onchange=e=>{
      const el=e.target, i=Number(el.dataset.i), n=el.selectedIndex;
      const k=el.parentElement.firstChild.textContent;
      if(k==="Output"){
        const j=data.order.indexOf(n+1);
        [data.order[i],data.order[j]]=[data.order[j],data.order[i]];
        draw();
      } else {
        const key={Spin:"reversed",Prop:"hand",Face:"inverted"}[k];
        data[key]=(data[key]&~(1<<i))|(n<<i);
      }
    };
    form.onreset=e=>{e.preventDefault(); Object.assign(data,rotorMap(f)); draw()};
    form.onsubmit=e=>{e.preventDefault(); const {order,reversed,hand,inverted}=data;
      save({...o.navigation,[f]:{...o.navigation?.[f],rotors:{order,reversed,hand,inverted}}});
      modal.close()};
    form.querySelector("button").onclick=()=>modal.close();
  }
  modal.onclose=()=>modal.remove();
  draw();
  modal.showModal();
}
