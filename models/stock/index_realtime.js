const mongoose = require('mongoose');
const { stockDbConnection } = require('../../config/mongo');


// 定义数据模型
const IndexRealtimeSchema = new mongoose.Schema({
    curve_name:String,
    date: String,
    total_value: Number
}, { collection: 'index_realtime' });

const IndexRealtimeModel = stockDbConnection.model('IndexRealtime', IndexRealtimeSchema);

module.exports = IndexRealtimeModel;
