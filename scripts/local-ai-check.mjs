// Screening budgets for short written answers, not measured runtime requirements.
// RAM is the browser's approximate GiB bucket. Cache allowance is decimal GB.
export const profiles = [
  {name:'Qwen2.5 0.5B Q4 · WebGPU',ram:4,space:0.75},
  {name:'Qwen2.5 1.5B Q4 · WebGPU',ram:8,space:1.5},
  {name:'Qwen2.5 0.5B Q4 · CPU',ram:4,space:0.75,cpu:true}
];

export const cpuIndex=profiles.findIndex(profile=>profile.cpu);
export function cpuSupported(){
  try {
    // A minimal module with a SIMD i8x16.splat instruction.
    return typeof Worker!=='undefined' && !!globalThis.caches && WebAssembly.validate(
      Uint8Array.of(0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,8,1,6,0,65,0,253,15,11));
  }catch{return false;}
}

export function modelFit({gpu,ram,space,wasm,cpu}, model) {
  if (!wasm || gpu==='insecure' || (model.cpu ? !cpu : ['absent','software'].includes(gpu))) return 'unsupported';
  if ((ram != null && ram < model.ram) || (space != null && space < model.space)) return 'low';
  if ((!model.cpu && gpu !== 'passed') || ram == null || space == null) return 'unknown';
  return 'candidate';
}

async function compute(nav, signal) {
  if (!nav.gpu) return 'absent';
  const adapter = await nav.gpu.requestAdapter();
  if (!adapter) return 'absent';
  if (adapter.info?.isFallbackAdapter || adapter.isFallbackAdapter) return 'software';
  if (signal.aborted) return 'timeout';
  const device = await adapter.requestDevice();
  if (signal.aborted) { device.destroy(); return 'timeout'; }
  const release = () => device.destroy();
  signal.addEventListener('abort',release,{once:true});
  try {
    if (signal.aborted) return 'timeout';
    // Dispatch one workgroup and verify its result instead of checking only API presence.
    const module = device.createShaderModule({code:`
      @group(0) @binding(0) var<storage, read_write> output: array<f32>;
      @compute @workgroup_size(1) fn main() {
        output[0] = dot(vec2f(2,3),vec2f(4,5));
      }`});
    const pipeline = await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});
    if (signal.aborted) return 'timeout';
    const output = device.createBuffer({size:4,usage:GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC});
    const readback = device.createBuffer({size:4,usage:GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST});
    const group = device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
      entries:[{binding:0,resource:{buffer:output}}]});
    const commands = device.createCommandEncoder();
    const pass = commands.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0,group);
    pass.dispatchWorkgroups(1);
    pass.end();
    commands.copyBufferToBuffer(output,0,readback,0,4);
    device.queue.submit([commands.finish()]);
    await readback.mapAsync(GPUMapMode.READ);
    const value = new Float32Array(readback.getMappedRange())[0];
    readback.unmap();
    return value === 23 ? 'passed' : 'failed';
  } finally {
    signal.removeEventListener('abort',release);
    if (!signal.aborted) release();
  }
}

async function bounded(task, timeout, fallback) {
  const controller = new AbortController();
  let timer;
  try {
    return await Promise.race([task(controller.signal),new Promise(resolve=>{
      timer=setTimeout(()=>{resolve(fallback); controller.abort();},timeout);
    })]);
  } finally {clearTimeout(timer);}
}

export async function probeDevice(nav, secure, timeout=6000, cpuOnly=false) {
  let ram=null, wasm=false;
  try {
    const value=nav.deviceMemory;
    if (Number.isFinite(value) && value>0) ram=value;
  } catch {}
  try { wasm=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0])); } catch {}
  const [gpu,space]=await Promise.all([
    secure ? cpuOnly ? 'skipped' : bounded(signal=>compute(nav,signal),timeout,'timeout').catch(()=>'failed') : 'insecure',
    bounded(async()=>{
      const {quota,usage}=await nav.storage.estimate();
      return Number.isFinite(quota) && Number.isFinite(usage) && usage>=0 && quota>=0
        ? Math.max(0,quota-usage)/1e9 : null;
    },timeout,null).catch(()=>null)
  ]);
  return {ram,space,gpu,wasm,cpu:secure && cpuSupported()};
}

const tr=(az,en)=>typeof lang!=='undefined' && lang==='en'?en:az;
const gpuLabels={
  passed:['Hesablama uğurludur','Compute test passed'], absent:['Əlçatan deyil','Unavailable'],
  insecure:['HTTPS tələb olunur','Requires HTTPS'], failed:['Yoxlama alınmadı','Check failed'],
  timeout:['Vaxt bitdi','Timed out'],software:['Proqram emulyasiyası','Software fallback']
};
const fitLabels={
  candidate:['İlkin şərtlər ödənir','Meets initial criteria'], low:['Resurs azdır','Below budget'],
  unknown:['Məlumat çatmır','Inconclusive'], unsupported:['Mühit uyğun deyil','Unsupported runtime']
};
let result, running=false;
const panels=new Set();
function refresh(){ for (const panel of panels) panel.update(); }
async function check(){
  if (running) return;
  running=true;
  refresh();
  try { result=await probeDevice(navigator,window.isSecureContext); }
  finally { running=false; refresh(); }
}

function advice(device){
  const {gpu,ram,space}=device;
  const small=profiles[0];
  if(gpu==='insecure')return tr('Lokal AI üçün saytı HTTPS ilə aç.','Open the site over HTTPS for local AI.');
  if(gpu!=='passed' && device.cpu && modelFit(device,profiles[cpuIndex])!=='low')
    return tr('WebGPU olmadan da ilkin rəy ala bilərsən. Elektron-Yazılı bölməsində Qwen 0.5B · CPU seç. Prosessorda cavab daha gec hazır ola bilər.',
      'For feedback without WebGPU, choose Qwen 0.5B · CPU in Electronic Written practice. CPU inference may be slower.');
  if(modelFit(device,small)==='candidate')
    return tr('İlk sınaq üçün daha az yaddaş tələb edən 0.5B modeli uyğundur.',
      'The lighter 0.5B model is a candidate for a first trial.');
  if(!device.wasm || (gpu!=='passed' && !device.cpu))
    return tr('Brauzeri yeniləyib yenidən yoxla. Yazılı sınaqları serverlə davam etdirə bilərsən.',
      'Update your browser and retry. You can continue written practice with server grading.');
  if(ram!=null && ram<small.ram)
    return tr('Təxmini RAM hər iki model üçün azdır. Server yoxlamasından istifadə et.',
      'Estimated RAM is below both targets. Keep using server grading.');
  if(space!=null && space<small.space)
    return tr('Brauzerin yaddaş kvotası azdır. Yer boşaldıb yenidən yoxla.',
      'Browser storage is low. Free up space and check again.');
  return tr('Brauzer bütün göstəriciləri paylaşmadı. Daha dəqiq nəticə üçün başqa brauzerdə yoxla.',
    'Some readings are unavailable. Try another browser for a fuller estimate.');
}

function report(device){
  const {ram,space,gpu,wasm}=device;
  const unknown=tr('Məlum deyil','Unknown');
  const number=n=>n.toLocaleString(tr('az','en'),{maximumFractionDigits:2});
  const row=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const models=profiles.map(model=>{
    const fit=modelFit(device,model);
    return `<li><strong>${model.name}</strong><span data-fit="${fit}">${tr(...fitLabels[fit])}</span>
      <small>${model.ram} GiB RAM · ${number(model.space)} GB ${tr('brauzer yaddaşı','browser storage')}</small></li>`;
  }).join('');
  return `<dl>
    ${row(tr('Təxmini RAM','Estimated RAM'),ram==null?unknown:ram+' GiB')}
    ${row('WebGPU',tr(...gpuLabels[gpu]))}
    ${row('CPU · WASM SIMD',device.cpu?tr('Dəstəklənir','Supported'):tr('Əlçatan deyil','Unavailable'))}
    ${row('WebAssembly',wasm?tr('Dəstəklənir','Supported'):tr('Əlçatan deyil','Unavailable'))}
    ${row(tr('Brauzerdə qalan kvota','Remaining browser quota'),space==null?unknown:number(Math.floor(space*100)/100)+' GB')}
  </dl><p class="ai-check-advice">${advice(device)}</p><h4>${tr('Model üçün ilkin tələblər','Estimated model requirements')}</h4><ul>${models}</ul>
  <p>${tr('RAM təxminidir. Brauzer kvotası diskdəki boş yerdən fərqlənə bilər. Modelin sürəti və işləməsi yalnız yükləndikdən sonra ölçülə bilər.',
    'RAM is approximate. Browser quota may differ from free disk space. Speed and actual compatibility require a model trial.')}</p>`;
}

if (globalThis.customElements) {
  customElements.define('local-ai-check',class extends HTMLElement {
    connectedCallback(){
      if(!this.firstElementChild){
        this.innerHTML=`<details><summary><svg class="ic" aria-hidden="true"><use href="#i-sparkles"/></svg><span></span></summary>
          <div><p></p><button type="button" class="btn btn--secondary"></button><div role="status"></div></div></details>`;
        this.querySelector('button').addEventListener('click',check);
      }
      panels.add(this);
      this.update();
    }
    disconnectedCallback(){panels.delete(this);}
    update(){
      this.querySelector('summary span').textContent=tr('Lokal AI uyğunluğu','Local AI compatibility');
      this.querySelector('p').textContent=tr(
        'Elektron-Yazılı bölməsində Qwen ilə ilkin rəy üçün cihazı yoxla. Uyğunluq yoxlaması model endirmir və məlumat göndərmir.',
        'Check your device for Qwen feedback in Electronic Written practice. This compatibility check downloads no model and sends no data.');
      const button=this.querySelector('button');
      button.disabled=running;
      button.textContent=running?tr('Yoxlanılır…','Checking…'):result?tr('Yenidən yoxla','Check again'):tr('Cihazı yoxla','Check device');
      this.querySelector('[role=status]').innerHTML=running||!result?'':report(result);
    }
  });
  window.addEventListener('unec:langchange',refresh);
}
