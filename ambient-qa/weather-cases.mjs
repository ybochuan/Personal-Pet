// Approved local choreography + intensity differentiation for sibling codes.
// These are independent expectations, not generated from the implementation.
export const matrix=[
 [0,'clear','晴','白天先追光拍边缘，肩下沉侧卧，尾尖两晃；夜追双星、圈尾，不戴帽。'],
 [1,'cloudy','晴间少云','光带长，云影边缘掠过才抬爪，复明时松爪。'],
 [2,'cloudy','局部多云','云层遮光更久，爪追边缘，光斑消失才落地。'],
 [3,'cloudy','阴','窗边伏卧，单次眨眼，转耳看窗，不追光。'],
 [45,'cloudy','雾','呵出圆雾，擦出透明带，慢慢返白，无冰。'],
 [48,'cloudy','冻雾','角落枝霜蔓延，缩爪、两爪相贴回暖。'],
 [51,'rain','轻毛毛雨','稀疏檐滴，接单滴，抖爪两下，退半步。'],
 [53,'rain','中毛毛雨','滴距较短，仍只接一滴，落点在爪心。'],
 [55,'rain','密毛毛雨','檐滴更密，撤爪后仍沿旧路径落，不开大伞。'],
 [56,'rain','轻冻毛毛雨','细滴碰地成小冰点，单爪滑，尾尖反向。'],
 [57,'rain','密冻毛毛雨','细滴更密、冰面扩大，低重心绕开。'],
 [61,'rain','小雨','看洼后撑伞，第一圈水珠外扩，绕洼尾尖最后过。'],
 [63,'rain','中雨','靴边只踩一次，溅起、落下成波纹，低头看鞋。'],
 [65,'rain','大雨','檐外雨幕，收伞靠墙，甩水再拿毛巾擦脸。'],
 [66,'rain','轻冻雨','大滴碰地结反光冰片，单爪打滑再转向。'],
 [67,'rain','强冻雨','冰片更宽，尾巴反向稳住重心，不摔倒。'],
 [71,'snow','小雪','鼻尖追主雪花，爪接住停半拍再化，末尾耳弹。'],
 [73,'snow','中雪','轻走两三步，左右落脚后才印梅花，回头看印。'],
 [75,'snow','大雪','前景遮挡，耳、肩、头、前爪依次钻出；不缩猫。'],
 [77,'snow','雪粒','雪粒落须，闭眼轻喷嚏，粒子离脸散开。'],
 [80,'rain','弱阵雨','稀疏雨柱停一拍，探头，雨回时收头。'],
 [81,'rain','中阵雨','雨柱和溅水更密，探头间隙更短。'],
 [82,'rain','强阵雨','檐溅最强，迅速缩头，不能混成雷雨。'],
 [85,'snow','弱阵雪','先留脚印，短风雪逐步盖印，回望。'],
 [86,'snow','强阵雪','盖印更快更厚，回望，不立即清空脚印。'],
 [95,'rain','雷雨','雨起、竖耳、下沉入箱收尾，先探单耳后露脸。'],
 [96,'rain','雷雨轻雹','小雹两跳，推窗、落爪，隔玻璃看。'],
 [97,'rain','强雷雨','入箱后比 95 藏得久，单耳再露脸；不闪屏。'],
 [99,'rain','雷雨重雹','大雹两跳与雨滴路径不同，推窗挡雹，不是雪花。'],
].map(([code,condition,title,visual])=>({code,condition,title,visual}))
export const A={id:900001,name:'夹具甲城',latitude:1.25,longitude:2.5}
export const B={id:900002,name:'夹具乙城',latitude:-3.5,longitude:-4.25}
export const place=p=>({kind:'city',cityId:String(p.id),label:p.name,latitude:p.latitude,longitude:p.longitude})
export const key='lancompanion.weather-place.v1'
export const start=Date.UTC(2026,11,12,4,0)
export const min=60000
export function sample(code,observedAt=start-2*min,{forecast=0,day=true,temp=22,validAt=start+45*min}={}){
 return {timezone:'Asia/Shanghai',current:{time:Math.floor(observedAt/1000),temperature_2m:temp,weather_code:code,is_day:+day,wind_speed_10m:6,wind_gusts_10m:10,relative_humidity_2m:48},
   hourly:{time:[Math.floor(validAt/1000)],temperature_2m:[22],weather_code:[forecast]}}
}
