/* Business rules (Section 8 of the Experiment 2 document). Pure functions only. */
const RULES={maxActive:3,maxExtensions:2,overGrace:15,overBlock:30,overFee:30,idleGrace:10,idleFee:2,noShowAfter:15,noShowFee:50,cancelFreeBefore:30,cancelFee:20,lateFeeDay:10,lateFeeCap:100,blockAfterDays:7,freeExit:10};
const MIN=60000,HOUR=3600000,DAY=86400000;
const Rules={
  startedHours:ms=>Math.max(1,Math.ceil(ms/HOUR)),
  walkInCharge:(ms,rate)=>ms<=RULES.freeExit*MIN?0:Rules.startedHours(ms)*rate,
  overstayFee:(bookedEnd,exit)=>exit-bookedEnd<=RULES.overGrace*MIN?0:Math.ceil((exit-bookedEnd)/(RULES.overBlock*MIN))*RULES.overFee,
  idleFee:(done,unplug)=>Math.max(0,Math.floor((unplug-done)/MIN)-RULES.idleGrace)*RULES.idleFee,
  energyCharge:(kwh,rate)=>Math.round(kwh*rate*100)/100,
  cancelFee:(start,now)=>start-now>=RULES.cancelFreeBefore*MIN?0:RULES.cancelFee,
  lateFee:(billed,now)=>Math.min(RULES.lateFeeCap,Math.max(0,Math.floor((now-billed)/DAY))*RULES.lateFeeDay),
  overlaps:(a1,a2,b1,b2)=>a1<b2&&b1<a2
};
