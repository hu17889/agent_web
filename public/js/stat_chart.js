function processDataForColorMap(data, existingColorMap, getRandomColor) {
    if (!data || !Array.isArray(data) || data.length === 0) {
        console.warn('No data received or data is not an array');
        return {}; // 无数据时返回空对象
    }

    // 按 curve_name 分组
    const groupedData = {};
    data.forEach(item => {
        if (!groupedData[item.curve_name]) {
            groupedData[item.curve_name] = [];
        }
        groupedData[item.curve_name].push(item);
    });

    // 生成需要新增的颜色映射（仅包含现有映射中没有的 curve_name）
    const newColorMap = {};
    Object.keys(groupedData).forEach(curve_name => {
        if (!existingColorMap[curve_name]) {
            newColorMap[curve_name] = getRandomColor();
        }
    });

    return newColorMap; // 返回新增的颜色映射
}
// 定义一个函数用于从后端获取数据并绘制图表
async function drawChart(data, canvasId, colorMap) {
    try {
        //const response = await fetch(dataUrl);
        //const data = await response.json();

        if (!data || !Array.isArray(data) || data.length === 0) {
            console.warn('No data received or data is not an array');
            return; // 如果 data 为空或不是数组，则返回
        }

        // 处理数据，按 curve_name 分组
        const groupedData = {};
        data.forEach(item => {
            if (!groupedData[item.curve_name]) {
                groupedData[item.curve_name] = [];
            }
            groupedData[item.curve_name].push(item);
        });
        //console.log('Grouped Data:', groupedData); // 添加调试信息

        // 获取所有日期，确保所有曲线使用相同的 x 轴标签
        const allDates = Array.from(new Set(data.map(item => item.date))).sort();

        // 创建 datasets
        const datasets = Object.keys(groupedData).map(curve_name => {
            const values = allDates.map(date => {
                const item = groupedData[curve_name].find(item => item.date === date);
                return item ? item.total_value : null; // 如果没有对应日期的数据，则用 null 表示
            });

            return {
                label: curve_name,
                data: values,
                fill: false,
                borderColor: colorMap[curve_name], // 使用颜色映射
                tension: 0.1 // 可选：使线条稍微平滑一些
            };
        });

        const ctx = document.getElementById(canvasId).getContext('2d');
        if (!ctx) {
            console.error(`Canvas element with id ${canvasId} not found`);
            return;
        }

        const chartData = {
            labels: allDates,
            datasets: datasets
        };
        console.log('Chart Data:', chartData); // 添加调试信息

        const myChart = new Chart(ctx, {
            type: 'line',
            data: chartData,
            options: {
                scales: {
                    y: {
                        beginAtZero: true
                    }
                },
                maintainAspectRatio: false, // 确保图表不保持宽高比
                responsive: false, // 开启响应式（跟随容器大小）
                layout: {
                    padding: {
                        left: 10,
                        right: 10,
                        top: 10,
                        bottom: 10
                    }
                },
                plugins: {
                    legend: {
                        labels: {
                            usePointStyle: true, // 使用点样式
                            boxWidth: 10, // 设置图例项的宽度
                            generateLabels: function (chart) {
                                const defaultGenerateLabels = Chart.defaults.plugins.legend.labels.generateLabels;
                                const labels = defaultGenerateLabels.call(this, chart);

                                labels.forEach((label, index) => {
                                    label.fillStyle = label.strokeStyle; // 将填充颜色设置为边框颜色
                                    label.lineWidth = 0; // 设置边框宽度为 0
                                });

                                return labels;
                            }
                        }
                    },
                    tooltip: {
                        mode: 'index', // 指定工具提示模式为 'index'，这样可以显示同一索引下的所有数据点
                        intersect: false, // 不需要精确点击数据点，只要在某个索引上即可显示
                        callbacks: {
                            title: function(tooltipItem, data) {
                                return tooltipItem[0].label;
                            },
                            label: function(tooltipItem, data) {
                                return `${tooltipItem.dataset.label}: ${tooltipItem.raw}\n`;
                            },
                            labelColor: function(tooltipItem, chart) {
                                return {
                                    borderColor: tooltipItem.dataset.borderColor,
                                    backgroundColor: tooltipItem.dataset.borderColor,
                                    borderWidth: 1,
                                    borderDash: [],
                                    borderDashOffset: 0.0
                                };
                            },
                            labelTextColor: function(tooltipItem, chart) {
                                return 'white'; // 设置文本颜色
                            }
                        },
                        displayColors: true, // 显示颜色
                        boxWidth: 10, // 设置方块宽度
                        boxHeight: 10 // 设置方块高度
                    }
                }

            }
        });

    } catch (error) {
        console.error('Error fetching data or drawing chart', error);
    }
}

// 辅助函数：生成随机颜色
function getRandomColor() {
    const letters = '0123456789ABCDEF';
    let color = '#';
    for (let i = 0; i < 6; i++) {
        color += letters[Math.floor(Math.random() * 16)];
    }
    return color;
}








