const express = require('express');
const moment = require('moment'); 
const router = express.Router();

const IndexJudgeController = require('../controllers/index_judge_controller');
const AgentController = require('../controllers/agent/agent_controller');

const StockJudgeModel = require('../models/stock/stock_judge');
const StockJudgeDailyModel = require('../models/stock/stock_judge_daily');
const IndexJudgeModel = require('../models/stock/index_judge');
const TradeModel = require('../models/stock/trades');
const StockTradeModel = require('../models/stock/stock_trades');
const BigEventModel = require('../models/news_agent/big_event');
const StatStockJudgeRightModel = require('../models/stock/stat_stock_judge_right');
const StockRealtimeModel = require('../models/stock/stock_realtime');
const StockJudgeCompareModel = require('../models/stock/stock_judge_compare');
const SectorJudgeModel = require('../models/stock/sector_judge');


// 主页路由
router.get('/', async (req, res, next) => {
  try {
    const htmlPath = path.join(__dirname, '../public/index.html');
    res.sendFile(htmlPath, (err) => {
      if (err) {
        res.status(404).send('页面不存在');
      }
    });
  } catch (err) {
    next(err);
  }
});


// 主页路由
router.get('/stat/:group', async (req, res, next) => {
  try {
    const { group } = req.params; // 获取 URL 参数中的 action

    let functions,actions,canvasIds
    if(group==="index_deal") {
      functions = ['import', 'import','import', 'import', 'import', 'import', 'import', 'import', 'import', 'import', 'import'];
      actions   = ['import_influ_index_rise_rate_all','import_influ_index_rise_rate_all_score','import_influ_index_rise_rate_all_count','import_index_rise_rate_all','import_index_rise_rate_all_score', 'import_index_rise_rate_all_count', 'import_deal_byindex_rate', 'import_num_deal_index_news', 'import_num_unique_news', 'import_num_influ_index_news_all_rate', 'num_unique_news_all'];
      canvasIds = ['rise_rate_with_uncertain', 'rise_rate_with_uncertain_score','rise_rate_with_uncertain_score_4','rise_rate','rise_rate_score', 'rise_rate_score_4','deal_rate', 'num_deal_news', 'num_unique_news', 'num_deal_news_index', 'num_unique_news_all'];
    } 
    if(group==="stock_deal") {
      functions = ['import', 'import','import', 'import','import', 'import', 'import', 'import', 'import'];
      actions   = ['import_influ_stock_rise_rate_all','import_influ_stock_rise_rate_all_score','import_influ_stock_rise_rate_all_count', 'import_stock_rise_rate_all','import_stock_rise_rate_all_score','import_stock_rise_rate_all_count', 'import_deal_bystock_rate', 'import_num_deal_stock_news', 'import_num_unique_news'];
      canvasIds = ['rise_rate_with_uncertain','rise_rate_with_uncertain_score','rise_rate_with_uncertain_score_4','rise_rate','rise_rate_score','rise_rate_score_4','deal_rate', 'num_deal_news', 'num_unique_news'];
    } 
    if(group==="tokens") {
      functions = ['import', 'publish', 'stock_judge', 'index_judge', 'gen_top_stock'];
      actions   = ['import_tokens', 'publish_tokens', 'stock_judge_tokens', 'index_judge_tokens', 'gen_top_stock_tokens'];
      canvasIds = ['import_tokens', 'publish_tokens', 'stock_judge_tokens', 'index_judge_tokens', 'gen_top_stock_tokens'];
    } 

    res.render('index', { 
      title: group,
      functions:functions,
      actions:actions,
      canvasIds:canvasIds,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/judge', async (req, res, next) => {
  try {
    // stat right
    const today = moment().startOf('day').format('YYYY-MM-DD');
    const stockJudgeCompareData = await StockJudgeCompareModel.findOne({
      date:  today,
    }).sort({ hour: -1 });

    res.render('judge', {
      title: 'stock',
      tag_name: "stock_list",
      stockJudgeCompareData:stockJudgeCompareData
    });
  } catch (err) {
    next(err);
  }
});

router.get('/sector_judge', async (req, res, next) => {
  try {
    // stat right
    const today = moment().startOf('day').format('YYYY-MM-DD');


    res.render('sector_judge', {
      title: 'sector_judge',
      tag_name: "stock_list"
    });
  } catch (err) {
    next(err);
  }
});

router.get('/judge/stat_chart/:source', async (req, res, next) => {
  try {
    const { source } = req.params;
    actions = ['all','all_num','up','up_num', 'down','down_num'];
    canvas_ids = ['all','all_num','up','up_num', 'down','down_num'];
    sources = [source,source,source,source,source,source];
    if(source=="hour"){
      actions=['all','all_num','all','all_num','all','all_num'];
      canvas_ids=["h8",'h8_all_num',"h15",'h15_all_num',"h21",'h21_all_num'];
      sources=["h8","h8","h15","h15","h21","h21"];
    }

    res.render('judge_stat', {
      title: 'stock',
      canvas_ids:canvas_ids,
      sources: sources,
      tag_name: "stat_chart_"+source,
      actions:actions,
    });
  } catch (err) {
    next(err);
  }
});

async function getStockRealtimeChartData(stock_id) {
  const today = moment().startOf('day').format('YYYY-MM-DD');
  const tradeData = await StockRealtimeModel.find({
    stock_id:stock_id,
    filter_date:  today,
  });
  return tradeData.filter(item => item.action !== 'volume');
}

router.get('/judge/stock_stat/:stock_id/:stock_name', async (req, res, next) => {
  try {
    const { stock_id } = req.params;
    const realtimeChartData = await getStockRealtimeChartData(stock_id);
    console.log(realtimeChartData)
    actions = ['up_rate','up_num','score_up_rate','score_up_num','all_num'];

    res.render('stock_stat', {
      title: 'stock_stat',
      stock_id: stock_id,
      actions:actions,
      realtimeChartData:realtimeChartData,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/judge_daily', async (req, res, next) => {
  try {

    res.render('judge_daily', { 
      title: 'stock_daily'
    });
  } catch (err) {
    next(err);
  }
});

router.get('/index_judge', IndexJudgeController.getIndexJudgePage);

router.get('/big_event', async (req, res, next) => {
  try {
    let data
    const pastTime = moment().subtract(10, 'hours').toDate();
    const query = {
        timestamp: { $gt: pastTime },
    };
    data = await BigEventModel.find(query).sort({ timestamp: -1 });
    console.log(data)
    
    res.render('big_event', { 
      title: 'big_event',
      data: data.length > 0 ? data : null
    });
  } catch (err) {
    next(err);
  }
});

router.get('/sector_detail', async (req, res, next) => {
  const query = {
      name: req.query.sector,
      date:req.query.date
  };
  data = await SectorJudgeModel.find(query);
  console.log(data[0])
  res.render('sector_detail', { 
    title: 'sector_detail',
    data: data.length > 0 ? data[0] : null
  });
});

router.get('/stock_ana_process', async (req, res, next) => {
  try {
    let data
    if(req.query.type=="stock_daily") {
      const query = {
          stock_id: req.query.stock_id,
          date:req.query.date
      };
      data = await StockJudgeDailyModel.find(query);
    } else if(req.query.type=="index") {
      const query = {
          stock: req.query.stock_id,
          date:req.query.date,
          is_pre_market:req.query.is_pre_market,
      };
      data = await IndexJudgeModel.find(query);
    } else if(req.query.type=="sector_judge") {
      const query = {
          name: req.query.sector,
          date:req.query.date
      };
      data = await SectorJudgeModel.find(query);
    } else {
      const query = {
          stock_id: req.query.stock_id,
          date:req.query.date
      };
      data = await StockJudgeModel.find(query);
    }
    
    res.render('stock_ana_process', { 
      title: 'stock_ana_process',
      data: data.length > 0 ? data[0] : null
    });
  } catch (err) {
    next(err);
  }
});


// GET /chat：渲染表单页面
router.get('/chat', AgentController.getChat);
// POST /chat：处理表单提交
router.post('/chat', AgentController.postChat);

module.exports = router;