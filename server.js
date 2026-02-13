const express = require('express');
const ejsLayouts = require('express-ejs-layouts');
const bodyParser = require('body-parser');
const cors = require('cors');
const mongoose = require('mongoose');
const path = require('path');
const morgan = require('morgan');
const fs = require('fs');
const config = require('./config/config');


// 导入路由
const indexRouter = require('./routers/index');
const apiRouter = require('./routers/api');
const agentApiRouter = require('./routers/agent_api');
const agentRouter = require('./routers/agent');


// 创建Express应用实例
const app = express();
//const PORT = 3000;
// 1. 获取环境变量 NODE_ENV（未设置时默认线上环境）
const NODE_ENV = process.env.NODE_ENV || 'production';
// 2. 线上环境(production)用3000，测试环境(test)用3001
const PORT = NODE_ENV === 'production' ? 3000 : 3001;


// 初始化Config（仅需调用一次，建议在入口文件最开始）
config.init();
// 挂载到Express全局（可选，方便路由/中间件中使用）
app.locals.config = config;
//console.log(config.getAll())


// 创建日志目录（不存在则创建）
const logDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir);
// 创建写入流（追加模式）
const accessLogStream = fs.createWriteStream(
  path.join(logDir, 'access.log'),
  { flags: 'a' }
);
// 配置 morgan：输出到文件 + 控制台
app.use(morgan('combined', { stream: accessLogStream })); // 写入文件
app.use(morgan('dev')); // 控制台输出（简化格式）


// 连接数据库（会自动建立连接）
require('./config/mongo');

// 配置EJS模板引擎和布局
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(ejsLayouts);
app.set('layout', 'layout'); // 设置默认布局文件


// 应用中间件
app.use(cors());
app.use(bodyParser.json());
// 解析请求体
app.use(express.json());
app.use(express.urlencoded({ extended: false }));


// 配置静态文件目录，使index.html等静态文件能被访问
app.use(express.static(path.join(__dirname, 'public')));
/*
app.use(express.static(path.join(__dirname, 'public'), {
  index: 'index.html', // 访问根路径时优先返回public下的index.html
  fallthrough: false   // 匹配到静态文件后不再继续执行后续路由（可选，根据需求调整）
}));
*/

// 路由
app.use('/', indexRouter);
app.use('/api', apiRouter);
app.use('/agent/api', agentApiRouter);
app.use('/agent', agentRouter);

// 启动服务器
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});