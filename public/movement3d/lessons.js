import {MOTIONS} from './motion-library.js';
export function armCirclePhase(t){
  const seconds=8.4*Math.min(t,1-t);
  const ramp=.2;
  const turns=seconds<ramp ? seconds**2/(2*ramp)
    :seconds>4 ? 4-(4.2-seconds)**2/(2*ramp)
    :seconds-ramp/2;
  return turns%1;
}
// Angles are included angles of three model landmarks, not target ranges.
export const joints={
  膝:['UpLeg','Leg','Foot'],髖:['Arm','UpLeg','Leg'],
  肘:['Arm','ForeArm','Hand'],肩:['UpLeg','Arm','ForeArm'],
  踝:['Leg','Foot','ToeBase'],頸:['Spine2','Neck','HeadTop_End']
};
export const lessons={
  squat:{
    angles:['膝','髖'],track:'髖',bone:'UpLeg',bad:'雙膝向內靠攏',
    labels:['起始','下蹲','最低點','站起'],
    cues:['雙腳與肩同寬','吸氣，臀部向後坐','腳跟踩穩，膝蓋朝向腳尖','吐氣，臀部發力站起']
  },
  pushup:{
    angles:['肘','肩'],track:'肩',bone:'Arm',bad:'臀部下沉，腰部彎折',
    labels:['起始','下降','最低點','推起'],
    cues:['肩、髖和腳踝保持一直線','吸氣，彎曲手肘下降','穩住臀部，胸口靠近地面','吐氣，胸口和髖部一起上升']
  },
  situp:{
    angles:['髖','頸'],track:'肩',bone:'Arm',bad:'過度低頭，下巴壓向胸口',
    fault:{bad:'頸部過度前彎',good:'頭部跟隨上背',bones:'^(neck_|head$)'},
    labels:['起始','捲起','坐起','還原'],
    cues:['雙腳踩穩，雙手交叉於胸前','吐氣，上背帶動軀幹捲起','頭部跟隨上背，臀部貼地','吸氣，慢慢躺回地面']
  },
  dbcurl:{
    angles:['肘','肩'],track:'啞鈴',bone:'Hand',bad:'手肘前抬，帶動上臂',
    fault:{bad:'手肘前抬',good:'上臂穩定',bones:'^upperarm_'},
    labels:['起始','彎舉','頂點','放下'],
    cues:['手臂自然垂在身側','吐氣，上臂保持穩定','停一下，手肘留在身側','吸氣，控制啞鈴下降']
  },
  dbfloorpress:{
    angles:['肘','肩'],track:'啞鈴',bone:'Hand',bad:'雙肘外張，上臂接近一字形',
    fault:{bad:'手肘過度外張',good:'上臂稍微內收',bones:'^upperarm_'},
    labels:['起始','上推','頂點','放下'],
    cues:['上臂貼地，前臂直立','吐氣，把啞鈴向上推','停一下，兩顆啞鈴保持間距','吸氣，放到上臂輕觸地面']
  }
};
// Explicit stops are normalized playback positions, including both sides.
// For static holds each stop selects a different alignment check.
const tracks={髖:'UpLeg',膝:'Leg',腕:'Hand',肩:'Arm',肘:'ForeArm',踝:'Foot',啞鈴:'Hand',骨盆:'Hips'};
const halves=[0,.25,.5,.75];
function add(name,angles,track,labels,cues,times,firstSide){
  lessons[name]={angles:[...angles],track,bone:tracks[track],labels:labels.split(' '),cues:cues.split('|'),times,firstSide};
}
add('widepush','肘肩','肩','預備 下降 低點 推起',MOTIONS.widepush.steps.join('|'));
add('inclinepush','肘肩','肩','預備 下降 低點 推起',MOTIONS.inclinepush.steps.join('|'));
add('declinepush','肘肩','肩','預備 下降 低點 推起',MOTIONS.declinepush.steps.join('|'));
add('pikepush','肘肩','肩','預備 下降 低點 推起',MOTIONS.pikepush.steps.join('|'));
add('kneepush','肘肩','肩','預備 下降 低點 推起',MOTIONS.kneepush.steps.join('|'));
add('bulgarian','膝髖','膝','預備 下降 低點 推起',MOTIONS.bulgarian.steps.join('|'));
add('sumosquat','膝髖','髖','預備 下降 低點 推起',MOTIONS.sumosquat.steps.join('|'));
add('singlebridge','髖膝','髖','起始 上升 頂點 還原',MOTIONS.singlebridge.steps.join('|'));
add('singlecalf','踝膝','踝','起始 上升 頂點 還原',MOTIONS.singlecalf.steps.join('|'));
add('chinup','肘肩','肩','起始 上升 頂點 還原',MOTIONS.chinup.steps.join('|'));
add('scappull','肩肘','肩','起始 上升 頂點 還原',MOTIONS.scappull.steps.join('|'));
add('invertedrow','肘肩','肩','起始 上升 頂點 還原',MOTIONS.invertedrow.steps.join('|'));
add('lunge','膝髖','膝','站直 前弓步 收腳 換邊','雙手叉腰站穩|前腳踩穩，屈膝下降|推回站姿，收回前腳|換腳向前跨，保持軀幹穩定',halves,'Left');
add('plank','肘髖','髖','手肘 肩膀 髖部 脖子','前臂貼地，觀察肘部支點|肩膀在手肘上方|觀察肩、髖、腳踝連線|頭部順著背部延伸',halves);
add('burpee','膝髖','髖','站立 蹲撐 後跳 上跳','站穩後屈膝下蹲|雙手先撐穩地面|雙腳向後跳成高棒式|雙腳收回再向上跳，屈膝落地',[0,.225,.43,.86]);
add('climber','髖膝','膝','拉膝 後伸 換腿 回位','膝蓋往胸口靠近|雙手固定，將腿伸回|換另一膝向前帶|雙腳交替，保持髖部穩定',halves,'Left');
add('bridge','髖膝','髖','屈膝 抬臀 頂點 放下','雙腳踩地，手臂放身側|夾緊臀部，抬起骨盆|觀察肩、髖與膝的連線|控制臀部慢慢落地');
add('crunch','髖頸','肩','仰躺 捲起 頂點 還原','雙臂交叉，雙腳踩穩|吐氣，讓肩胛離地|上背捲起，骨盆留在地面|吸氣，慢慢放下上背');
add('jack','肩膝','腕','合攏 跳開 落地 併回','屈膝準備，雙臂靠身側|雙腳打開，手臂從側邊上舉|雙腳分開落地，膝蓋微彎|雙腿收攏，手臂放下',halves);
add('superman','肩髖','腕','俯臥 抬起 停留 放下','雙手向前伸長|雙臂和雙腿一起抬起|目光朝下，保持軀幹穩定|手腳一起緩緩落下',[0,.17,.5,.83]);
add('sideplank','肘髖','髖','手肘 肩膀 髖部 雙腳','下方前臂撐地|肩膀在支撐肘上方|髖部抬起，觀察側身連線|雙腳上下疊放',halves);
add('dips','肘肩','肘','撐起 下降 低點 推回','掌根靠穩椅緣|彎曲手肘，臀部靠近椅緣|觀察手肘向後彎曲|雙手下壓，伸肘撐起');
add('highknees','膝髖','膝','支撐 提膝 落腳 換腳','站穩，準備交替提膝|抬起大腿，軀幹維持直立|腳落回身體下方|換側提膝，保持節奏',halves,'Left');
add('wallsit','膝髖','膝','背部 髖部 膝蓋 腳掌','上背貼牆，肩膀放鬆|觀察大腿與軀幹的夾角|膝蓋方向對齊腳尖|腳掌平貼地面',halves);
add('pullup','肘肩','肩','懸垂 上拉 頂點 下降','雙手握穩單槓|手肘向下拉，抬起身體|觀察肩膀和單槓的距離|控制速度，慢慢伸直手臂');
add('diamond','肘肩','肘','撐起 下降 低點 推起','雙手靠攏，放在胸口下方|手肘沿身側彎曲|胸口接近雙手，穩住髖部|手掌推地，軀幹一起上升');
add('jumpsquat','膝髖','髖','站立 蓄力 騰空 落地','雙腳踩穩，準備下蹲|屈髖屈膝，臀部後移|伸展雙腿向上跳|落地後屈膝緩衝',[0,.38,.67,.885]);
add('birddog','髖肩','踝','跪撐 伸展 收回 換邊','雙手和雙膝撐地|對側手腳分別向前後伸長|手和膝回到原位|換另一組手腳，骨盆保持平穩',halves,'Left');
add('bicycle','髖膝','膝','左收膝 回正 右收膝 換邊','右肩轉向左膝，右腿伸長|胸口回正，上背保持抬起|左肩轉向右膝，左腿伸長|雙手輕放耳側，換邊不拉頭',halves,'Left');
add('march','膝髖','膝','站立 踏步 落腳 換側','站穩後轉移重心|提膝並自然擺臂|腳掌落地後再換重心|換腳抬膝，維持相同步幅',halves,'Left');
add('buttkick','膝髖','踝','準備 後勾 回位 換腳','站直，膝蓋放鬆|彎膝，腳跟往臀部靠近|小腿放下，腳掌回到身下|換腳後勾，保持大腿穩定',halves,'Left');
add('kickclap','髖膝','膝','舉手 踢拍 收回 換腿','雙臂向上伸展|向前踢腿，雙手在腿前拍合|放下腳，雙臂重新上舉|換腿踢出，支撐腳站穩',halves,'Right');
add('punch','肘肩','腕','護臉 出拳 收拳 換手','雙拳收在臉前|拳頭向前送，另一手留在臉前|沿出拳方向收回|換手直拳，手腕順著前臂',[0,.21,.5,.71],'Left');
add('uppercut','肘肩','腕','防守 蓄力 上勾 換手','雙拳護在下巴前|屈膝，拳頭降到腰側|伸腿帶動拳頭向上|收拳後換手上勾',[0,.11,.25,.75],'Left');
add('armcircle','肩肘','腕','上緣 向前 下緣 向後','雙臂向兩側伸展|手臂往前畫弧，肩膀放鬆|手肘微彎，繞過下方|往後繞回，後半段反向',[0,.35/8.4,.6/8.4,.85/8.4]);
add('stepjack','肩膝','腕','併腳 側踏 合攏 換側','雙手自然垂下|單腳往外踏，雙臂上舉|收腳時手臂同步放下|換邊側踏，支撐腳保持貼地',halves,'Left');
add('steptouch','膝髖','骨盆','併步 側跨 拍手 回跨','腳尖併靠，膝蓋微彎|側跨時打開雙臂|重心移過去，雙手拍合|往另一邊跨回，保持節奏',halves);
add('sideleg','髖膝','踝','站立 側抬 收回 換腿','雙手放在髖部|腿往側邊抬，腳尖朝前|慢慢放回，重心移到另一腳|換側抬腿，軀幹保持穩定',halves,'Left');
add('sidecrunch','髖膝','膝','準備 提膝 回正 換側','雙手靠近耳側，手肘打開|側邊提膝，上身向同側彎|身體回正，腳掌踩穩|換側收縮腰腹',halves,'Left');
add('hula','髖膝','骨盆','側移 回中 換側 回擺','膝蓋放鬆，骨盆移向一側|臀部經過中心位置|骨盆移向另一側|手臂配合擺動，雙腳踩穩',halves);
add('sidelunge','膝髖','髖','寬站 側蹲 回中 換側','雙腳寬站，雙手靠近胸前|重心移向屈膝側，另一腿伸長|推地回到中間|換邊屈膝，臀部向後坐',halves,'Left');
add('skihop','膝髖','骨盆','蓄力 側跳 落地 跳回','雙腳靠近，屈膝準備|雙腳一起向側面跳|屈膝承接落地|往反方向跳回',halves);
add('sidebend','肩髖','腕','站直 側彎 回正 換側','雙腳踩穩，雙手靠近腰側|一手越過頭頂向對側延伸|軀幹回正，放下手臂|換手向另一側伸展',halves,'Left');
add('dbgoblet','膝髖','啞鈴','捧鈴 下蹲 低點 站起','雙手把啞鈴捧在胸前|屈髖屈膝，啞鈴靠近身體|雙腳踩穩，膝蓋跟隨腳尖|推地站起，保持啞鈴穩定');
add('dbrdl','髖膝','啞鈴','站直 後推 低點 回正','雙手持鈴放在大腿前|膝蓋微彎，髖部向後推|啞鈴靠近小腿，背部保持平直|臀部向前帶，回到站姿');
add('dbrow','肘肩','啞鈴','俯身 後拉 頂點 放下','上身前傾，雙臂自然垂下|手肘沿身側向後拉|啞鈴靠近腰側，保持背部穩定|上身維持角度，慢慢伸肘');
add('dbpress','肘肩','啞鈴','肩側 上推 頂點 放下','啞鈴停在肩膀兩側|雙臂向上推，軀幹保持穩定|觀察手腕和手肘的位置|緩緩放回肩膀兩側');
add('dblateral','肩肘','啞鈴','垂臂 側舉 頂點 放下','啞鈴放在身側|手肘微彎，往兩側抬起|雙臂接近肩高，肩膀放鬆|雙手控制速度放下');
add('dbhammer','肘肩','啞鈴','垂臂 彎舉 還原 換手','掌心相對，雙臂垂下|單手彎舉，手肘貼近身側|慢慢伸直手臂|另一手上舉，掌心維持朝內',[0,.215,.5,.715],'Left');
add('dbtricep','肘肩','啞鈴','高舉 屈肘 低點 伸肘','雙手握穩啞鈴，上臂靠耳側|彎曲手肘，啞鈴往頭後移|上臂維持朝上|伸直手肘，將啞鈴舉回頭頂');
add('dbrevlunge','膝髖','膝','站直 後跨 收腳 換邊','雙手持鈴，站穩再跨步|單腳後跨，前腳踩穩|以前腳推地，後腳收回|換腳後跨，啞鈴保持在身側',halves,'Left');
add('dbrenegade','肘肩','啞鈴','支撐 上拉 放回 換手','雙手握鈴支撐，雙腳分開|一側手肘向後帶|放回啞鈴，重新穩住重心|換手划船，減少骨盆轉動',halves,'Left');
add('dbfarmer','膝髖','啞鈴','起步 前進 轉身 走回','雙手提鈴，身體站直|步幅保持穩定，手臂自然下垂|小步換方向，啞鈴貼近身側|轉身後繼續穩定行走',[0,.18,.4167,.68]);
add('dbcalf','踝膝','踝','站穩 提踵 頂點 放下','雙腳平放，啞鈴垂在身側|前腳掌踩穩，腳跟抬起|保持平衡，觀察腳踝角度|腳跟緩緩回到地面');
add('dbbridge','髖膝','啞鈴','仰躺 抬臀 頂點 放下','雙手扶穩髖部的啞鈴|雙腳踩地，臀部帶動啞鈴上升|觀察肩、髖和膝的連線|控制骨盆和啞鈴一起下降');
Object.assign(lessons.plank,{checks:['肘','肩','髖','頸']});
Object.assign(lessons.sideplank,{checks:['肘','肩','髖','踝']});
Object.assign(lessons.wallsit,{checks:['肩','髖','膝','踝']});
const sag={bad:'髖部下沉',good:'保持軀幹穩定',bones:'^(pelvis|spine_01|spine_02)$'};
for(const name of ['plank','diamond'])lessons[name].fault=sag;
lessons.climber.fault={...sag,bad:'臀部抬得過高'};
lessons.dbhammer.fault={bad:'手肘向前抬起',good:'上臂保持穩定',bones:'^upperarm_'};
lessons.dbrevlunge.fault={bad:'前膝向前滑移',good:'前腳站穩',bones:'^(thigh_|calf_)'};

export function stages(phases,lesson){
  if(lesson.times){
    const times=lesson.times;
    return {times,index(t){
      if(lesson===lessons.armcircle){
        return Math.round(armCirclePhase(t)*4)%4;
      }
      let i=0;
      while(i<3&&t>=(times[i]+times[i+1])/2)i++;
      return t>(times[3]+1)/2?0:i;
    }};
  }
  const first=phases[0],last=phases.at(-1);
  const middle=p=>(p.a+p.b)/2;
  const peak=(first.b+last.a)/2;
  return {times:[0,middle(first),peak,middle(last)],index(t){
    if(t<first.a+.12*(first.b-first.a)||t>last.b-.08*(last.b-last.a))return 0;
    if(t<first.b-.08*(first.b-first.a))return 1;
    return t<=last.a+.08*(last.b-last.a)?2:3;
  }};
}
