const diff = require('diff');

/**
 * 删除字符串中的所有空行，将中文标点替换为英文标点，保留所有空格
 * @param {string} text - 输入的文本字符串
 * @returns {string} 处理后的文本字符串
 * @throws {Error} 输入非字符串时抛出错误
 */
function processText(text) {
  if (typeof text !== 'string') {
    throw new Error('输入必须是字符串类型');
  }

  const punctuationMap = {
    '。': '.', '，': ',', '！': '!', '？': '?', '：': ':', '；': ';',
    '（': '(', '）': ')', '【': '[', '】': ']', '“': '"', '”': '"',
    '‘': "'", '’': "'", '《': '<', '》': '>', '、': '/', '￥': '$',
    '％': '%', '—': '-', '…': '...', '·': '.', '～': '~'
  };

  const punctuationRegex = new RegExp(Object.keys(punctuationMap).join('|'), 'g');
  const withEnglishPunctuation = text.replace(punctuationRegex, match => punctuationMap[match]);
  
  const lines = withEnglishPunctuation.split(/\r?\n/);
  const nonEmptyLines = lines.filter(line => line.trim() !== '');
  
  return nonEmptyLines.join('\n');
}

/**
 * 修复样式符号成对问题（确保~~和`都是成对出现）
 * @param {string} str - 处理后的文本
 * @returns {string} 修复后的文本
 */
function fixPairedSymbols(str) {
  // 修复删除线~~
  let tildeCount = (str.match(/~~/g) || []).length;
  if (tildeCount % 2 !== 0) {
    // 奇数个~~时，在末尾补一个~~（优先保证成对，避免渲染异常）
    str += '~~';
  }

  // 修复行内代码`
  let backtickCount = (str.match(/`/g) || []).length;
  if (backtickCount % 2 !== 0) {
    str += '`';
  }

  return str;
}

/**
 * 按行处理diff，避免跨字段/跨行的样式符号错位
 * @param {string} oldMd - 历史markdown文本
 * @param {string} newMd - 新的markdown文本
 * @returns {string} 处理后的markdown文本
 */
function diffMarkdownWithStyle(oldMdPre, newMdPre) {
  // 边界处理
  if (typeof oldMdPre !== 'string' || typeof newMdPre !== 'string') {
    return newMdPre || '';
  }
  if (oldMdPre === '' && newMdPre === '') return '';
  if (!oldMdPre || !newMdPre) {
    return fixPairedSymbols(newMdPre || '');
  }

  // 预处理文本
  const oldMd = processText(oldMdPre);
  const newMd = processText(newMdPre);

  // 按行分割，逐行处理diff（核心优化：避免跨行样式错位）
  const oldLines = oldMd.split(/\r?\n/);
  const newLines = newMd.split(/\r?\n/);
  const processedLines = [];

  // 遍历所有行（取最长的行数，兼容行数量不一致的情况）
  const maxLines = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < maxLines; i++) {
    const oldLine = oldLines[i] || '';
    const newLine = newLines[i] || '';

    // 对单行做字符级diff
    const lineDiff = diff.diffChars(oldLine, newLine);
    const mergedDiff = [];

    // 合并单行内连续的同类型片段
    for (const part of lineDiff) {
      if (mergedDiff.length === 0) {
        mergedDiff.push(part);
        continue;
      }
      const last = mergedDiff[mergedDiff.length - 1];
      if (part.added === last.added && part.removed === last.removed) {
        mergedDiff[mergedDiff.length - 1] = {
          ...last,
          value: last.value + part.value
        };
      } else {
        mergedDiff.push(part);
      }
    }

    // 为单行内的diff片段添加样式
    let processedLine = mergedDiff.map(part => {
      if (part.added) return `\`${part.value}\``;
      if (part.removed) return `~~${part.value}~~`;
      return part.value;
    }).join('');

    // 修复单行内的样式符号成对问题
    processedLine = fixPairedSymbols(processedLine);
    processedLines.push(processedLine);
  }

  // 拼接所有行，返回最终结果
  const finalResult = processedLines.join('\n');
  // 最终全局校验一次符号成对
  return fixPairedSymbols(finalResult);
}

// 测试你提供的案例
if (require.main === module) {
  // 模拟旧文本（包含第7、11行的原始内容）
  const oldMd = `1. 2026-03-01,北京市昌平区温泉花园-B区,空,申报个人所得税
2. 空,北京市昌平区温泉花园-B区,空,带二三斤红枣回家
3. 空,北京市昌平区温泉花园-B区,我,去买菜
4. 空,北京市昌平区温泉花园-B区,我,做汽车保养
5. 每月十日,北京市昌平区温泉花园-B区,空,交社保
6. 2026-01-16,北京市昌平区温泉花园-B区,空,买火车票
7. 空,北京市昌平区温泉花园-B区,添添,练习表达自行车的轮子没气了需要用打气筒打气
8. 空,北京市昌平区温泉花园-B区,添添,练习表达屋里太黑了应该把灯打开
9. 空,北京市昌平区温泉花园-B区,添添,练习表达手指甲太长了要用指甲刀剪指甲
10. 空,北京市昌平区温泉花园-B区,添添,练习表达想吃好吃的可以跟妈妈要
11. 空,北京市昌平区温泉花园-B区,添添,提升注意力和眼神关注`;

  // 模拟新文本（第7行内容删除，第11行内容删除）
  const newMd = `1. 2026-03-01,北京市昌平区温泉花园-B区,空,申报个人所得税
2. 空,北京市昌平区温泉花园-B区,空,带二三斤红枣回家
3. 空,北京市昌平区温泉花园-B区,我,去买菜
4. 空,北京市昌平区温泉花园-B区,我,做汽车保养
5. 每月十日,北京市昌平区温泉花园-B区,空,交社保
6. 2026-01-16,北京市昌平区温泉花园-B区,空,买火车票
7. 空,北京市昌平区温泉花园-B区,添添,
8. 空,北京市昌平区温泉花园-B区,添添,练习表达屋里太黑了应该把灯打开
9. 空,北京市昌平区温泉花园-B区,添添,练习表达手指甲太长了要用指甲刀剪指甲
10. 空,北京市昌平区温泉花园-B区,添添,练习表达想吃好吃的可以跟妈妈要
11. 空,北京市昌平区温泉花园-B区,添添,`;

  // 执行diff处理
  const result = diffMarkdownWithStyle(oldMd, newMd);
  console.log('修复后的处理结果：\n', result);
}

module.exports = { diffMarkdownWithStyle };