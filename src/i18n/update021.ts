export const update021 = `
dev.back|返回|Back
dev.backTo|返回{parent}|Back to {parent}
dev.cancelHint|Esc 取消|Esc to cancel
dev.upgradePreview|预览升级至 {level} 级 · {price}|Upgrade to level {level} · {price}
dev.confirmUpgrade|确认升级|Confirm upgrade
dev.title|开发者工具|Developer tools
dev.activeLabel|游戏测试|Game testing
dev.active|开发者模式 · 测试存档|Developer mode · TEST SAVE
dev.inactive|开发者模式未启用|Developer mode is off
dev.isolationDescription|开发操作仅在独立测试存档中生效。|Developer actions apply only to a separate test save.
dev.copyNormal|复制当前档到测试存档|Copy current game to test save
dev.resumeTest|继续上次测试存档|Resume test save
dev.copyNote|复制会替换现有测试档。退出测试会恢复刚才的正常游戏，下次可以继续测试档。|Copying replaces the previous test save. Exiting restores your normal session and lets you resume the test save later.
dev.confirmCopy|确认替换测试存档|Confirm replacing test save
dev.noTestSave|尚无测试存档。请先复制当前游戏。|No test save exists. Copy the current game first.
dev.saveIsolation|测试存档仅能在开发者模式使用。|Test saves are only available in developer mode.
dev.testSaved|测试存档已保存。|Test save saved.
dev.saveTest|保存测试存档|Save test game
dev.exportTest|导出测试存档|Export test save
dev.normalRestored|已保存测试档并恢复正常游戏。|Test save saved and normal game restored.
dev.exitMode|退出开发者模式|Exit developer mode
dev.reset|关闭所有测试开关|Reset all test switches
dev.updated|测试设置已应用。|Test settings applied.
dev.invalid|请检查所选项目和输入范围。|Check the selected entry and input range.
dev.tab.resources|资源管理|Resources
dev.tab.residents|居民管理|Residents
dev.tab.technology|科技与建筑|Technology & buildings
dev.tab.clock|时间与天气|Time & weather
dev.tab.map|地图与传送|Map & teleport
dev.tab.story|剧情与事件|Story & events
dev.tab.performance|性能调试|Performance
dev.flag.gold|无限金币|Unlimited gold
dev.flag.energy|无限体力|Unlimited stamina
dev.flag.wood|无限木材|Unlimited wood
dev.flag.stone|无限石材|Unlimited stone
dev.flag.food|无限口粮|Unlimited provisions
dev.flag.seeds|无限种子|Unlimited seeds
dev.flag.science|无限科技点|Unlimited science points
dev.flag.other|无限其他物资|Unlimited other items
dev.flag.freeBuild|免费建造与升级|Free construction and upgrades
dev.flag.ignoreLocks|无视建筑解锁条件|Bypass building unlocks
dev.flag.instantBuild|瞬间完成测试施工|Complete test construction instantly
dev.flag.instantResearch|瞬间完成研究|Complete research instantly
dev.flag.instantCrops|作物瞬间成熟|Ripen crops instantly
dev.flag.migration|加速每日迁入|Accelerate daily migration
dev.statField|要修改的数据|Game statistic
dev.stat.gold|金币|Gold
dev.stat.energy|体力|Stamina
dev.stat.science|科技点|Science points
dev.stat.population|居民|Residents
dev.stat.satisfaction|满意度|Satisfaction
dev.stat.stage|城镇等级（0～4）|Town stage (0–4)
dev.stat.rank|玩家职位（0～5）|Player office (0–5)
dev.value|数值|Value
dev.set|设置数值|Set value
dev.add|增加数值|Add value
dev.current|当前值 {value}|Current value {value}
dev.shortcut|增加 {amount} · {name}|Add {amount} · {name}
dev.item|物资种类|Item
dev.setItem|设置库存|Set stock
dev.addItem|增加库存|Add to stock
dev.rosterHelp|测试人口上限 200，新增测试居民有住所、需求和岗位。加速迁入仍需要住房、岗位、口粮和满意度。|Test population is capped at 200. Added residents have a home, needs and job assignments. Faster arrivals still require housing, jobs, provisions and satisfaction.
dev.setPopulation|将人口设为 {count}|Set population to {count}
dev.restoreResidents|恢复居民饥饿和疲劳|Restore resident needs
dev.populationInfo|人口 {population} · 地图角色 {count}|Population {population} · Active characters {count}
dev.destination|当前目标 {x}, {y}|Current destination {x}, {y}
dev.currentAction|当前动作 · {action}|Current action · {action}
dev.assignedWork|当前分配 · {role} · {place}|Assigned · {role} · {place}
dev.actualStock|实际库存|Actual stock
dev.none|暂无记录|No records
dev.unlockSelected|解锁所选科技|Unlock selected study
dev.unlockAll|解锁全部科技|Unlock all studies
dev.finishStudy|完成当前研究|Finish current study
dev.noStudy|没有进行中的研究。|No study is in progress.
dev.unlockBuildings|开放所有建筑蓝图|Open all blueprints
dev.unlockRecipes|解锁配方需要的研究|Unlock recipe studies
dev.recipeInfo|生产配方随所属建筑开放。解锁科技或开放蓝图后，建造设施并分配对应职业，即可验证实际投入和产出。|Recipes come with their facilities. Unlock studies or open blueprints, then build and staff the facility to test real inputs and output.
dev.blueprint|建筑蓝图|Building blueprint
dev.existingBuilding|已建建筑|Existing building
dev.testConstruction|测试施工|Test construction
dev.constructionQueued|已排入施工，并将在 30 游戏分钟后复核位置和成本。|Construction queued. The site and cost are rechecked after 30 game minutes.
dev.constructionRemaining|剩余 {count} 游戏分钟|{count} game minutes remaining
dev.constructionBusy|已有测试工程在施工中。|A test construction job is already in progress.
dev.quickUpgrade|快速升至最高级|Upgrade to maximum level
dev.timeNow|第 {day} 天 · {time} · {season} · {weather}|Day {day} · {time} · {season} · {weather}
dev.day|游戏日期|Game day
dev.hour|小时|Hour
dev.minute|分钟|Minute
dev.weather|天气|Weather
dev.season|季节|Season
dev.applyTime|应用日期和天气|Apply date and weather
dev.applySeason|切换季节|Apply season
dev.normalRates|恢复标准速度|Use regular speeds
dev.timeLimits|高倍速有每帧模拟预算。大型城镇会自动降低实际速度。直接改日期不补跑已跳过的经营结算。|Fast-forward has a per-frame simulation budget. Large towns may run slower. Setting the date skips the intervening settlements.
dev.safeDays|安全推进天数|Days to advance
dev.advanceDays|结算并推进日期|Settle and advance days
dev.teleport|传送到坐标|Teleport to coordinates
dev.teleported|已传送到可站立的位置。|Teleported to a walkable position.
dev.mapTeleport|在世界地图选点传送|Choose a teleport point on the map
dev.mapTeleportHint|点击地图传送到最近可站立位置。拖动可以浏览地图。|Click to teleport to the nearest walkable tile. Drag to browse the map.
dev.collision|显示碰撞区域|Show collision tiles
dev.event|随机事件|Random event
dev.trigger|触发所选事件|Trigger selected event
dev.quest|任务|Quest
dev.finishQuest|完成任务并结算奖励|Complete quest and grant reward
dev.chapter|主线章节|Story chapter
dev.switchChapter|切换主线章节|Switch chapter
dev.chapterSelected|已切换主线追踪。已领奖的章节不会重复发奖。|Story tracking updated. Claimed rewards stay collected.
dev.paths|显示居民路线|Show resident routes
dev.overlay|显示游戏内诊断信息|Show in-game debug overlay
dev.metric.fps|帧率|FPS
dev.metric.frame|帧耗时（ms）|Frame time (ms)
dev.metric.npcs|NPC 数量|NPC count
dev.metric.buildings|建筑数量|Buildings
dev.metric.coords|地图坐标|Map coordinates
dev.metric.paths|进行中的路径|Active routes
dev.metric.searches|寻路计算次数|Path searches
dev.metric.logic|逻辑耗时（ms）|Simulation time (ms)
dev.metric.speed|所选游戏速度|Selected time speed
dev.systemsRunning|时钟、居民、研究及每日结算正在运行。|Clock, residents, research and daily settlement are running.
dev.systemsPaused|时钟及相关系统已暂停。|The clock and its dependent systems are paused.
dev.errors|异常日志|Error log
dev.clearErrors|清空日志|Clear log
dev.noErrors|本次测试尚未记录异常。|No errors recorded in this test session.
`
