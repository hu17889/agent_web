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


// 创建Express应用实例
const app = express();
const PORT = 3000;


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

// 路由
app.use('/', indexRouter);
app.use('/api', apiRouter);
app.use('/agent/api', agentApiRouter);






// 启动服务器
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});