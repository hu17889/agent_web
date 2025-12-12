const moment = require('moment');

const TradeModel = require('../models/stock/trades');
const IndexJudgeModel = require('../models/stock/index_judge');
const StatImportModel = require('../models/news_agent/stat_import');
const IndexRealtimeModel = require('../models/stock/index_realtime');

const NewsStatController = require('../controllers/news_stat_controller');

const Normalizer = require('../tools/normalizer');

exports.getIndexJudgeChartData = async (req, res, next) => {
    try {
        const oneMonthAgo = moment().subtract(1, 'month').startOf('day').format('YYYY-MM-DD');
        query={
          'date':{ $gte: oneMonthAgo },

        }
        const data = await IndexJudgeModel.find(query);

        // 处理每条数据，将Date格式的date转换为仅包含日期的字符串
        const processedData = data.map(item => {
            const obj = item.toObject(); // 转换为普通对象
            // 直接对Date对象进行格式化，获取"YYYY-MM-DD"格式的日期字符串
            const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
            const tmpdate = new Date(obj.date);
            const week = weekdays[tmpdate.getDay()]
            obj.datestr=obj.date+week

            obj.date0 = moment(obj.date0).format('YYYY-MM-DD');
            if (obj.date_n) {
                obj.date_n = moment(obj.date_n).format('YYYY-MM-DD');
            }
            if (obj.rate_n) {
                obj.rate_n = (obj.rate_n * 100).toFixed(2) + '%';
            }
            if (obj.rate_1) {
                obj.rate_1 = (obj.rate_1 * 100).toFixed(2) + '%';
            }
            // 先获取所有键并按升序排序，再映射处理

            if(obj.result_date!=undefined) {
              const targetRatePercent = (obj.result_rate * 100).toFixed(2) + '%';
              // 判断是否需要添加红色样式
              let targetRateClass = '';
              if ((obj.last_judge === '上涨' && obj.result_rate < 0) || 
                  (obj.last_judge === '下跌' && obj.result_rate > 0)) {
                targetRateClass = 'text-red-600 font-medium';
              }
              datestr = moment(obj.result_date).format('YYYY-MM-DD');
              // 返回带样式的HTML片段
              obj.target_show_str = `<span class="${targetRateClass} block w-full break-words whitespace-normal w-[200px]">${datestr}-${targetRatePercent}</span>`;

            }
                          

            const sortedKeys = Array.from(obj.price_process.keys()).sort();
            obj.price_process = sortedKeys
              .map(key => {
                const price = obj.price_process.get(key);
                const ratePercent = (price.rate * 100).toFixed(2) + '%';
                
                // 判断是否需要添加红色样式
                let rateClass = '';
                if ((obj.last_judge === '上涨' && price.rate < 0) || 
                    (obj.last_judge === '下跌' && price.rate > 0)) {
                  rateClass = 'text-red-600 font-medium';
                }
                datestr = moment(price.date).format('YYYY-MM-DD');
                // 返回带样式的HTML片段
                return `<span class="${rateClass} block w-full break-words whitespace-normal w-[200px]">${datestr}-${ratePercent}</span>`;
              })
              .join('<br>');

            obj.ana_process_str = obj.ana_process.length.toString();
            obj.ana_process_str += "<br>"+obj.ana_process.map(value=>{
                return `${value.judge}-${value.score}`
            }).join('<br>');
            //console.log(obj.diff_with_yesterday)
            if(obj.diff_with_last_week !== undefined){
                obj.ana_process_str = `diff_with_last_week:${obj.diff_with_last_week.answer}问题<br>` + obj.ana_process_str
            }
            if(obj.diff_with_yesterday !== undefined){
                obj.ana_process_str = `diff_with_yesterday:${obj.diff_with_yesterday.answer}问题<br>` + obj.ana_process_str
            }
            

            return obj;
        });

        res.json(processedData);
    } catch (error) { 
        next(error);
    }
};

function getChineseWeekday(dateStr) {
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const date = moment(dateStr, 'YYYY-MM-DD');
  if (!date.isValid()) {
    throw new Error('日期格式错误');
  }
  return weekdays[date.day()]; // 使用day()的返回值作为索引
}

async function getCompareChartData(oneMonthAgo) {
  // 查询交易数据并处理
  const tradeRawData = await TradeModel.find({
    stock: "恒生指数",
    date: { $gte: oneMonthAgo }
  });

  const tradeData = tradeRawData.map(item => {
    // 避免 open 为 0 导致的除法错误（根据实际业务处理）
    const changeRate = item.open !== 0 ? (item.close - item.open)*100 / item.open : 0;
    return {
      date: item.date,
      changeRate: changeRate.toFixed(2) // 也可以保留更多小数位，如 toFixed(4)
    };
  });


  /*
  const normalizer = new Normalizer({
    "minRange": -10,
    "maxRange": 10,
    "decimals": 2
  });
  const normalizedTradeData = normalizer.normalizeData(tradeData, 'close');
  */

  const tradeChartData = tradeData.map(item => {
    const dateStr = item.date.toISOString().split('T')[0];
    const d = dateStr+getChineseWeekday(dateStr)
    return {
      curve_name: "恒生指数rate",
      date: d,
      total_value: item.changeRate
    };
  });

  const tradeYrateChartData = tradeRawData.map(item => {
    const dateStr = item.date.toISOString().split('T')[0];
    const d = dateStr+getChineseWeekday(dateStr)

    // 处理 total_value：有效数字则保留2位小数，否则为0
    let totalValue = typeof item.yrate === 'number' && !isNaN(item.yrate) 
      ? item.yrate.toFixed(2)  // 仅当是有效数字时格式化
      : 0;                     // 无效则设为0（或根据需求用 '0.00'）
    if(item.yrate<-50) {
      totalValue=0;
    }
    
    return {
      curve_name: "恒生指数yrate",
      date: d,
      total_value: totalValue
    };
  });



  // 处理非盘前判断数据
  const judgeDataNopre = await IndexJudgeModel.find({
    stock: "恒生指数",
    date: { $gte: oneMonthAgo },
    is_pre_market: false
  });

  const judgeChartDataNopre = judgeDataNopre.map(item => {
    const d = item.date+getChineseWeekday(item.date)
    return {
      curve_name: "judge_score_nopre",
      date: d,
      total_value: item.last_score
    };
  });

  // 处理盘前判断数据
  const judgeDataPre = await IndexJudgeModel.find({
    stock: "恒生指数",
    date: { $gte: oneMonthAgo },
    is_pre_market: true
  });

  const judgeChartDataPre = judgeDataPre.map(item => {
    const d = item.date+getChineseWeekday(item.date)
    return {
      curve_name: "judge_score_pre",
      date: d,
      total_value: item.last_score
    };
  });

  // 处理股票统计数据
  const statData1 = await StatImportModel.find({
    curve_name: {"$in":["港股_上涨","港股_下跌"]},
    function: "import",
    action: "import_index_rise_rate_all",
    date: { $gte: oneMonthAgo }
  }).select('date total_value curve_name action').sort({ date: 1 });
  const statRateData1 = await NewsStatController.calRate(statData1)
  const statIndexData = statRateData1.map(item => {
    const d = item.date+getChineseWeekday(item.date)
    return {
      curve_name: "no不确定_index_港股",
      date: d,
      total_value: item.total_value
    };
  });

  // 处理指数统计数据
  const statData2 = await StatImportModel.find({
    curve_name: {"$in":["港股_上涨","港股_下跌"]},
    function: "import",
    action: "import_index_rise_rate_all_score",
    date: { $gte: oneMonthAgo }
  }).select('date total_value curve_name').sort({ date: 1 });
  const statRateData2 = await NewsStatController.calRate(statData2)
  const statIndexScoreData = statRateData2.map(item => {
    const d = item.date+getChineseWeekday(item.date)
    return {
      curve_name: "no不确定_index_港股_score",
      date: d,
      total_value: item.total_value
    };
  });

  // 处理股票统计数据
  const statData3 = await StatImportModel.find({
    curve_name: {"$in":["港股_上涨","港股_下跌"]},
    function: "import",
    action: "import_index_rise_rate_all_count",
    date: { $gte: oneMonthAgo }
  }).select('date total_value curve_name').sort({ date: 1 });
  const statRateData3 = await NewsStatController.calRate(statData3)
  const statIndexC4Data = statRateData3.map(item => {
    const d = item.date+getChineseWeekday(item.date)
    return {
      curve_name: "no不确定_index_港股_4",
      date: d,
      total_value: item.total_value
    };
  });

  // 处理指数统计数据
  const statData4 = await StatImportModel.find({
    curve_name: {"$in":["港股_上涨","港股_下跌"]},
    function: "import",
    action: "import_stock_rise_rate_all",
    date: { $gte: oneMonthAgo }
  }).select('date total_value curve_name').sort({ date: 1 });
  const statRateData4 = await NewsStatController.calRate(statData4)
  const statStockData = statRateData4.map(item => {
    const d = item.date+getChineseWeekday(item.date)
    return {
      curve_name: "no不确定_stock_港股",
      date: d,
      total_value: item.total_value
    };
  });

  const statData5 = await StatImportModel.find({
    curve_name: {"$in":["港股_上涨","港股_下跌"]},
    function: "import",
    action: "import_stock_rise_rate_all_score",
    date: { $gte: oneMonthAgo }
  }).select('date total_value curve_name').sort({ date: 1 });
  const statRateData5 = await NewsStatController.calRate(statData5)
  const statStockScoreData = statRateData5.map(item => {
    const d = item.date+getChineseWeekday(item.date)
    return {
      curve_name: "no不确定_stock_港股_score",
      date: d,
      total_value: item.total_value
    };
  });
  
  const statData6 = await StatImportModel.find({
    curve_name: {"$in":["港股_上涨","港股_下跌"]},
    function: "import",
    action: "import_stock_rise_rate_all_count",
    date: { $gte: oneMonthAgo }
  }).select('date total_value curve_name').sort({ date: 1 });
  const statRateData6 = await NewsStatController.calRate(statData6)
  const statStockC4Data = statRateData6.map(item => {
    const d = item.date+getChineseWeekday(item.date)
    return {
      curve_name: "no不确定_stock_港股_4",
      date: d,
      total_value: item.total_value
    };
  });

  // 合并所有图表数据
  return tradeChartData
    .concat(tradeYrateChartData)
    .concat(judgeChartDataNopre)
    .concat(judgeChartDataPre)
    .concat(statIndexData)
    .concat(statIndexScoreData)
    .concat(statIndexC4Data)
    .concat(statStockData)
    .concat(statStockScoreData)
    .concat(statStockC4Data);
}

async function getRealtimeChartData() {
  const today = moment().startOf('day').format('YYYY-MM-DD');
  const tradeData = await IndexRealtimeModel.find({
    filter_date:  today,
  });
    // 需要排除的curve_name列表
  const excludeCurves = [
    "恒生指数_volume",
    "上证指数_volume",
    "纳斯达克指数主连_volume"
  ];
  return tradeData.filter(item => !excludeCurves.includes(item.curve_name));
}

// 处理指数判断页面的逻辑
exports.getIndexJudgePage = async (req, res, next) => {
  try {
    // 1. 计算查询条件（近一个月数据）
    const oneMonthAgo = moment().subtract(1, 'month').startOf('day').format('YYYY-MM-DD');
    const chartData = await getCompareChartData(oneMonthAgo);
    const realtimeChartData = await getRealtimeChartData();


    // 4. 渲染页面并传递数据
    res.render('index_judge', {
      title: 'index_judge',
      chartData: chartData,
      realtimeChartData:realtimeChartData
    });

  } catch (err) {
    next(err); // 交给错误中间件处理
  }
};




