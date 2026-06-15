const pool = require('../../config/mysql');
const crypto = require('crypto');

class ModelStatModel {
  /**
   * 构造分组key对应的hash（和Python逻辑完全对齐）
   * @param {string} groupKey 拼接好的 stat_key
   * @returns {string} md5 32位小写
   */
  genKeyHash(groupKey) {
    console.log("key",groupKey)
    return crypto.createHash('md5')
      .update(groupKey, 'utf8') // 明确指定编码
      .digest('hex');
  }

  /**
   * 解析 stat_key 字符串为对象（还原分组维度字段）
   * 示例 stat_key = "uid=10086|task_name=agent_app"
   * @param {string} statKey
   * @returns {Object}
   */
  parseStatKey(statKey) {
    const res = {};
    const items = statKey.split('|');
    items.forEach(item => {
      const eqIndex = item.indexOf('=');
      if (eqIndex > 0) {
        const k = item.slice(0, eqIndex);
        const v = item.slice(eqIndex + 1);
        res[k] = v;
      }
    });
    return res;
  }

  /**
   * 按日期 + 自定义分组维度查询汇总数据（原有保留函数）
   * @param {Object} params
   * @param {string} params.startDate 开始日期 YYYY-MM-DD
   * @param {string} [params.endDate] 结束日期 YYYY-MM-DD，不传则单日期查询
   * @param {string[]} [params.groupFields] 分组字段（仅用于前端解析展示，不参与SQL过滤）
   * @param {string[]} [params.sumFields] 要返回的汇总指标
   * @param {number} [params.page=1]
   * @param {number} [params.pageSize=50]
   * @returns {Promise<{total: number, page: number, pageSize: number, list: Array}>}
   */
  async queryStatData(params) {
    const {
      startDate,
      endDate,
      sumFields = ['total_price', 'total_tokens', 'input_tokens', 'output_tokens'],
      page = 1,
      pageSize = 50
    } = params;

    let whereSql = [];
    let queryParams = [];

    // 日期条件
    if (!endDate) {
      whereSql.push('stat_date = ?');
      queryParams.push(startDate);
    } else {
      whereSql.push('stat_date BETWEEN ? AND ?');
      queryParams.push(startDate, endDate);
    }

    const whereStr = whereSql.length ? `WHERE ${whereSql.join(' AND ')}` : '';

    // 字段拼接
    const selectCols = ['stat_date', 'stat_key', 'stat_key_hash', ...sumFields].join(',');

    // 分页偏移
    const offset = (page - 1) * pageSize;

    // 查询总条数
    const countSql = `SELECT COUNT(*) total FROM model_stat ${whereStr}`;
    const [countRows] = await pool.query(countSql, queryParams);
    const total = countRows[0].total;

    // 分页数据
    const dataSql = `
      SELECT ${selectCols}
      FROM model_stat
      ${whereStr}
      ORDER BY stat_date DESC, stat_key
      LIMIT ? OFFSET ?
    `;
    const [rows] = await pool.query(dataSql, [...queryParams, pageSize, offset]);

    return {
      total,
      page,
      pageSize,
      list: rows
    };
  }

  /**
   * 新增：传入 groupFields + 维度值，自动拼接stat_key、计算keyHash，精准匹配查询对应所有日期数据
   * @param {Object} params
   * @param {string[]} params.groupFields 分组字段数组，如 ["uid", "task_name"]
   * @param {Object} params.groupValues 对应字段值 {uid:"10086", task_name:"agent_app"}
   * @param {string[]} [params.sumFields] 需要查询的汇总数值字段
   * @param {string} [params.startDate] 起始日期，为空查全部日期
   * @param {string} [params.endDate] 结束日期
   * @returns {Promise<Array>}
   */
  async queryByGroupFields(params) {
    const {
      groupFields,
      groupValues,
      sumFields = ['total_price', 'total_tokens', 'input_tokens', 'output_tokens'],
      startDate,
      endDate
    } = params;

    // 1. 按字母排序（和Python聚合逻辑保持一致，保证key完全相同）
    const sortedFields = [...groupFields].sort();

    // 2. 拼接 stat_key: field=val|field=val
    const keyParts = sortedFields.map(field => {
      const val = groupValues[field] ?? '';
      return `${field}=${val}`;
    });
    const statKey = keyParts.join('|');

    // 3. 计算对应的 md5 hash
    const targetHash = this.genKeyHash(statKey);

    // 4. 构造SQL条件
    const selectCols = ['stat_date', 'stat_key', 'stat_key_hash', ...sumFields].join(',');
    let whereArr = ['stat_key_hash = ?'];
    const sqlParams = [targetHash];

    if (startDate && endDate) {
      whereArr.push('stat_date BETWEEN ? AND ?');
      sqlParams.push(startDate, endDate);
    } else if (startDate) {
      whereArr.push('stat_date = ?');
      sqlParams.push(startDate);
    }

    const whereSql = `WHERE ${whereArr.join(' AND ')}`;
    const sql = `SELECT ${selectCols} FROM model_stat ${whereSql} ORDER BY stat_date ASC`;


    const [rows] = await pool.query(sql, sqlParams);
    return rows;
  }
}

// 全局单例，对齐Python LOG_POINT_MODEL
const modelStatInstance = new ModelStatModel();
module.exports = modelStatInstance;