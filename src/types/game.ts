export type Point = { x: number; y: number }
export type Direction = 'down' | 'up' | 'left' | 'right'
export type Season = 'Spring' | 'Summer' | 'Autumn' | 'Winter'
export type Weather = 'Clear' | 'Cloudy' | 'Rain' | 'Snow'
export type Speed = 0 | 1 | 2 | 4
export type Quality = 'detailed' | 'lite'
export type Tile = 'grass' | 'forest' | 'water' | 'sand' | 'road' | 'soil' | 'bridge'
export type Resources = Record<string, number>
export type Tool = 'hand' | 'hoe' | 'seeds' | 'water' | 'sickle' | 'axe' | 'pick'
export type BuildingArt = 'cottage' | 'apartment' | 'market' | 'farm' | 'warehouse' | 'workshop' | 'road' | 'park' | 'school' | 'clinic' | 'hall'
export interface BuildingDef {
  operation?: 'recipe'; minTraining?:number; requiresRoad?:boolean; batchMinutes?:number;
  id: string; name: string; description: string; art: BuildingArt; width: number; height: number;
  stage: number; price: number; materials: Resources; upkeep: number; revenue: number; housing: number;
  jobs: number; amenity: number; output: Resources; input: Resources; walkable?: boolean; technology?: import('../game/systems/research').Technology; prosperity?: number; office?: number
}
export interface ItemDef { id: string; name: string; description: string; buy: number; sell: number; art: string; energy?: number; discardable?: boolean }
export interface CropDef {
  id: string; name: string; seed: string; product: string; days: number; seasons: Season[]; yield: number; color: string
}
export interface DialogueChoice { text: string; reply: string; effects?: Effect[] }
export interface StoryDef { id: string; lines: string[]; choices: DialogueChoice[]; followUp?: { flag: string; line: string } }
export interface NPCDef {
  id: string; name: string; job: string; personality: string; bio: string; color: string;
  home: Point; route: Point[]; story: string
}
export type Metric = 'till' | 'plant' | 'water' | 'harvest' | 'build' | 'upgrade' | 'trade' | 'visit' | 'explore' | 'gather' | 'events'
export interface Requirement {
  day?: number; stage?: number; population?: number; weather?: Weather; season?: Season; flag?: string; minGold?: number; building?: string; crop?: boolean
}
export interface Effect {
  gold?: number; items?: Resources; friendship?: Record<string, number>; satisfaction?: number;
  population?: number; energy?: number; flag?: string; weather?: Weather; water?: boolean; harvest?: number;
  condition?: number; price?: number
}
export type ObjectiveGuide = { kind: 'npc' | 'building'; id: string } | (Point & { kind: 'area' | 'resource' })
export interface Objective { metric: Metric | 'population' | 'gold' | 'stock'; target?: string; count: number; text: string; guide?: ObjectiveGuide }
export interface QuestDef {
  id: string; name: string; type: 'main' | 'side' | 'daily'; giver?: string; description: string;
  objectives: Objective[]; reward: Effect[]; requires?: Requirement; after?: string;
}
export interface EventDef {
  id: string; name: string; description: string; chance: number; duration: number;
  requires?: Requirement; start?: Effect[]; choices: DialogueChoice[]
}
export interface Content {
  buildings: BuildingDef[]; items: ItemDef[]; crops: CropDef[]; npcs: NPCDef[];
  stories: StoryDef[]; quests: QuestDef[]; events: EventDef[]
  translations?: ContentTranslations
}
export interface Building extends Point {
  under?:Building
  widened?:boolean; suspended?:boolean; name?: string; workZone?: number; recipe?: 'tools'; owner?: string; seller?: string; forSale?: boolean; bridge?: { axis: 'x' | 'y'; length: number };
  construction?: import('../game/systems/construction').Construction
  orientation?: import('../game/footprint').Orientation
  uid: string; kind: string; level: number; condition: number; original?: boolean
}
export interface Plot extends Point { cultivated?: true; crop?: string; growth: number; watered: boolean; planted: number }
export interface QuestProgress { status: 'active' | 'complete'; start: Record<string, number>; day: number }
export interface LedgerRow {
  day: number; income: number; expenses: number; gold: number; resources: Resources; changes: Resources
  quotes?: Record<string, { buy: number; sell: number }>
  production?: import('../game/systems/production').Production
}
export interface ActiveEvent { id: string; day: number; expires: number; choice?: number }
export type NoticeKind = 'migration' | 'stage' | 'quest' | 'ready' | 'ripe' | 'supplies' | 'finance' | 'event' | 'research' | 'appointment' | 'regional' | 'construction'
export interface TownNotice { day: number; minute: number; kind: NoticeKind; subject?: string; amount?: number }
export interface TutorialState { status: 'active' | 'complete' | 'skipped'; step: number; baseline: Record<string, number> }
export interface GameState {
  realm?: import('../game/systems/frontier').Realm
  rail?: import('../game/systems/rail').Rail
  village?: GameState
  departing?: boolean
  fisheries?:Record<string,import('../game/systems/fishing').FishBank>
  ecology?: import('../game/systems/animals').Ecology
  units?: Record<string,import('../game/systems/payroll').Unit>
  clearedVegetation?: Record<string, true>
  zones: import('../game/systems/zones').Zone[]
  zoneSerial: number
  zoneOverlay: boolean
  production: import('../game/systems/production').Production;
  logistics: import('../game/systems/transport').Logistics;
  governance: { points: number; active: import('../game/systems/governance').Policy[]; roadLinks: number; appointed: boolean };
  worldVersion: import('../game/generation').WorldVersion; worldType: import('../game/generation').WorldType; pins: Point[];
  residents: Record<string, import('../game/systems/residents').Resident>; marketStock: Resources;
  research: import('../game/systems/research').Research; rank: number; region: import('../game/systems/region').RegionState;
  name: string; seed: string; player: Point & { direction: Direction; energy: number };
  day: number; minute: number; speed: Speed; weather: Weather; gold: number; bag: Resources;
  buildings: Building[]; plots: Record<string, Plot>; depleted: Record<string, number>; discovered: string[];
  homes: Record<string, string>; residentSerial: number;
  autoManage: boolean;
  population: number; satisfaction: number; stage: number; reputation: number; friendships: Record<string, number>;
  counters: Record<string, number>; quests: Record<string, QuestProgress>; flags: string[];
  activeEvents: ActiveEvent[]; eventLog: { day: number; id: string; text: string }[];
  ledger: LedgerRow[]; dayIncome: number; dayExpenses: number; dayStock: Resources;
  serial: number; selectedCrop: string; content: Content; priceEffects: { multiplier: number; expires: number }[];
  equippedTool: Tool;
  clockCarry: number; resumeSpeed: Exclude<Speed, 0>; trackedQuest: string | null;
  tutorial: TutorialState; notices: TownNotice[];
}
export interface Outcome { ok: boolean; text: DisplayText }
export interface Interaction { type: 'npc' | 'building' | 'tile'; id: string; name: DisplayText; x: number; y: number }
export interface Settings { music: number; ambient: number; effects: number; zoom: number; quality: Quality; tips: boolean; rail: boolean }

import type { ContentTranslations, DisplayText } from './localization'
