const mongoose = require('mongoose');
const { stockDbConnection } = require('../../config/mongo');


// 定义数据模型
const StockJudgeCompareSchema = new mongoose.Schema({
    tasks:String,
    modify_tasks:String,
    ana:String,
    date: String,
    hour: String
}, { collection: 'stock_judge_compare' });

const StockJudgeCompareModel = stockDbConnection.model('StockJudgeCompare', StockJudgeCompareSchema);

module.exports = StockJudgeCompareModel;
