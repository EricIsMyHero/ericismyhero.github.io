const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function create(online) {
  const c = vm.createContext({ window:{}, WebAssembly, fetch: async url => {
    if (!online) throw new Error('offline');
    return new Response(fs.readFileSync('.'+url));
  } });
  const file = 'scripts/particle-physics.js';
  assert.ok(fs.existsSync(file),'particle simulation is available');
  vm.runInContext(fs.readFileSync(file,'utf8'), c);
  return c.window.UNECParticles.create();
}
const particle = { x:1, y:.25, z:2, vx:2, vy:-1, vz:1, age:0, life:1, g:10, color:'#bb5566', spin:2 };

for (const wasm of [true,false]) test(`${wasm?'Rust':'offline JS'} preserves bounce, lifetime and sprite order while loading and after reset`, async () => {
  const fx = create(wasm);
  fx.push({...particle, life:.1});
  fx.push(particle);
  fx.push({...particle,g:-1,coin:true});
  fx.advance(.05);
  assert.equal(await fx.ready,wasm);
  fx.advance(.05);
  assert.equal(fx.sprites.length,2);
  assert.equal(fx.sprites[0],particle);
  assert.equal(fx.sprites[1].coin,true);
  // The first step lands exactly at y=0.2. The second bounces.
  assert.equal(fx.motion[1],.2);
  assert.equal(fx.motion[3],1.36);
  assert.equal(fx.motion[4],.66);
  assert.ok(fx.motion[fx.stride+1]<.2);
  fx.advance(1);
  assert.equal(fx.sprites.length,0);
  for(let i=0;i<500;i++)fx.push(particle);
  assert.equal(fx.sprites.length,460);
  fx.reset();
  fx.push(particle);
  assert.equal(fx.motion[6],0);
  assert.equal(fx.sprites.length,1);
});

test('a full pool follows the original trajectories through expiry, bounce and respawn',async()=>{
  const fx=create(true), expected=[];
  assert.equal(await fx.ready,true);
  for(let frame=0;frame<180;frame++){
    for(let i=0;i<(frame===0?460:5)&&expected.length<460;i++){
      const p={...particle,x:i,y:i/100,g:i%2?-.35:10,life:.21+(i%51)*.025,spin:i};
      expected.push({...p}); fx.push(p);
    }
    const dt=frame%3?.016:.035;
    for(let i=expected.length-1;i>=0;i--){
      const p=expected[i];
      p.age+=dt;
      if(p.age>=p.life){expected.splice(i,1);continue;}
      p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt; p.vy-=p.g*dt;
      if(p.y<.20&&p.g>0){p.y=.2;p.vy=Math.max(.12,-p.vy*.33);p.vx*=.68;p.vz*=.68;}
    }
    fx.advance(dt);
    assert.equal(fx.sprites.length,expected.length);
    expected.forEach((p,i)=>{
      assert.equal(fx.sprites[i].spin,p.spin);
      const offset=i*fx.stride;
      assert.deepEqual(Array.from(fx.motion.subarray(offset,offset+9)),[p.x,p.y,p.z,p.vx,p.vy,p.vz,p.age,p.life,p.g]);
    });
  }
});
