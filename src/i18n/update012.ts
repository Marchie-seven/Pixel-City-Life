export const update012 = `
clock.paused|时间已暂停|Time paused
clock.running|时间流速 {speed}×|Time speed {speed}×
clock.resume|恢复 {speed}×|Resume {speed}×
clock.hint|空格键暂停，或恢复之前的倍速|Space pauses or resumes the previous speed
feedback.resumeToSleep|请先恢复时间，再睡到早上。|Resume time before sleeping until morning.
quest.track|追踪|Track
quest.untrack|取消追踪|Stop tracking
quest.tracking|正在追踪|Tracking
quest.locate|在地图上定位|Locate on map
quest.returnTo|回去找{name}提交任务。|Return to {name} to turn in this quest.
quest.turnIn|提交并领取奖励|Turn in and claim reward
quest.ready|可以提交|Ready to turn in
quest.decline|暂不接取|Decline for now
quest.view|查看任务进度|View quest progress
quest.rewards|任务奖励|Rewards
quest.resourcesReward|物品 {amount}|Items {amount}
quest.friendReward|{name}好感度 {amount}|{name} friendship {amount}
quest.giveMore|前往日志查看任务详情。|Open the journal for quest details.
quest.noMarker|这个任务没有固定地点。|This objective has no fixed location.
quest.freeTracking|在日志中选择一个任务即可追踪。|Pick a quest in your journal to start tracking.
quest.readyJournal|目标已达成，可在日志中领奖。|Objectives met. Claim the reward in the journal.
quest.noFixedHint|无固定地点 · 查看完成方法|No fixed location · View instructions
quest.submitOnMap|去找提交人|Find the quest giver
marker.area|目标区域|Objective area
marker.garden|起始菜地|Starter garden
marker.distance|{count} 格|{count} tiles
marker.arrow|{name} · 距离 {distance}|{name} · {distance} away
marker.legend|任务目标|Quest target
method.till|装备锄头（2），点击附近没有建筑或杂物的空地。|Equip the hoe (2) and click clear soil within reach.
method.plant|先开垦土地，然后在背包选择当季种子。按 3，点击空耕地播种。|Till first, equip an in-season seed from your backpack, then plant it with tool 3.
method.water|按 4 装备浇水壶，点击当天还没湿润的耕地。雨天会自动浇水。|Use the watering can (4) on a dry bed. Rain waters crops automatically.
method.harvest|作物在清晨按已浇水的天数生长。成熟后按 5，用镰刀收获。|Water at least once each day. At ripeness, use the sickle (5) to harvest.
method.build|按 B 打开蓝图，用金币与建材在合适的空地上建造。|Open blueprints (B), then place a building on clear ground with enough gold and materials.
method.upgrade|在蓝图里选「管理建筑」，点击符合类型的现有建筑并支付升级费用。|Choose Manage buildings from blueprints, select a matching building, then pay for its upgrade.
method.trade|靠近集市摊位，空手按 E 打开交易。买入或卖出指定数量。|Approach a market stall with empty hands and press E. Buy or sell the required quantity.
method.visit|前往标记处。靠近目标邻居后，空手按 E 交谈。|Follow the marker and press E with empty hands near the named neighbour.
method.explore|走进还没去过的地图区域。按 M 打开全图，阴影区还未探索。|Walk into undiscovered sectors. Press M and look for shaded areas on the world map.
method.gather|在野外采集指定资源。使用与资源相对应的工具。|Gather the requested resource outdoors with the matching tool.
method.wood|按 6 装备斧头，靠近并点击任意可砍伐的树木。|Equip the axe (6), approach any harvestable tree, and click it.
method.stone|按 7 装备十字镐，靠近并点击可开采的岩石。|Equip the pickaxe (7), approach a mineable boulder, and click it.
method.events|打开河谷消息，查看正在发生的事件并作出选择。|Open Valley news and choose a response to an active event.
method.population|准备空住房、岗位和口粮，并维持满意度。打开城镇大厅查看下次结算预测。|Provide vacant housing, jobs and food, and keep residents satisfied. Check Town Hall’s next settlement estimate.
method.gold|把农产品卖给集市，或通过经营建筑增加每日净收入。|Sell produce at the market or build businesses to improve daily income.
method.stock|从集市购买、野外采集或通过建筑生产指定物资，留在背包中。|Buy, gather or produce the requested goods and keep them in your inventory.
town.next|下一阶段|Next stage
town.max|已达到最高发展阶段。|You’ve reached the highest settlement stage.
town.stageState|{current} / {goal}|{current} / {goal}
town.remaining|还差 {count}|{count} remaining
town.met|已满足|Met
town.population|居民|Residents
town.buildings|计入评估的建筑|Qualifying buildings
town.gold|金库余额|Treasury balance
town.satisfaction|当前满意度|Current satisfaction
town.unlocks|升阶解锁|Unlocked at this stage
town.perk.none|基础经营|Basic settlement services
town.perk.warehouse|仓库可扩充背包容量|Warehouses expand inventory capacity
town.perk.market|集市解锁 25 和 50 件批量交易|Markets offer 25- and 50-item batches
town.perk.clinic|医院提供收费休养|Hospitals offer paid recovery
town.perk.hall|市政厅提供每周补助|Town halls offer a weekly grant
town.migration|居民迁入|Moving in
town.migrationRule|邻近村镇的居民在每日结算时考虑迁入。需要空住房、空岗位和足够的口粮，且结算后的满意度至少为 {goal}%。部分随机事件也可能带来居民。|Neighbours from nearby villages consider moving in at daily settlement. They need free housing, jobs and provisions, plus at least {goal}% satisfaction after settlement. Some events may also bring residents.
town.freeHomes|空住房|Vacant housing
town.freeJobs|空岗 / 总岗位|Vacancies / jobs
town.provisions|口粮 / 结算所需|Provisions / required
town.expectedMood|结算后满意度|Projected satisfaction
town.arrivals|按当前情况，预计下次结算会迁入 {count} 人。|At the current rate, {count} people should move in at the next settlement.
town.blocked|当前有条件未满足，预计下次结算不会迁入。|Some conditions are unmet. No arrivals are expected at the next settlement.
town.block.housing|住房已满|No vacant housing
town.block.jobs|没有空余岗位|No vacant jobs
town.block.food|口粮不够每日消耗|Insufficient provisions
town.block.satisfaction|结算后的满意度低于迁入门槛|Projected satisfaction is below the minimum
advisor.title|发展顾问|Town adviser
advisor.housing|增加住房容量。建木屋，或升级现有住宅。|Add housing capacity. Build a cottage or upgrade an existing home.
advisor.jobs|增加空岗。建集市、农庄，或建已解锁的工坊。|Add vacancies. Build a market, farmstead, or an unlocked workshop.
advisor.food|还缺 {missing} 份口粮。可到集市购买，或用农庄增加日常生产。|Add {missing} more provisions. Buy them at a market or use farmsteads to increase production.
advisor.satisfaction|建公园或已解锁的公共设施，并保证口粮与岗位。目标满意度为 {goal}%。|Build a park or other unlocked amenities and maintain provisions and jobs. Aim for {goal}% satisfaction.
advisor.budget|打开账本检查维护费。卖掉积压的农产品，或在有工人的地区增加经营建筑。|Check upkeep in the ledger. Sell surplus crops or add businesses where you have workers.
advisor.wood|建{building}需要 {count} 份木材。用斧头砍树，或在集市购买。|You need {count} wood for {building}. Chop trees or buy wood at the market.
advisor.buildings|还需要 {count} 栋计入评估的建筑。可建住宅、商业或公共设施，道路不计数。|Add {count} qualifying buildings. Homes, businesses and public facilities count; paths do not.
advisor.wait|当前条件足够迁入 {count} 人。等到下一次每日结算后再检查人口。|Conditions support {count} arrivals. Check population after the next daily settlement.
advisor.clear|当前没有需要优先解决的发展瓶颈。|There are no urgent development bottlenecks.
advisor.build|打开蓝图|Open blueprints
advisor.ledger|打开账本|Open ledger
advisor.help|查看玩法|View help
notice.title|河谷信箱|Valley inbox
notice.empty|还没有城镇通知。新消息会保留在这里。|No town notices yet. New updates will be kept here.
notice.migration|有 {count} 位新居民搬进了城镇。|{count} new residents moved into town.
notice.stage|城镇升为{stage}。|Your town advanced to {stage}.
notice.unlocks|新蓝图：{names}|New blueprints: {names}
notice.quest|已完成{name}并领取奖励。|Completed {name} and claimed its reward.
notice.ready|{name}的目标已达成，可以提交。|{name} is ready to turn in.
notice.ripe|有 {count} 格{name}成熟了。|{count} plots of {name} are ripe.
notice.food|城镇口粮不足，每日应备至少 {count} 份。|Provisions ran short. Keep at least {count} on hand for settlement.
notice.workshops|有 {count} 栋生产建筑缺少原料。|{count} production buildings ran out of input materials.
notice.supplies|建造或生产物资不足。查看背包和集市补给。|Supplies are low for construction or production. Check your inventory and the market.
notice.unpaid|金库未能支付维护费，建筑完好度下降。|The treasury could not cover upkeep. Buildings lost condition.
notice.deficit|每日经营收入低于维护费，差额为 {amount}。|Operating income fell short of upkeep by {amount}.
notice.event|新事件：{name}。|New event: {name}.
notice.open|查看城镇通知|View town notices
tutorial.title|河谷入门|Getting started
tutorial.progress|第 {step} / {total} 步|Step {step} of {total}
tutorial.hide|收起教程|Hide tutorial
tutorial.stepHelp|查看这一步的帮助|Help with this step
tutorial.reopen|显示玩法提示|Show gameplay tips
tutorial.skip|跳过教程|Skip tutorial
tutorial.restart|重新开始教程|Restart tutorial
tutorial.done|已完成河谷入门。|Your valley tutorial is complete.
tutorial.walk|走几步|Take a walk
tutorial.walkHint|用 WASD 或方向键走过几个格子。|Walk a few tiles with WASD or the arrow keys.
tutorial.talk|认识一位邻居|Meet a neighbour
tutorial.talkHint|选空手（1），走到邻居旁，看到名字后按 E。|Equip empty hands (1), approach a neighbour and press E when a name appears.
tutorial.gather|收集建材|Gather materials
tutorial.gatherHint|用斧头（6）在树林边砍树，或用十字镐（7）采石。|Chop a tree (6) or mine a boulder (7) near the trail.
tutorial.till|开垦一块地|Prepare a bed
tutorial.tillHint|拿锄头（2）点击菜园里一块没有种植的空地。|Equip the hoe (2) and click a clear, untilled tile in the garden.
tutorial.plant|种下第一颗种子|Plant a seed
tutorial.plantHint|按 3，点击已开垦的格子。可在背包里更换种子。|Press 3 and click the tilled tile. You can choose other seeds in the backpack.
tutorial.water|给作物浇水|Water the crop
tutorial.waterHint|按 4 给土壤浇水。等次日后依天气决定是否再浇。|Use the watering can (4). Water again the next day if it hasn’t rained.
tutorial.harvest|收获作物|Harvest a crop
tutorial.harvestHint|保持每日浇水，或在小屋休息来跨日。成熟后按 5 收获，也可试收菜园中已成熟的芜菁。|Water daily or sleep in the cottage to advance a day. Harvest with 5 when ripe, or try the ripe turnips in the starter garden.
tutorial.sell|出售商品|Sell a good
tutorial.sellHint|到集市摊位旁空手按 E，切换「卖出」并出售一件商品。|Interact with a market stall, switch to Sell and sell one good.
tutorial.build|建一栋建筑|Place a building
tutorial.buildHint|按 B 选择蓝图，找一块不与地物重叠的空地放置。|Press B, choose a blueprint and place it clear of terrain obstacles.
tutorial.town|打开城镇大厅|Visit Town Hall
tutorial.townHint|查看住房、岗位和满意度，以及能推动下一次迁入的建议。|Review housing, jobs, satisfaction and concrete suggestions for welcoming residents.
help.controls|基本操作|Controls
help.farming|耕种与采集|Farming and gathering
help.trade|集市与经济|Markets and finance
help.tradeText|走到集市摊位旁，空手按 E。可买种子和物资，出售收成与其他可交易物品。账本显示每日收入、支出和库存。|Stand near a market and press E with empty hands. Buy seeds and supplies or sell harvests and goods. The ledger records daily income, expenses and stock.
help.building|建筑与发展|Building and development
help.buildingText|建造需要金币、材料和合适的地块。在蓝图里进入管理模式可升级、修理、拆除建筑。城镇大厅显示住房、岗位、口粮、满意度和下一阶段升级条件。|Construction needs gold, materials and clear ground. Manage buildings from the blueprint panel to upgrade, repair or remove them. Town Hall shows housing, jobs, food, satisfaction and promotion requirements.
help.quests|任务和地图|Quests and navigation
help.questsText|头顶感叹号的邻居有可接取任务，问号表示可以提交。可从任务标题追踪，有固定目标时会在地图标记。无固定目标时，日志会列出完成方法。|An exclamation mark indicates a quest offer and a question mark means a turn-in is ready. Track from the quest title; fixed targets appear on the map, and other objectives show instructions.
help.time|时间与生活|Time and daily life
help.timeText|暂停会停止日程、作物生长与每日结算。可以继续查看菜单或走动。恢复时间后才能休息并跨日。邻近村镇的居民会在每日结算时根据住房、岗位、口粮与满意度决定是否迁入。|Pausing stops schedules, crops and daily settlement. You can still walk and check menus. Resume before resting to the next day. Neighbours move in at settlement if housing, jobs, provisions and satisfaction allow it.
settings.quality|环境特效|Ambient effects
settings.detailed|精细|Detailed
settings.lite|轻量|Lightweight
settings.tips|显示新手提示|Show tutorial hints
hud.railHide|收起侧栏|Hide sidebar
hud.railShow|展开侧栏|Show sidebar
save.error.tutorial|新手教程数据无效|invalid tutorial progress
save.error.notices|城镇通知数据无效|invalid town notices
`
