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

const AnaProcessShowSchema = new Schema({
    judge: { type: String, required: true }, // 判断结果：上涨/不确定
    score: { type: Number, required: true }, // 评分：0-10
    buy_price: { type: String, required: true }, // 评分：0-10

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
const StockJudgeSchema = new Schema({
    date: { type: String, required: true }, // 分析日期：YYYY-MM-DD
    hour: { type: Number, required: true },
    stock: { type: String, required: true }, // 股票名称：如“中国黄金国际”
    reason: { type: String, required: true },
    recommend_score: { type: Number, required: true },
    from_which_news: { type: String, required: true }, 
    std_name: { type: String, required: true }, // 股票名称：如“中国黄金国际”
    judge_by_article: { type: String, required: true }, // 
    ana_process: [AnaProcessSchema], // 分析过程数组，嵌套AnaProcessSchema
    ana_process_show_info: [AnaProcessShowSchema], // 分析过程数组，嵌套AnaProcessSchema
    article: { type: String, required: true }, // 详细分析文章（Markdown格式）
    date0: { type: Date, required: true }, // 基准日期：ISODate格式
    last_judge: { type: String, required: true }, // 最终判断结果
    last_score: { type: Number, required: true }, // 最终评分
    last_judge_modify: { type: String, required: true }, // 最终判断结果
    last_score_modify: { type: Number, required: true }, // 最终评分
    last_buy_price: { type: String, required: true, default: "" },
    price0: { type: Number, required: true }, // 基准价格
    stock_id: { type: String, required: true }, // 股票代码：如“02099”
    stock_info: { type: String, required: true }, // 股票详细信息（字符串格式，可解析为对象）
    date_n: { type: Date, required: true }, // 后续日期：ISODate格式
    price_n: { type: Number, required: true }, // 后续日期价格
    rate_n: { type: Number, required: true }, // 价格涨跌幅（负数为下跌）
    date_1: { type: Date, required: true }, // 后续日期：ISODate格式
    price_1: { type: Number, required: true }, // 后续日期价格
    rate_1: { type: Number, required: true }, // 价格涨跌幅（负数为下跌）
    diff_with_last: { type: Diff, required: true }, 
    stock_stat_last: { type: Map, required: true }, 
    stock_stat_date0: { type: Map, required: true }, 
    TOTAL_MARKET_CAP: { type: Number, required: true },
    diff_anas: { 
        type: Map,
        of: Diff,
        default: () => new Map()
    }, 
    price_process: {
        type: Map,
        of: PriceProcessSchema, // 规定map的值必须符合PriceDetailSchema结构
        default: () => new Map() // 默认空对象
    }
}, { collection: 'hk_stocks_judge' });

// 生成模型并导出
module.exports = stockDbConnection.model('StockJudge', StockJudgeSchema);