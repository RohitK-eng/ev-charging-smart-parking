/* Router, event handling and start-up */
const NAV={driver:[['find','Find a bay','p',1],['map','Nearby','map',2],['bookings','My bookings','ticket',1],['charge','Charging','bolt',2],['pay','Payments','card',1],['garage','My vehicles','car',1],['trip','Trip planner','route',3],['alerts','Alerts','bell',2],['help','Help','help',3],['profile','Account','user',1]],
  attendant:[['gate','Gate console','gate',1],['profile','Account','user',1]],technician:[['maint','Maintenance','tool',3],['profile','Account','user',1]],
  admin:[['overview','Overview','chart',1],['manage','Lots and bays','p',1],['gate','Gate','gate',1],['tariffs','Tariffs','card',1],['people','People','user',1],['maint','Maintenance','tool',3],['reports','Reports','list',3],['audit','Audit log','check',3]]};
const VIEWS={find:findView,map:mapView,bookings:bookingsView,charge:chargeView,pay:payView,garage:garageView,trip:tripView,alerts:alertsView,help:helpView,profile:profileView,gate:gateView,maint:maintView,overview:overviewView,manage:manageView,tariffs:tariffView,people:peopleView,reports:reportsView,audit:auditView,project:projectView};
const route=()=>location.hash.slice(1);
const go=r=>{if(route()===r)render();else location.hash=r};
function render(){
  const u=currentUser(),app=$('#app');
  if(!u){app.innerHTML=authView();drawCaptcha();return}
  const nav=NAV[u.role].filter(n=>n[3]<=db.release).concat([['project','Project demo','list',1]]);
  let r=route();if(!nav.some(n=>n[0]===r))r=nav[0][0];
  const unread=db.notifications.filter(n=>n.userId===u.id&&!n.read).length,y=scrollY;
  app.innerHTML=`<header class="top"><div class="bar"><a class="brand" href="#${nav[0][0]}"><span class="sign">${icon('p')}</span>EV Charging &amp; Smart Parking Management System</a><button class="btn sm clock" data-a="clock">${icon('clock')} ${fmt(clock())}</button><span>${esc(u.name)}</span><button class="btn sm" data-a="logout">${icon('out')} Sign out</button></div>
  <nav class="nav" aria-label="Main">${nav.map(n=>`<a href="#${n[0]}" ${n[0]===r?'aria-current="page"':''}>${icon(n[2])}${n[1]}${n[0]==='alerts'&&unread?`<span class="badge">${unread}</span>`:''}</a>`).join('')}</nav></header><main>${VIEWS[r]()}</main>`;
  scrollTo(0,y)}
const methods=()=>db.release>1?['UPI','Card','FASTag','Wallet','Cash']:['Cash','UPI'];
function payDialog(kind,id){const x=get(kind,id),amt=(x.total||x.amount)+(db.release>1?Rules.lateFee(x.billed||x.date,clock()):0);modal('Pay '+money(amt),`<form class="form" data-f="pay"><input type="hidden" name="kind" value="${kind}"><input type="hidden" name="id" value="${id}">${select('Payment method','method',methods(),methods()[0],'',true)}<p class="wide muted">Test mode: no money moves and no card details are asked.</p><div class="wide"><button class="btn go">Pay now</button></div></form>`)}
function invoice(id){const p=get('payments',id);modal('Receipt '+p.id,`<div class="receipt"><p class="muted">${fmt(p.billed)}, ${esc(p.purpose)}</p>${p.lines.map(l=>`<div><span>${esc(l[0])}</span><b>${money(l[1])}</b></div>`).join('')}<div class="total"><span>Total</span><span>${money(p.total)}</span></div><p>${tagFor(p.status)} ${p.method?'by '+esc(p.method):''}</p></div><div class="row" style="margin-top:12px">${p.status==='Unpaid'&&p.userId===me?`<button class="btn go" data-a="payNow" data-kind="payments" data-id="${p.id}">Pay now</button>`:''}${p.status==='Paid'&&p.userId===me&&db.release>2&&!db.refunds.some(r=>r.paymentId===p.id)?`<button class="btn ghost" data-a="askRefund" data-id="${p.id}">Ask for a refund</button>`:''}</div>`)}
const ACTIONS={
  close:closeModal, newCaptcha:drawCaptcha,
  authTab:d=>{authTab=d.id;render()},
  fill:d=>{if(authTab!=='login'){authTab='login';render()}$('[name=id]').value=d.id;$('[name=password]').value='Demo@123';$('[name=captcha]').focus();toast('Now type the CAPTCHA and sign in.')},
  forgot:()=>modal('Reset password',db.release<2?'<p>Ask the lot admin to reset your password. OTP reset arrives in Increment 2.</p>':`<form class="form" data-f="otpSend">${field('Registered email or mobile','id','text','required',true)}<div class="wide"><button class="btn go">Send code</button></div></form>`),
  logout:()=>{setUser(null);location.hash='';render()},
  lot:d=>{ui.lot=d.id;ui.q='';ui.sel='';render()}, openLot:d=>{ui.lot=d.id;ui.q='';ui.sel='';go('find')},
  pick:d=>{const why=Svc.clash(d.id,ui.start,ui.end,get('vehicles',ui.vehicle));if(why){ui.sel='';render();toast(why,true);return}ui.sel=d.id;render()},
  fav:d=>{const f=currentUser().favs;f.includes(d.id)?f.splice(f.indexOf(d.id),1):f.push(d.id);render()},
  queue:()=>{const v=get('vehicles',ui.vehicle);Svc.joinWaitlist(me,ui.lot,ui.type||(v.ev?'EV':v.type==='Two-wheeler'?'Two-wheeler':'Normal'));toast('You are in the queue. We will alert you.');go('bookings')},
  cancel:d=>{const r=get('reservations',d.id),fee=db.release>1?Rules.cancelFee(r.start,clock()):0;modal('Cancel '+r.id+'?',`<p>${fee?`A late cancellation fee of ${money(fee)} will be added.`:'There is no fee at this time.'}</p><form class="form" data-f="cancel" style="margin-top:10px"><input type="hidden" name="id" value="${r.id}">${select('Reason','reason',['Change of plan','Found another place','Vehicle problem'],'','',true)}<div class="wide"><button class="btn red">Cancel booking</button></div></form>`)},
  extend:d=>modal('Extend '+d.id,`<form class="form" data-f="extend"><input type="hidden" name="id" value="${d.id}">${select('Add time','mins',[[30,'30 minutes'],[60,'1 hour'],[120,'2 hours']],30,'',true)}<div class="wide"><button class="btn go">Extend booking</button></div></form>`),
  modify:d=>{const r=get('reservations',d.id);modal('Change '+r.id,`<form class="form" data-f="modify"><input type="hidden" name="id" value="${r.id}">${select('Vehicle','vehicle',myVehicles().map(v=>[v.id,v.reg]),r.vehicleId,'',true)}${field('From','start','datetime-local',`value="${localInput(r.start)}"`)}${field('To','end','datetime-local',`value="${localInput(r.end)}"`)}<div class="wide"><button class="btn go">Save new time</button></div></form>`)},
  selfScan:d=>{Svc.checkIn(d.id,db.release>1?'QR code':'Manual entry');toast('Gate open. You are checked in.');render()},
  where:d=>{const s=get('sessions',d.id);modal('Your vehicle is in bay '+get('slots',s.slotId).no,deck(lotOf(s.slotId).id,{mark:s.slotId,action:'close'}))},
  leave:d=>{const q=Svc.quote(d.id);modal('Check out',`<div class="receipt">${q.lines.map(l=>`<div><span>${esc(l[0])}</span><b>${money(l[1])}</b></div>`).join('')}<div class="total"><span>Total</span><span>${money(q.total)}</span></div></div><form class="form" data-f="checkout" style="margin-top:12px"><input type="hidden" name="id" value="${d.id}">${db.release>2?field('Coupon code (optional)','coupon','text','',true):''}<div class="wide"><button class="btn go">Confirm exit</button></div></form>`)},
  stop:d=>{Svc.stopCharge(d.id);toast('Charger unplugged.');render()},
  payNow:d=>payDialog(d.kind,d.id), cash:d=>{const a=Svc.pay('payments',d.id,'Cash');toast(money(a)+' collected.');render()},
  invoice:d=>invoice(d.id),
  askRefund:d=>modal('Ask for a refund',`<form class="form" data-f="refund"><input type="hidden" name="id" value="${d.id}">${select('Reason','reason',['Charger failed during session','Wrong amount charged','Charged twice'],'','',true)}<div class="wide"><button class="btn go">Send request</button></div></form>`),
  refundOk:d=>{const r=get('refunds',d.id);r.status='Approved';get('users',r.userId).wallet+=r.amount;db.walletTxns.unshift({id:uid('WT'),userId:r.userId,type:'Credit',amount:r.amount,date:clock()});notify(r.userId,'Refund',money(r.amount)+' added to your wallet.');audit(me,'Approved refund '+r.id);render()},
  refundNo:d=>{const r=get('refunds',d.id);r.status='Rejected';notify(r.userId,'Refund','Your refund request was rejected.');audit(me,'Rejected refund '+r.id);render()},
  redeem:()=>{Svc.redeem(me);toast('₹20 added to your wallet.');render()},
  addTag:d=>{db.tags.push({id:uid('T'),vehicleId:d.id,type:'FASTag',code:'FT-'+uid(''),issued:clock(),expires:clock()+730*DAY});toast('FASTag linked (simulated).');render()},
  removeVehicle:d=>{need(!db.reservations.some(r=>r.vehicleId===d.id&&active(r))&&!openSession(s=>s.vehicleId===d.id),'Finish or cancel its bookings first.');modal('Remove vehicle?',`<button class="btn red" data-a="removeYes" data-id="${d.id}">Remove vehicle</button>`)},
  removeYes:d=>{get('vehicles',d.id).removed=true;closeModal();render()},
  readAll:()=>{db.notifications.filter(n=>n.userId===me).forEach(n=>n.read=true);render()},
  deactivate:()=>{need(!db.reservations.some(r=>r.userId===me&&active(r))&&!dues(me),'Finish bookings and clear dues first.');modal('Deactivate account?','<p>You will not be able to sign in again.</p><button class="btn red" data-a="deactivateYes">Deactivate my account</button>')},
  deactivateYes:()=>{currentUser().active=false;closeModal();ACTIONS.logout()},
  mode:d=>{ui.mode=d.id;ui.plate='';render()},
  bayInfo:d=>{const s=get('slots',d.id),[, label,v]=bayState(s,clock(),clock()+HOUR);toast(`Bay ${s.no}: ${label}${v?', '+v.reg:''}`)},
  bayAdmin:d=>{const s=get('slots',d.id);need(s.blocked||!openSession(x=>x.slotId===s.id),'A vehicle is parked there.');need(s.blocked||!db.reservations.some(r=>r.slotId===s.id&&active(r)),'This bay has an active booking.');s.blocked=!s.blocked;audit(me,(s.blocked?'Blocked bay ':'Reopened bay ')+s.id);render()},
  removeBay:d=>{need(!db.reservations.some(r=>r.slotId===d.id&&active(r))&&!openSession(x=>x.slotId===d.id),'This bay is in use.');modal('Remove bay?',`<button class="btn red" data-a="removeBayYes" data-id="${d.id}">Remove bay</button>`)},
  removeBayYes:d=>{get('slots',d.id).removed=true;audit(me,'Removed bay '+d.id);closeModal();render()},
  addLot:()=>modal('Add a parking lot',`<form class="form" data-f="addLot">${field('Name','name','text','required',true)}${field('Area','area','text','required',true)}${field('Opens (hour)','open','number','value="0" min="0" max="23" required')}${field('Closes (hour)','close','number','value="24" min="1" max="24" required')}<div class="wide"><button class="btn go">Add lot</button></div></form>`),
  newTicket:()=>modal('Report a fault',`<form class="form" data-f="ticket">${select('Charger','charger',db.chargers.filter(c=>c.status!=='Charging').map(c=>[c.id,c.id+', '+c.connector]),'','',true)}${field('What is wrong?','issue','text','required',true)}<div class="wide"><button class="btn go">Create ticket</button></div></form>`),
  resolve:d=>{Svc.resolve(d.id,me);toast('Charger is available again.');render()},
  closeFb:d=>{get('feedback',d.id).status='Closed';render()},
  block:d=>modal('Restrict driver',`<form class="form" data-f="block"><input type="hidden" name="id" value="${d.id}">${select('Violation','why',['Repeated no-show','Unpaid dues','Blocking a charger'],'')}${field('Days','days','number','value="7" min="1" max="90" required')}<div class="wide"><button class="btn red">Restrict new bookings</button></div></form>`),
  unblock:d=>{get('users',d.id).blockedUntil=0;audit(me,'Lifted restriction on '+d.id);render()},
  csv:()=>{download('payments-report.csv',['Payment,Date,Purpose,Amount,Method,Status,kWh',...db.payments.filter(p=>p.billed>=clock()-ui.days*DAY).map(p=>[p.id,fmt(p.billed).replace(/,/g,''),p.purpose,p.total,p.method,p.status,p.kwh||0].join(','))].join('\n'))},
  print:()=>print(),
  clock:()=>modal('Demo clock',`<p>Move time forward to show reminders, no-shows, overstay, idle and late fees.</p><p class="big" style="margin:10px 0">${fmt(clock())}</p><div class="row">${[[15,'15 minutes'],[30,'30 minutes'],[60,'1 hour'],[1440,'1 day']].map(([m,l])=>`<button class="btn sm" data-a="advance" data-id="${m}">Forward ${l}</button>`).join('')}<button class="btn ghost sm" data-a="advance" data-id="0">Back to real time</button></div><p style="margin-top:18px"><button class="btn red sm" data-a="reset">Reset all demo data</button></p>`),
  advance:d=>{offset=+d.id?offset+d.id*MIN:0;Svc.tick();render();ACTIONS.clock()},
  reset:()=>{offset=0;seed();setUser(null);closeModal();location.hash='';render();toast('Demo data restored.')},
  release:d=>{db.release=+d.id;testResults=null;render();toast('Showing Increment '+d.id)},
  tests:()=>{testResults=runTests();render()},
  try:d=>{const f=FEATURES.find(x=>x.id===d.id);if(f.role==='out'){ACTIONS.logout();toast(f.id==='F03'?'Select “Forgot password?” to try the OTP reset.':'Type the CAPTCHA to sign in.');return}
    const cur=currentUser();if(cur.role!==f.role&&!(cur.role==='admin'&&NAV.admin.some(n=>n[0]===f.route))){setUser(get('users',{driver:'U1',attendant:'U3',admin:'U4',technician:'U5'}[f.role]));toast('Switched to the demo '+f.role+' account.')}go(f.route)}
};
const FORMS={
  login:v=>{if(!checkCaptcha(v.captcha,captchaCode)){drawCaptcha();$('[name=captcha]').value='';fail('The characters do not match. Try the new code.')}let u;try{u=Svc.login(v.id,v.password)}catch(e){drawCaptcha();throw e}setUser(u);ui.sel='';ui.lot=u.role==='driver'?'L2':(db.staff.find(s=>s.userId===u.id)||{}).lotId||'L2';go(NAV[u.role].find(n=>n[3]<=db.release)[0])},
  register:v=>{if(!checkCaptcha(v.captcha,captchaCode)){drawCaptcha();fail('The characters do not match. Try the new code.')}setUser(Svc.register(v));toast('Account created. Add your vehicle next.');go('garage')},
  otpSend:v=>{const u=db.users.find(x=>x.email===v.id.trim().toLowerCase()||x.phone===v.id.trim());need(u,'No account uses that email or number.');otp={user:u.id,code:String(100000+Math.random()*900000|0),until:clock()+5*MIN,tries:0};toast(`Demo SMS: your code is ${otp.code}`);modal('Enter the code',`<form class="form" data-f="otpCheck">${field('6-digit code (valid 5 minutes)','code','text','required inputmode="numeric"',true)}${field('New password','password','password','required',true)}<div class="wide"><button class="btn go">Set new password</button></div></form>`)},
  otpCheck:v=>{need(otp&&clock()<otp.until&&otp.tries++<3,'That code has expired. Request a new one.');need(v.code===otp.code,'Incorrect code.');need(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(v.password),'Password needs 8 or more characters with a letter and a number.');get('users',otp.user).pass=hash(v.password);otp=null;closeModal();toast('Password changed. Sign in now.')},
  search:v=>{ui.q=(v.q||'').trim();if(v.lot!==ui.lot){ui.sel=''}ui.lot=v.lot;ui.type=v.type;ui.conn=v.conn||'';ui.free=!!v.free;render()},
  window:()=>{},
  book:(v,form)=>{need(ui.sel,'Select a bay first.');const args={userId:me,vehicleId:v.vehicle,slotId:ui.sel,start:+new Date(v.start),end:+new Date(v.end)},days=[...form.querySelectorAll('[name=day]:checked')].map(x=>+x.value);
    if(days.length){const r=Svc.recurring(args,days);toast(`${r.made.length} booking(s) made${r.skipped.length?', '+r.skipped.length+' skipped: '+r.skipped[0]:''}.`)}else{Svc.reserve(args);toast('Bay reserved.')}ui.sel='';go('bookings')},
  cancel:v=>{const fee=Svc.cancel(v.id,v.reason);closeModal();toast(fee?`Cancelled. ${money(fee)} added to dues.`:'Booking cancelled.');render()},
  extend:v=>{Svc.extend(v.id,+v.mins);closeModal();toast('Booking extended.');render()},
  modify:v=>{Svc.modify(v.id,{vehicleId:v.vehicle,start:+new Date(v.start),end:+new Date(v.end)});closeModal();toast('Booking updated.');render()},
  charge:v=>{Svc.startCharge(v.session,{soc:v.soc,targetPct:v.target});toast('Charging started.');render()},
  checkout:v=>{const p=Svc.checkOut(v.id,v.coupon);render();invoice(p.id)},
  pay:v=>{const a=Svc.pay(v.kind,v.id,v.method);closeModal();toast(money(a)+' paid.');render()},
  topup:v=>{Svc.topUp(me,v.amount);toast('Money added.');render()},
  pass:v=>{Svc.buyPass(me,v.lot);toast('Pass active for 30 days.');render()},
  refund:v=>{const p=get('payments',v.id);db.refunds.push({id:uid('RF'),paymentId:p.id,userId:me,amount:p.total,reason:v.reason,status:'Waiting'});closeModal();toast('Refund request sent to the admin.')},
  vehicle:v=>{Svc.addVehicle(me,v);toast('Vehicle added.');render()},
  from:()=>{},gateLot:()=>{},range:()=>{},
  trip:v=>{ui.trip=planTrip(v.vehicle,v.from,v.to,Math.min(100,Math.max(10,+v.soc||0)));render()},
  sos:v=>{db.feedback.unshift({id:uid('FB'),userId:me,lotId:v.lot,sos:true,rating:0,text:'Help needed at bay '+v.bay.trim().toUpperCase(),date:clock(),status:'Open'});toast('The attendant has been alerted.');render()},
  feedback:v=>{need(v.text.trim(),'Write a short comment.');db.feedback.unshift({id:uid('FB'),userId:me,lotId:v.lot,rating:+v.rating,text:v.text.trim(),date:clock(),status:'Open'});toast('Feedback sent.');render()},
  profile:v=>{const u=currentUser();need(v.name.trim().length>1,'Enter your name.');need(/^[6-9]\d{9}$|^90000\d{5}$/.test(v.phone),'Enter a 10-digit mobile number.');need(!db.users.some(x=>x.id!==u.id&&x.phone===v.phone),'That number is in use.');if(v.password){need(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(v.password),'Password needs 8 or more characters with a letter and a number.');u.pass=hash(v.password)}u.name=v.name.trim();u.phone=v.phone;u.updated=clock();toast('Changes saved.');render()},
  manualIn:v=>{Svc.checkIn(v.code,'Manual entry');toast('Entry recorded.');render()},
  walkin:v=>{need(v.slot,'No free bay to allot.');Svc.walkIn(v.reg,v.slot);toast('Walk-in entry recorded.');render()},
  qrIn:v=>{Svc.checkIn(v.code,'QR code');toast('Code accepted. Gate open.');render()},
  anprCapture:v=>{ui.plate=get('vehicles',v.vehicle).reg;render()},
  tagIn:v=>{const car=Svc.findByVehicle(v.code),mode=ui.mode,s=openSession(x=>x.vehicleId===car.id);ui.plate='';if(s){ACTIONS.leave({id:s.id});return}
    const r=db.reservations.find(r=>r.vehicleId===car.id&&r.status==='Booked'&&lotOf(r.slotId).id===ui.lot&&clock()>=r.start-15*MIN);need(r,'No booking for this vehicle right now. Record it as a walk-in.');Svc.checkIn(r.id,mode);toast(car.reg+' checked in.');render()},
  addBay:v=>{const no=v.no.trim().toUpperCase();need(/^[A-Z]\d{1,2}$/.test(no),'Use a letter and a number, like D1.');need(!db.slots.some(s=>s.lotId===ui.lot&&s.no===no&&!s.removed),'That bay number exists.');let id=ui.lot+'-'+no;if(get('slots',id))id+=uid('-');db.slots.push({id,lotId:ui.lot,no,type:v.type,blocked:false});if(v.type==='EV'){need(+v.kw>0,'Enter the charger power.');db.chargers.push({id:'CH-'+id,slotId:id,name:'Charger '+no,kind:+v.kw>=15?'DC':'AC',connector:v.connector,kw:+v.kw,status:'Available',updated:clock()})}audit(me,'Added bay '+id);toast('Bay added.');render()},
  addLot:v=>{need(+v.close>+v.open,'Closing hour must be after opening hour.');const id=uid('L');db.lots.push({id,name:v.name.trim(),area:v.area.trim(),lat:12.95,lng:80.2,open:+v.open,close:+v.close});ui.lot=id;audit(me,'Added lot '+v.name);closeModal();toast('Lot added. Add its bays.');render()},
  tariff:v=>{['parking','ac','dc','pass'].forEach(k=>{need(+v[k]>0,'Rates must be above zero.')});['parking','ac','dc','pass'].forEach(k=>plan()[k]=+v[k]);audit(me,`Tariff changed: parking ${v.parking}, AC ${v.ac}, DC ${v.dc}`);toast('Tariff saved.');render()},
  coupon:v=>{const code=v.code.trim().toUpperCase();need(/^[A-Z0-9]{3,12}$/.test(code),'Use 3 to 12 letters or numbers.');need(!db.coupons.some(c=>c.code===code),'That code exists.');db.coupons.push({id:uid('C'),code,percent:Math.min(90,+v.percent),from:clock(),to:clock()+v.days*DAY});audit(me,'Added coupon '+code);render()},
  staff:v=>{const u=Svc.register(v);u.role=v.role;db.staff.push({id:uid('EMP'),userId:u.id,lotId:v.lot,designation:v.role==='attendant'?'Attendant':'Technician',shift:v.shift});audit(me,'Added staff '+u.name);toast('Staff member added.');render()},
  ticket:v=>{Svc.report(v.charger,v.issue,me);closeModal();toast('Ticket created. Bay removed from booking.');render()},
  block:v=>{const u=get('users',v.id);u.blockedUntil=clock()+v.days*DAY;notify(u.id,'Restriction',`${v.why}: new bookings paused for ${v.days} days.`);audit(me,`Restricted ${u.name}: ${v.why}`);closeModal();render()}
};
function guard(fn){try{fn();if(db)save()}catch(e){toast(e.message,true)}}
document.addEventListener('click',e=>{const el=e.target.closest('[data-a]');if(!el)return;guard(()=>ACTIONS[el.dataset.a](el.dataset))});
document.addEventListener('submit',e=>{const f=e.target.closest('[data-f]');if(!f)return;e.preventDefault();guard(()=>FORMS[f.dataset.f](Object.fromEntries(new FormData(f)),f))});
document.addEventListener('change',e=>{const el=e.target.closest('[data-change]');if(!el)return;const form=el.closest('form'),k=el.dataset.change;guard(()=>{
  if(k==='chargerStatus'){const c=get('chargers',el.dataset.id);c.status=el.value;c.updated=clock();audit(me,c.id+' set to '+el.value);render();return}
  const v=Object.fromEntries(new FormData(form));
  if(k==='search'){FORMS.search(v);return}
  if(k==='window'){ui.vehicle=v.vehicle;const s=+new Date(v.start),en=+new Date(v.end);if(s&&en){ui.start=s;ui.end=en>s?en:s+HOUR}ui.sel=ui.sel&&!Svc.clash(ui.sel,ui.start,ui.end,get('vehicles',ui.vehicle))?ui.sel:''}
  if(k==='from')ui.from=v.from;if(k==='gateLot'){ui.lot=v.lot;ui.plate=''}if(k==='range')ui.days=+v.days;render()})});
addEventListener('hashchange',()=>{closeModal();scrollTo(0,0);render()});
/* refresh live screens without interrupting typing */
setInterval(()=>{if(!db||!currentUser())return;const changed=Svc.tick();if(changed)save();const busy=$('#modal').open||/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);if(!busy&&(changed||['charge'].includes(route())))render()},5000);
load();try{const id=sessionStorage.getItem('evcsp-user');if(id&&db.users.some(u=>u.id===id))me=id}catch(e){}
Svc.tick();render();
