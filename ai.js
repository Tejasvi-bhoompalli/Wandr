const db=require('./db');
async function call(path,body){
  const r=await fetch(process.env.AI_URL+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.AI_KEY},body:JSON.stringify(body)});
  if(!r.ok)throw new Error('AI service error '+r.status+'. Check that the model is running.');
  return r.json();
}
const embed=async text=>(await call('/embeddings',{model:process.env.EMBED_MODEL,input:text})).data[0].embedding;
async function chat(system,user,json){
  const d=await call('/chat/completions',{model:process.env.CHAT_MODEL,messages:[{role:'system',content:system},{role:'user',content:user}],...(json&&{response_format:{type:'json_object'}})});
  const t=d.choices[0].message.content;
  return json?JSON.parse(t):t;
}
const cosine=(a,b)=>{let d=0,x=0,y=0;a.forEach((v,i)=>{d+=v*b[i];x+=v*v;y+=b[i]*b[i]});return d/Math.sqrt(x*y)};
// RAG retrieval: embed the question, rank stored chunks, keep the best few
async function retrieve(question,k=3){
  const q=await embed(question);
  const rows=await db('SELECT source,content,embedding FROM kb_chunks');
  return rows.map(r=>({...r,score:cosine(q,typeof r.embedding==='string'?JSON.parse(r.embedding):r.embedding)})).sort((a,b)=>b.score-a.score).slice(0,k);
}
module.exports={embed,chat,retrieve};
