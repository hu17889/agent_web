const express = require('express');
const ejsLayouts = require('express-ejs-layouts');
const bodyParser = require('body-parser');
const cors = require('cors');
const mongoose = require('mongoose');
const path = require('path');
const morgan = require('morgan');
const fs = require('fs');
const GlobalVars = require('./config/global_vars');

const auth = require('./middleware/auth');

// 导入路由
const indexRouter = require('./routers/index');
const apiRouter = require('./routers/api');
const agentApiRouter = require('./routers/agent_api');
const agentUploadApiRouter = require('./routers/agent_upload_api');
const agentRouter = require('./routers/agent');


// 创建Express应用实例
const app = express();
// 1. 获取环境变量 NODE_ENV（未设置时默认线上环境）
const NODE_ENV = process.env.NODE_ENV || 'production'; // test测试环境
console.log(`环境：${NODE_ENV}`)
// 2. 线上环境(production)用3000，测试环境(test)用3001
GlobalVars.set("env",NODE_ENV);
GlobalVars.set("calServerPort",8001);
let PORT=3001;
if (NODE_ENV === 'production') {
  PORT=3000;
  GlobalVars.set("calServerPort",8000);
}



// ====================== 【修改开始：按天日志功能】 ======================
const logDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir);

// 格式化日期：YYYY-mm-dd
function getDate() {
  const date = new Date();
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// 每次请求都写入当天日志文件（最稳定，必生成）
app.use((req, res, next) => {
  const logFile = path.join(logDir, `${getDate()}_access.log`);
  const stream = fs.createWriteStream(logFile, { flags: 'a' });
  
  morgan('combined', { stream })(req, res, (err) => {
    if (err) console.error('日志写入错误:', err);
    next();
  });
});

// 控制台输出保留
app.use(morgan('dev'));
// ====================== 【修改结束】 ======================

// 连接数据库（会自动建立连接）
require('./config/mongo');

// 配置EJS模板引擎和布局
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(ejsLayouts);
app.set('layout', 'layout'); // 设置默认布局文件

// 应用中间件
app.use(cors());

// 解析请求体
app.use('/api', express.json());
app.use('/api', express.urlencoded({ extended: false }));
app.use('/agent/api', express.json());
app.use('/agent/api', express.urlencoded({ extended: false }));

// 配置静态文件目录
app.use(express.static(path.join(__dirname, 'public')));

// 路由
app.use('/agent', auth.checkUid);


app.use('/', indexRouter);
app.use('/api', apiRouter);
app.use('/agent/api', agentApiRouter);
app.use('/agent/upload_api', agentUploadApiRouter);
app.use('/agent', agentRouter);

// 启动服务器
const server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});

// 👇 在这里加这两行，超时设为 10 分钟（600000 毫秒）
server.timeout = 1200000;
server.keepAliveTimeout = 1200000;