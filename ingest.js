const fs=require('fs'),db=require('./db'),{embed}=require('./ai');
(async()=>{await db('DELETE FROM kb_chunks');
for(const f of fs.readdirSync('kb'))for(const chunk of fs.readFileSync('kb/'+f,'utf8').split(/\r?\n\s*\n/).filter(s=>s.trim()))
  await db('INSERT INTO kb_chunks(source,content,embedding) VALUES(?,?,?)',[f,chunk,JSON.stringify(await embed(chunk))]);
console.log('Knowledge base indexed');await db.end();})();
