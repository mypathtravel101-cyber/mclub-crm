const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const db = new PrismaClient();

const PARENT_PRODUCTS = [
  { name: '日本物業投資', nameEn: 'Japan Property Investment', emoji: '🏘️', description: '為客戶提供日本優質物業投資機會，涵蓋東京、大阪等主要城市住宅及商業物業。專業團隊提供選址分析、貸款安排、物業管理一站式服務。', descriptionEn: 'Premium Japanese property investment opportunities in Tokyo, Osaka and major cities.', category: 'investment', priceMin: 3245000, priceMax: 3520000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
  { name: '聖多美公民計劃/日本高度人才套裝', nameEn: 'STP Citizenship Program / Japan HSP Package', emoji: '🇸🇹', description: '聖多美及普林西比投資入籍計劃，快速審批、免簽多國。非CRS管轄區，4代覆蓋。', descriptionEn: 'Sao Tome and Principe investment citizenship program.', category: 'immigration', priceMin: 330000, priceMax: 1000000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
  { name: 'NPC基金', nameEn: 'NPC Fund', emoji: '📈', description: 'NPC基金專注於新興市場及另類投資，為投資者提供多元化資產配置方案。', descriptionEn: 'NPC Fund focuses on emerging markets and alternative investments.', category: 'fund', priceMin: 100000, priceMax: 1560000, currency: 'HKD', commissionRate: 8, status: 'active' },
  { name: '家族信託', nameEn: 'Family Trust', emoji: '🏦', description: '為高淨值家族設立信託架構，實現資產保護、財富傳承及稅務優化。', descriptionEn: 'Establish trust structures for high-net-worth families.', category: 'trust', priceMin: 4500000, priceMax: 4500000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
  { name: '公司秘書服務', nameEn: 'Company Secretary Service', emoji: '📋', description: '提供專業公司秘書及合規服務，包括公司註冊、年審、會計記帳、稅務申報等。', descriptionEn: 'Professional company secretary and compliance services.', category: 'corporate', priceMin: 6000, priceMax: 45000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
  { name: '香港證監會牌照服務', nameEn: 'Hong Kong SFC License Services', emoji: '🏛️', description: '提供香港證監會（SFC）牌照申請及顧問服務，涵蓋1號、4號、6號、9號牌照類型。', descriptionEn: 'Hong Kong SFC license application and advisory services.', category: 'corporate', priceMin: 350000, priceMax: 400000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
  { name: '外匯風險建模服務', nameEn: 'Forex Risk Modeling Service', emoji: '📊', description: '專業外匯風險評估及建模服務，利用量化模型分析匯率風險敞口。', descriptionEn: 'Professional forex risk assessment and modeling service.', category: 'technology', priceMin: 10000, priceMax: 600000, currency: 'HKD', commissionRate: 40, commissionFixed: 0, status: 'active' },
  { name: 'MyPath AI', nameEn: 'MyPath AI', emoji: '📱', description: 'AI驅動的智能財富管理平台，為客戶提供個性化投資建議、風險評估及資產追蹤。', descriptionEn: 'AI-powered wealth management platform.', category: 'technology', priceMin: 0, priceMax: 0, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'coming_soon' },
  { name: '香港法律服務', nameEn: 'Hong Kong Legal Services', emoji: '⚖️', description: '提供全方位香港法律服務，包括商業訴訟、企業併購法律顧問、合約起草及審閱、知識產權保護、移民法律支援等。', descriptionEn: 'Comprehensive Hong Kong legal services.', category: 'legal', priceMin: 10000, priceMax: 500000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
  { name: '家族辦公室專業認可證書課程', nameEn: 'Family Office Professional Certification', emoji: '🎓', description: '專為家族辦公室從業人員設計的專業認可課程。', descriptionEn: 'Professional certification course for family office practitioners.', category: 'education', priceMin: 1980, priceMax: 1980, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
  { name: '樂天證券黃金CFD交易服務', nameEn: 'Rakuten Securities Gold CFD Trading Service', emoji: '🥇', description: '與樂天證券黃金合作提供的黃金差價合約（CFD）交易服務。', descriptionEn: 'Gold CFD trading service in partnership with Rakuten Securities Bullion.', category: 'investment', priceMin: 2000, priceMax: 100000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
];

const SUB_PRODUCTS = {
  '日本物業投資': [
    { name: '栖云8区画 A', nameEn: 'Seiun 8 Kukaku A', emoji: '🏘️', description: '栖云8区画 A型日本物業投資項目，位於優質地段，提供穩定租金回報及資本增值潛力。', descriptionEn: 'Seiun 8 Kukaku Type A property in premium location.', category: 'investment', priceMin: 3520000, priceMax: 3520000, currency: 'HKD', commissionRate: 0, commissionFixed: 112128, status: 'active' },
    { name: '栖云8区画 B', nameEn: 'Seiun 8 Kukaku B', emoji: '🏘️', description: '栖云8区画 B型日本物業投資項目，適合中型投資者，平衡租金收益與升值空間。', descriptionEn: 'Seiun 8 Kukaku Type B property for mid-scale investors.', category: 'investment', priceMin: 3245000, priceMax: 3245000, currency: 'HKD', commissionRate: 0, commissionFixed: 103368, status: 'active' },
    { name: '栖云8区画 C1', nameEn: 'Seiun 8 Kukaku C1', emoji: '🏘️', description: '栖云8区画 C1型高端日本物業投資項目，位於核心地段，提供卓越租金回報率。', descriptionEn: 'Seiun 8 Kukaku C1 premium property in core location.', category: 'investment', priceMin: 3355000, priceMax: 3355000, currency: 'HKD', commissionRate: 0, commissionFixed: 106872, status: 'active' },
    { name: '栖云8区画 C2', nameEn: 'Seiun 8 Kukaku C2', emoji: '🏘️', description: '栖云8区画 C2型高端日本物業投資項目，延續C系列優質選址標準。', descriptionEn: 'Seiun 8 Kukaku C2 premium property.', category: 'investment', priceMin: 3355000, priceMax: 3355000, currency: 'HKD', commissionRate: 0, commissionFixed: 106872, status: 'active' },
    { name: '栖云8区画 C3', nameEn: 'Seiun 8 Kukaku C3', emoji: '🏘️', description: '栖云8区画 C3型高端日本物業投資項目，精選黃金地段物業。', descriptionEn: 'Seiun 8 Kukaku C3 premium property in prime location.', category: 'investment', priceMin: 3355000, priceMax: 3355000, currency: 'HKD', commissionRate: 0, commissionFixed: 106872, status: 'active' },
    { name: '栖云8区画 C4', nameEn: 'Seiun 8 Kukaku C4', emoji: '🏘️', description: '栖云8区画 C4型高端日本物業投資項目，位於發展潛力區域。', descriptionEn: 'Seiun 8 Kukaku C4 premium property in high-growth area.', category: 'investment', priceMin: 3272500, priceMax: 3272500, currency: 'HKD', commissionRate: 0, commissionFixed: 104244, status: 'active' },
    { name: '栖云8区画 C5', nameEn: 'Seiun 8 Kukaku C5', emoji: '🏘️', description: '栖云8区画 C5型頂級日本物業投資項目，精選核心地段稀缺物業。', descriptionEn: 'Seiun 8 Kukaku C5 top-tier property in scarce core location.', category: 'investment', priceMin: 3410000, priceMax: 3410000, currency: 'HKD', commissionRate: 0, commissionFixed: 108624, status: 'active' },
  ],
  '聖多美公民計劃/日本高度人才套裝': [
    { name: '聖多美公民身份', nameEn: 'STP Citizenship', emoji: '🇸🇹', description: '聖多美及普林西比投資入籍計劃，快速審批、免簽多國。非CRS管轄區，4代覆蓋。', descriptionEn: 'Sao Tome and Principe investment citizenship program.', category: 'immigration', priceMin: 1000000, priceMax: 1000000, currency: 'HKD', commissionRate: 0, commissionFixed: 60000, status: 'active' },
    { name: '日本經營管理者簽/首次設定', nameEn: 'STP Japan Business Manager Visa Setup', emoji: '🇯🇵', description: '聖多美公民申請日本經營管理者簽證首次設定全套服務。', descriptionEn: 'Full setup service for STP citizens applying for Japan Business Manager visa.', category: 'immigration', priceMin: 150000, priceMax: 150000, currency: 'HKD', commissionRate: 0, commissionFixed: 40000, status: 'active' },
    { name: '經營管理者續簽', nameEn: 'STP Business Manager Visa Renewal', emoji: '🇯🇵', description: '日本經營管理者簽證續期及年度管理套裝。', descriptionEn: 'Japan Business Manager visa renewal and annual management package.', category: 'immigration', priceMin: 30000, priceMax: 30000, currency: 'HKD', commissionRate: 0, commissionFixed: 8000, status: 'active' },
    { name: '日本高度人才套裝/首次設定', nameEn: 'STP Japan Highly Skilled Professional Setup', emoji: '🇯🇵', description: '聖多美公民申請日本高度人才簽證全套服務，最快1年可申請永住。', descriptionEn: 'Full service for STP citizens applying for Japan HSP visa.', category: 'immigration', priceMin: 350000, priceMax: 350000, currency: 'HKD', commissionRate: 0, commissionFixed: 80000, status: 'active' },
    { name: '高度人才套裝', nameEn: 'STP Highly Skilled Professional Package', emoji: '🇯🇵', description: '日本高度人才簽證續期及年度管理套裝。', descriptionEn: 'Japan HSP visa renewal and annual management.', category: 'immigration', priceMin: 50000, priceMax: 50000, currency: 'HKD', commissionRate: 0, commissionFixed: 12000, status: 'active' },
  ],
  'NPC基金': [
    { name: 'NPC基金投資方案', nameEn: 'NPC Fund Investment Plan', emoji: '📈', description: 'NPC基金投資方案，提供靈活投資額度，由專業基金經理管理。', descriptionEn: 'NPC Fund investment plan with flexible investment amounts.', category: 'fund', priceMin: 100000, priceMax: 1560000, currency: 'HKD', commissionRate: 8, commissionFixed: 0, status: 'active' },
  ],
  '家族信託': [
    { name: '設立香港家族信託', nameEn: 'Set Up Hong Kong Family Trust', emoji: '🏦', description: '設立香港家族信託架構，實現資產保護、財富傳承及稅務優化。收費HK$4,500,000起，佣金另議。', descriptionEn: 'Set up a Hong Kong family trust structure. HK$4,500,000+, commission negotiable.', category: 'trust', priceMin: 4500000, priceMax: 4500000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
  ],
  '公司秘書服務': [
    { name: 'Damon Lewis 公司秘書服務', nameEn: 'Damon Lewis Company Secretary Service', emoji: '📋', description: 'Damon Lewis 專業公司秘書服務，提供公司年審、法定申報、董事會議安排等合規支援。', descriptionEn: 'Damon Lewis company secretary for annual returns, statutory filings.', category: 'corporate', priceMin: 6000, priceMax: 6000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
    { name: 'Damon Lewis 會計及稅務', nameEn: 'Damon Lewis Accounting & Tax', emoji: '📋', description: 'Damon Lewis 會計及稅務服務，提供專業記帳、稅務申報、財務報表編製。', descriptionEn: 'Damon Lewis accounting and tax services.', category: 'corporate', priceMin: 45000, priceMax: 45000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
    { name: 'Damon Lewis 公司成立與合規', nameEn: 'Damon Lewis Company Formation & Compliance', emoji: '📋', description: 'Damon Lewis 公司成立與合規服務，涵蓋香港及離岸公司註冊。', descriptionEn: 'Damon Lewis company formation and compliance services.', category: 'corporate', priceMin: 8800, priceMax: 8800, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
    { name: 'Damon Lewis 中小企融資顧問', nameEn: 'Damon Lewis SME Financing Advisory', emoji: '📋', description: 'Damon Lewis 中小企融資顧問服務，為中小企業提供融資策略規劃。', descriptionEn: 'Damon Lewis SME financing advisory.', category: 'corporate', priceMin: 20000, priceMax: 20000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
    { name: 'Damon Lewis BUD專項基金申請', nameEn: 'Damon Lewis BUD Fund Application', emoji: '📋', description: 'Damon Lewis BUD專項基金申請服務，協助企業申請品牌發展基金。', descriptionEn: 'Damon Lewis BUD Fund application service.', category: 'corporate', priceMin: 20000, priceMax: 20000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
    { name: 'Damon Lewis 貸款服務', nameEn: 'Damon Lewis Loan Services', emoji: '📋', description: 'Damon Lewis 貸款服務，提供商業貸款、企業融資及資金周轉方案。', descriptionEn: 'Damon Lewis loan services. Commission negotiable.', category: 'corporate', priceMin: 0, priceMax: 0, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
    { name: 'Damon Lewis Plan D.2 (公司秘書+會計稅務+公司成立)', nameEn: 'Damon Lewis Plan D.2 (Secretary+Accounting+Formation)', emoji: '📋', description: 'Damon Lewis Plan D.2 套裝，包含公司秘書、會計稅務、公司成立三大服務。', descriptionEn: 'Damon Lewis Plan D.2 package.', category: 'corporate', priceMin: 29800, priceMax: 29800, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
    { name: 'Damon Lewis Plan D.3 (公司秘書+公司成立+融資顧問+BUD基金)', nameEn: 'Damon Lewis Plan D.3 (Secretary+Formation+Financing+BUD)', emoji: '📋', description: 'Damon Lewis Plan D.3 套裝，包含四大服務。', descriptionEn: 'Damon Lewis Plan D.3 package with four services.', category: 'corporate', priceMin: 39998, priceMax: 39998, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
  ],
  '家族辦公室專業認可證書課程': [
    { name: '家族辦公室專業認可證書課程', nameEn: 'Family Office Professional Certification', emoji: '🎓', description: '專為家族辦公室從業人員設計的專業認可課程，涵蓋家族財富管理、投資策略、稅務規劃等核心模組。', descriptionEn: 'Professional certification course for family office practitioners.', category: 'education', priceMin: 1980, priceMax: 1980, currency: 'HKD', commissionRate: 0, commissionFixed: 600, status: 'active' },
  ],
  '樂天證券黃金CFD交易服務': [
    { name: 'Standard Gold CFD Trading Account', nameEn: 'Standard Gold CFD Trading Account', emoji: '🥇', description: '標準黃金CFD交易賬戶，最低開戶存款2,000港元，享受樂天證券黃金專業交易平台。', descriptionEn: 'Standard Gold CFD trading account with minimum HKD 2,000.', category: 'investment', priceMin: 2000, priceMax: 100000, currency: 'HKD', commissionRate: 0, commissionFixed: 0, commissionNegotiable: true, status: 'active' },
  ],
  '香港證監會牌照服務': [
    { name: 'Big 9 License Type 9', nameEn: 'Big 9 License Type 9', emoji: '🏛️', description: 'SFC Type 9 Asset Management License - Big 9 Package', descriptionEn: 'SFC Type 9 Asset Management License - Big 9 Package.', category: 'corporate', priceMin: 350000, priceMax: 350000, currency: 'HKD', commissionRate: 0, commissionFixed: 60000, commissionNegotiable: false, status: 'active' },
    { name: 'Big 4 & 9 License Type 4 + 9', nameEn: 'Big 4 & 9 License Type 4 + 9', emoji: '🏛️', description: 'SFC Type 4 + 9 Combined License - Big 4 & 9 Package', descriptionEn: 'SFC Type 4 + 9 Combined License - Big 4 & 9 Package.', category: 'corporate', priceMin: 400000, priceMax: 400000, currency: 'HKD', commissionRate: 0, commissionFixed: 60000, commissionNegotiable: false, status: 'active' },
  ],
  '外匯風險建模服務': [
    { name: 'VaR風險值計算服務', nameEn: 'Value at Risk (VaR) Calculation Service', emoji: '📊', description: '運用歷史模擬法、蒙地卡羅模擬及參數法計算投資組合VaR風險值，提供多幣種、多資產類別的風險量化分析。', descriptionEn: 'VaR calculation using historical simulation, Monte Carlo and parametric methods.', category: 'technology', priceMin: 50000, priceMax: 200000, currency: 'HKD', commissionRate: 40, commissionFixed: 0, status: 'active' },
    { name: '敏感性分析服務', nameEn: 'Sensitivity Analysis Service', emoji: '📊', description: '針對匯率、利率、商品價格等市場因子進行敏感性分析，識別及量化投資組合的風險敞口。', descriptionEn: 'Sensitivity analysis for FX, interest rate and commodity risk exposure.', category: 'technology', priceMin: 30000, priceMax: 150000, currency: 'HKD', commissionRate: 40, commissionFixed: 0, status: 'active' },
    { name: '情景模擬分析服務', nameEn: 'Scenario Simulation Analysis Service', emoji: '📊', description: '構建壓力測試及極端情景模型，模擬金融危機、匯率劇烈波動等情境下投資組合的表現及損失分布。', descriptionEn: 'Stress testing and extreme scenario modeling for portfolio performance.', category: 'technology', priceMin: 100000, priceMax: 600000, currency: 'HKD', commissionRate: 40, commissionFixed: 0, status: 'active' },
    { name: '壓力測試服務', nameEn: 'Stress Testing Service', emoji: '📊', description: '對外匯投資組合進行極端市場情景下的壓力測試，評估最大可能損失。', descriptionEn: 'Stress testing for FX portfolios under extreme market scenarios.', category: 'technology', priceMin: 40000, priceMax: 300000, currency: 'HKD', commissionRate: 40, commissionFixed: 0, status: 'active' },
    { name: '對沖策略設計及諮詢', nameEn: 'Hedging Strategy Design & Consulting', emoji: '📊', description: '根據客戶風險偏好及 exposures 設計定制化外匯對沖策略，包括衍生品選擇及執行方案。', descriptionEn: 'Customized FX hedging strategy design including derivative selection and execution.', category: 'technology', priceMin: 80000, priceMax: 500000, currency: 'HKD', commissionRate: 40, commissionFixed: 0, status: 'active' },
  ],
  '香港法律服務': [
    { name: '單方申請離婚（無爭議）', nameEn: 'Uncontested Divorce - Single Petitioner', emoji: '⚖️', description: '單方申請無爭議離婚，包含撰寫離婚呈請書、法庭文件準備及代表出庭。', category: 'legal-hk-divorce', priceMin: 38000, priceMax: 38000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '雙方共同申請離婚', nameEn: 'Joint Divorce Application', emoji: '⚖️', description: '雙方共同申請離婚，手續簡化，處理時間較短。', category: 'legal-hk-divorce', priceMin: 32000, priceMax: 32000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '離婚協議書撰寫', nameEn: 'Divorce Agreement Drafting', emoji: '⚖️', description: '撰寫離婚協議書，涵蓋財產分配、子女撫養權及贍養費安排。', category: 'legal-hk-divorce', priceMin: 8000, priceMax: 8000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '子女撫養權及探視安排', nameEn: 'Child Custody & Access Arrangement', emoji: '⚖️', description: '處理子女撫養權、探視權及監護權安排。', category: 'legal-hk-divorce', priceMin: 15000, priceMax: 25000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '贍養費申請及評估', nameEn: 'Alimony Application & Assessment', emoji: '⚖️', description: '贍養費金額評估、申請及法庭陳詞。', category: 'legal-hk-divorce', priceMin: 12000, priceMax: 20000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '財產分配及資產調查', nameEn: 'Asset Distribution & Investigation', emoji: '⚖️', description: '離婚財產分配方案、資產隱匿調查及法庭申請。', category: 'legal-hk-divorce', priceMin: 20000, priceMax: 50000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '臨時命令申請（禁制令/居住令）', nameEn: 'Interim Injunction & Residence Order', emoji: '⚖️', description: '申請臨時禁制令、居住令及保護令等緊急法庭命令。', category: 'legal-hk-divorce', priceMin: 10000, priceMax: 18000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '中港跨境離婚（香港訴訟）', nameEn: 'Cross-border HK-CN Divorce (HK Proceeding)', emoji: '⚖️', description: '透過香港法庭處理涉及內地因素的離婚案件。', category: 'legal-cn-divorce', priceMin: 50000, priceMax: 80000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '中港跨境離婚（內地訴訟）', nameEn: 'Cross-border HK-CN Divorce (CN Proceeding)', emoji: '⚖️', description: '透過內地法庭處理涉及香港因素的離婚案件。', category: 'legal-cn-divorce', priceMin: 40000, priceMax: 70000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '內地判決香港認可及登記', nameEn: 'CN Divorce Decree Recognition in HK', emoji: '⚖️', description: '申請將內地離婚判決在香港獲得認可及登記。', category: 'legal-cn-divorce', priceMin: 25000, priceMax: 35000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '香港判決內地認可及執行', nameEn: 'HK Divorce Decree Recognition in CN', emoji: '⚖️', description: '申請將香港離婚判決在內地獲得認可及執行。', category: 'legal-cn-divorce', priceMin: 30000, priceMax: 45000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '中港子女撫養權協調', nameEn: 'Cross-border Child Custody Coordination', emoji: '⚖️', description: '協調中港跨境子女撫養權、探視權及管轄權爭議。', category: 'legal-cn-divorce', priceMin: 25000, priceMax: 50000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '跨境財產追索及分割', nameEn: 'Cross-border Asset Recovery & Division', emoji: '⚖️', description: '中港跨境財產追索、隱藏資產調查及分割方案。', category: 'legal-cn-divorce', priceMin: 40000, priceMax: 100000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '中港離婚公證及文件認證', nameEn: 'Cross-border Divorce Notarization', emoji: '⚖️', description: '中港離婚相關文件公證、認證及翻譯服務。', category: 'legal-cn-divorce', priceMin: 5000, priceMax: 12000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '內地律師轉介及配合', nameEn: 'CN Lawyer Referral & Coordination', emoji: '⚖️', description: '轉介信譽良好之內地律師，並提供跨司法管轄區的法律配合。', category: 'legal-cn-options', priceMin: 10000, priceMax: 20000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '跨境資產調查（內地）', nameEn: 'Cross-border Asset Investigation (CN)', emoji: '⚖️', description: '委託內地合夥律師事務所調查配偶在內地的資產及投資。', category: 'legal-cn-options', priceMin: 20000, priceMax: 60000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '強制執行（跨境）', nameEn: 'Cross-border Enforcement', emoji: '⚖️', description: '跨境強制執行法庭判決，包括資產凍結及扣押。', category: 'legal-cn-options', priceMin: 30000, priceMax: 80000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '婚姻資產保護策劃', nameEn: 'Matrimonial Asset Protection Planning', emoji: '⚖️', description: '婚前及婚內資產保護策劃，包括信託及離岸架構建議。', category: 'legal-cn-options', priceMin: 15000, priceMax: 40000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '法庭聆訊代表（每次）', nameEn: 'Court Hearing Representation (per session)', emoji: '⚖️', description: '代表客戶出席法庭聆訊，包含準備陳詞及法庭文件。', category: 'legal-extra', priceMin: 5000, priceMax: 10000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '專家證人費用', nameEn: 'Expert Witness Fees', emoji: '⚖️', description: '安排及委託專家證人（如資產估值師、心理學家等）。', category: 'legal-extra', priceMin: 10000, priceMax: 30000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '文件翻譯及公證', nameEn: 'Document Translation & Notarization', emoji: '⚖️', description: '法律文件翻譯、公證及認證服務。', category: 'legal-extra', priceMin: 2000, priceMax: 8000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '加急處理附加費', nameEn: 'Expedited Processing Surcharge', emoji: '⚖️', description: '緊急案件加急處理，縮短正常處理時間。', category: 'legal-extra', priceMin: 5000, priceMax: 15000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '外地法庭代表（不含香港）', nameEn: 'Overseas Court Representation (excl. HK)', emoji: '⚖️', description: '代表客戶於香港以外地區的法庭出席聆訊。', category: 'legal-extra', priceMin: 15000, priceMax: 40000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '遺囑撰寫及見證', nameEn: 'Will Drafting & Witnessing', emoji: '⚖️', description: '撰寫個人遺囑並安排律師見證簽署。', category: 'legal-extract', priceMin: 5000, priceMax: 12000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '遺產承辦及管理', nameEn: 'Estate Administration & Probate', emoji: '⚖️', description: '遺產承辦、遺產管理及遺產稅申報。', category: 'legal-extract', priceMin: 30000, priceMax: 80000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '遺產爭訟', nameEn: 'Estate Litigation', emoji: '⚖️', description: '遺囑有效性爭議、遺產分配爭訟及受益人權益保護。', category: 'legal-extract', priceMin: 50000, priceMax: 150000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '持久授權書', nameEn: 'Enduring Power of Attorney (EPA)', emoji: '⚖️', description: '設立持久授權書，預先委任信任人士管理財務及個人事務。', category: 'legal-extract', priceMin: 8000, priceMax: 15000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '監護委員會申請', nameEn: 'Guardianship Board Application', emoji: '⚖️', description: '向監護委員會申請監護令及財務管理授權。', category: 'legal-extract', priceMin: 20000, priceMax: 50000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '民事訴訟代表（初級法院）', nameEn: 'Civil Litigation - District Court', emoji: '⚖️', description: '初級法院民事訴訟全權代表，包含起草訴狀及出庭辯護。', category: 'legal-represent', priceMin: 50000, priceMax: 200000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '民事訴訟代表（高等法院）', nameEn: 'Civil Litigation - High Court', emoji: '⚖️', description: '高等法院民事訴訟全權代表，適合較複雜及高額爭議。', category: 'legal-represent', priceMin: 100000, priceMax: 500000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '商業糾紛調解及仲裁', nameEn: 'Commercial Dispute Mediation & Arbitration', emoji: '⚖️', description: '商業合約糾紛的調解及仲裁服務。', category: 'legal-represent', priceMin: 30000, priceMax: 150000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '企業合併收購法律顧問', nameEn: 'M&A Legal Advisory', emoji: '⚖️', description: '企業併購、收購及資產重組全流程法律顧問服務。', category: 'legal-represent', priceMin: 100000, priceMax: 500000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '合約審查及起草', nameEn: 'Contract Review & Drafting', emoji: '⚖️', description: '各類商業合約的審查、修訂及起草。', category: 'legal-represent', priceMin: 10000, priceMax: 80000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '知識產權註冊及維權', nameEn: 'IP Registration & Enforcement', emoji: '⚖️', description: '商標、專利、版權註冊及侵權維權服務。', category: 'legal-represent', priceMin: 20000, priceMax: 200000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '勞資糾紛及僱傭爭議', nameEn: 'Employment Disputes & Labour Issues', emoji: '⚖️', description: '處理勞資糾紛、不合理解僱索償及僱傭合約爭議。', category: 'legal-represent', priceMin: 15000, priceMax: 80000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '土地糾紛及業權爭議', nameEn: 'Land Disputes & Title Disputes', emoji: '⚖️', description: '處理土地業權爭議、地契糾紛及強制拍賣申請。', category: 'legal-represent', priceMin: 40000, priceMax: 200000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '移民法律顧問及上訴', nameEn: 'Immigration Legal Advisory & Appeals', emoji: '⚖️', description: '香港入境事務處拒絕入境申請的上訴、司法覆核及法律顧問。', category: 'legal-represent', priceMin: 15000, priceMax: 60000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '刑事辯護（裁判法院）', nameEn: 'Criminal Defence - Magistrates Court', emoji: '⚖️', description: '裁判法院刑事案件辯護，包含保釋申請及審訊代表。', category: 'legal-criminal', priceMin: 20000, priceMax: 80000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '刑事辯護（區域法院）', nameEn: 'Criminal Defence - District Court', emoji: '⚖️', description: '區域法院刑事案件辯護，適合較嚴重罪行。', category: 'legal-criminal', priceMin: 50000, priceMax: 200000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '刑事上訴', nameEn: 'Criminal Appeal', emoji: '⚖️', description: '刑事案件上訴申請及代表。', category: 'legal-criminal', priceMin: 50000, priceMax: 300000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
    { name: '刑事法律諮詢及保釋申請', nameEn: 'Criminal Legal Consultation & Bail', emoji: '⚖️', description: '刑事案件初步法律諮詢及保釋申請服務。', category: 'legal-criminal', priceMin: 5000, priceMax: 20000, currency: 'HKD', commissionNegotiable: true, status: 'active' },
  ],
};

const SAMPLE_USERS = [
  { email: 'admin@mclub.com', name: 'Admin', role: 'admin', password: 'demo123' },
  { email: 'chan@mclub.com', name: '陳志明', role: 'director', password: 'demo123' },
  { email: 'lee@mclub.com', name: '李美琪', role: 'director', password: 'demo123' },
  { email: 'wang@mclub.com', name: '王大偉', role: 'director', password: 'demo123' },
  { email: 'staff@mclub.com', name: '張小華', role: 'staff', password: 'demo123' },
  { email: 'lau@mclub.com', name: '劉德華', role: 'director', password: 'demo123' },
  { email: 'wong@mclub.com', name: '黃曉明', role: 'staff', password: 'demo123' },
];

const SAMPLE_CUSTOMERS = [
  { name: '張偉豪', email: 'waiho@example.com', phone: '+852 9123 4567', company: '豐盛投資有限公司', nationality: 'HK', status: 'active' },
  { name: '林美玲', email: 'meiling@example.com', phone: '+852 9234 5678', company: 'Atlantic Group', nationality: 'US', status: 'active' },
  { name: '吳建國', email: 'jianguo@example.com', phone: '+86 138 0000 1111', company: '上海恆通集團', nationality: 'CN', status: 'active' },
  { name: '陳雅婷', email: 'yating@example.com', phone: '+886 912 345 678', company: 'Taiwan Fintech Co.', nationality: 'TW', status: 'prospect' },
  { name: 'David Lin', email: 'david@example.com', phone: '+1 415 555 0123', company: 'Silicon Valley Capital', nationality: 'US', status: 'active' },
];

async function seed() {
  console.log('Seeding database...');

  const users = [];
  for (const u of SAMPLE_USERS) {
    const hashedPassword = await bcrypt.hash(u.password, 10);
    const user = await db.user.create({ data: { email: u.email, name: u.name, role: u.role, password: hashedPassword } });
    users.push(user);
  }
  console.log('Created ' + users.length + ' users');

  // Create parent products
  const parentProducts = [];
  for (const p of PARENT_PRODUCTS) {
    const product = await db.product.create({ data: p });
    parentProducts.push(product);
  }
  console.log('Created ' + parentProducts.length + ' parent products');

  // Create sub-products (children)
  let subCount = 0;
  for (const parent of parentProducts) {
    const children = SUB_PRODUCTS[parent.name];
    if (children) {
      for (const child of children) {
        await db.product.create({ data: { ...child, parentId: parent.id } });
        subCount++;
      }
    }
  }
  console.log('Created ' + subCount + ' sub-products');

  const customers = [];
  for (const c of SAMPLE_CUSTOMERS) {
    const customer = await db.customer.create({ data: { ...c, referrerId: users[1].id } });
    customers.push(customer);
  }
  console.log('Created ' + customers.length + ' customers');

  // Orders reference parent product indices
  const orderData = [
    { customerIdx: 0, productIdx: 0, directorIdx: 1, status: 'completed', amount: 3355000, currency: 'HKD', notes: '栖云8区画 C1' },
    { customerIdx: 1, productIdx: 2, directorIdx: 1, status: 'completed', amount: 5000000, currency: 'HKD', notes: 'NPC基金投資' },
    { customerIdx: 2, productIdx: 1, directorIdx: 2, status: 'processing', amount: 200000, currency: 'USD', notes: '聖多美投資入籍申請' },
    { customerIdx: 3, productIdx: 3, directorIdx: 1, status: 'processing', amount: 4500000, currency: 'HKD', notes: '離岸信託設立' },
    { customerIdx: 4, productIdx: 5, directorIdx: 2, status: 'pending', amount: 380000, currency: 'HKD', notes: 'SFC 9號牌照申請' },
    { customerIdx: 0, productIdx: 7, directorIdx: 1, status: 'completed', amount: 12000, currency: 'HKD', notes: 'MyPath AI 年度訂閱' },
    { customerIdx: 1, productIdx: 9, directorIdx: 1, status: 'processing', amount: 1980, currency: 'HKD', notes: '家族辦公室認可證書課程' },
  ];

  for (const o of orderData) {
    const product = parentProducts[o.productIdx];
    const commissionAmount = o.amount * (product.commissionRate / 100);
    const order = await db.order.create({
      data: {
        customerId: customers[o.customerIdx].id,
        productId: product.id,
        agentId: users[o.directorIdx].id,
        status: o.status,
        amount: o.amount,
        currency: o.currency,
        commission: commissionAmount,
        notes: o.notes,
      },
    });
    if (o.status === 'completed') {
      await db.commission.create({
        data: { agentId: users[o.directorIdx].id, orderId: order.id, amount: commissionAmount, currency: o.currency, status: 'paid', paidAt: new Date() },
      });
    } else if (o.status === 'processing') {
      await db.commission.create({
        data: { agentId: users[o.directorIdx].id, orderId: order.id, amount: commissionAmount, currency: o.currency, status: 'pending' },
      });
    }
  }
  console.log('Created orders and commissions');

  const eventData = [
    { title: '日本物業投資講座 2026', description: '深入探討日本大阪物業投資機會，6%租金保證回報分析', type: 'seminar', date: '2026-07-15T14:00:00Z', location: '香港中環金融中心8樓', maxAttendees: 50, status: 'upcoming' },
    { title: 'NPC基金季度報告會', description: '第二季度基金表現回顧及下季度投資策略展望', type: 'meeting', date: '2026-07-20T10:00:00Z', location: '線上會議 (Zoom)', maxAttendees: 100, status: 'upcoming' },
    { title: '家族信託入門工作坊', description: '為高淨值客戶介紹信託架構設立流程及稅務優化策略', type: 'workshop', date: '2026-06-28T09:00:00Z', location: '香港金鐘道88號', maxAttendees: 30, status: 'completed' },
  ];
  for (const e of eventData) {
    const event = await db.event.create({ data: e });
    await db.eventParticipant.create({ data: { eventId: event.id, userId: users[1].id, status: 'registered' } });
    await db.eventParticipant.create({ data: { eventId: event.id, userId: users[2].id, status: 'registered' } });
  }
  console.log('Created events');

  await db.notice.createMany({ data: [
    { title: '系統升級通知', content: 'MCLUB CRM已升級至v3.0版本，新增JWT認證、分頁功能及客戶詳情頁面。', category: 'announcement', targetRoles: 'admin,director', authorId: users[0].id, isPinned: true, isActive: true },
    { title: '夏季投資論壇報名開放', content: 'MCLUB 2026夏季投資論壇現已接受報名，名額有限，先到先得。', category: 'announcement', targetRoles: 'admin,director', authorId: users[0].id, isPinned: false, isActive: true },
    { title: '合規政策更新', content: '請所有總監務必閱讀最新的KYC/AML合規政策，於2026年7月1日前完成培訓。', category: 'policy', targetRoles: 'director', authorId: users[0].id, isPinned: true, isActive: true },
  ]});
  console.log('Created notices');

  await db.notification.createMany({ data: [
    { userId: users[1].id, title: '新訂單通知', message: '張偉豪的日本物業訂單已完成處理', type: 'success' },
    { userId: users[2].id, title: '活動提醒', message: '日本物業投資講座將於7月15日舉行', type: 'info' },
    { userId: users[1].id, title: '佣金已到帳', message: 'NPC基金訂單佣金 HK$400,000 已入帳', type: 'success' },
    { userId: users[3].id, title: '新客戶推薦', message: 'David Lin已被添加為潛在客戶', type: 'info' },
  ]});
  console.log('Created notifications');

  const totalProducts = await db.product.count();
  const subProducts = await db.product.count({ where: { parentId: { not: null } } });
  console.log('Seed completed! Total products: ' + totalProducts + ' (parents: ' + (totalProducts - subProducts) + ', subs: ' + subProducts + ')');
  await db.$disconnect();
}

seed().catch(e => { console.error('Seed failed:', e.message); process.exit(1); });