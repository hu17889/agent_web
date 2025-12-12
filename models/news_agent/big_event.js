const mongoose = require('mongoose');
const { newsAgentDbConnection } = require('../../config/mongo');


// 定义数据模型
const BigEventSchema = new mongoose.Schema({
    date:String,
    abstract:String,
    ana: String,
    content: String,
    title: String,
    stock_influ: String,
    index_influ: String,
}, { collection: 'big_event' });

const BigEventModel = newsAgentDbConnection.model('BigEvent', BigEventSchema);

module.exports = BigEventModel;
