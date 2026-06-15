const mysql = require('mysql2/promise');

const GlobalVars = require('./global_vars');

//console.log("tt",GlobalVars.get("mysqlPsw"))

// 与Python全局MySQL实例同库配置
const pool = mysql.createPool({
  host: 'localhost',
  port: 3306,
  user: 'root',
  password: GlobalVars.get("mysqlPsw"),
  database: 'ai',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = pool;