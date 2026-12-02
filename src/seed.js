const groups = [
  ['新能源与绿色发展', [
    ['近年来，中国不断加大对新能源技术的研发投入。', 'In recent years, China has continuously increased investment in the research and development of new energy technologies.', '研发投入 = investment in research and development'],
    ['太阳能和风能是两种重要的可再生能源，在减少碳排放方面发挥着重要作用。', 'Solar energy and wind energy are two important forms of renewable energy that play a significant role in reducing carbon emissions.', '可再生能源 = renewable energy；减少碳排放 = reduce carbon emissions'],
    ['随着储能技术的不断进步，可再生能源的利用效率得到了显著提高。', 'With the continuous development of energy storage technology, the efficiency of renewable energy utilization has improved significantly.', '储能技术 = energy storage technology；利用效率 = utilization efficiency'],
    ['中国正在积极推动能源结构转型，以实现绿色低碳发展。', 'China is actively promoting the transformation of its energy structure in order to achieve green and low-carbon development.', '能源结构转型 = transformation of the energy structure'],
    ['新能源汽车的普及不仅减少了对传统能源的依赖，也有助于改善城市空气质量。', 'The widespread use of new energy vehicles not only reduces dependence on traditional energy sources but also helps improve urban air quality.', '普及 = widespread use；依赖 = dependence on；空气质量 = air quality'],
  ]],
  ['智能制造与科技创新', [
    ['近年来，人工智能和机器人技术在工业生产中得到了广泛应用。', 'In recent years, artificial intelligence and robotics have been widely applied in industrial production.', '广泛应用 = be widely applied；工业生产 = industrial production'],
    ['智能制造能够显著提高生产效率，降低生产成本。', 'Intelligent manufacturing can significantly improve production efficiency and reduce production costs.', '生产效率 = production efficiency；生产成本 = production costs'],
    ['科技创新是推动产业升级和经济高质量发展的重要动力。', 'Technological innovation is an important driving force behind industrial upgrading and high-quality economic development.', '推动产业升级 = drive industrial upgrading；动力 = driving force'],
    ['中国不断加大研发投入，努力突破关键核心技术。', 'China continues to increase investment in research and development in an effort to make breakthroughs in key technologies.', '研发投入 = investment in research and development；关键核心技术 = key technologies'],
    ['数字化转型不仅改变了传统生产方式，也为企业创造了新的发展机遇。', 'Digital transformation has not only changed traditional methods of production but also created new opportunities for businesses.', '数字化转型 = digital transformation；发展机遇 = development opportunities'],
  ]],
  ['农业现代化与乡村振兴', [
    ['农业现代化对于保障国家粮食安全具有重要意义。', 'Agricultural modernization is of great importance in ensuring national food security.', '具有重要意义 = be of great importance；粮食安全 = food security'],
    ['随着农业机械化水平的提高，农民能够更加高效地进行农业生产。', 'With the improvement of agricultural mechanization, farmers can carry out agricultural production more efficiently.', '机械化水平 = level of mechanization；高效地 = efficiently'],
    ['无人机和智能设备正在被广泛应用于农业生产。', 'Drones and intelligent equipment are being widely used in agricultural production.', '无人机 = drones；被广泛应用 = be widely used'],
    ['乡村振兴不仅有助于提高农民收入，也能促进城乡协调发展。', "Rural revitalization not only helps increase farmers' incomes but also promotes coordinated development between urban and rural areas.", "提高农民收入 = increase farmers' incomes；城乡协调发展 = coordinated urban-rural development"],
    ['保护耕地和提高粮食产量对于保障国家粮食安全至关重要。', 'Protecting cultivated land and increasing grain production are essential to ensuring national food security.', '耕地 = cultivated land；粮食产量 = grain production；至关重要 = be essential to'],
  ]],
  ['医疗健康与养老服务', [
    ['随着人口老龄化的加剧，社会对养老服务的需求不断增加。', 'With the aging of the population, the demand for elderly care services continues to increase.', '人口老龄化 = population aging；需求 = demand'],
    ['政府正在采取措施完善养老服务体系，为老年人提供更好的照顾。', 'The government is taking measures to improve the elderly care system and provide better care for older people.', '采取措施 = take measures；养老服务体系 = elderly care system'],
    ['人工智能技术正在医疗领域发挥越来越重要的作用。', 'Artificial intelligence is playing an increasingly important role in the field of healthcare.', '医疗领域 = the field of healthcare；越来越重要 = increasingly important'],
    ['远程医疗能够帮助偏远地区的居民获得更加便捷的医疗服务。', 'Telemedicine enables residents in remote areas to gain easier access to medical services.', '远程医疗 = telemedicine；偏远地区 = remote areas；获得医疗服务 = gain access to medical services'],
    ['提高公共卫生服务水平有助于改善人民的生活质量。', "Improving the quality of public health services helps improve people's quality of life.", '公共卫生服务 = public health services；生活质量 = quality of life'],
  ]],
  ['文化遗产与文化旅游', [
    ['中国拥有悠久的历史和丰富的文化遗产。', 'China has a long history and a rich cultural heritage.', '悠久的历史 = a long history；文化遗产 = cultural heritage'],
    ['保护文化遗产对于传承中华优秀传统文化具有重要意义。', "Preserving cultural heritage is of great importance for passing down China's excellent traditional culture.", '保护 = preserve；传承 = pass down'],
    ['中国的传统工艺和民俗吸引了越来越多的外国游客。', 'Traditional Chinese craftsmanship and folk customs are attracting an increasing number of foreign tourists.', '传统工艺 = traditional craftsmanship；民俗 = folk customs'],
    ['随着互联网的发展，传统文化能够通过数字平台传播到世界各地。', 'With the development of the Internet, traditional culture can be spread around the world through digital platforms.', '数字平台 = digital platforms；传播到世界各地 = spread around the world'],
    ['文化旅游不仅促进了当地经济发展，也加强了不同国家之间的文化交流。', 'Cultural tourism not only promotes local economic development but also strengthens cultural exchanges between different countries.', '当地经济 = local economy；文化交流 = cultural exchanges'],
  ]],
]

export const seed = groups.flatMap(([topic, rows], group) =>
  rows.map(([zh, en, notes], index) => ({
    id: `seed-${group + 1}-${index + 1}`, zh, en, topic, notes,
  })),
)
