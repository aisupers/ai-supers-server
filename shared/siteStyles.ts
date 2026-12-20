export type ThemeStyle = {
    key: string;
    name: string;
    mood: string;
    bestFor: string;
    dark?: boolean;
    layout?: "center" | "editorial" | "split";
    swatch: [
        string,
        string,
        string
    ];
};
export const THEME_STYLES: ThemeStyle[] = [
    { key: "coffee", name: "暖褐咖啡", mood: "温厚，手冲店的木头气", bestFor: "咖啡 / 食品 / 烘焙", layout: "split", swatch: ["#F4ECE0", "#A46239", "#FBF6EC"] },
    { key: "campus", name: "学院蓝", mood: "清爽、可信，像好用的教务系统", bestFor: "在线课程 / 训练营", swatch: ["#F5F7FC", "#4770DD", "#FFFFFF"] },
    { key: "atelier", name: "工坊赭", mood: "手作的材料感", bestFor: "手作 / 工艺教学", layout: "split", swatch: ["#F3EBDD", "#A65E3C", "#FBF5EA"] },
    { key: "bloom", name: "新芽绿", mood: "轻盈，有生长感", bestFor: "成长教育 / 健康", swatch: ["#F5FBF8", "#2FA98C", "#FFFFFF"] },
    { key: "console", name: "控制台墨蓝", mood: "安静、精密，像一台稳的仪器", bestFor: "SaaS / 工具 / 后台", swatch: ["#FBFBFD", "#23308A", "#FFFFFF"] },
    { key: "meridian", name: "子午金", mood: "稳重，有分量的商务感", bestFor: "商业咨询 / 企业服务", layout: "editorial", swatch: ["#F4F1EA", "#C9A227", "#FFFFFF"] },
    { key: "counsel", name: "律所深蓝", mood: "克制、专业，值得托付", bestFor: "法律 / 财税 / 审计", layout: "editorial", swatch: ["#EDE8DF", "#1F3A5F", "#F7F3EB"] },
    { key: "serene", name: "静谧灰绿", mood: "柔和，有呼吸感", bestFor: "心理 / 疗愈 / 教练", swatch: ["#F1EBE0", "#6E8B74", "#F8F4EC"] },
    { key: "vogue", name: "黑白时装", mood: "冷峻克制，全靠版面说话", bestFor: "服饰 / 设计 / 买手店", layout: "editorial", swatch: ["#F5F3EF", "#141414", "#FFFFFF"] },
    { key: "kiln", name: "窑土棕", mood: "粗陶的质地", bestFor: "陶艺 / 文创 / 手作电商", layout: "split", swatch: ["#EFE7D8", "#7A5C3E", "#F7F1E4"] },
    { key: "ink", name: "水墨宣纸", mood: "中式留白，书卷气", bestFor: "国学 / 书法 / 茶道", layout: "editorial", swatch: ["#F6F3EC", "#2B2B28", "#FCFAF5"] },
    { key: "cinnabar", name: "朱砂红", mood: "喜庆，有中国年味", bestFor: "节庆 / 礼品 / 老字号", layout: "editorial", swatch: ["#FBF3EE", "#B23A2E", "#FFFFFF"] },
    { key: "celadon", name: "青瓷", mood: "温润东方，清淡", bestFor: "茶 / 瓷器 / 养生", layout: "editorial", swatch: ["#F2F5F1", "#567D6C", "#FAFCF9"] },
    { key: "indigo-night", name: "靛夜", mood: "深色、专注，夜里也不刺眼", bestFor: "开发者 / 数据 / 极客", dark: true, swatch: ["#12141C", "#7C8CFF", "#1A1D28"] },
    { key: "carbon", name: "碳黑", mood: "硬朗，工业感", bestFor: "制造 / 汽车 / 器械", dark: true, swatch: ["#141414", "#E2B33C", "#1C1C1C"] },
    { key: "aurora", name: "极光紫", mood: "前沿，带点科技的浪漫", bestFor: "AI / 科技 / 新品发布", swatch: ["#FAF8FF", "#6D49E0", "#FFFFFF"] },
    { key: "citrus", name: "柑橘橙", mood: "热闹，有食欲", bestFor: "餐饮 / 生鲜 / 零售", layout: "split", swatch: ["#FFF8F0", "#E8762C", "#FFFFFF"] },
    { key: "mint", name: "薄荷", mood: "干净轻快，无负担", bestFor: "健身 / 轻食 / 健康管理", layout: "split", swatch: ["#F4FBFA", "#17A89A", "#FFFFFF"] },
    { key: "rose", name: "玫瑰", mood: "柔美，有温度", bestFor: "美业 / 花艺 / 婚礼", layout: "split", swatch: ["#FFF7F8", "#C14F75", "#FFFFFF"] },
    { key: "sand", name: "沙丘", mood: "干燥、辽阔、安静", bestFor: "旅行 / 户外 / 民宿", layout: "split", swatch: ["#F7F2EA", "#B9915E", "#FDFAF4"] },
    { key: "forest", name: "深林", mood: "沉静可靠，有年轮感", bestFor: "自然 / 农业 / 户外", layout: "split", swatch: ["#F3F6F1", "#2F6B3D", "#FFFFFF"] },
    { key: "ocean", name: "海蓝", mood: "开阔干净，有信任感", bestFor: "医疗 / 金融 / 保险", swatch: ["#F4F9FD", "#1C6FA8", "#FFFFFF"] },
    { key: "slate", name: "石板灰", mood: "中性克制，什么行业都不出错", bestFor: "通用 / 企业官网", swatch: ["#F7F8F9", "#3D4752", "#FFFFFF"] },
    { key: "noir", name: "夜巴黎", mood: "低调奢华的夜色", bestFor: "高端零售 / 酒吧 / 俱乐部", dark: true, layout: "editorial", swatch: ["#161314", "#C8A96B", "#1F1A1C"] },
    { key: "paper", name: "纸本", mood: "像一本排版讲究的书", bestFor: "出版 / 写作 / 专栏", layout: "editorial", swatch: ["#FBFAF7", "#3A3A38", "#FFFFFF"] },
    { key: "blueprint", name: "蓝图", mood: "图纸感，精确", bestFor: "建筑 / 工程 / 设计事务所", layout: "editorial", swatch: ["#F2F5F8", "#2C5C8F", "#FFFFFF"] },
    { key: "terminal", name: "终端绿", mood: "极客，命令行的干脆", bestFor: "开发工具 / 技术博客", dark: true, swatch: ["#0D1117", "#3FB950", "#161B22"] },
    { key: "peach", name: "蜜桃", mood: "亲切年轻，有社群感", bestFor: "社群 / 亲子 / 生活方式", layout: "split", swatch: ["#FFF9F5", "#E8825E", "#FFFFFF"] },
    { key: "lavender", name: "薰衣草", mood: "安静疗愈，有距离感的温柔", bestFor: "冥想 / 睡眠 / 心理", layout: "split", swatch: ["#F9F7FD", "#7E6BB5", "#FFFFFF"] },
    { key: "steel", name: "冷钢", mood: "干练，无废话", bestFor: "B2B / 物流 / 供应链", swatch: ["#F5F6F8", "#4A5B6E", "#FFFFFF"] },
    { key: "ivory", name: "象牙金", mood: "温暖，高级", bestFor: "品牌官网 / 高端服务 / 咨询", dark: false, layout: "editorial", swatch: ["#F2ECDF", "#C9A227", "#14161C"] },
    { key: "goldleaf", name: "金墨", mood: "隆重，典藏感", bestFor: "珠宝 / 收藏 / 高端定制", dark: true, layout: "editorial", swatch: ["#141210", "#C7A24A", "#1D1A17"] },
    { key: "spring", name: "早春", mood: "清新，有希望", bestFor: "教育 / 公益 / 非营利", layout: "split", swatch: ["#F6FAF3", "#5B9E3F", "#FFFFFF"] },
];
export function findStyle(key: string): ThemeStyle | undefined {
    return THEME_STYLES.find((s) => s.key === key);
}
