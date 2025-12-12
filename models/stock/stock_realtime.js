const mongoose = require('mongoose');
const { stockDbConnection } = require('../../config/mongo');


// 定义数据模型
const StockRealtimeSchema = new mongoose.Schema({
    stock_id:String,
    curve_name:String,
    action:String,
    date: String,
    total_value: Number,
    filter_date:String
}, { collection: 'stock_realtime' });

const StockRealtimeModel = stockDbConnection.model('StockRealtime', StockRealtimeSchema);

module.exports = StockRealtimeModel;
