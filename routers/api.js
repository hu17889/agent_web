const express = require('express');
const moment = require('moment'); 
const router = express.Router();
const StatImportModel = require('../models/news_agent/stat_import');
const StockJudgeModel = require('../models/stock/stock_judge');
const IndexJudgeModel = require('../models/stock/index_judge');
const StatStockJudgeRightModel = require('../models/stock/stat_stock_judge_right');
const StockNewsStatModel = require('../models/stock/stock_news_stat');
const StockTradeModel = require('../models/stock/stock_trades');

const StockJudgeController = require('../controllers/stock_judge_controller');
const SectorJudgeController = require('../controllers/sector_judge_controller');
const StockJudgeDailyController = require('../controllers/stock_judge_daily_controller');
const IndexJudgeController = require('../controllers/index_judge_controller');
const NewsStatController = require('../controllers/news_stat_controller');




// 创建一个路由用于获取所有数据
router.get('/data', async (req, res, next) => {
    try {
        const allData = await StatImportModel.find();
        res.json(allData);
    } catch (error) { 
        next(err);
    }
});




// 创建一个路由用于获取特定条件的数据
router.get('/news_stat/:func/:action', async (req, res, next) => {
    try {
        const { func,action } = req.params; // 获取 URL 参数中的 action

        // 计算一个月前的日期
        const oneMonthAgo = moment().subtract(1, 'month').startOf('day').format('YYYY-MM-DD');

        const query = {
            function: func,
            action: action,
            date: { $gte: oneMonthAgo }
        };
        
        const data = await StatImportModel.find(query)
                                  .select('date total_value curve_name action')
                                  .sort({ date: 1 });

        // 定义动作类型分组
        const trendActions = [
          'import_influ_index_rise_rate_all',
          'import_influ_index_rise_rate_all_score',
          'import_influ_index_rise_rate_all_count',
          'import_index_rise_rate_all',
          'import_index_rise_rate_all_score',
          'import_index_rise_rate_all_count',
          'import_influ_stock_rise_rate_all',
          'import_influ_stock_rise_rate_all_score',
          'import_influ_stock_rise_rate_all_count',
          'import_stock_rise_rate_all',
          'import_stock_rise_rate_all_score',
          'import_stock_rise_rate_all_count'
        ];

        const tokenActions = [
          'import_tokens',
          'publish_tokens',
          'stock_judge_tokens',
          'index_judge_tokens',
          'gen_top_stock_tokens'
        ];

        // 数据处理逻辑
        let dataDeal; // 统一存储处理后的数据

        if (trendActions.includes(action)) {
          // 趋势类动作：调用calRate计算比率（假设calRate已实现按(date,action)分组合并逻辑）
          dataDeal = await NewsStatController.calRate(data);
        } else if (tokenActions.includes(action)) {
          // 令牌类动作：处理total_value（转换为普通对象并计算）
          dataDeal = data.map(item => {
            // 确保转换为普通对象（处理Mongoose文档）
            const obj = item.toObject ? item.toObject() : { ...item };
            
            // 处理total_value：除以10000后向上取整（兼容非数字情况）
            if (obj.total_value !== undefined && obj.total_value !== null) {
              const numValue = Number(obj.total_value);
              obj.total_value = isNaN(numValue) ? obj.total_value : Math.ceil(numValue / 10000);
            }
            
            return obj;
          });
        } else {
          // 其他动作：默认返回原始数据（转为普通对象）
          dataDeal = data.map(item => item.toObject ? item.toObject() : { ...item });
        }
        
        res.json(dataDeal);
    } catch (error) {
        next(error);
    }
});

router.get('/judge_stat/:action/:source', async (req, res, next) => {
    try {
        const { action,source } = req.params; // 获取 URL 参数中的 action

        // 计算一个月前的日期
        const oneMonthAgo = moment().subtract(1, 'month').startOf('day').format('YYYY-MM-DD');

        const query = {
            action: action,
            source: source,
            date: { $gte: oneMonthAgo }
        };

        const data = await StatStockJudgeRightModel.find(query)
                                  .select('date total_value curve_name')
                                  .sort({ date: 1 });
        res.json(data);
    } catch (error) {
        next(error);
    }
});

async function getStockTradesData(stock_id) {
    const oneMonthAgo = moment().subtract(1, 'month').startOf('day').format('YYYY-MM-DD');
    const todayIso = moment.utc(oneMonthAgo, 'YYYY-MM-DD').toISOString();

    const tradeData = await StockTradeModel.find({
        stock_id:stock_id,
        date:{ $gte: todayIso },
    }).lean(); 

    const formattedData = tradeData.map(item => ({
        date: moment(item.date).format('YYYY-MM-DD'), // 保留原始date（ISODate格式）
        total_value: ((item.close-item.open)/item.open*100).toFixed(3), // 假设存在total_value字段
        curve_name: "股价rate" // 假设存在curve_name字段
    }));
    const yformattedData = tradeData.map(item => ({
        date: moment(item.date).format('YYYY-MM-DD'), // 保留原始date（ISODate格式）
        total_value: item.yrate, // 假设存在total_value字段
        curve_name: "股价yrate" // 假设存在curve_name字段
    }));
    const result = formattedData.concat(yformattedData)

    return result
}
router.get('/stock_stat/:action/:stock_id', async (req, res, next) => {
    try {
        const { action,stock_id } = req.params; // 获取 URL 参数中的 action

        // 计算一个月前的日期
        const oneMonthAgo = moment().subtract(1, 'month').startOf('day').format('YYYY-MM-DD');

        const query = {
            action: action,
            stock_id: stock_id,
            date: { $gte: oneMonthAgo }
        };

        const data = await StockNewsStatModel.find(query)
                                  .select('date total_value curve_name')
                                  .sort({ date: 1 });
        const stockTrades = await getStockTradesData(stock_id)

        actions = ['up_rate','score_up_rate'];
        const result = actions.includes(action) 
            ? data.concat(stockTrades)  // 直接拼接数组
            : data;


        res.json(result);
    } catch (error) {
        next(error);
    }
});

// stock judge
router.get('/stock_judge', StockJudgeController.getStockJudge);

router.get('/sector_judge', SectorJudgeController.getSectorJudge);


router.get('/stock_judge_daily', StockJudgeDailyController.getStockJudge);


router.get('/index_judge', IndexJudgeController.getIndexJudgeChartData);

module.exports = router;