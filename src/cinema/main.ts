import { createApp, markRaw } from 'vue'
import { createState, Valley } from '../game/engine'
import { GENERATOR_VERSION } from '../game/generation'
import { IndexedSaveRepository } from '../services/saves'
import CityFilm from './CityFilm.vue'

// Standalone playback never boots the session store or starts its autosave.
async function preview(){
  const games=new IndexedSaveRepository()
  let saved
  try {
    const preferred=Number(localStorage.getItem('pcl-slot'))
    const slots=(await games.list()).filter(info=>info.name)
    const slot=slots.find(s=>s.slot===preferred)??slots[0]
    if(slot)saved=await games.read(slot.slot)
  } catch { /* Storage can be disabled in an embedded preview. */ }
  const valley=new Valley(saved?.state??createState('春溪镇','city-express',undefined,GENERATOR_VERSION))
  const english=new URLSearchParams(location.search).get('lang')==='en-US'
  createApp(CityFilm,{valley:markRaw(valley),mode:'standalone',english,sample:!saved}).mount('#film')
}
void preview()
