const mongoose = require('mongoose');
const { stockDbConnection } = require('../../config/mongo');


// 定义数据模型
const StatStockJudgeRightSchema = new mongoose.Schema({
    curve_name:String,
    date: String,
    total_value: Number
}, { collection: 'stat_stock_judge_right' });

const StatStockJudgeRightModel = stockDbConnection.model('StatStockJudgeRight', StatStockJudgeRightSchema);

module.exports = StatStockJudgeRightModel;
