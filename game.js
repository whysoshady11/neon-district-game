"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const mapCanvas = document.getElementById("minimap");
const mctx = mapCanvas.getContext("2d");

let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = W * DPR; canvas.height = H * DPR;
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  ctx.setTransform(DPR,0,0,DPR,0,0);
}
addEventListener("resize", resize); resize();

const WORLD = 96;
const buildings = [];
const cars = [];
const npcs = [];
const shots = [];
const keys = {};
const colors = ["#e74c3c","#f1c40f","#3498db","#8e44ad","#27ae60","#ecf0f1"];

for (let gx = 8; gx < WORLD - 8; gx += 16) {
  for (let gz = 8; gz < WORLD - 8; gz += 16) {
    const w = 9 + ((gx * 7 + gz * 3) % 5);
    const d = 9 + ((gx * 5 + gz * 7) % 5);
    buildings.push({
      x: gx, z: gz, w, d,
      h: 7 + ((gx * 13 + gz * 17) % 24),
      color: ["#46515a","#5a6267","#3d4652","#626b70"][((gx + gz) / 16 | 0) % 4]
    });
  }
}

function onRoad(x,z) {
  return (x > 0 && x < WORLD && z > 0 && z < WORLD &&
    (Math.abs(((x + 8) % 16) - 8) < 3.5 || Math.abs(((z + 8) % 16) - 8) < 3.5));
}

function randomRoadPosition() {
  let x,z;
  do { x = 3 + Math.random() * (WORLD - 6); z = 3 + Math.random() * (WORLD - 6); }
  while (!onRoad(x,z));
  return {x,z};
}

for (let i = 0; i < 12; i++) {
  const p = randomRoadPosition();
  cars.push({ ...p, angle: Math.random() > .5 ? 0 : Math.PI/2,
    speed: 2 + Math.random()*3, color: colors[i % colors.length],
    occupied:false, ai:true });
}
for (let i = 0; i < 28; i++) {
  const p = randomRoadPosition();
  npcs.push({ ...p, angle:Math.random()*Math.PI*2, speed:.5+Math.random()*1.2,
    color:colors[(i+2)%colors.length], health:100, alive:true });
}

const player = { x:48,z:48,y:0,angle:0,health:100,cash:250,wanted:0,inCar:null };

function blocked(x,z,r=0.55) {
  if (x < r || z < r || x > WORLD-r || z > WORLD-r) return true;
  for (const b of buildings) {
    if (x+r > b.x-b.w/2 && x-r < b.x+b.w/2 &&
        z+r > b.z-b.d/2 && z-r < b.z+b.d/2) return true;
  }
  return false;
}

const joystick = {active:false,x:0,y:0};
const joyEl = document.getElementById("joystick");
const stick = document.getElementById("stick");
function updateJoy(e) {
  const rect = joyEl.getBoundingClientRect();
  const cx=rect.left+rect.width/2, cy=rect.top+rect.height/2;
  let dx=e.clientX-cx, dy=e.clientY-cy;
  const len=Math.hypot(dx,dy), max=38;
  if(len>max){dx=dx/len*max;dy=dy/len*max;}
  stick.style.transform=`translate(${dx}px,${dy}px)`;
  joystick.x=dx/max; joystick.y=dy/max;
}
joyEl.addEventListener("pointerdown",e=>{joystick.active=true;joyEl.setPointerCapture(e.pointerId);updateJoy(e);});
joyEl.addEventListener("pointermove",e=>{if(joystick.active)updateJoy(e);});
joyEl.addEventListener("pointerup",()=>{joystick.active=false;joystick.x=0;joystick.y=0;stick.style.transform="";});

addEventListener("keydown",e=>{ keys[e.code]=true;
  if(e.code==="KeyE") action();
  if(e.code==="KeyF") shoot();
});
addEventListener("keyup",e=>keys[e.code]=false);

let dragging=false,lastX=0;
canvas.addEventListener("pointerdown",e=>{
  if(e.pointerType==="mouse" && e.button===0){dragging=true;lastX=e.clientX;}
});
addEventListener("pointermove",e=>{
  if(dragging){player.angle+=(e.clientX-lastX)*.004;lastX=e.clientX;}
});
addEventListener("pointerup",()=>dragging=false);

document.getElementById("actionBtn").addEventListener("pointerdown",e=>{e.preventDefault();action();});
document.getElementById("shootBtn").addEventListener("pointerdown",e=>{e.preventDefault();shoot();});

function message(text) {
  const el=document.getElementById("message");
  el.textContent=text;el.classList.add("show");
  clearTimeout(message.timer);message.timer=setTimeout(()=>el.classList.remove("show"),1400);
}

function action() {
  if(player.inCar) {
    const c=player.inCar;c.occupied=false;c.ai=true;player.inCar=null;
    player.x=c.x-Math.cos(c.angle)*2;player.z=c.z-Math.sin(c.angle)*2;
    message("EXITED VEHICLE");
  } else {
    let nearest=null,dist=3.2;
    for(const c of cars){const d=Math.hypot(c.x-player.x,c.z-player.z);if(d<dist){dist=d;nearest=c;}}
    if(nearest){nearest.occupied=true;nearest.ai=false;player.inCar=nearest;player.wanted=Math.min(5,player.wanted+1);message("VEHICLE HIJACKED");}
  }
}

function shoot() {
  const dir={x:Math.sin(player.angle),z:Math.cos(player.angle)};
  shots.push({x:player.x,y:1.6,z:player.z,dx:dir.x*30,dz:dir.z*30,life:.5});
  for(const npc of npcs){
    if(!npc.alive) continue;
    const vx=npc.x-player.x,vz=npc.z-player.z;
    const dot=vx*dir.x+vz*dir.z;
    const perp=Math.abs(vx*dir.z-vz*dir.x);
    if(dot>0&&dot<30&&perp<1.3){npc.health-=50;if(npc.health<=0){npc.alive=false;player.cash+=25;}break;}
  }
  player.wanted=Math.min(5,player.wanted+.35);
}

function update(dt) {
  dt=Math.min(dt,.05);
  let mx=0,mz=0;
  if(keys.KeyW||keys.ArrowUp)mz-=1;
  if(keys.KeyS||keys.ArrowDown)mz+=1;
  if(keys.KeyA||keys.ArrowLeft)mx-=1;
  if(keys.KeyD||keys.ArrowRight)mx+=1;
  mx+=joystick.x; mz+=joystick.y;

  if(player.inCar) {
    const c=player.inCar;
    const throttle=(keys.KeyW||keys.ArrowUp||joystick.y<-.15)?1:(keys.KeyS||keys.ArrowDown||joystick.y>.15)?-.6:0;
    c.speed+=throttle*18*dt;c.speed*=Math.pow(.985,dt*60);
    c.speed=Math.max(-8,Math.min(22,c.speed));
    const steer=(mx)*1.7*dt*(c.speed/8);
    c.angle+=steer;
    const nx=c.x+Math.sin(c.angle)*c.speed*dt,nz=c.z+Math.cos(c.angle)*c.speed*dt;
    if(!blocked(nx,nz,1.4)){c.x=nx;c.z=nz;}else c.speed*=-.25;
    player.x=c.x;player.z=c.z;player.angle=c.angle;
  } else {
    const len=Math.hypot(mx,mz);
    if(len>.1){mx/=len;mz/=len;}
    const speed=(keys.ShiftLeft||keys.ShiftRight)?10:6;
    const sx=Math.cos(player.angle)*mx-Math.sin(player.angle)*mz;
    const sz=Math.sin(player.angle)*mx+Math.cos(player.angle)*mz;
    const nx=player.x+sx*speed*dt,nz=player.z+sz*speed*dt;
    if(!blocked(nx,player.z))player.x=nx;
    if(!blocked(player.x,nz))player.z=nz;
  }

  for(const c of cars){
    if(!c.ai||c.occupied)continue;
    c.speed+=((3+((c.x+c.z)|0)%4)-c.speed)*dt*.5;
    const nx=c.x+Math.sin(c.angle)*c.speed*dt,nz=c.z+Math.cos(c.angle)*c.speed*dt;
    if(onRoad(nx,nz)&&!blocked(nx,nz,1.2)){c.x=nx;c.z=nz;}
    else c.angle+=Math.PI/2;
  }
  for(const npc of npcs){
    if(!npc.alive)continue;
    npc.angle+=(Math.random()*2-1)*dt*.8;
    const nx=npc.x+Math.sin(npc.angle)*npc.speed*dt,nz=npc.z+Math.cos(npc.angle)*npc.speed*dt;
    if(!blocked(nx,nz,.4)){npc.x=nx;npc.z=nz;}
    else npc.angle+=Math.PI*.7;
  }
  for(let i=shots.length-1;i>=0;i--){
    const s=shots[i];s.x+=s.dx*dt;s.z+=s.dz*dt;s.life-=dt;
    if(s.life<=0)shots.splice(i,1);
  }
  if(player.wanted>0)player.wanted=Math.max(0,player.wanted-dt*.015);
  document.getElementById("health").textContent=Math.max(0,player.health|0);
  document.getElementById("cash").textContent="$"+player.cash;
  document.getElementById("wanted").textContent="●".repeat(Math.ceil(player.wanted))+"○".repeat(5-Math.ceil(player.wanted));
  document.getElementById("modeHint").textContent=player.inCar?"IN VEHICLE":"ON FOOT";
}

const faces=[];
function addFace(a,b,c,d,color,alpha=1) {
  faces.push({points:[a,b,c,d],color,alpha});
}
function box(x,y,z,w,h,d,color) {
  const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2,y0=y,y1=y+h;
  addFace([x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],shade(color,-12));
  addFace([x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0],shade(color,-22));
  addFace([x1,y0,z1],[x0,y0,z1],[x0,y1,z1],[x1,y1,z1],shade(color,-8));
  addFace([x0,y0,z1],[x0,y0,z0],[x0,y1,z0],[x0,y1,z1],shade(color,-18));
  addFace([x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1],shade(color,18));
}
function shade(hex,amount){
  const n=parseInt(hex.slice(1),16),r=Math.max(0,Math.min(255,(n>>16)+amount)),g=Math.max(0,Math.min(255,((n>>8)&255)+amount)),b=Math.max(0,Math.min(255,(n&255)+amount));
  return `rgb(${r},${g},${b})`;
}

function project(p,cam,forward,right,up) {
  const dx=p[0]-cam.x,dy=p[1]-cam.y,dz=p[2]-cam.z;
  const cx=dx*right.x+dy*right.y+dz*right.z;
  const cy=dx*up.x+dy*up.y+dz*up.z;
  const cz=dx*forward.x+dy*forward.y+dz*forward.z;
  if(cz<.1)return null;
  const f=Math.min(W,H)*.78;
  return [W/2+cx*f/cz,H/2-cy*f/cz,cz];
}

function render() {
  faces.length=0;
  const pitch=.48;
  const cos=Math.cos(player.angle),sin=Math.sin(player.angle);
  const horizontal={x:-sin,z:-cos};
  const target={x:player.x,z:player.z,y:1.5};
  const cam={x:player.x-sin*10,y:7,z:player.z-cos*10};
  const fwd={x:target.x-cam.x,y:target.y-cam.y,z:target.z-cam.z};
  const fl=Math.hypot(fwd.x,fwd.y,fwd.z);fwd.x/=fl;fwd.y/=fl;fwd.z/=fl;
  let right={x:cos,y:0,z:-sin};right={x:right.x,y:0,z:right.z};
  const up={x:right.z*fwd.y-right.y*fwd.z,y:right.x*fwd.z-right.z*fwd.x,z:right.y*fwd.x-right.x*fwd.y};
  const ul=Math.hypot(up.x,up.y,up.z);up.x/=ul;up.y/=ul;up.z/=ul;

  ctx.fillStyle="#7fc7ee";ctx.fillRect(0,0,W,H);
  ctx.fillStyle="rgba(255,190,90,.25)";
  ctx.fillRect(0,0,W,H*.45);

  for(let i=0;i<=WORLD;i+=4){
    addFace([i,.01,0],[i+4,.01,0],[i+4,.01,WORLD],[i,.01,WORLD],"#53624e");
  }
  for(let i=0;i<=WORLD;i+=16){
    addFace([i,.025,0],[i+10,.025,0],[i+10,.025,WORLD],[i,.025,WORLD],"#31363b");
    addFace([0,.025,i],[WORLD,.025,i],[WORLD,.025,i+10],[0,.025,i+10],"#31363b");
  }
  for(const b of buildings){
    box(b.x,0,b.z,b.w,b.h,b.d,b.color);
  }
  for(const c of cars){
    box(c.x,.05,c.z,2.1,1,4,c.color);
    box(c.x,.9,c.z,1.7,.55,2.2,"#9ab0bd");
  }
  for(const npc of npcs){
    if(!npc.alive)continue;
    box(npc.x,.1,npc.z,.7,1.4,.45,npc.color);
    box(npc.x,1.45,npc.z,.55,.55,.55,"#d7ad82");
  }
  if(!player.inCar)box(player.x,.1,player.z,.7,1.6,.45,"#20263a");
  for(const s of shots)box(s.x,1.55,s.z,.08,.08,.8,"#ffe66d");

  const sorted=faces.map((face,index)=>{
    const pv=face.points.map(p=>project(p,cam,fwd,right,up));
    if(pv.some(p=>!p))return null;
    const depth=pv.reduce((n,p)=>n+p[2],0)/pv.length;
    return {face,pv,depth,index};
  }).filter(Boolean).sort((a,b)=>b.depth-a.depth);

  for(const item of sorted){
    ctx.beginPath();
    item.pv.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));
    ctx.closePath();ctx.fillStyle=item.face.color;ctx.globalAlpha=item.face.alpha;ctx.fill();
  }
  ctx.globalAlpha=1;
  drawMinimap();
}

function drawMinimap(){
  const mw=mapCanvas.width,mh=mapCanvas.height;
  mctx.clearRect(0,0,mw,mh);
  mctx.save();mctx.beginPath();mctx.arc(mw/2,mh/2,mw/2-2,0,Math.PI*2);mctx.clip();
  mctx.fillStyle="#20252b";mctx.fillRect(0,0,mw,mh);
  const scale=mw/W;
  mctx.fillStyle="#555d62";
  for(const b of buildings)mctx.fillRect((b.x-b.w/2)*scale,(b.z-b.d/2)*scale,b.w*scale,b.d*scale);
  mctx.fillStyle="#f1c40f";
  for(const c of cars){
    mctx.beginPath();mctx.arc(c.x*scale,c.z*scale,2,0,Math.PI*2);mctx.fill();
  }
  mctx.save();mctx.translate(player.x*scale,player.z*scale);mctx.rotate(player.angle);
  mctx.fillStyle="#fff";mctx.beginPath();mctx.moveTo(0,-7);mctx.lineTo(5,5);mctx.lineTo(-5,5);mctx.closePath();mctx.fill();
  mctx.restore();mctx.restore();
}

let last=performance.now();
function loop(now){
  update((now-last)/1000);last=now;render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
