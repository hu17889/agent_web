const mongoose = require('mongoose');
const dayjs = require('dayjs');
// 导入你定义的模型
const { TaskRawdataModel } = require('./rawdata');

/**
 * MongoDB 任务原始数据操作API类
 * 核心功能：任务数据的单条/批量 保存、更新，自带每日数据限流、TTL自动过期清理、必填字段校验
 * 适用场景：统一管理各任务的原始请求/响应数据，自动过期归档，限制单日数据量
 */
class TaskRawdata {
  /**
   * 类初始化方法
   * @param {string} task_name - 任务名称（唯一标识）
   */
  constructor(task_name) {
    this.task_name = task_name;
    // 初始化今日日期（格式：YYYY-MM-DD）
    this.today = dayjs().format('YYYY-MM-DD');
    // 绑定模型
    this.collection = TaskRawdataModel;
    // 标记：是否已创建索引
    this.isIndexCreated = false;
  }

  /**
   * 等待MongoDB连接成功
   * 私有工具方法
   */
  async #waitForDbConnection() {
    if (mongoose.connection.readyState === 1) {
      return; // 已连接
    }

    return new Promise((resolve, reject) => {
      // 监听连接成功事件
      const onConnect = () => {
        mongoose.connection.removeListener('error', onError);
        resolve();
      };

      // 监听连接错误事件
      const onError = (err) => {
        mongoose.connection.removeListener('open', onConnect);
        reject(new Error(`MongoDB连接失败: ${err.message}`));
      };

      mongoose.connection.once('open', onConnect);
      mongoose.connection.once('error', onError);

      // 超时保护（5秒）
      setTimeout(() => {
        mongoose.connection.removeListener('open', onConnect);
        mongoose.connection.removeListener('error', onError);
        reject(new Error('MongoDB连接超时'));
      }, 5000);
    });
  }

  /**
   * 创建MongoDB TTL索引（自动过期）
   * 私有方法 + 等待连接成功
   */
  async #createTtlIndex() {
    try {
      // 先等待数据库连接
      await this.#waitForDbConnection();
      
      await this.collection.collection.createIndex(
        { expire_at: 1 },
        { expireAfterSeconds: 0, background: true }
      );
      this.isIndexCreated = true;
      console.log(`✅ TTL索引创建成功 (任务: ${this.task_name})`);
    } catch (err) {
      // 索引已存在会抛出85错误，直接忽略
      if (err.code === 85) {
        this.isIndexCreated = true;
        return;
      }
      //console.error(`❌ 创建TTL索引失败 (任务: ${this.task_name}):`, err.message);
    }
  }

  /**
   * 初始化方法（统一做前置准备）
   * 必须在执行数据库操作前调用
   */
  async init() {
    if (!this.isIndexCreated) {
      await this.#createTtlIndex();
    }
  }

  /**
   * 计算文档自动过期时间
   * @param {number} days - 过期天数，默认30天
   * @returns {Date} 过期时间
   */
  #getExpireTime(days = 30) {
    return dayjs().add(days, 'day').toDate();
  }

  /**
   * 单日数据限流校验
   * @returns {Promise<boolean>} true=未超限
   */
  async #checkDailyLimit() {
    const query = {
      task_name: this.task_name,
      create_date: this.today
    };
    const count = await this.collection.countDocuments(query);
    console.log('-------------check limit--------------');
    console.log(`task_name: ${this.task_name}, today: ${this.today}, current count: ${count}`);
    return count < 50;
  }

  /**
   * 必填字段校验
   * @param {object} data - 待校验数据
   */
  #validateRequiredFields(data) {
    const requiredFields = ['task_name', 'api_name', 'user_data'];
    const missingFields = requiredFields.filter(field => !(field in data));
    
    if (missingFields.length) {
      throw new Error(`必填字段缺失：${missingFields.join(', ')}，必须包含 task_name、api_name、user_data`);
    }

    // 校验user_data为对象
    if (typeof data.user_data !== 'object' || data.user_data === null || Array.isArray(data.user_data)) {
      throw new Error('字段格式错误：user_data 必须为字典类型');
    }
  }

  /**
   * 更新操作查询条件校验（仅允许匹配0/1条）
   * @param {object} query - 查询条件
   */
  async #validateUpdateQuery(query) {
    const matchCount = await this.collection.countDocuments(query);
    if (matchCount > 1) {
      throw new Error(`更新操作禁止：query 匹配到 ${matchCount} 条记录，仅允许匹配 ≤1 条记录`);
    }
  }

  /**
   * 单条数据更新/插入（upsert）
   */
  async updateOne(query, updateData, expireDays = 30) {
    try {
      // 执行初始化（等待连接+创建索引）
      await this.init();
      
      // 1. 字段校验
      this.#validateRequiredFields(updateData);
      // 2. 查询条件校验
      await this.#validateUpdateQuery(query);
      // 3. 限流校验
      const isAllow = await this.#checkDailyLimit();
      if (!isAllow) {
        console.log('-------------skip update--------------');
        console.log(`task_name ${this.task_name} 今日文档数量已达50条，跳过操作`);
        const failResult = {
          code: 1,
          msg: '单条更新失败：今日文档数量已达50条上限',
          data: null,
          count: 0
        };
        console.log('func output:', failResult);
        return failResult;
      }

      // 自动填充公共字段
      updateData.create_date = this.today;
      updateData.update_time = Math.floor(Date.now() / 1000);
      updateData.expire_at = this.#getExpireTime(expireDays);

      console.log('-------------update--------------');
      console.log('func input param: query:', query, '; update_data:', updateData);

      // 执行更新/插入
      const result = await this.collection.updateOne(
        query,
        { $set: updateData },
        { upsert: true }
      );

      // 统一返回值
      const res = {
        code: 0,
        msg: '单条更新/插入成功',
        data: {
          matched_count: result.matchedCount,
          modified_count: result.modifiedCount,
          upserted_id: result.upsertedId ? result.upsertedId.toString() : null
        },
        count: result.matchedCount > 0 ? result.modifiedCount : (result.upsertedId ? 1 : 0)
      };
      console.log('func output:', res);
      return res;
    } catch (error) {
      console.error('更新失败：', error.message);
      throw error;
    }
  }

  /**
   * 批量数据更新/插入
   */
  async updateMany(query, updateData, expireDays = 30) {
    try {
      await this.init();
      
      this.#validateRequiredFields(updateData);
      await this.#validateUpdateQuery(query);
      const isAllow = await this.#checkDailyLimit();
      
      if (!isAllow) {
        console.log('-------------skip update--------------');
        console.log(`task_name ${this.task_name} 今日文档数量已达50条，跳过操作`);
        const failResult = {
          code: 1,
          msg: '批量更新失败：今日文档数量已达50条上限',
          data: null,
          count: 0
        };
        console.log('func output:', failResult);
        return failResult;
      }

      updateData.create_date = this.today;
      updateData.update_time = Math.floor(Date.now() / 1000);
      updateData.expire_at = this.#getExpireTime(expireDays);

      console.log('-------------update--------------');
      console.log('func input param: query:', query, '; update_data:', updateData);

      const result = await this.collection.updateMany(
        query,
        { $set: updateData },
        { upsert: true }
      );

      const res = {
        code: 0,
        msg: '批量更新/插入成功',
        data: {
          matched_count: result.matchedCount,
          modified_count: result.modifiedCount,
          upserted_id: result.upsertedId ? result.upsertedId.toString() : null
        },
        count: result.matchedCount > 0 ? result.modifiedCount : (result.upsertedId ? 1 : 0)
      };
      console.log('func output:', res);
      return res;
    } catch (error) {
      console.error('批量更新失败：', error.message);
      throw error;
    }
  }

  /**
   * 单条数据保存
   */
  async saveOne(saveData, expireDays = 30) {
    try {
      await this.init();
      
      this.#validateRequiredFields(saveData);
      const isAllow = await this.#checkDailyLimit();
      
      if (!isAllow) {
        console.log('-------------skip save--------------');
        console.log(`task_name ${this.task_name} 今日文档数量已达50条，跳过操作`);
        const failResult = {
          code: 1,
          msg: '单条保存失败：今日文档数量已达50条上限',
          data: null,
          count: 0
        };
        console.log('func output:', failResult);
        return failResult;
      }

      saveData.create_date = this.today;
      saveData.update_time = Math.floor(Date.now() / 1000);
      saveData.expire_at = this.#getExpireTime(expireDays);

      console.log('-------------save one--------------');
      console.log('func input param: save_data:', saveData);

      const result = await this.collection.create(saveData);

      const res = {
        code: 0,
        msg: '单条保存成功',
        data: { inserted_id: result._id.toString() },
        count: 1
      };
      console.log('func output:', res);
      return res;
    } catch (error) {
      console.error('保存失败：', error.message);
      throw error;
    }
  }

  /**
   * 批量数据保存
   */
  async saveMany(saveDataList, expireDays = 30) {
    try {
      await this.init();
      
      // 校验列表格式
      if (!Array.isArray(saveDataList) || saveDataList.length === 0) {
        throw new Error('save_data_list 必须为非空列表');
      }

      // 逐条校验字段
      saveDataList.forEach((item, index) => {
        try {
          this.#validateRequiredFields(item);
        } catch (err) {
          throw new Error(`列表第${index}条数据校验失败：${err.message}`);
        }
      });

      const isAllow = await this.#checkDailyLimit();
      if (!isAllow) {
        console.log('-------------skip save--------------');
        console.log(`task_name ${this.task_name} 今日文档数量已达50条，跳过操作`);
        const failResult = {
          code: 1,
          msg: '批量保存失败：今日文档数量已达50条上限',
          data: null,
          count: 0
        };
        console.log('func output:', failResult);
        return failResult;
      }

      // 填充公共字段
      const fillData = saveDataList.map(item => ({
        ...item,
        create_date: this.today,
        update_time: Math.floor(Date.now() / 1000),
        expire_at: this.#getExpireTime(expireDays)
      }));

      console.log('-------------save many--------------');
      console.log(`func input param: 共${fillData.length}条数据`);

      const result = await this.collection.insertMany(fillData);

      const res = {
        code: 0,
        msg: `批量保存成功，共${fillData.length}条`,
        data: { inserted_ids: result.insertedIds.map(id => id.toString()) },
        count: fillData.length
      };
      console.log('func output:', res);
      return res;
    } catch (error) {
      console.error('批量保存失败：', error.message);
      throw error;
    }
  }
}

module.exports = TaskRawdata;