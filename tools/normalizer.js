class Normalizer {
  /**
   * 初始化归一化器
   * @param {Object} options 配置选项
   * @param {number} options.minRange 归一化后的最小值（默认：-10）
   * @param {number} options.maxRange 归一化后的最大值（默认：10）
   * @param {number} options.decimals 保留小数位数（默认：2）
   */
  constructor(options = {}) {
    this.minRange = options.minRange ?? -10; // 归一化目标最小值
    this.maxRange = options.maxRange ?? 10;  // 归一化目标最大值
    this.decimals = options.decimals ?? 2;   // 保留小数位数
    this.dataRange = 0;                      // 原始数据的极差（max - min）
    this.minValue = null;                    // 原始数据的最小值
    this.maxValue = null;                    // 原始数据的最大值
    this.isSingleValue = false;              // 是否所有值都相同
  }

  /**
   * 计算原始数据的极值和极差（需先调用此方法）
   * @param {Array} data 原始数据数组（如 [10, 20, 30]）
   */
  calculateRange(data) {
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error('数据必须是非空数组');
    }

    this.minValue = Math.min(...data);
    this.maxValue = Math.max(...data);
    this.dataRange = this.maxValue - this.minValue;
    this.isSingleValue = this.dataRange === 0;
  }

  /**
   * 对单个值进行归一化
   * @param {number} value 原始值
   * @returns {number} 归一化后的值
   */
  normalizeValue(value) {
    if (this.minValue === null) {
      throw new Error('请先调用 calculateRange 计算数据范围');
    }

    // 所有值相同时，返回最小值（或自定义默认值）
    if (this.isSingleValue) {
      return this.minRange; // 可改为 0 或其他固定值
    }

    // 归一化公式：[minRange, maxRange] 区间映射
    const normalized = this.minRange + (value - this.minValue) * (
      (this.maxRange - this.minRange) / this.dataRange
    );

    // 保留指定小数位数
    return Number(normalized.toFixed(this.decimals));
  }

  /**
   * 批量归一化数据数组
   * @param {Array} data 原始数据数组
   * @param {string} [valueKey] 若数据是对象数组，指定值字段名（如 'close'）
   * @returns {Array} 归一化后的数组（若为对象数组，返回原结构+归一化字段）
   */
  normalizeData(data, valueKey) {
    // 提取原始值（支持纯数值数组或对象数组）
    const values = valueKey 
      ? data.map(item => item[valueKey]) 
      : data;

    // 计算数据范围
    this.calculateRange(values);

    // 批量归一化
    return data.map(item => {
      const rawValue = valueKey ? item[valueKey] : item;
      const normalized = this.normalizeValue(rawValue);

      // 若为对象数组，返回包含归一化结果的新对象
      if (valueKey) {
        return {
          ...item,
          normalizedValue: normalized // 新增归一化字段
        };
      }
      // 纯数值数组直接返回归一化后的值
      return normalized;
    });
  }
}
module.exports = Normalizer; 

