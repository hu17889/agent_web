const mongoose = require('mongoose');
const { Schema } = mongoose;
const { stockDbConnection } = require('../../config/mongo');

// 嵌套的分析过程 Schema
const AnaProcessSchema = new Schema({
  judge: { type: String, required: true }, // 判断结果：上涨/不确定
  score: { type: Number, required: true }, // 评分：0-10
  querystr: { type: String, required: true }, // 查询关键词
  search_info: { type: String, required: true }, // 搜索到的详细信息
  ana: {type: String, required: true}
});

const PriceProcessSchema = new Schema({
date: { type: Date,required: true },
    price: { type: Number,required: true },
    rate: { type: Number,required: true }
});

const Diff = new Schema({
    ana: { type: String,required: true },
    answer: { type: String,required: true }
});

// 主数据 Schema
const IndexJudgeSchema = new Schema({
  date: { type: String, required: true }, // 分析日期：YYYY-MM-DD
  stock: { type: String, required: true }, // 股票名称：如“中国黄金国际”
  ana_process: [AnaProcessSchema], // 分析过程数组，嵌套AnaProcessSchema
  date0: { type: Date, required: true }, // 基准日期：ISODate格式
  last_judge: { type: String, required: true }, // 最终判断结果
  last_score: { type: Number, required: true }, // 最终评分
  price0: { type: Number, required: true }, // 基准价格
  date_n: { type: Date, required: true }, // 后续日期：ISODate格式
  price_n: { type: Number, required: true }, // 后续日期价格
  rate_n: { type: Number, required: true }, // 价格涨跌幅（负数为下跌）
  date_1: { type: Date, required: true }, // 后续日期：ISODate格式
  price_1: { type: Number, required: true }, // 后续日期价格
  rate_1: { type: Number, required: true }, // 价格涨跌幅（负数为下跌）
  diff_with_yesterday: { type: Diff, required: true }, // 价格涨跌幅（负数为下跌）
  diff_with_last_week: { type: Diff, required: true },
  is_pre_market: { type: Boolean, default: false, required: true},
  price_process: {
      type: Map,
      of: PriceProcessSchema, // 规定map的值必须符合PriceDetailSchema结构
      default: () => new Map() // 默认空对象
  }
}, { collection: 'index_judge' });

// 生成模型并导出
module.exports = stockDbConnection.model('IndexJudge', IndexJudgeSchema);