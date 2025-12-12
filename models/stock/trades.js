const mongoose = require('mongoose');
const { Schema } = mongoose;
const { stockDbConnection } = require('../../config/mongo');

// 定义股票数据模型的 Schema
const tradeSchema = new Schema({
  // MongoDB 自动生成的 _id 会默认包含，无需显式定义
  date: {
    type: Date,          // 对应 ISODate 类型
    required: true,      // 日期为必填字段
    index: true          // 通常日期会用于查询，建议加索引
  },
  stock: {
    type: String,        // 对应股票名称（如'恒生指数'）
    required: true,      // 股票名称为必填字段
    trim: true           // 自动去除首尾空格
  },
  close: {
    type: Number,        // 收盘价（浮点数）
    required: true
  },
  high: {
    type: Number,        // 最高价（浮点数）
    required: true
  },
  low: {
    type: Number,        // 最低价（浮点数）
    required: true
  },
  open: {
    type: Number,        // 开盘价（浮点数）
    required: true
  },
  volume: {
    type: Number,        // 成交量（整数或大整数）
    required: true
  },
  yrate: {type: Number, required: true},
  yclose: {type: Number, required: true},
  rate: {type: Number, required: true},
  rate_high52: {type: Number, required: true},
  rate_low52: {type: Number, required: true},
  high_52: {type: Number, required: true},
  low_52: {type: Number, required: true},
}, {
  timestamps: false,     // 不自动添加 createdAt/updatedAt 字段（如需可设为 true）
  collection: 'trades'   // 指定集合名称（默认会用模型名的复数形式，这里显式指定）
});

// 创建模型并导出
module.exports = stockDbConnection.model('Trade', tradeSchema);