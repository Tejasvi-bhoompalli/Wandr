const express=require('express'),bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),db=require('./db'),ai=require('./ai');
if(!process.env.JWT_SECRET)throw new Error('Create .env from .env.example first');
const app=express();app.use(express.json());app.use(express.static('public'));
const h=fn=>(req,res)=>fn(req,res).catch(e=>{console.error(e);res.status(e.status||500).json({error:e.message})});
const fail=(status,m)=>{throw Object.assign(new Error(m),{status})};
const token=id=>({token:jwt.sign({id},process.env.JWT_SECRET,{expiresIn:'1d'})});

app.post('/api/register',h(async(req,res)=>{const b=req.body;
  if(!b.first_name||!b.email||!(b.password?.length>=6))fail(400,'Name, email and a 6+ character password are required');
  const r=await db('INSERT INTO users(first_name,last_name,email,password_hash,dob) VALUES(?,?,?,?,?)',[b.first_name,b.last_name||null,b.email,await bcrypt.hash(b.password,10),b.dob||null]);
  if(b.phone)await db('INSERT INTO user_phones VALUES(?,?)',[r.insertId,b.phone]);
  res.json(token(r.insertId));}));
app.post('/api/login',h(async(req,res)=>{const[u]=await db('SELECT * FROM users WHERE email=?',[req.body.email||'']);
  if(!u||!await bcrypt.compare(req.body.password||'',u.password_hash))fail(401,'Wrong email or password');
  res.json(token(u.id));}));
app.use('/api',(req,res,next)=>{try{req.uid=jwt.verify((req.headers.authorization||'').slice(7),process.env.JWT_SECRET).id;next()}catch{res.status(401).json({error:'Please sign in'})}});

const own=async(id,uid)=>(await db('SELECT * FROM trips WHERE id=? AND user_id=?',[id,uid]))[0]||fail(404,'Trip not found');
app.get('/api/trips',h(async(req,res)=>res.json(await db('SELECT t.*,(SELECT city FROM destinations WHERE trip_id=t.id LIMIT 1) city,(SELECT COALESCE(SUM(amount),0) FROM expenses WHERE trip_id=t.id) spent FROM trips t WHERE user_id=? ORDER BY start_date',[req.uid]))));
app.post('/api/trips',h(async(req,res)=>{const b=req.body;
  const r=await db('INSERT INTO trips(user_id,name,start_date,end_date,budget) VALUES(?,?,?,?,?)',[req.uid,b.name,b.start_date,b.end_date,b.budget]);
  if(b.city)await db('INSERT INTO destinations(trip_id,city,country) VALUES(?,?,?)',[r.insertId,b.city,b.country||null]);
  res.json({id:r.insertId});}));
app.delete('/api/trips/:id',h(async(req,res)=>{await own(req.params.id,req.uid);await db('DELETE FROM trips WHERE id=?',[req.params.id]);res.json({})}));

app.use('/api/trips/:id',h2());
function h2(){const r=express.Router({mergeParams:true});
  r.use((req,res,next)=>own(req.params.id,req.uid).then(t=>{req.trip=t;next()}).catch(e=>res.status(e.status||500).json({error:e.message})));
  r.get('/',h(async(req,res)=>{const id=[req.trip.id];res.json({trip:req.trip,
    expenses:await db('SELECT * FROM expenses WHERE trip_id=? ORDER BY spent_on',id),
    itinerary:await db('SELECT * FROM itinerary WHERE trip_id=? ORDER BY day_no,id',id)})}));
  const addExpense=(tid,b)=>db('INSERT INTO expenses(trip_id,category,amount,spent_on,notes) VALUES(?,?,?,?,?)',[tid,b.category,b.amount,b.spent_on,b.notes||null]);
  r.post('/expenses',h(async(req,res)=>{await addExpense(req.trip.id,req.body);res.json({})}));
  r.put('/expenses/:eid',h(async(req,res)=>{await db('UPDATE expenses SET amount=? WHERE id=? AND trip_id=?',[req.body.amount,req.params.eid,req.trip.id]);res.json({})}));
  r.delete('/expenses/:eid',h(async(req,res)=>{await db('DELETE FROM expenses WHERE id=? AND trip_id=?',[req.params.eid,req.trip.id]);res.json({})}));
  // AI: "paid 450 for lunch" -> structured expense
  r.post('/smart-expense',h(async(req,res)=>{
    const e=await ai.chat(`Extract one expense as JSON {"category":"Food|Transport|Accommodation|Shopping|Activities|Other","amount":number,"notes":string}`,String(req.body.text),true);
    if(!(e.amount>0))fail(422,'No amount found. Try "paid 450 for lunch".');
    const cats=['Food','Transport','Accommodation','Shopping','Activities','Other'];
    await addExpense(req.trip.id,{...e,category:cats.includes(e.category)?e.category:'Other',spent_on:new Date().toLocaleDateString('en-CA')});res.json(e);}));
  // AI + RAG: day-wise plan within budget
  r.post('/plan',h(async(req,res)=>{const t=req.trip;
    const[d]=await db('SELECT city,country FROM destinations WHERE trip_id=?',[t.id]);if(!d)fail(400,'Add a destination city first');
    const days=Math.min(10,(Date.parse(t.end_date)-Date.parse(t.start_date))/864e5+1);
    const ctx=(await ai.retrieve('Things to do in '+d.city)).map(c=>c.content).join('\n');
    const out=await ai.chat(`You are a travel planner. Reply as JSON {"plan":[{"day":1,"time":"09:00","activity":"","cost":0}]}. Costs are estimates in INR. Use the notes when relevant.\nNotes:\n${ctx}`,`${days} days in ${d.city}, total budget INR ${t.budget}, 3 activities per day.`,true);
    if(!Array.isArray(out.plan)||!out.plan.length)fail(502,'The AI returned no plan. Try again.');
    const rows=out.plan.filter(p=>p.activity).map(p=>[t.id,parseInt(p.day)||1,String(p.time||'').slice(0,20),String(p.activity).slice(0,255),Math.max(0,+p.cost||0)]);
    await db('DELETE FROM itinerary WHERE trip_id=?',[t.id]);
    for(const row of rows)await db('INSERT INTO itinerary(trip_id,day_no,time,activity,cost) VALUES(?,?,?,?,?)',row);
    res.json({});}));
  return r;}

app.post('/api/ask',h(async(req,res)=>{const q=String(req.body.question||'').slice(0,500);
  const docs=await ai.retrieve(q);
  const mine=await db('SELECT t.name,t.budget,e.category,SUM(e.amount) spent FROM trips t LEFT JOIN expenses e ON e.trip_id=t.id WHERE t.user_id=? GROUP BY t.id,e.category',[req.uid]);
  const answer=await ai.chat(`You are Wandr's travel assistant. Answer briefly using only this context; say if it is not there.\nTravel notes:\n${docs.map(d=>d.content).join('\n')}\nUser's trips: ${JSON.stringify(mine)}`,q);
  res.json({answer,sources:[...new Set(docs.map(d=>d.source))]});}));
app.get('/api/notifications',h(async(req,res)=>res.json(await db('SELECT message FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 8',[req.uid]))));
app.listen(process.env.PORT||3000,()=>console.log('Wandr on http://localhost:'+(process.env.PORT||3000)));
