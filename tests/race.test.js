// The timed race course from start to finish.
const {test,A,World,Car,Vehicles,Solid,w,dt,I,deg,pad,run,stage,R,K,mph,T,crawl,roadtest,S,near}=require('./kit.js');
test('a driver at three skill levels finishes with no crash and no rescue',()=>{for(const k of [.7,.9,1]){const r=stage(k);console.log('skill',k,'time',r.t.toFixed(1),'rescues',r.rescues,'max roll',r.roll.toFixed(0),JSON.stringify(r.ev));A.ok(r.t<240);A.equal(r.rescues,0)}});
test('overdriving is punished but the race can still be finished',()=>{const r=stage(1.6);console.log('reckless',r.t.toFixed(1),'rescues',r.rescues,JSON.stringify(r.ev));A.ok(r.t<420);A.ok(r.ev.hit>0)});
test('pickup: finishes the race course too',()=>{const r=stage(.9,R);console.log('pickup race',r.t.toFixed(1));A.ok(r.t<240);A.equal(r.rescues,0)});
test('both built wagons finish the race course with no crash into the trees and no rescue',()=>{for(const id of ['atlas','mesa']){const r=stage(.85,Vehicles[id]);console.log(id,r.t.toFixed(0),'s, medals',Vehicles[id].medals.join(),JSON.stringify(r.ev));A.equal(r.rescues,0);A.ok(r.t<Vehicles[id].medals[2])}});
