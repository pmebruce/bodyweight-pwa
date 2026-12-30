// Limit automatic redraws on high-refresh screens. User input bypasses the limit.
// The animation clock always advances by the elapsed time between drawn frames.
export function cadence(){
 const interval=1000/60
 let next=0
 return function due(now,force=false){
  if(!force && now+1<next)return false
  next=force||now-next>=interval?now+interval:next+interval
  return true
 }
}
