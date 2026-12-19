import type { GameState } from '../../types/game'
import { type Unit } from './payroll'
import { money } from './economy'

export interface WorkingLoan {
  drawn?:number; issued:number; principal:number; remaining:number; lastDay:number
  payments:{day:number;amount:number}[]
}
export function validLoan(value:unknown) {
  if(value===undefined)return true
  const l=value as WorkingLoan
  if(!l||l.drawn!==undefined&&(!Number.isSafeInteger(l.drawn)||l.drawn<l.issued||l.drawn>l.lastDay)||![l.issued,l.principal,l.remaining,l.lastDay].every(Number.isSafeInteger)||l.issued<1||l.lastDay<l.issued||
    l.principal<1||l.principal>600||l.remaining>300||l.remaining<0||!Array.isArray(l.payments)||l.payments.length>600)return false
  let day=l.issued,left=l.principal
  for(const p of l.payments){
    if(!p||!Number.isSafeInteger(p.day)||!Number.isSafeInteger(p.amount)||p.day<=day||p.day>l.lastDay||p.amount<1)return false
    day=p.day;left-=p.amount
  }
  return left===l.remaining
}
// Principal is a balance-sheet transfer, never sales, expenses or wages.
export function serviceLoan(s:GameState,u:Unit,reserve=30){
  const loan=u.loan
  if(!loan?.remaining||s.day<=loan.lastDay)return
  loan.lastDay=s.day
  if(u.debt||!u.income)return
  const free=u.balance-Math.max(30,reserve,u.wages+(u.maintenance??0))
  const amount=Math.min(loan.remaining,1e9-s.gold,Math.ceil(u.income/4),Math.floor(free/2))
  if(amount<=0)return
  loan.remaining-=amount;u.balance-=amount
  money(s,amount,true)
  loan.payments.push({day:s.day,amount})
}
