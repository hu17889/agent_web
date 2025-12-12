

exports.calRate = async (data, targetActions = []) => {
    // 确定需要处理的数据：如果targetActions为空则全部处理，否则处理包含在targetActions中的数据
    const processedData = targetActions.length === 0 
        ? data 
        : data.filter(item => targetActions.includes(item.action));

    // 确定不需要处理的数据：如果targetActions为空则没有未处理数据，否则取不在targetActions中的数据
    const unprocessedData = targetActions.length === 0 
        ? [] 
        : data.filter(item => !targetActions.includes(item.action));

	// 1. 按(date, action)组合分组（使用`date_action`作为联合键）
    const groupedByDateAction = processedData.reduce((groups, item) => {
        // 生成联合键（格式：date_action，如"2023-10-01_buy"）
        const key = `${item.date}_${item.action}`;
        if (!groups[key]) {
            groups[key] = {
                date: item.date,
                action: item.action,
                items: [] // 存储当前(date, action)下的所有数据
            };
        }
        groups[key].items.push(item);
        return groups;
    }, {});

    // 2. 处理每个(date, action)分组，合并同类型的涨跌数据
    const processedResult = Object.values(groupedByDateAction).map(group => {
        const { date, action, items } = group;
        const typeMap = {}; // 按基础类型（港股/美股）存储数据
        
        items.forEach(item => {
            const [baseType, trend] = item.curve_name.split('_'); // 分割为基础类型和趋势
            if (!typeMap[baseType]) {
                typeMap[baseType] = { date, action }; // 继承当前分组的date和action
            }
            // 存储涨跌对应的total_value（转为数字）
            typeMap[baseType][trend] = Number(item.total_value) || 0;
        });
        
        // 生成合并后的数组（每个基础类型一条数据）
        return Object.values(typeMap).map(item => ({
            date: item.date,
            action: item.action,
            curve_name: Object.keys(typeMap).find(key => typeMap[key] === item), // 基础类型（港股/美股）
            total_value: item.上涨 && item.下跌 
                ? (item.上涨 / item.下跌).toFixed(4) 
                : null // 缺少数据时为null
        }));
    }).flat(); // 展平为一维数组
    return [...processedResult, ...unprocessedData];
};


