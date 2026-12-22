/* Project demonstration: feature register, live test cases, data model and increments */
const FEATURES=`User registration|1|driver|profile
Login with CAPTCHA|1|out|
OTP password reset|2|out|
Role-based access|1|admin|overview
Profile management|1|driver|profile
Vehicle garage|1|driver|garage
Search menu|1|driver|find
Live availability view|1|driver|find
Nearby lots on map|2|driver|map
Connector compatibility check|2|driver|find
Favourite locations|2|driver|find
EV trip planner|3|driver|trip
Navigate to slot|2|driver|bookings
Reserve a slot|1|driver|find
Modify booking|2|driver|bookings
Cancel booking|1|driver|bookings
Extend booking|2|driver|bookings
Auto release on no-show|2|driver|bookings
Waitlist / charger queue|3|driver|find
Recurring booking|3|driver|find
Walk-in parking|1|attendant|gate
Manual check-in / check-out|1|attendant|gate
QR code check-in|2|attendant|gate
RFID / FASTag entry|3|attendant|gate
ANPR number plate reading|3|attendant|gate
Find my vehicle|2|driver|bookings
Start / stop charging|2|driver|charge
Live charging status|2|driver|charge
Charge target|3|driver|charge
Charge-complete alert|2|driver|alerts
Charger health monitoring|3|technician|maint
Tariff management|1|admin|tariffs
Cost estimate|2|driver|find
Combined invoice|1|driver|pay
Multiple payment methods|1|driver|pay
Wallet|2|driver|pay
Penalty management|2|driver|pay
Refunds|3|driver|pay
Monthly pass|3|driver|pay
Coupons and reward points|3|driver|pay
Notifications|2|driver|alerts
Ratings and complaints|3|driver|help
SOS / help button|3|driver|help
Maintenance tickets|3|technician|maint
Lot, slot and charger management|1|admin|manage
Staff management|2|admin|people
Violation and blacklist|3|admin|people
Reports dashboard|3|admin|reports
Audit log|3|admin|audit`.split('\n').map((l,i)=>{const [name,inc,role,route]=l.split('|');return {id:'F'+String(i+1).padStart(2,'0'),name,inc:+inc,role,route}});
let testResults=null;
function runTests(){
  const saved=db,savedOffset=offset,results=[];sandbox=true;
  const base=new Date();base.setDate(base.getDate()+1);base.setHours(8,0,0,0);
  const at=t=>offset=t-Date.now();
  const rejects=fn=>{try{fn();return ''}catch(e){return e.message}};
  const t=(id,name,fn)=>{at(+base);seed();try{const [pass,actual]=fn(+base);results.push({id,name,pass:!!pass,actual})}catch(e){results.push({id,name,pass:false,actual:'Error: '+e.message})}};
  const book=(T,slot='L2-B2',h=1,len=1,userId='U1',vehicleId='V2')=>Svc.reserve({userId,vehicleId,slotId:slot,start:T+h*HOUR,end:T+(h+len)*HOUR});
  const evIn=T=>{const r=book(T,'L2-A1',0,6,'U1','V1');return Svc.checkIn(r.id,'QR code')};
  try{
  t('TC01','Register with an email already in use',()=>{const m=rejects(()=>Svc.register({name:'Test User',email:'driver@demo.in',phone:'9876543210',password:'Pass1234'}));return [m.includes('already'),m]});
  t('TC02','Wrong CAPTCHA',()=>{const ok=checkCaptcha('ZZZZZ','AB2CD');return [!ok,ok?'Accepted':'Refused']});
  t('TC03','A fourth active booking',T=>{book(T,'L2-B2',1);book(T,'L2-B3',3);book(T,'L2-B4',5);const m=rejects(()=>book(T,'L2-B5',7));return [m.includes('limit'),m]});
  t('TC04','Two users, same bay, overlapping time',T=>{book(T);Svc.addVehicle('U2',{reg:'TN01AA1111',model:'Swift',type:'Car',connector:''});const m=rejects(()=>book(T,'L2-B2',1.5,1,'U2',db.vehicles.at(-1).id));return [m.includes('Already'),m]});
  t('TC05','Extend when the next period is free',T=>{const r=book(T);Svc.extend(r.id,60);return [r.end===T+3*HOUR,'New end '+fmt(r.end)]});
  t('TC06','Extend when the next period is booked',T=>{const r=book(T);book(T,'L2-B2',2,1,'U2',(Svc.addVehicle('U2',{reg:'TN01AA2222',model:'Swift',type:'Car',connector:''})).id);const end=r.end,m=rejects(()=>Svc.extend(r.id,30));return [m&&r.end===end,m]});
  t('TC07','A third extension',T=>{const r=book(T);Svc.extend(r.id,30);Svc.extend(r.id,30);const m=rejects(()=>Svc.extend(r.id,30));return [m.includes('only 2'),m]});
  const late=mins=>T=>{const r=book(T,'L2-B2',0,1),s=Svc.checkIn(r.id,'Manual entry');at(r.end+mins*MIN);const fee=Svc.checkOut(s.id).lines.find(l=>l[0]==='Overstay');return fee?fee[1]:0};
  t('TC08','Exit 10 minutes after booked end',T=>{const f=late(10)(T);return [f===0,'Penalty '+money(f)]});
  t('TC09','Exit 50 minutes after booked end',T=>{const f=late(50)(T);return [f===60,'Penalty '+money(f)]});
  t('TC10','Unplug 25 minutes after charging completes',T=>{const s=evIn(T),c=Svc.startCharge(s.id,{soc:20,targetPct:50});at(Svc.doneAt(c)+25*MIN);Svc.stopCharge(c.id);return [c.idle===30,'Idle fee '+money(c.idle)]});
  t('TC11','DC charging of 18.5 kWh',()=>{const a=Rules.energyCharge(18.5,plan().dc);return [a===407,money(a)]});
  t('TC12','Walk-in stays 2 h 05 min',T=>{const s=Svc.walkIn('TN33ZZ1234','L2-B3');at(T+125*MIN);const p=Svc.checkOut(s.id);return [p.total===120,money(p.total)]});
  t('TC13','Cancel 45 and 10 minutes before start',T=>{const a=book(T,'L2-B2',1),b=book(T,'L2-B3',3);at(a.start-45*MIN);const x=Svc.cancel(a.id);at(b.start-10*MIN);const y=Svc.cancel(b.id);return [x===0&&y===20,money(x)+' and '+money(y)]});
  t('TC14','Driver does not arrive',T=>{const r=book(T);at(r.start+16*MIN);Svc.tick();const f=db.penalties.find(p=>p.resId===r.id);return [r.status==='No-show'&&f&&f.amount===50,r.status+', fee '+money(f?f.amount:0)]});
  t('TC15','Bill unpaid for 3 days and 15 days',T=>{const a=Rules.lateFee(T,T+3*DAY),b=Rules.lateFee(T,T+15*DAY);return [a===30&&b===100,money(a)+' and '+money(b)]});
  t('TC16','Non-electric car selects a charging bay',T=>{const m=rejects(()=>book(T,'L2-A1'));return [m.includes('electric'),m]});
  t('TC17','Code of a cancelled booking is scanned',T=>{const r=book(T,'L2-B2',0,1);Svc.cancel(r.id);const m=rejects(()=>Svc.checkIn(r.id,'QR code'));return [m.includes('cancelled'),m]});
  t('TC18','Charger marked faulty',T=>{Svc.report('CH-L2-1','Cable damaged','U5');const m=rejects(()=>book(T,'L2-A1',1,1,'U1','V1'));return [m&&db.tickets[0].chargerId==='CH-L2-1',m+' Ticket '+db.tickets[0].id]});
  }finally{db=saved;offset=savedOffset;sandbox=false}
  return results}
const MODEL={users:'User',vehicles:'Vehicle',lots:'Parking lot',slots:'Parking slot',reservations:'Reservation',sessions:'Parking session',chargers:'Charger',chargingSessions:'Charging session',plans:'Pricing plan',payments:'Payment',staff:'Staff',tags:'Access tag',passes:'Subscription pass',waitlist:'Waitlist',penalties:'Penalty',walletTxns:'Wallet transaction',coupons:'Coupon',notifications:'Notification',feedback:'Feedback',tickets:'Maintenance ticket'};
function projectView(){const passed=testResults&&testResults.filter(r=>r.pass).length;return `<div class="head"><h1>Project demonstration</h1><p class="muted">Software Engineering, Experiment 2: Incremental Process Model</p></div>
  <section><h2>Increments</h2><p>Switch the release to show the system as it stood after each increment.</p><div class="row" style="margin-top:10px">${[[1,'Increment 1: core product'],[2,'Increment 2: charging and self-service'],[3,'Increment 3: automation and management']].map(([n,l])=>`<button class="btn ${db.release===n?'go':'ghost'}" data-a="release" data-id="${n}" aria-pressed="${db.release===n}">${l}</button>`).join('')}</div></section>
  <section><div class="row between"><h2>Test cases</h2><button class="btn" data-a="tests">Run all 18 tests</button></div>${testResults?`<p><b>${passed} of ${testResults.length} passed.</b> Tests run on a separate copy of the data.</p>${table(['ID','Test case','Actual result','Verdict'],testResults.map(r=>[r.id,r.name,esc(r.actual),`<span class="tag ${r.pass?'g':'r'}">${r.pass?'Pass':'Fail'}</span>`]))}`:empty('Run the tests to check every business rule against the live code.')}</section>
  <section><h2>Feature register (${FEATURES.length})</h2>${table(['ID','Feature','Increment','Used by',''],FEATURES.map(f=>[f.id,f.name,f.inc,f.role==='out'?'Sign-in screen':f.role,f.inc<=db.release?`<button class="link" data-a="try" data-id="${f.id}">Open</button>`:'<small>Not yet released</small>']))}</section>
  <section><h2>Data model (20 entities)</h2>${table(['Entity','Records','Fields'],Object.entries(MODEL).map(([k,n])=>[n,db[k].length,`<small>${db[k][0]?Object.keys(db[k][0]).join(', '):'created on first use'}</small>`]))}</section>`}
