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

const Diff = new Schema({
    ana: { type: String,required: true },
    answer: { type: String,required: true }
});

// 主数据 Schema
const SectorJudgeSchema = new Schema({
    date: { type: String, required: true }, // 分析日期：YYYY-MM-DD
    hour: { type: Number, required: true },
    name: { type: String, required: true }, 
    choosed: { type: Boolean, required: true }, 
    judge: { type: String, required: true }, 
    reason: { type: String, required: true }, 
    score:{ type: String, required: true }, 
    ana_process: [AnaProcessSchema], // 分析过程数组，嵌套AnaProcessSchema
    last_judge: { type: String, required: true }, // 最终判断结果
    last_score: { type: Number, required: true }, // 最终评分
    diff_anas: {
        type: Map,
        of: Diff,
        default: () => new Map()
    }
}, { collection: 'sector_judge' });

// 生成模型并导出
module.exports = stockDbConnection.model('SectorJudge', SectorJudgeSchema);