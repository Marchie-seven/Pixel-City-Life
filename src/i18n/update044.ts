export const update044 = `
ops.outstanding|请先偿清经营贷款再拆除。|Repay the operating loan before demolition.
finance.loan|未还经营贷款|Outstanding operating loans
ops.request|申请 {n} 金币|Request {n}g
ops.estimate|预计 {days} 天 · 欠薪 {debt} · 工资 {wages} · 原料净采购 {inputs} · 饲料净采购 {feed} · 维护 {upkeep} · 周转金 {reserve} · 已抵库存 {stored} 份 · 现金 {balance} · 缺口 {gap}|{days} days · arrears {debt} · payroll {wages} · net inputs {inputs} · net feed {feed} · upkeep {upkeep} · reserve {reserve} · stock used {stored} · cash {balance} · shortfall {gap}
ops.arrears|欠薪清偿后才能继续招聘。|Settle back pay before hiring.
ops.payShort|工资预算不足。|Insufficient payroll budget.
ops.noInput|原料、种子或饲料不足，放贷不能补充实物。|Missing supplies, seeds or feed. Funding alone cannot replace stock.
ops.partial|授信内申请 {n} 金币，尚差 {left} 金币，无法覆盖整个周期。|Request {n}g within credit. Another {left}g is needed for the full cycle.
ops.ceiling|资金缺口超过本期剩余授信。|Shortfall exceeds remaining credit.
ops.treasury|国库资金不足。|Insufficient treasury funds.
ops.today|今日已放款或结清，次日重算。|Loan updated today. Review tomorrow.
ops.declined|今日已拒绝，次日重算。|Declined today. Review tomorrow.
ops.approve|批准贷款|Approve loan
ops.reject|拒绝申请|Decline request
ops.contract|第 {day} 天起累计借入 {n} 金币，待还 {left} 金币。|Total borrowed {n} since day {day}. Outstanding principal {left}.
ops.limit|可贷 {n} 金币。次日起先付工资，保留周转金后每天最多偿还约四分之一营业收入。|Limit {n}. From tomorrow, repay up to about a quarter of receipts after wages and cash reserves.
ops.payments|还款明细|Repayments
ops.repaid|第 {day} 天偿还 {n} 金币|Day {day} · paid {n}
ops.pause|暂停生产|Pause production
ops.resume|恢复生产|Resume production
ops.history|近期离岗记录|Recent previous roles
ops.until|第 {day} 天离岗|Left on day {day}
ops.idle|连续无工时 {days} 天|Days without work · {days}
ops.locked|手动锁定|Manual lock
ops.off|自主管理关闭|Autonomy off
ops.regular|正常作息|Regular schedule
ops.short|短期待工|Between shifts
ops.seeking|正在求职|Seeking work
v042.reason.idle|连续十天没有有效工作，转入有需求的岗位。|Moved to an opening after ten idle days.
ops.width|宽度|Width
ops.tiles|{n} 格|{n} wide
ops.roadPlans|道路|Roads
ops.routeLength|路径长 {n} 格 · 按实际铺设面积计价|Length {n} tiles · billed by area
ops.widthHint|两格向右铺，三格居中，木桥单格。|Two extends right, three is centered. Bridges stay narrow.
ops.widen|道路加宽|Widen road
ops.side|沿已通车道路拖动，点击切换左右侧。桥面保持原宽。|Drag along an open road. Switch sides here. Bridges stay narrow.
ops.left|左侧|Left
ops.right|右侧|Right
ops.bad|请沿连续道路拖动至少两格，避开建筑、岩石及水面，或切换另一侧。|Follow an existing road for at least two tiles. Avoid buildings, rocks and water or switch sides.
district.kind.housing|私人住宅区|Private housing
district.kind.livestock|畜牧区|Pasture
living.role.herder|饲养员|Herder
living.work.herder|在畜牧区饲喂家畜、储备饲料并收集畜产品。|Feeds animals, stores feed and gathers produce.
panel.animal|动物信息|Animal details
p.animal|动物信息|Animal details
life.deer|鹿|Deer
life.rabbit|兔子|Rabbit
life.boar|野猪|Boar
life.cow|牛|Cow
life.sheep|羊|Sheep
life.chicken|鸡|Chicken
life.pig|猪|Pig
life.days|天|days
life.young|幼年|Young
life.adult|成年|Adult
life.old|老年|Old
life.health|健康|Health
life.hunger|饥饿|Hunger
life.roam|漫游|Roaming
life.rest|休息|Resting
life.graze|觅食|Foraging
life.breed|繁殖冷却|Breeding cooldown
life.unfit|条件不足|Not eligible
life.ready|已就绪|Ready
life.full|食物充足|Fed
life.empty|缺粮|Hungry
life.warm|已取暖|Heated
life.chill|缺燃料|Cold
life.mild|无需取暖|No heating needed
life.title|民生与畜牧 · 库存及最近日结|Supplies & livestock · stock and last settlement
life.stock|食品库存|Food stocks
life.made|食品产量|Food made
life.used|食品消耗（含转饲料）|Food used incl. feed orders
life.imports|食品购入|Food imports
life.exports|食品外销|Food exports
life.delta|昨日库存净变化|Last stock change
life.other|运输及其他调整|Transit and other adjustments
life.net|产耗差额|Production less usage
life.wood|燃料库存（木材）|Fuel stock (wood)
life.heat|取暖消耗|Heating use
life.feed|饲料库存|Stored feed
life.fed|饲料消耗|Feed eaten
life.spent|生活开销|Living expenses
life.wild|野生动物|Wild animals
life.herd|家畜|Livestock
life.products|畜产品产量|Livestock output
life.hungry|缺粮人数|Hungry
life.cold|缺燃料人数|Cold
life.short|缺饲料设施|Short of feed
life.cost|饲料支出|Feed costs
life.low|饲料不足|Feed shortage
life.done|已照料|Tended
life.wait|等待照料|Awaiting care
life.closed|农庄冬休，库存照常供应。|Winter fallow. Stored food remains on sale.
life.open|农庄生产季|Growing season
life.fish|鲜鱼库存|Fresh fish
life.caught|捕捞量|Daily catch
life.meals|已用餐人数|Residents fed
life.rations|居民食用份数|Rations eaten
life.mealCosts|食品实付|Household food payments
district.kind.fishing|渔业区|Fishing waters
fish.invalid|渔业区须包含可捕鱼水面，不能与其他用途的区域重叠。|Include fishable water and avoid overlap with other zone types.
fish.zoneHint|可框选水面和岸地，至少保留一格可捕鱼水面。|Include open water and optional shore land. Keep at least one fishable tile.
fish.zone|鱼群 {count}/{limit} · 沿岸设施 {sites} · 渔民 {workers}|Fish {count}/{limit} · Sites {sites} · Fishers {workers}
fish.bank|在陆地建造，留出能走到渔业区水边的岸地。码头最多走 2 格，小屋 5 格。|Build on land with a walkable bank beside fishing waters within 2 steps for piers or 5 for cottages.
fish.crossing|木桥仅限直跨河流，最多 16 格，请从陆地拖至对岸。|Drag straight from bank to bank across a river, up to 16 tiles.
fish.bridge|拖建河流木桥|Plan timber bridge
living.role.fisher|渔民|Fisher
living.work.fisher|前往渔业区岸边捕鱼，将鲜鱼送回仓库。|Fish from shore and deliver the catch to storage.
life.site|请在畜牧区临路建造，周围至少留四格可用草地。|Build by a road inside a pasture with four open grass tiles.
district.kind.publicHousing|政府住宅区|Public housing
living.budget|工资预算不足或单位仍有欠薪，暂缓招聘。|Hiring suspended due to arrears or a limited payroll budget.
finance.zoning|私人住宅区由居民委托建设，政府住宅区仅允许公共住宅。|Residents commission private homes. Public housing districts require public funding.
finance.title|财政与经营明细|Public and business accounts
finance.rules|收支取最近结算，余额及人数为当前值。国库代收营业款、代付维护费，划拨到单位的资金只在国库记一次支出。经营损益按营业额减维护和实发工资计算，两表不可相加。欠薪和经营贷款分别列出，借还款不计入营业利润。|Flows show the last settlement. Balances and staff are current. The treasury collects sales, covers upkeep and books transfers once. Operating results subtract upkeep and wages paid from sales. Do not add these views. Wage debt and loans are separate. Principal transfers do not affect profit.
finance.public|政府财政|Treasury
finance.city|全城就业与经营单位|City employment and operations
finance.legacy|旧账或原单位|Legacy or former employer
finance.cash|财政储备|Treasury cash
finance.income|收入|Income
finance.cost|支出|Expenses
finance.net|盈亏|Net
finance.publicDebt|政府负债（欠薪）|Public debt (arrears)
finance.debt|当前欠薪|Debt (arrears)
finance.history|历史累计欠薪|Lifetime unpaid accruals
finance.funds|单位资金|Operating funds
finance.wages|已付工资|Wages paid
finance.startup|启动拨款|Startup funding
finance.transfer|收到划拨（含启动款）|Transfers incl. startup
finance.hired|已聘人数|Employed
finance.idle|未就业|Unemployed
finance.seats|岗位总数|Total positions
finance.capacity|基础工资可负担岗|Affordable base-rate jobs
finance.extra|可新增岗|Affordable openings
finance.shift|预算排班 · 当日最多 {minutes} 分钟|Budgeted shift · up to {minutes} minutes today
finance.skip|跳过任职动画|Skip appointment film
alpha.edition|{version} · 河谷铁路|{version} · Valley Railways
alpha.allPlans|全部建筑|All buildings
alpha.townPlans|城镇建筑|Town buildings
alpha.officeGate|就任{title}后开放|Requires appointment as {title}
alpha.scoreGate|繁荣度 {current} / {score}|Prosperity {current} / {score}
v042.wageSource|每 360 分钟实际劳动计一个日薪，每级培训加薪 10%。公共岗位由国库支付，经营岗位以本单位收入的 85% 为限，私人施工从预付款计薪。未付工资结转。|360 work minutes earn a day’s base pay plus 10% per training level. Public jobs draw on the treasury, businesses use up to 85% of site receipts and private crews draw on prepaid fees. Arrears carry over.
house.shortages|{count} 名居民缺少口粮或燃料，满意度下降。|{count} residents lacked food or fuel and lost satisfaction.
house.client|委托人 · {name}|Client · {name}
house.overview|家庭经济 · 最近结算与住房现状|Households · Last settlement and current housing
house.unemployed|失业人数|Unemployed
house.balance|居民总存款|Total savings
finance.entry|经济与财政|Economy & finance
house.owed|当前欠薪|Outstanding wages
house.payroll|当日实发工资|Total wages paid
house.publicPay|国库 → 公职|Treasury → staff
house.sitePay|经营收入 → 雇员|Sites → workers
house.privatePay|委托款 → 工人|Escrow → crew
house.spending|居民生活支出|Household spending
house.average|住宅均价|Mean home value
house.vacant|空置住宅|Vacant houses
house.sales|累计购房|Homes sold
house.receipts|累计售房款 → 国库|Home sales → treasury
house.orders|私人在建|Private works
house.offer|挂牌|Listed
house.book|培训 {level} 级 · 生活储备 {reserve} · 最近收支|Training {level} · Reserve {reserve} · Transactions
house.title|名下住宅|Owned home
house.day|第 {day} 天|Day {day}
house.wage|工资到账|Payroll
house.food|口粮|Food
house.goods|日用品与加餐|Supplies and snacks
house.purchase|购买住宅|Home purchase
house.commission|委托施工|Construction order
house.refund|退款或补偿|Refund or compensation
lab.jobs|待业与自主就业|Job matching
lab.payday|发薪前夕与储蓄|Payroll and savings
lab.poor|预算不足 · 米拉|Insufficient funds · Mira
lab.buyer|即将购房 · 米拉|Ready to purchase · Mira
lab.commission|委托建房 · 诺拉|Private commission · Nora
lab.shortage|住房满员与迁入|Full housing and migration
lab.stageGate|市长晋升 · 待实施干道维护|City mayor · road maintenance pending
lab.economy100|家庭经济压力测试|Household benchmark
lab.economy500|家庭经济压力测试|Household benchmark
lab.economy1000|家庭经济压力测试|Household benchmark
living.rankGoal.stage|聚落等级|Settlement stage
dev.tab.quick|快速测试|Quick tests
lab.fisheries|渔业区与码头施工|Fishing waters and pier project
lab.start|初始村庄|Starting village
lab.village|成熟村庄|Established village
lab.streets|城镇街区|Town streets
lab.town|繁荣小镇|Thriving town
lab.city|成熟城市|Established city
lab.stress|大型城市|Large city
lab.score99|繁荣度 99，实施第三项政策|99 prosperity · enact a third policy
lab.office|镇长晋升差 1 件区域贸易|Mayor · trade one more unit
lab.paving|干道维护差 1 治理点|Road maintenance · one point short
lab.pause|暂停模拟|Pause simulation
lab.resume|继续模拟|Resume simulation
lab.step|单步 1 分钟|Step one minute
lab.hint|加载替换当前测试进度，请先保存快照。快照仅保存游戏数据，加载后清除测试覆盖。导入前请填写新名称。|Loading replaces the test session. Save a snapshot first. Snapshots store game data only and clear overrides on load. Name imports before choosing a file.
lab.seed|地图种子|Map seed
lab.load|加载场景|Load scenario
lab.restore|恢复初始状态|Restore baseline
lab.name|快照名称|Snapshot name
lab.create|创建快照|Create snapshot
lab.import|导入快照|Import snapshot
lab.open|读取快照|Load snapshot
lab.export|导出快照|Export snapshot
lab.remove|删除快照|Delete snapshot
lab.score|繁荣度 · 实际 {actual} / 生效 {score}|Prosperity · actual {actual} / effective {score}
lab.apply|覆盖繁荣度|Override prosperity
lab.clear|恢复实际值|Use actual score
lab.grant|启用政策及前置政策|Enable policy and dependencies
lab.gates|主线、阶段、政策和晋升条件|Story, stages, policies and promotion
lab.queue|施工及研究队列|Construction and research queues
lab.direct|施工人数|Crew size
lab.people|居民 · 日薪 / 实发 / 存款 · 住房 · 寻路步数 · 任务|Residents · rate / paid / savings · home · route steps · task
lab.failed|操作失败，请检查快照名称是否重复、文件格式、种子或浏览器存储。|Check for duplicate names, invalid archive, seed or browser storage.
path.prior|先提交「{name}」|Turn in “{name}” first
path.policyScore|施政 {score}/5 · 已实施 {count} 项|Policy score {score}/5 · {count} active
path.stock|口粮满分需 {goal} 份，当前 {food} 份。|Full supply score requires {goal} food. Current stock is {food}.
path.study|人口已满且阶段所需科技点不足。此时完成每日任务可额外获得 1 科技点。|At the cap and short of research points for the next stage. Turn in a daily quest for one extra research point.
path.missing|尚缺 · {list}|Missing · {list}
path.build|蓝图需要达到{stage}。请到城镇大厅查看聚落突破条件，建筑须完工才计入。|Reach {stage} to unlock this blueprint. See Town Hall for stage requirements. Finish construction to count it.
path.trade|区域贸易进出口按件累计。用道路把非仓储设施接到集市或仓库，再申请晋升。|Each regional import or export unit counts. Link other facilities to a market or warehouse by road before applying.
path.policies|政策没有直接科技门槛。施政每项 2 分，最多 5 分。每日任务也可补充治理点。|Policies have no direct technology gate. Each active policy scores 2 up to 5. Daily quests also earn governance points.
path.formula|各项分别向下取整后求和。施政每项 2 分，3 项封顶。产业统计今天和昨天的产量，交通按已建道路和联网设施计分。|Each factor rounds down separately. Three policies cap the policy score. Output covers today and yesterday. Roads and connected sites count toward transport.
`
