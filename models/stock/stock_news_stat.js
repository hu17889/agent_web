const mongoose = require('mongoose');
const { stockDbConnection } = require('../../config/mongo');


// 定义数据模型
const StockNewsStatSchema = new mongoose.Schema({
    curve_name:String,
    date: String,
    total_value: Number
}, { collection: 'stock_news_stat' });

const StockNewsStatModel = stockDbConnection.model('StockNewsStat', StockNewsStatSchema);

module.exports = StockNewsStatModel;
