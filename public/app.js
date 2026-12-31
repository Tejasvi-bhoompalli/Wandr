const $=s=>document.querySelector(s);let data,chart;
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function api(url,method='GET',body){
  const r=await fetch('/api'+url,{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+sessionStorage.t},body:body&&JSON.stringify(body)});
  const d=await r.json();if(!r.ok)throw new Error(d.error);return d;
}
const run=async(fn,btn)=>{$('#msg').textContent='';if(btn)btn.disabled=true;try{await fn()}catch(e){$('#msg').textContent=e.message}if(btn)btn.disabled=false};
const submit=(id,fn)=>$(id).onsubmit=e=>{e.preventDefault();const f=e.target;run(()=>fn(Object.fromEntries(new FormData(f)),f,e.submitter),e.submitter)};
const tid=()=>$('#trips').value;
async function load(selected){
  const ts=await api('/trips');$('#auth').hidden=true;$('#app').hidden=false;
  $('#trips').innerHTML=ts.map(t=>`<option value="${t.id}">${esc(t.name)} (${esc(t.city)})</option>`).join('');
  if(selected)$('#trips').value=selected;
  await show();
}
async function show(){
  $('#notes').innerHTML=(await api('/notifications')).map(n=>`<li>${esc(n.message)}</li>`).join('');
  data=tid()?await api('/trips/'+tid()):null;
  const ex=data?.expenses||[],spent=ex.reduce((s,e)=>s+e.amount,0),budget=data?.trip.budget||0;
  $('#summary').textContent=data?`Spent ₹${spent} of ₹${budget}. Remaining ₹${(budget-spent).toFixed(2)}.`:'Create your first trip to start.';
  $('#bar').value=budget?spent/budget*100:0;
  const cat={};ex.forEach(e=>cat[e.category]=(cat[e.category]||0)+e.amount);
  chart?.destroy();chart=new Chart($('#chart'),{type:'doughnut',data:{labels:Object.keys(cat),datasets:[{data:Object.values(cat)}]}});
  $('#list').innerHTML=ex.map(e=>`<li>${e.spent_on}: ${e.category}, ₹${e.amount} ${esc(e.notes)} <button data-edit="${e.id}">Edit</button> <button data-del="${e.id}">Delete</button></li>`).join('');
  $('#itin').innerHTML=(data?.itinerary||[]).map(i=>`<li>Day ${i.day_no}, ${esc(i.time)}: ${esc(i.activity)} (about ₹${i.cost})</li>`).join('');
}
submit('#auth',async(b,f,btn)=>{sessionStorage.t=(await api('/'+btn.value,'POST',b)).token;await load()});
submit('#newTrip',async(b,f)=>{const r=await api('/trips','POST',b);f.reset();await load(r.id)});
submit('#expense',async(b,f)=>{await api(`/trips/${tid()}/expenses`,'POST',b);f.reset();await show()});
submit('#smart',async(b,f)=>{await api(`/trips/${tid()}/smart-expense`,'POST',b);f.reset();await show()});
submit('#ask',async b=>{$('#answer').textContent='Thinking...';const r=await api('/ask','POST',b);$('#answer').textContent=r.answer+'\n\nSources: '+r.sources.join(', ')});
$('#plan').onclick=e=>run(async()=>{await api(`/trips/${tid()}/plan`,'POST');await show()},e.target);
$('#trips').onchange=()=>run(show);
$('#delTrip').onclick=()=>confirm('Delete this trip?')&&run(async()=>{await api('/trips/'+tid(),'DELETE');await load()});
$('#list').onclick=e=>run(async()=>{const{edit,del}=e.target.dataset;
  if(del)await api(`/trips/${tid()}/expenses/${del}`,'DELETE');
  else if(edit){const amount=prompt('New amount');if(!amount)return;await api(`/trips/${tid()}/expenses/${edit}`,'PUT',{amount})}
  else return;await show()});
$('#csv').onclick=()=>{if(!data)return;const q=v=>'"'+String(v??'').replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([['Date,Category,Amount,Notes',...data.expenses.map(e=>[e.spent_on,e.category,e.amount,e.notes].map(q).join())].join('\n')]));a.download='expenses.csv';a.click()};
// "Rs." because jsPDF's built-in fonts cannot print the rupee sign
$('#pdf').onclick=()=>{if(!data)return;const d=new jspdf.jsPDF();let y=30;d.text(`${data.trip.name} - Budget Rs. ${data.trip.budget}`,15,18);
  data.expenses.forEach(e=>{if(y>280){d.addPage();y=20}d.text(`${e.spent_on}  ${e.category}  Rs. ${e.amount}`,15,y);y+=9});
  d.text(`Total Rs. ${data.expenses.reduce((s,e)=>s+e.amount,0)}`,15,y+5);d.save('trip-report.pdf')};
$('#logout').onclick=()=>{sessionStorage.clear();location.reload()};
if(sessionStorage.t)run(load);
