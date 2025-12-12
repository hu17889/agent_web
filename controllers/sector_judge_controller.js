const moment = require('moment');

const SectorJudgeModel = require('../models/stock/sector_judge');




// 处理指数判断页面的逻辑
exports.getSectorJudge = async (req, res, next) => {
  try {
      // 计算一个月前的日期，确保格式与数据库中字符串格式一致
      const oneMonthAgo = moment().subtract(1, 'month').startOf('day').format('YYYY-MM-DD');
      const query = {
        'date':{ $gte: oneMonthAgo },
      }
      const data = await SectorJudgeModel.find(query).sort({ date: -1,  hour: -1 });


      // 处理每条数据，将Date格式的date转换为仅包含日期的字符串
      const processedData = await Promise.all(data.map(async (item) => {
          //const obj = item;
          const obj = item.toObject(); // 转换为普通对象
          const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
          const tmpdate = new Date(obj.date);
          const week = weekdays[tmpdate.getDay()]
          obj.datestr=`${obj.date} ${week}`
          obj.ana_process_str = obj.ana_process.length.toString();
          obj.ana_process_str += "<br>"+obj.ana_process.map(value=>{
              return `${value.judge}-${value.score}`
          }).join('<br>');

          obj.stockstr=""
          if(obj.stocks !== undefined) {
            obj.stockstr = obj.stocks.map(value=>{
              if(value.stock_id !== undefined) {
                let rate_class="";
                if(value.rate!== undefined && ((obj.judge=="上涨"&&value.rate<0) || (obj.judge=="下跌"&&value.rate>0))) {
                  rate_class='text-red-600 font-medium';
                }
                return `<a href="https://www.futunn.com/stock/${value.stock_id}-HK?chain_id=0_A1bUyLPMteLD.1kct15l&global_content=%7B%22promote_id%22%3A13766,%22sub_promote_id%22%3A2,%22f%22%3A%22nn%2Fquote%2Fhk%22%7D" target="_blank" class="text-blue-600 hover:text-blue-800 hover:underline transition-colors">${value.stock_name}</a> <span class="${rate_class}">${value.rate}%</span>`;

              } else {
                return value.stock_name;
              }
            }).join('<br>');
          }

          return obj;
      }));



      res.json(processedData);
  } catch (error) { 
      next(error);
  }
};