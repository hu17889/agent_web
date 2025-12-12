const moment = require('moment');

const StockJudgeModel = require('../models/stock/stock_judge');


async function loadHolidays(holidaysFilePath) {
  try {
    // 浏览器环境使用fetch
    if (typeof window !== 'undefined') {
      const response = await fetch(holidaysFilePath);
      if (!response.ok) throw new Error('节假日文件加载失败');
      const holidays = await response.json();
      // 转换为Set存储日期字符串，提高查询效率
      return new Set(holidays.map(item => item.date));
    } 
    // Node.js环境使用fs
    else {
      const fs = require('fs').promises;
      const data = await fs.readFile(holidaysFilePath, 'utf8');
      const holidays = JSON.parse(data);
      return new Set(holidays.map(item => item.date));
    }
  } catch (error) {
    throw new Error(`加载节假日数据失败: ${error.message}`);
  }
}

async function getDaysDiff(targetDateStr) {
  // 加载节假日数据
  const holidays = await loadHolidays("/root/news_agent/stock/hk_holiday.json");
  
  // 解析目标日期（格式：YYYY-MM-DD）
  const targetDate = moment(targetDateStr, 'YYYY-MM-DD');
  
  // 检查日期格式是否有效
  if (!targetDate.isValid()) {
    throw new Error('目标日期格式错误，请使用 YYYY-MM-DD 格式');
  }
  
  // 获取当前日期（仅年月日）
  const today = moment().startOf('day');
  
  // 如果目标日期在今天之后，返回0（或根据需求调整）
  if (targetDate.isAfter(today)) {
    return 0;
  }
  
  let workDaysDiff = 0;
  let currentDate = moment(targetDate).add(1, 'day'); // 从目标日期的第二天开始计算
  
  // 循环计算两个日期之间的工作日
  while (currentDate.isSameOrBefore(today)) {
    const dateStr = currentDate.format('YYYY-MM-DD');
    const weekday = currentDate.day(); // 0=周日，1=周一，...，6=周六
    
    // 判断是否为工作日：非周末（周一至周五）且不在节假日列表中
    if (weekday !== 0 && weekday !== 6 && !holidays.has(dateStr)) {
      workDaysDiff++;
    }
    
    currentDate.add(1, 'day');
  }
  
  return workDaysDiff;
}

async function make_stock_stat_str(stock_stat) {
  // 从Map中获取对应值，默认空对象防止undefined
  const up_rate = stock_stat.get('up_rate') || {};
  const score_up_rate = stock_stat.get('score_up_rate') || {};
  const all_num = stock_stat.get('all_num') || {};

  // 提取key（如'1','7','30'）
  const stock_stat_key = Object.entries(up_rate)
    .map(([key]) => key)  // 只取key
    .join(' ');

  // 提取up_rate的value
  const stock_stat_up_rate = Object.entries(up_rate)
    .map(([, value]) => value)  // 只取value
    .join(' ');

  // 提取score_up_rate的value
  const stock_stat_score_up_rate = Object.entries(score_up_rate)
    .map(([, value]) => value)
    .join(' ');

  // 提取all_num的value
  const stock_stat_all_num = Object.entries(all_num)
    .map(([, value]) => value)
    .join(' ');

  return `k:${stock_stat_key}<br>r:${stock_stat_up_rate}<br>sr:${stock_stat_score_up_rate}<br>n:${stock_stat_all_num}`;
}

// 处理指数判断页面的逻辑
exports.getStockJudge = async (req, res, next) => {
  try {
      const { judge_with_uncertain } = req.query; // 获取 URL 参数中的 action
      let last_judge_condition;
      if(judge_with_uncertain==="1") {
        last_judge_condition = "不确定";
      } else {
        last_judge_condition = { $in: ["上涨", "下跌"] };
      }

      // 计算一个月前的日期，确保格式与数据库中字符串格式一致
      const oneMonthAgo = moment().subtract(1, 'month').startOf('day').format('YYYY-MM-DD');


      const data = await StockJudgeModel.find(
        {
          date: { $gte: oneMonthAgo },
          last_judge: last_judge_condition
        },
        {
          _id: 0,        // 排除 _id 字段（对应 $project: { _id: 0 }）
          article: 0,     // 排除 article 字段（对应 $project: { article: 0 }）
          ana_process: 0
        }
      ).sort({ date: -1, hour: -1 });
      //console.log(data)



      // 处理每条数据，将Date格式的date转换为仅包含日期的字符串
      const processedData = await Promise.all(data.map(async (item) => {
          //const obj = item;
          const obj = item.toObject(); // 转换为普通对象
          const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
          const tmpdate = new Date(obj.date);
          const week = weekdays[tmpdate.getDay()]
          obj.datestr=obj.date+week

          // 直接对Date对象进行格式化，获取"YYYY-MM-DD"格式的日期字符串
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
          if(obj.price_process && typeof obj.price_process === 'object' && !Array.isArray(obj.price_process)) {
            const sortedKeys = Array.from(Object.keys(obj.price_process)).sort();
            obj.price_process = sortedKeys
              .map(key => {
                const price = obj.price_process[key];
                const ratePercent = (price.rate * 100).toFixed(2) + '%';
                
                // 判断是否需要添加红色样式
                let rateClass = '';
                if ((obj.last_judge === '上涨' && price.rate < 0) || 
                    (obj.last_judge === '下跌' && price.rate > 0)) {
                  rateClass = 'text-red-600 font-medium';
                }
                datestr = moment(price.date).format('YYYY-MM-DD');
                // 返回带样式的HTML片段
                return `<span class="${rateClass}  block w-full break-words whitespace-normal w-[200px]">${datestr}-${ratePercent}</span>`;
              })
              .join('<br>');
          }

          //console.log(obj.stock_stat_last)
          if(obj.stock_stat_last!==undefined) {
            obj.stock_stat_last_str = await make_stock_stat_str(obj.stock_stat_last)
          }
          if(obj.stock_stat_date0!==undefined) {
            obj.stock_stat_date0_str = await make_stock_stat_str(obj.stock_stat_date0)
          }
          

          obj.TOTAL_MARKET_CAP = (obj.TOTAL_MARKET_CAP / 100000000).toFixed(2);
          obj.ana_process_str = obj.ana_process_show_info.length.toString();
          obj.ana_process_str += "<br>"+obj.ana_process_show_info.map(value=>{
              return `${value.judge}-${value.score}`
          }).join('<br>');

          if(obj.diff_with_last !== undefined){
              obj.ana_process_str = `diff_with_last:${obj.diff_with_last.answer}问题<br>` + obj.ana_process_str
          }

          obj.ndays = await getDaysDiff(obj.date0);

          return obj;
      }));




      res.json(processedData);
  } catch (error) { 
      next(error);
  }
};