import type { DemoKey, Exercise, PlanItem } from '../types'
import { EX_MAP } from '../data/exercises'
import { paired } from './plan'

// Directed progressions. A variation is a separate choice, never an inferred prerequisite.
const paths: DemoKey[][] = [
  ['kneepush','pushup','declinepush'], ['inclinepush','pushup','diamond'],
  ['inclinepush','widepush'], ['kneepush','dips'],
  ['squat','lunge','bulgarian'], ['squat','jumpsquat','burpee'],
  ['squat','sumosquat'], ['bridge','singlebridge'],
  ['scappull','pullup'], ['scappull','chinup'], ['invertedrow','pullup'],
  ['plank','sideplank'], ['plank','climber'], ['crunch','bicycle'], ['crunch','situp'],
  ['march','highknees'], ['steptouch','skihop'], ['steptouch','sidelunge'],
  ['sidebend','sidecrunch'], ['sideleg','sidecrunch'], ['jack','burpee'],
  ['dbrow','dbrenegade'], ['dbgoblet','dbrevlunge'],
]
const variations: DemoKey[][] = [
  ['inclinepush','kneepush'], ['widepush','pushup','dbfloorpress'],
  ['pikepush','dbpress'], ['declinepush','pikepush'], ['diamond','dbtricep','dips'],
  ['squat','dbgoblet','wallsit'], ['sumosquat','dbgoblet'], ['lunge','dbrevlunge','sidelunge'],
  ['bulgarian','dbrevlunge'], ['singlecalf','dbcalf'], ['bridge','dbbridge','dbrdl'],
  ['singlebridge','dbbridge'], ['invertedrow','dbrow'], ['chinup','pullup'],
  ['scappull','invertedrow'], ['plank','birddog'], ['superman','birddog'],
  ['sideplank','sidecrunch'], ['situp','bicycle'], ['climber','highknees'],
  ['jumpsquat','skihop'], ['jack','stepjack'], ['march','stepjack','steptouch'],
  ['march','buttkick','kickclap'], ['punch','uppercut','armcircle'],
  ['hula','sidebend'], ['sideleg','steptouch'], ['dbpress','dblateral'],
  ['dbcurl','dbhammer'], ['dbfarmer','march'], ['dbrenegade','plank'],
]
const changes: Record<DemoKey,string> = {
  kneepush:'膝蓋支撐，縮短力臂', inclinepush:'雙手撐穩固高台', pushup:'手腳撐地，全身保持直線',
  widepush:'加寬手距', declinepush:'雙腳墊高，需穩固低台', diamond:'雙手靠近，增加伸肘需求',
  pikepush:'抬高臀部，改向下推', dips:'雙手撐穩固椅面', squat:'雙腳踩地，徒手下蹲',
  bulgarian:'後腳放低台，前腳支撐', sumosquat:'加寬站距，腳尖略朝外', lunge:'前後分腿，交替跨步',
  jumpsquat:'蹲起後跳離地面', wallsit:'背靠牆，維持姿勢', bridge:'仰躺，雙腳踩地抬臀',
  singlebridge:'單腳支撐抬臀', singlecalf:'單腳提踵，可扶穩固支撐物',
  pullup:'正握單槓，屈肘上拉', chinup:'反握單槓，掌心朝自己', scappull:'懸吊單槓，直臂移動肩胛',
  invertedrow:'需固定低槓，水平拉起', plank:'雙前臂撐地，維持軀幹穩定', sideplank:'側身單臂支撐',
  climber:'撐地交替收膝', burpee:'結合蹲、撐地與跳躍', situp:'從躺姿起身，幅度較大',
  crunch:'僅捲起上背', bicycle:'交替伸腿，配合轉體', superman:'俯臥抬起四肢', birddog:'四足跪姿，對側伸展',
  jack:'雙腳同步開合跳', stepjack:'輪流側踏，免跳躍', march:'雙腳輪流踏地，免跳躍',
  highknees:'加快節奏，交替高抬膝', buttkick:'腳跟往後勾', kickclap:'交替前踢並拍手',
  punch:'站姿交替向前出拳', uppercut:'屈肘向上出拳', armcircle:'雙臂伸展繞圈',
  steptouch:'左右併步，免跳躍', sideleg:'單腳站立，另一腳側抬', sidecrunch:'側提膝配合收腹',
  hula:'站姿左右擺髖', sidelunge:'重心左右移動，屈膝側蹲', skihop:'左右跳躍換重心', sidebend:'站姿左右側彎',
  dbgoblet:'胸前持鈴，雙腳下蹲', dbrdl:'站姿持鈴，髖部後推', dbrow:'俯身持鈴往後拉',
  dbfloorpress:'仰躺持鈴向上推', dbpress:'站姿持鈴過頭推', dblateral:'持鈴向兩側抬臂',
  dbcurl:'掌心朝上彎舉', dbhammer:'掌心相對彎舉', dbtricep:'持鈴過頭，伸直手肘',
  dbrevlunge:'持鈴交替往後跨步', dbrenegade:'撐地持鈴，交替划船', dbfarmer:'雙手持鈴行走', dbcalf:'持鈴雙腳提踵',
  dbbridge:'仰躺，髖部加負重',
}
export function branches(id: string) {
  const lower = new Set<string>(), higher = new Set<string>(), other = new Set<string>()
  for (const path of paths) path.forEach((key,i) => {
    if (key !== id) return
    if (i) lower.add(path[i-1])
    if (path[i+1]) higher.add(path[i+1])
  })
  for (const family of variations) if (family.some(k => k === id))
    for (const k of family) if (k !== id) other.add(k)
  return [lower,higher,other].map((group,i) => ({
    label: ['降低難度','進階挑戰','替代動作'][i],
    choices: [...group].map(key => ({ex:EX_MAP[key], why:changes[EX_MAP[key].demo]})),
  })).filter(group => group.choices.length)
}

export function targetFor(item: PlanItem, ex: Exercise) {
  if (item.exerciseId === ex.id) return item
  const sameSides = paired(item.exerciseId) === paired(ex.id)
  if (ex.type === 'time') {
    const seconds = ex.defaultSeconds ?? 30
    return {exerciseId:ex.id, seconds:sameSides && item.seconds ? Math.min(item.seconds,seconds) : seconds, reps:undefined}
  }
  const reps = ex.defaultReps ?? 10
  return {exerciseId:ex.id, reps:sameSides && item.reps ? Math.min(item.reps,reps) : reps, seconds:undefined}
}
