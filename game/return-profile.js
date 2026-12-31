// Units, enums and source versions in FLIGHT-STUDY.md. Only used to steer
// a local game's Flight object. No transport, physical mixer or device API.
const toggles = ["OFF","ON"];
export const returnFields = {
  bf: {
    gps_rescue_alt_mode:["MAX",["MAX","CURRENT","FIXED"]],
    gps_rescue_min_start_dist:[15,5,30,"m"],
    gps_rescue_initial_climb:[10,0,100,"m"],
    gps_rescue_return_alt:[30,5,1000,"m"],
    gps_rescue_ascend_rate:[750,50,2500,"cm/s"],
    gps_rescue_ground_speed:[750,200,3000,"cm/s"],
    gps_rescue_descent_dist:[20,5,500,"m"],
    gps_rescue_descend_rate:[150,25,500,"cm/s"],
    ap_landing_altitude_m:[7,5,200,"m"],
    ap_landing_descent_rate:[50,10,200,"cm/s"],
  },
  inav: {
    nav_rth_alt_mode:["AT_LEAST",["CURRENT","EXTRA","FIXED","MAX","AT_LEAST"]],
    nav_rth_altitude:[1000,0,65000,"cm"],
    nav_rth_climb_first:["ON",toggles],
    nav_rth_tail_first:["OFF",toggles],
    nav_rth_allow_landing:["ALWAYS",["ALWAYS","NEVER","FS_ONLY"]],
    nav_rth_home_altitude:[0,0,65000,"cm"],
    nav_auto_speed:[500,10,2000,"cm/s"],
    nav_mc_auto_climb_rate:[500,10,2000,"cm/s"],
    nav_rth_use_linear_descent:["OFF",toggles],
    nav_rth_linear_descent_start_distance:[0,0,10000,"m"],
    nav_land_maxalt_vspd:[200,100,2000,"cm/s"],
    nav_land_minalt_vspd:[50,50,500,"cm/s"],
    nav_land_slowdown_maxalt:[2000,500,4000,"cm"],
    nav_land_slowdown_minalt:[500,50,1000,"cm"],
  },
  ap: {
    RTL_ALT:[1500,30,300000,"cm"], RTL_CLIMB_MIN:[0,0,3000,"cm"],
    RTL_CONE_SLOPE:[3,0,10,"ratio",.1], RTL_SPEED:[0,0,2000,"cm/s"],
    RTL_LOIT_TIME:[5000,0,60000,"ms"], RTL_ALT_FINAL:[0,0,1000,"cm"],
    WPNAV_SPEED:[1000,10,2000,"cm/s"], WPNAV_SPEED_UP:[250,10,1000,"cm/s"],
    WPNAV_SPEED_DN:[150,10,500,"cm/s"], LAND_SPEED:[50,30,200,"cm/s"],
    LAND_SPEED_HIGH:[0,0,500,"cm/s"], WP_YAW_BEHAVIOR:[1,0,3,"mode"],
  },
};
export function returns(f, raw) {
  const out = {};
  for (const [k,[def,lo,hi,,step=1]] of Object.entries(returnFields[f] ?? {})) {
    const v=raw?.[k];
    out[k]=Array.isArray(lo)?(lo.includes(v)?v:def):Number.isFinite(v)?
      Math.max(lo, Math.min(hi, Math.round(v/step)*step)) : def;
  }
  return out;
}
export function controls(f, raw){
  if (!returnFields[f]) return "";
  const selected=returns(f,raw);
  return '<h3>Return flight · simulation</h3><small>Map clearance can raise altitude. Aircraft performance limits speed.</small>'+
    Object.entries(returnFields[f]).map(([k,[,lo,hi,unit,step]])=>{
      const input=Array.isArray(lo) ? '<select name="'+k+'">'+lo.map(v=>
        '<option value="'+v+'" '+(selected[k]===v?'selected':'')+'>'+v+'</option>').join("")+'</select>' :
        '<input required type="number" name="'+k+'" value="'+selected[k]+'" min="'+lo+'" max="'+hi+'" step="'+(step||1)+'">';
      return '<label>'+k+(unit?' · '+unit:'')+input+'</label>';
    }).join("");
}
export function plan(f, raw, height, peak, distance) {
  const c=returns(f,raw);
  const route={yaw:1, first:true,wait:0, descent:0, final:0, low:2, high:2,
    speed:6, up:4, down:2, land:.5, height:Math.max(10,height)};
  if (f==="bf") {
    const climb=c.gps_rescue_initial_climb;
    const target=distance<c.gps_rescue_min_start_dist ? Math.max(7.5,height+climb) :
      c.gps_rescue_alt_mode==="FIXED"?c.gps_rescue_return_alt:
      (c.gps_rescue_alt_mode==="CURRENT"?Math.max(0,height):peak)+climb;
    return {...route, height:Math.max(target,c.ap_landing_altitude_m+1),
      speed:c.gps_rescue_ground_speed/100, up:c.gps_rescue_ascend_rate/100,
      descent:c.gps_rescue_descent_dist, down:c.gps_rescue_descend_rate/100,
      low:c.ap_landing_altitude_m, high:c.ap_landing_altitude_m,
      land:c.ap_landing_descent_rate/100};
  }
  if(f==="inav"){
    const alt=c.nav_rth_altitude/100;
    const goal={CURRENT:height, EXTRA:height+alt, FIXED:alt, MAX:peak,
      AT_LEAST:Math.max(alt,height)}[c.nav_rth_alt_mode];
    return {...route, height:goal, first:c.nav_rth_climb_first==="ON",
      yaw:c.nav_rth_tail_first==="ON"?-1:1,
      final:c.nav_rth_allow_landing==="ALWAYS"?0:c.nav_rth_home_altitude/100||Math.max(goal,1),
      speed:c.nav_auto_speed/100, up:c.nav_mc_auto_climb_rate/100,
      descent:c.nav_rth_use_linear_descent==="ON"?c.nav_rth_linear_descent_start_distance||distance:0,
      down:c.nav_land_maxalt_vspd/100, land:c.nav_land_minalt_vspd/100,
      low:c.nav_land_slowdown_minalt/100,high:c.nav_land_slowdown_maxalt/100};
  }
  if(f==="ap"){
    const min=Math.max(.3,height+c.RTL_CLIMB_MIN/100);
    const cone=c.RTL_CONE_SLOPE>=.5?c.RTL_CONE_SLOPE*distance:Infinity;
    return {...route, height:Math.max(min,Math.min(cone,c.RTL_ALT/100)),
      speed:(c.RTL_SPEED||c.WPNAV_SPEED)/100, up:c.WPNAV_SPEED_UP/100,
      yaw:c.WP_YAW_BEHAVIOR, wait:c.RTL_LOIT_TIME/1000,
      final:c.RTL_ALT_FINAL/100, down:(c.LAND_SPEED_HIGH||c.WPNAV_SPEED_DN)/100,
      land:c.LAND_SPEED/100};
  }
  return route;
}
