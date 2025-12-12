const mongoose = require('mongoose');


const newsAgentDbConnection = mongoose.createConnection('mongodb://localhost:27017/news_agent', {
  useNewUrlParser: true,
  useUnifiedTopology: true
});

const stockDbConnection = mongoose.createConnection('mongodb://localhost:27017/stock_database', {
  useNewUrlParser: true,
  useUnifiedTopology: true
});

const aiDbConnection = mongoose.createConnection('mongodb://localhost:27017/ai', {
  useNewUrlParser: true,
  useUnifiedTopology: true
});

// 监听连接事件
newsAgentDbConnection.on('connected', () => {
  console.log('Connected to newsAgentDb');
});

stockDbConnection.on('connected', () => {
  console.log('Connected to stockDb');
});

aiDbConnection.on('connected', () => {
  console.log('Connected to aiDb');
});

// 监听错误事件
newsAgentDbConnection.on('error', (err) => {
  console.error('newsAgentDb connection error:', err);
});

stockDbConnection.on('error', (err) => {
  console.error('stockDb connection error:', err);
});

aiDbConnection.on('error', (err) => {
  console.error('aiDb connection error:', err);
});

module.exports = {
  newsAgentDbConnection,
  stockDbConnection,
  aiDbConnection
};