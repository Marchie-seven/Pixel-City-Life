import {withTown} from './town'
import {withFishing} from './fishing'
import { withHusbandry } from './husbandry'
import type { BuildingDef, Content, CropDef, DialogueChoice, EventDef, ItemDef, NPCDef, QuestDef, StoryDef } from '../types/game'

export const DEFAULT_NAME = 'Foxglove Valley'

import { withRoadworks } from './update041'
import { withPhaseTwo } from './phaseTwo'
import { withRegionalContent } from './regional-content'
import { withLivingContent } from './living-content'

const buildings: BuildingDef[] = [
  { id: 'cottage', name: 'Wood Cottage', description: 'A snug timber home for four new neighbours.', art: 'cottage', width: 2, height: 2, stage: 0, price: 480, materials: { wood: 12 }, upkeep: 8, revenue: 0, housing: 4, jobs: 0, amenity: 1, output: {}, input: {} },
  { id: 'road', name: 'Dirt Path', description: 'A walkable connection that makes the valley feel closer.', art: 'road', width: 1, height: 1, stage: 0, price: 26, materials: { stone: 1 }, upkeep: 0, revenue: 0, housing: 0, jobs: 0, amenity: 0, output: {}, input: {}, walkable: true },
  { id: 'farm', name: 'Farmstead', description: 'A working field that provides food and paid work.', art: 'farm', width: 3, height: 2, stage: 0, price: 760, materials: { wood: 15, stone: 4 }, upkeep: 16, revenue: 24, housing: 0, jobs: 4, amenity: 0, output: { food: 9 }, input: {} },
  { id: 'market', name: 'Market Stall', description: 'Trade goods and collect a share of local spending.', art: 'market', width: 2, height: 2, stage: 0, price: 930, materials: { wood: 16, stone: 8 }, upkeep: 23, revenue: 105, housing: 0, jobs: 4, amenity: 2, output: {}, input: {} },
  { id: 'park', name: 'Pocket Park', description: 'A walkable garden that lifts neighbourhood morale.', art: 'park', width: 2, height: 2, stage: 0, price: 310, materials: { wood: 5, stone: 5 }, upkeep: 6, revenue: 0, housing: 0, jobs: 0, amenity: 5, output: {}, input: {}, walkable: true },
  { id: 'warehouse', name: 'Warehouse', description: 'Expands the number of items you can store.', art: 'warehouse', width: 3, height: 2, stage: 1, price: 840, materials: { wood: 24, stone: 12 }, upkeep: 18, revenue: 29, housing: 0, jobs: 3, amenity: 0, output: {}, input: {} },
  { id: 'workshop', name: 'Workshop', description: 'Turns raw stone into saleable bricks and employs artisans.', art: 'workshop', width: 2, height: 2, stage: 1, price: 1220, materials: { wood: 16, stone: 18 }, upkeep: 27, revenue: 145, housing: 0, jobs: 5, amenity: 0, output: { brick: 3 }, input: { stone: 2 } },
  { id: 'school', name: 'Schoolhouse', description: 'A place to learn and a reason for families to stay.', art: 'school', width: 3, height: 2, stage: 2, price: 1420, materials: { wood: 24, stone: 20 }, upkeep: 37, revenue: 52, housing: 0, jobs: 6, amenity: 10, output: {}, input: {} },
  { id: 'apartment', name: 'Apartments', description: 'Higher-density housing for a growing town.', art: 'apartment', width: 3, height: 3, stage: 2, price: 1850, materials: { wood: 20, stone: 26 }, upkeep: 42, revenue: 12, housing: 12, jobs: 1, amenity: 2, output: {}, input: {} },
  { id: 'clinic', name: 'Valley Hospital', description: 'Health services improve satisfaction and the town’s resilience.', art: 'clinic', width: 3, height: 2, stage: 3, price: 2400, materials: { wood: 20, stone: 32 }, upkeep: 62, revenue: 82, housing: 0, jobs: 8, amenity: 14, output: {}, input: {} },
  { id: 'hall', name: 'Town Hall', description: 'A civic centre for the valley’s new metropolis.', art: 'hall', width: 4, height: 3, stage: 4, price: 3500, materials: { wood: 30, stone: 45 }, upkeep: 82, revenue: 165, housing: 0, jobs: 10, amenity: 16, output: {}, input: {} },
]
const crops: CropDef[] = [
  { id: 'turnip', name: 'Turnip', seed: 'turnip-seed', product: 'turnip', days: 2, seasons: ['Spring', 'Autumn'], yield: 3, color: '#d993ae' },
  { id: 'carrot', name: 'Carrot', seed: 'carrot-seed', product: 'carrot', days: 3, seasons: ['Spring', 'Autumn'], yield: 3, color: '#ed9143' },
  { id: 'bean', name: 'Snap Bean', seed: 'bean-seed', product: 'bean', days: 3, seasons: ['Spring', 'Summer'], yield: 4, color: '#a4c55b' },
  { id: 'tomato', name: 'Tomato', seed: 'tomato-seed', product: 'tomato', days: 4, seasons: ['Summer'], yield: 4, color: '#e97050' },
  { id: 'pumpkin', name: 'Pumpkin', seed: 'pumpkin-seed', product: 'pumpkin', days: 5, seasons: ['Autumn'], yield: 3, color: '#e99a38' },
  { id: 'kale', name: 'Snow Kale', seed: 'kale-seed', product: 'kale', days: 3, seasons: ['Winter'], yield: 4, color: '#7ab48b' },
]
const items: ItemDef[] = [
  { id: 'wood', name: 'Wood', description: 'Collected from trees and used in construction.', buy: 17, sell: 7, art: 'wood' },
  { id: 'stone', name: 'Stone', description: 'Collected from boulders and used in construction.', buy: 21, sell: 8, art: 'stone' },
  { id: 'food', name: 'Pantry Provisions', description: 'Feeds residents and restores 25 stamina when eaten.', buy: 24, sell: 10, art: 'food', energy: 25 },
  { id: 'brick', name: 'Fired Brick', description: 'A finished good produced by workshops.', buy: 70, sell: 37, art: 'brick' },
  { id: 'berry', name: 'Hedgerow Berry', description: 'A free snack from the valley’s wild hedges.', buy: 13, sell: 5, art: 'berry', energy: 12 },
  { id: 'keepsake', name: 'River Glass', description: 'A smooth blue piece of glass from the riverbank.', buy: 0, sell: 90, art: 'keepsake' },
  ...crops.flatMap((crop, i): ItemDef[] => {
    const prices = [12, 19, 26, 35, 47, 24]
    return [
      { id: crop.seed, name: crop.name + ' Seeds', description: crop.seasons.join(' / ') + ' · ' + crop.days + ' watered days', buy: prices[i], sell: Math.floor(prices[i] / 3), art: 'seeds' },
      { id: crop.product, name: crop.name, description: 'A fresh harvest from the valley.', buy: 0, sell: Math.ceil(prices[i] * .9), art: crop.id, energy: 10 + i * 2 },
    ]
  }),
]
const neighbours = [
  ['mira', 'Mira Vale', 'Seedkeeper', 'Warm and curious', 'Mira rebuilt the old seed library so valley families could keep growing local varieties.', '#bb7658', 59, 61, 'The river leaves the best soil below the cottage. Are you planning a garden?', 'I’m saving a row for the seed library.', 'Then we’ll have a seed swap by the end of spring.'],
  ['theo', 'Theo Flint', 'Carpenter', 'Practical and patient', 'Theo learned joinery on the coast and came inland to keep the ferry workshop open.', '#7485a3', 65, 60, 'A roof and somewhere to put your boots. That’s where a town starts.', 'Can we share building plans?', 'Of course. A good plan belongs to everyone.'],
  ['nora', 'Nora Reed', 'Grocer', 'Quick-witted and fair', 'Nora travels the river road each winter to barter for books and preserves.', '#d1af55', 67, 64, 'Bring whatever you’ve grown. I’ll find a shelf for it.', 'I want the market to serve everyone.', 'A market lives on small purchases as much as big ones.'],
  ['oren', 'Oren Pike', 'Ferryman', 'Reflective and dry', 'Oren knows where the river used to run before the spring flood changed it.', '#719791', 71, 67, 'There are old survey marks on the far bank if you know where to look.', 'I’ll bring back what I find.', 'Mind the reeds. They hide holes as well as secrets.'],
  ['ada', 'Ada Lark', 'Teacher', 'Observant and earnest', 'Ada has kept a notebook of valley histories since moving here with two suitcases.', '#a77699', 63, 57, 'I’m collecting stories for the future school. Any story will do.', 'Tell me about the original settlement.', 'A seed bank, a ferry, and a very stubborn dog.'],
  ['finn', 'Finn Alder', 'Forester', 'Reserved and generous', 'Finn replants the coppice each season to keep the village supplied with timber.', '#639367', 54, 62, 'The marked coppice grows back fast. Take what you need and give it a few days.', 'I’ll look after the trail.', 'Good. Trees remember when someone cuts corners.'],
  ['bea', 'Bea Moss', 'Baker', 'Cheerful and exacting', 'Bea’s oven travelled upriver in pieces before she put it back together herself.', '#ba775d', 62, 65, 'The evening loaves are nearly ready. Has anyone told you how good valley wheat smells?', 'I can help provision the village.', 'Please do. The pantry always looks smaller after a festival.'],
  ['jun', 'Jun Sedge', 'Surveyor', 'Meticulous and adventurous', 'Jun came to measure river depth and stayed to map trails beyond the old bridge.', '#7886ae', 69, 61, 'Every good map starts with a place you can point to and say you’ve been there.', 'Show me how you draw the river.', 'Start with the bend, then walk until you stop hearing the mill.'],
  ['iris', 'Iris Wren', 'Gardener', 'Playful and perceptive', 'Iris raises plants for public gardens and collects seeds that survive hard winters.', '#b57c9e', 58, 67, 'A bench in the shade can change a whole afternoon.', 'Let’s make a public garden.', 'Leave room for a winding path. Straight ones give everything away.'],
  ['sol', 'Sol Mallow', 'Medic', 'Calm and direct', 'Sol made house calls along the river long before there was talk of a hospital.', '#7ca9a1', 66, 68, 'Drink some water before you go back out. I say it because I forget, too.', 'How can I help the village?', 'Keep the pantry full and check in on your neighbours.'],
] as const
const npcs: NPCDef[] = neighbours.map(([id, name, job, personality, bio, color, x, y], index) => ({
  id, name, job, personality, bio, color, home: { x: x - 3, y: y - 2 },
  route: [{ x, y }, { x: x + 1, y }, { x: x + (index % 2 ? 2 : -2), y: y + 1 }, { x, y }], story: id,
}))
const stories: StoryDef[] = neighbours.map(([id, , , , , , , , line, text, reply]) => ({
  id, lines: [line], choices: [
    { text, reply, effects: [{ friendship: { [id]: 2 }, flag: id + '-promise', ...(id === 'nora' ? { gold: 35 } : {}) }] },
    { text: 'I should get back to work.', reply: 'See you around the valley.', effects: [{ friendship: { [id]: 1 } }] },
  ],
  followUp: { flag: id + '-promise', line: reply + ' I’m glad we spoke.' },
}))
const quests: QuestDef[] = [
  { id: 'roots', name: 'Putting Down Roots', type: 'main', description: 'A small patch of earth is the beginning of something bigger.', objectives: [{ metric: 'till', count: 3, text: 'Till 3 soil tiles' }, { metric: 'plant', count: 3, text: 'Plant 3 seeds' }], reward: [{ gold: 180, items: { 'carrot-seed': 4 }, flag: 'roots' }] },
  { id: 'basket', name: 'The First Basket', type: 'main', description: 'Water your seedlings and bring in the valley’s first harvest.', after: 'roots', objectives: [{ metric: 'harvest', count: 3, text: 'Harvest 3 crop tiles' }], reward: [{ gold: 300, items: { food: 8 } }] },
  { id: 'welcome', name: 'Room for Neighbours', type: 'main', description: 'Give new arrivals a place to live and work.', after: 'basket', objectives: [{ metric: 'build', target: 'cottage', count: 1, text: 'Build a cottage' }, { metric: 'population', count: 6, text: 'Reach 6 residents' }], reward: [{ gold: 540, items: { wood: 15, stone: 10 } }] },
  { id: 'crossing', name: 'Across the River', type: 'main', description: 'Meet the surveyor, then put new parts of the valley on the map.', after: 'welcome', objectives: [{ metric: 'visit', target: 'jun', count: 1, text: 'Meet Jun Sedge' }, { metric: 'explore', count: 8, text: 'Discover 8 regions' }], reward: [{ gold: 650, flag: 'survey-complete' }] },
  { id: 'charter', name: 'The Foxglove Charter', type: 'main', description: 'Build a school and grow a town worth staying in.', after: 'crossing', objectives: [{ metric: 'build', target: 'school', count: 1, text: 'Build a schoolhouse' }, { metric: 'population', count: 18, text: 'Reach 18 residents' }], reward: [{ gold: 1500, satisfaction: 8, flag: 'charter' }] },
  ...([
    ['seed-library', 'The Seed Library', 'mira', 'Save a little room for future gardeners.', 'plant', 'bean', 2, 'Plant 2 snap beans'],
    ['joinery', 'Square and True', 'theo', 'Give Theo somewhere to try his new joinery.', 'upgrade', 'cottage', 1, 'Upgrade a cottage'],
    ['market-day', 'Counter Service', 'nora', 'Bring some trade to the market.', 'trade', undefined, 6, 'Trade 6 items'],
    ['river-walk', 'Downriver', 'oren', 'Walk old trails on both banks for Oren.', 'explore', undefined, 5, 'Discover 5 regions'],
    ['school-notes', 'Notes for a School', 'ada', 'Show Ada that the valley is ready for lessons.', 'population', undefined, 12, 'Reach 12 residents'],
    ['coppice', 'Coppice Keeper', 'finn', 'Gather timber from the valley’s coppice.', 'gather', 'wood', 12, 'Collect 12 wood'],
    ['pantry', 'A Full Pantry', 'bea', 'Keep the communal pantry stocked.', 'stock', 'food', 14, 'Stock 14 provisions'],
    ['stone-survey', 'Trail Markers', 'jun', 'Collect rock for the new survey markers.', 'gather', 'stone', 10, 'Collect 10 stone'],
    ['bench', 'Under the Foxgloves', 'iris', 'Give residents a quiet patch of green.', 'build', 'park', 1, 'Build a pocket park'],
    ['working-town', 'The Rounds', 'sol', 'Help Sol get around on new walking paths.', 'build', 'road', 4, 'Place 4 paths'],
  ] as const).map(([id, name, giver, description, metric, target, count, text], i): QuestDef => ({
    id, name, type: 'side', giver, description, objectives: [{ metric, target, count, text }], reward: [{ gold: 145 + i * 15, friendship: { [giver]: 3 } }],
  })),
  { id: 'daily-water', name: 'Morning Rounds', type: 'daily', description: 'Give the garden a drink.', objectives: [{ metric: 'water', count: 3, text: 'Water 3 beds today' }], reward: [{ gold: 55 }] },
  { id: 'daily-wood', name: 'Trail Steward', type: 'daily', description: 'Bring a bundle of wood back from the trail.', objectives: [{ metric: 'gather', target: 'wood', count: 4, text: 'Gather 4 wood today' }], reward: [{ gold: 70 }] },
  { id: 'daily-market', name: 'Market Errand', type: 'daily', description: 'Trade goods with the shop.', objectives: [{ metric: 'trade', count: 3, text: 'Trade 3 items today' }], reward: [{ gold: 48 }] },
]
const choice = (text: string, reply: string, effect?: DialogueChoice['effects']): DialogueChoice => ({ text, reply, effects: effect })
const events: EventDef[] = [
  { id: 'storm', name: 'Rain on the Roof', description: 'A heavy rain comes in from the hills and soaks the garden beds.', chance: .32, duration: 1, requires: { day: 2 }, start: [{ weather: 'Rain', water: true }], choices: [choice('Check the gutters', 'Your neighbours appreciate the help.', [{ energy: -10, satisfaction: 3 }]), choice('Watch from indoors', 'The rain does the watering today.', [{ energy: 5 }])] },
  { id: 'bumper', name: 'A Generous Harvest', description: 'Cool nights have left the crops particularly vigorous.', chance: .23, duration: 2, requires: { day: 3, crop: true }, choices: [choice('Share extra produce', 'The valley pantry is better prepared.', [{ items: { food: 12 }, satisfaction: 4 }]), choice('Tend the garden', 'Your watered plants gain a day of growth.', [{ harvest: 1 }])] },
  { id: 'trader', name: 'A Stranger’s Cart', description: 'A merchant wheels in beside the old bridge with goods from the coast.', chance: .23, duration: 2, requires: { day: 3 }, choices: [choice('Buy a mixed bundle · 90g', 'The merchant trades you timber and stone.', [{ gold: -90, items: { wood: 9, stone: 7 }, flag: 'coast-trade' }]), choice('Ask about the route', 'You learn where to watch for river glass.', [{ friendship: { oren: 2 }, flag: 'glass-rumour' }])] },
  { id: 'festival', name: 'Lanterns Along the Bend', description: 'Neighbours gather to hang paper lanterns along the valley paths.', chance: .23, duration: 2, requires: { day: 4, population: 5 }, choices: [choice('Supply the tables · 5 food', 'A crowded supper lifts spirits.', [{ items: { food: -5 }, satisfaction: 9 }]), choice('Help with lanterns', 'You spend the afternoon together.', [{ energy: -8, satisfaction: 4, friendship: { iris: 2 } }])] },
  { id: 'damage', name: 'A Loose Beam', description: 'Wind has loosened timbers on the oldest roof.', chance: .2, duration: 3, requires: { day: 4, building: 'cottage' }, start: [{ condition: -20 }], choices: [choice('Send for timber · 5 wood', 'Theo fits a new brace.', [{ items: { wood: -5 }, condition: 25 }]), choice('Patch it tomorrow', 'You mark the repair on the town noticeboard.')] },
  { id: 'arrival', name: 'A Family at the Bridge', description: 'Travelers ask whether there is work and a room to spare.', chance: .25, duration: 3, requires: { day: 4, stage: 1 }, choices: [choice('Offer a room', 'The family takes any available rooms.', [{ population: 2, satisfaction: 3 }]), choice('Share the road map', 'They thank you for the directions.', [{ friendship: { jun: 2 } }])] },
  { id: 'prices', name: 'Market Winds', description: 'A regional fair changes demand for valley goods.', chance: .25, duration: 2, requires: { day: 4 }, choices: [choice('Put goods on the fair wagon', 'Your selling prices rise for two days.', [{ price: 1.3 }]), choice('Buy from the returning carts', 'Market prices fall for two days.', [{ price: .82 }])] },
  { id: 'supply', name: 'The Late Barge', description: 'The regular supply boat has missed its morning arrival.', chance: .23, duration: 2, requires: { day: 5, population: 7 }, choices: [choice('Open the pantry · 4 food', 'The pantry keeps everyone fed.', [{ items: { food: -4 }, satisfaction: 4 }]), choice('Ration the deliveries', 'Residents will make do.', [{ satisfaction: -4 }])] },
  { id: 'celebrate', name: 'A Valley Birthday', description: 'The baker sets a long table under the trees for everyone who lives here.', chance: .2, duration: 1, requires: { day: 5 }, choices: [choice('Bring a gift · 45g', 'There is cake to take home.', [{ gold: -45, items: { food: 4 }, friendship: { bea: 4 }, satisfaction: 3 }]), choice('Stay for a song', 'You learn the chorus before dusk.', [{ friendship: { bea: 2 } }])] },
  { id: 'investment', name: 'The Trading Route', description: 'Nora can secure a good contract if you contribute to this week’s delivery.', chance: .2, duration: 3, requires: { day: 6, building: 'market', minGold: 200 }, choices: [choice('Invest · 180g', 'The route will add 42g to daily income.', [{ gold: -180, flag: 'trade-contract' }]), choice('Keep trade local', 'Nora offers a small loyalty dividend.', [{ gold: 45, friendship: { nora: 1 } }])] },
  { id: 'lost', name: 'The Lost Pouch', description: 'A small pouch sits by the bridge rail.', chance: .29, duration: 2, requires: { day: 2 }, choices: [choice('Return it to Oren', 'Oren buys you lunch and remembers your kindness.', [{ items: { food: 3 }, friendship: { oren: 4 }, flag: 'returned-pouch' }]), choice('Take it to the market', 'Nora adds it to the lost property box.', [{ friendship: { nora: 2 } }])] },
  { id: 'discovery', name: 'Glass in the Reeds', description: 'Something blue catches the light underneath the footbridge.', chance: .22, duration: 3, requires: { day: 4 }, choices: [choice('Climb down to look', 'You find a piece of river glass.', [{ energy: -12, items: { keepsake: 1 }, flag: 'found-glass' }]), choice('Mark it on the map', 'Jun adds the spot to the valley survey.', [{ friendship: { jun: 3 } }])] },
]
export const defaultContent: Content = withTown(withFishing(withHusbandry(withRoadworks(withPhaseTwo(withRegionalContent(withLivingContent({ buildings, crops, items, npcs, stories, quests, events })))))))
