require('dotenv').config();
const pool=require('mysql2/promise').createPool({host:process.env.DB_HOST,user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:'wandr',decimalNumbers:true,dateStrings:true});
module.exports=async(sql,p=[])=>(await pool.execute(sql,p))[0];
module.exports.end=()=>pool.end();
