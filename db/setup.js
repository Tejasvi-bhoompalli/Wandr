require('dotenv').config();
const fs=require('fs'),mysql=require('mysql2/promise');
(async()=>{const c=await mysql.createConnection({host:process.env.DB_HOST,user:process.env.DB_USER,password:process.env.DB_PASSWORD,multipleStatements:true});
await c.query(fs.readFileSync(__dirname+'/schema.sql','utf8'));await c.end();console.log('Database ready');})();
