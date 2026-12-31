import { createUnit, setPose, stationKeys } from '/diorama/models.js?v=18.52.1';
import { initialStage } from '/diorama/stage.js?v=18.56.1&r=2';
import { initialCamera, ratios } from '/diorama/camera.js?v=18.54';

// A fixed composition: x, z, stance, heading and scale. Reopening the
// sample must not roll the random settings used when adding new sheep.
const flock = [
  [-6.29, -3.8, 1, -11, 0.95],
  [-6.42, -6.28, 0, -66, 1],
  [-5.26, -4.89, 2, 105, 1],

  [-4.64, -3.99, 0, 164, 1],
  [-3.29, -4.24, 1, 42, 1],
  [-4.12, -8.21, 2, 22, 1],
  [0.76, -7.03, 0, 121, 1],
  [-4.1, -2.26, 1, 13, 0.95],

  [-5.23, -3.2, 2, -88, 0.95],
  [-5.37, -7.02, 2, -17, 1],
  [-3.38, -1.68, 0, 16, 0.95],

  [-3.35, 0.22, 1, -4, 1],
  [-2.7, -1.28, 1, -2, 1],
  [-1.87, -2.72, 2, 63, 0.95],
  [-2.26, 0.98, 1, -40, 0.95],
  [6.73, -3.58, 0, -104, 0.95],
  [7.3, -5.49, 2, 107, 1],

  [-5.07, -1.85, 0, 171, 0.95],
  [-4.34, -0.46, 1, 128, 0.95],

  [-3.13, -5.23, 2, 101, 1],
  [1.96, 1.39, 0, -25, 0.95],
  [0.12, -5.94, 0, -117, 0.95],
  [5.53, -1.34, 2, 169, 1],

  [-4.46, 0.96, 0, -52, 1],
  [-0.29, 2.46, 1, -86, 1],
  [4.91, -0.09, 1, -71, 1],
  [-1.5, -0.94, 2, 25, 1],
];

export function sunriseCamera(ratio='preview'){
  // The preview lens already fits a 3:2 frame. A narrow fixed crop
  // needs a wider vertical field to retain the same left and right edges.
  const factor=Math.max(1,1.5/(ratios[ratio]??1.5));
  const fov=Math.min(85,Math.ceil(360/Math.PI*Math.atan(Math.tan(19*Math.PI/180)*factor)));
  return {...initialCamera(),x:-.2,y:2.58,z:-2.22,az:-6,el:4,
    distance:14,focus:14,fov,ratio,size:1920};
}

export function newYearScene(){
  const leader=createUnit('highmacs',4.07,-4.55);
  setPose(leader,'kneel');
  Object.assign(leader.values,{armR:0,swingR:0,elbowR:40,armL:0,swingL:0,elbowL:0,turn:-23,head:45});
  leader.yaw=-35;
  leader.paint='skySplit';
  leader.stores=Object.fromEntries(stationKeys.map(key=>[key,'none']));
  const herd=flock.map(([x,z,sheepPose,yaw,scale])=>({
    ...createUnit('sheep',x,z),sheepPose,yaw,scale
  }));
  const left=createUnit('javelinKadomatsu',-4.96,2.21);
  const right=createUnit('javelinKadomatsu',3.48,3.31);
  left.scale=right.scale=.8;
  left.yaw=19;
  right.yaw=-31;
  return {units:[leader,...herd,left,right],stage:{...initialStage(),terrain:'plain',backdrop:'fuji'},
    camera:sunriseCamera(),views:[]};
}
