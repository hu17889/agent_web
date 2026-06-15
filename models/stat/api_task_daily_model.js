const pool = require('../../config/mysql');


class ApiTaskDailyModel {
  constructor() {
    this.tableName = 'api_task_daily';
  }

  /**
   * 根据 task_name + 日期区间查询每日统计数据
   * @param {Object} params
   * @param {string} params.taskName - 任务名称
   * @param {string|null|undefined} params.startDate - 起始日期 YYYY-MM-DD
   * @param {string|null|undefined} params.endDate - 结束日期 YYYY-MM-DD
   * @returns {Promise<Array>} 结果数组
   */
  async queryByTaskName(params) {
    const {
      taskName,
      startDate,
      endDate
    } = params;

    // 查询指定字段：stat_date, task_name, access_count
    const selectCols = `DATE_FORMAT(stat_date, '%Y-%m-%d') AS stat_date, task_name, access_count`
    const whereArr = ['task_name = ?'];
    const sqlParams = [taskName];

    // 处理日期条件，逻辑对齐你示例代码
    if (startDate && endDate) {
      whereArr.push('stat_date BETWEEN ? AND ?');
      sqlParams.push(startDate, endDate);
    } else if (startDate) {
      // 只传 startDate 当作单日匹配
      whereArr.push('stat_date = ?');
      sqlParams.push(startDate);
    }
    // 都不传：查该 task_name 全量历史数据

    const whereSql = `WHERE ${whereArr.join(' AND ')}`;
    const sql = `
      SELECT ${selectCols}
      FROM ${this.tableName}
      ${whereSql}
      ORDER BY stat_date ASC
    `;

    const [rows] = await pool.query(sql, sqlParams);
    return rows;
  }

  // 可选：新增聚合统计（按日期求和总访问次数，按需选用）
  async queryTaskTotalGroupByDate(params) {
    const { taskName, startDate, endDate } = params;
    const whereArr = ['task_name = ?'];
    const sqlParams = [taskName];

    if (startDate && endDate) {
      whereArr.push('stat_date BETWEEN ? AND ?');
      sqlParams.push(startDate, endDate);
    } else if (startDate) {
      whereArr.push('stat_date = ?');
      sqlParams.push(startDate);
    }

    const sql = `
      SELECT stat_date, SUM(access_count) AS total_access
      FROM ${this.tableName}
      WHERE ${whereArr.join(' AND ')}
      GROUP BY stat_date
      ORDER BY stat_date ASC
    `;
    const [rows] = await pool.query(sql, sqlParams);
    return rows;
  }
}

module.exports = new ApiTaskDailyModel();