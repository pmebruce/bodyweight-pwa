// Angles are included angles of three model landmarks, not target ranges.
export const joints={
  膝:['UpLeg','Leg','Foot'],髖:['Arm','UpLeg','Leg'],
  肘:['Arm','ForeArm','Hand'],肩:['UpLeg','Arm','ForeArm'],
  頸:['Spine2','Neck','HeadTop_End']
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
export function stages(phases){
  const first=phases[0],last=phases.at(-1);
  const middle=p=>(p.a+p.b)/2;
  const peak=(first.b+last.a)/2;
  return {times:[0,middle(first),peak,middle(last)],index(t){
    if(t<first.a+.12*(first.b-first.a)||t>last.b-.08*(last.b-last.a))return 0;
    if(t<first.b-.08*(first.b-first.a))return 1;
    return t<=last.a+.08*(last.b-last.a)?2:3;
  }};
}
