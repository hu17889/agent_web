const moment = require('moment');

const StockJudgeModel = require('../models/stock/stock_judge_daily');


// 处理指数判断页面的逻辑
exports.getStockJudge = async (req, res, next) => {
  try {
      const { judge_with_uncertain } = req.query; // 获取 URL 参数中的 action


      // 计算一个月前的日期，确保格式与数据库中字符串格式一致
      const oneMonthAgo = moment().subtract(1, 'month').startOf('day').format('YYYY-MM-DD');


      const data = await StockJudgeModel.aggregate([
        // 1. 筛选符合时间条件的数据
        {
          $match: {
            date: { $gte: oneMonthAgo },
          }
        },
        // 2. 按stock分组
        {
          $group: {
            _id: "$std_name", // 按stock字段分组
            items: { $push: "$$ROOT" }, // 将组内所有文档放入items数组
            firstDate: { $first: "$date" } // 暂存原始顺序的第一条日期（后续会修正）
          }
        },
        // 3. 对组内items按date倒序排序
        {
          $addFields: {
            items: {
              $sortArray: {
                input: "$items",
                sortBy: { date: -1 } // 按date倒序（最新的在前）
              }
            }
          }
        },
        // 4. 更新每组的firstDate为排序后的第一条日期（用于整体排序）
        {
          $addFields: {
            firstDate: { $arrayElemAt: ["$items.date", 0] }
          }
        },
        // 5. 整体按每组的firstDate倒序排序
        {
          $sort: {
            firstDate: -1 // 组间按最新日期倒序
          }
        },
        // 6. 解开分组（将items数组展开）
        {
          $unwind: "$items"
        },
        // 7. 提取展开后的文档（可选，用于清除分组残留字段）
        {
          $replaceRoot: {
            newRoot: "$items"
          }
        }
      ]);
      //console.log(data)

      // 处理每条数据，将Date格式的date转换为仅包含日期的字符串
      const processedData = data.map(item => {
          const obj = item;
          //const obj = item.toObject(); // 转换为普通对象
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

          obj.ana_process_str = obj.ana_process.length.toString();
          obj.ana_process_str += "<br>"+obj.ana_process.map(value=>{
              return `${value.judge}-${value.score}`
          }).join('<br>');

          if(obj.diff_with_last !== undefined){
              obj.ana_process_str = `diff_with_last:${obj.diff_with_last.answer}问题<br>` + obj.ana_process_str
          }

          return obj;
      });

      res.json(processedData);
  } catch (error) { 
      next(error);
  }
};