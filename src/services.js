/* All changes to data go through these functions, so screens and tests share one set of rules. */
const get=(c,id)=>db[c].find(x=>x.id===id);
const fail=m=>{throw new Error(m)};
const need=(ok,m)=>{if(!ok)fail(m)};
const plan=()=>db.plans[0];
const lotOf=slotId=>get('lots',get('slots',slotId).lotId);
const chargerAt=slotId=>db.chargers.find(c=>c.slotId===slotId);
const fmt=t=>new Date(t).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
const money=n=>'₹'+(Math.round(n*100)/100).toLocaleString('en-IN');
const active=r=>r.status==='Booked'||r.status==='Checked in';
const openSession=f=>db.sessions.find(s=>!s.exit&&f(s));
const notify=(userId,type,text)=>db.notifications.unshift({id:uid('N'),userId,type,text,date:clock(),read:false});
const audit=(userId,action)=>db.audit.unshift({id:uid('A'),userId,action,date:clock()});
const unpaidBills=u=>db.payments.filter(p=>p.userId===u&&p.status==='Unpaid');
const openPenalties=u=>db.penalties.filter(p=>p.userId===u&&p.status==='Unpaid');
const dues=u=>unpaidBills(u).reduce((a,b)=>a+b.total+Rules.lateFee(b.billed,clock()),0)+openPenalties(u).reduce((a,b)=>a+b.amount+Rules.lateFee(b.date,clock()),0);
const hasPass=(u,lotId,t)=>db.passes.some(p=>p.userId===u&&p.lotId===lotId&&p.start<=t&&t<=p.end);

const Svc={
  register({name,email,phone,password}){
    name=(name||'').trim();email=(email||'').trim().toLowerCase();
    need(name.length>=2,'Enter your full name.');need(/^\S+@\S+\.\S+$/.test(email),'Enter a valid email address.');
    need(/^[6-9]\d{9}$|^90000\d{5}$/.test(phone),'Enter a 10-digit mobile number.');
    need(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password),'Password needs 8 or more characters with a letter and a number.');
    need(!db.users.some(u=>u.email===email),'That email is already registered. Sign in instead.');
    need(!db.users.some(u=>u.phone===phone),'That mobile number is already registered.');
    const u={id:uid('U'),name,email,phone,pass:hash(password),role:'driver',wallet:0,points:0,favs:[],active:true,blockedUntil:0,joined:clock()};db.users.push(u);return u},
  login(id,password){
    const u=db.users.find(x=>x.email===String(id).trim().toLowerCase()||x.phone===String(id).trim());
    need(u&&u.pass===hash(password),'Email, phone or password is incorrect.');need(u.active,'This account is deactivated.');return u},
  addVehicle(userId,{reg,model,type,connector,battery}){
    reg=(reg||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    need(/^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{4}$/.test(reg),'Enter the number like TN09AB1234.');
    need(!db.vehicles.some(v=>v.reg===reg&&!v.removed),'That vehicle is already registered.');need(model&&model.trim(),'Enter the vehicle model.');
    const ev=!!connector;need(!ev||+battery>0,'Enter the battery size in kWh.');
    const v={id:uid('V'),userId,reg,model:model.trim(),type,ev,connector:connector||'',battery:ev?+battery:0};db.vehicles.push(v);return v},
  /* returns a reason string if the slot cannot be used, else '' */
  clash(slotId,start,end,vehicle,ignore){
    const s=get('slots',slotId),ch=chargerAt(slotId);
    if(s.blocked)return 'This bay is blocked by the admin.';
    if(vehicle){
      if(s.type==='EV'&&!vehicle.ev)return 'Only electric vehicles can use charging bays.';
      if((vehicle.type==='Two-wheeler')!==(s.type==='Two-wheeler')&&!(s.type==='EV'&&ch.connector==='Bharat AC-001'&&vehicle.type==='Two-wheeler'))return 'This bay does not fit your vehicle type.';
      if(ch&&s.type==='EV'&&ch.connector!==vehicle.connector)return `This charger is ${ch.connector}; your vehicle needs ${vehicle.connector}.`;
    }
    if(ch&&s.type==='EV'&&(ch.status==='Faulty'||ch.status==='Offline'))return 'The charger on this bay is out of service.';
    if(db.reservations.some(r=>r.id!==ignore&&r.slotId===slotId&&active(r)&&Rules.overlaps(start,end,r.start,r.end)))return 'Already booked for part of that time.';
    const occ=openSession(x=>x.slotId===slotId&&x.resId!==ignore);
    if(occ&&start<=clock()+15*MIN)return 'A vehicle is parked there now.';
    return ''},
  checkWindow(lot,start,end){
    need(start&&end,'Choose a start and end time.');need(end>start,'End time must be later than start time.');
    need(end-start>=30*MIN&&end-start<=12*HOUR,'A booking can be 30 minutes to 12 hours.');
    need(start>=clock()-5*MIN,'Start time is in the past.');
    if(!(lot.open===0&&lot.close===24)){const a=new Date(start),b=new Date(end);need(a.getHours()>=lot.open&&a.toDateString()===b.toDateString()&&b.getHours()+b.getMinutes()/60<=lot.close,`${lot.name} is open ${lot.open}:00 to ${lot.close}:00.`)}},
  reserve({userId,vehicleId,slotId,start,end}){
    const u=get('users',userId),v=get('vehicles',vehicleId);need(v&&v.userId===userId,'Choose one of your vehicles.');
    need(!(u.blockedUntil>clock()),'Your account is restricted until '+fmt(u.blockedUntil)+'.');
    need(!unpaidBills(userId).some(p=>clock()-p.billed>RULES.blockAfterDays*DAY)&&!openPenalties(userId).some(p=>clock()-p.date>RULES.blockAfterDays*DAY),'Clear dues older than 7 days before booking.');
    need(db.reservations.filter(r=>r.userId===userId&&active(r)).length<RULES.maxActive,`Booking limit reached: ${RULES.maxActive} active bookings at a time.`);
    this.checkWindow(lotOf(slotId),start,end);
    need(!db.reservations.some(r=>r.vehicleId===vehicleId&&active(r)&&Rules.overlaps(start,end,r.start,r.end)),'This vehicle already has a booking at that time.');
    const why=this.clash(slotId,start,end,v);need(!why,why);
    const r={id:uid('BK'),userId,vehicleId,slotId,start,end,status:'Booked',extensions:0,created:clock()};db.reservations.push(r);
    notify(userId,'Booking',`${r.id} confirmed: bay ${get('slots',slotId).no}, ${fmt(start)}.`);return r},
  recurring(args,weekdays){need(weekdays.length,'Pick at least one weekday.');const made=[],skipped=[];
    for(let i=0;i<7;i++){const d=new Date(args.start+i*DAY).getDay();if(!weekdays.includes(d))continue;try{made.push(this.reserve({...args,start:args.start+i*DAY,end:args.end+i*DAY}))}catch(e){skipped.push(e.message)}}
    need(made.length,skipped[0]||'No matching days in the next week.');return {made,skipped}},
  modify(id,{vehicleId,start,end}){const r=get('reservations',id);need(r.status==='Booked','Only bookings not yet checked in can be changed.');
    this.checkWindow(lotOf(r.slotId),start,end);const why=this.clash(r.slotId,start,end,get('vehicles',vehicleId),id);need(!why,why);
    Object.assign(r,{vehicleId,start,end,modified:clock(),reminded:false});notify(r.userId,'Booking',id+' was updated.')},
  penalty(userId,type,amount,refs={}){if(amount<=0)return null;const p={id:uid('PN'),userId,type,amount,date:clock(),status:'Unpaid',...refs};db.penalties.push(p);notify(userId,'Penalty',`${type}: ${money(amount)} added to your dues.`);return p},
  cancel(id,reason){const r=get('reservations',id);need(r.status==='Booked','Only an upcoming booking can be cancelled.');
    const fee=db.release>1?Rules.cancelFee(r.start,clock()):0;Object.assign(r,{status:'Cancelled',cancelled:clock(),reason});
    this.penalty(r.userId,'Late cancellation',fee,{resId:id});this.offerWaitlist(lotOf(r.slotId).id);return fee},
  extend(id,minutes){const r=get('reservations',id);need(active(r),'This booking is no longer active.');
    need(r.extensions<RULES.maxExtensions,`A booking can be extended only ${RULES.maxExtensions} times.`);
    const end=r.end+minutes*MIN,lot=lotOf(r.slotId);
    need(!db.reservations.some(x=>x.id!==id&&x.slotId===r.slotId&&active(x)&&Rules.overlaps(r.end,end,x.start,x.end)),'Another driver has booked the next period. Your end time is unchanged.');
    need(lot.close===24||new Date(end).getHours()+new Date(end).getMinutes()/60<=lot.close,'The lot closes before that time.');
    r.end=end;r.extensions++;r.reminded=false;notify(r.userId,'Booking',`${id} now ends ${fmt(end)}.`)},
  checkIn(resId,mode){const r=get('reservations',String(resId).toUpperCase().trim());need(r,'No booking found with that code.');
    need(r.status!=='Cancelled','That booking was cancelled. Keep the gate closed.');need(r.status==='Booked','That booking is '+r.status.toLowerCase()+'.');
    need(clock()>=r.start-15*MIN,'Too early: entry opens 15 minutes before '+fmt(r.start)+'.');need(clock()<r.end,'The booked time is over.');
    need(!openSession(s=>s.slotId===r.slotId),'The previous vehicle has not left this bay yet.');
    r.status='Checked in';const s={id:uid('PS'),vehicleId:r.vehicleId,slotId:r.slotId,resId:r.id,entry:clock(),exit:0,mode,amount:0};db.sessions.push(s);notify(r.userId,'Gate',`Checked in by ${mode}. Bay ${get('slots',r.slotId).no}.`);return s},
  walkIn(reg,slotId,mode='Manual entry'){reg=(reg||'').toUpperCase().replace(/[^A-Z0-9]/g,'');need(/^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{4}$/.test(reg),'Enter the number like TN09AB1234.');
    let v=db.vehicles.find(x=>x.reg===reg&&!x.removed);if(!v){v={id:uid('V'),userId:'',reg,model:'Guest vehicle',type:get('slots',slotId).type==='Two-wheeler'?'Two-wheeler':'Car',ev:false,connector:'',battery:0};db.vehicles.push(v)}
    need(!openSession(s=>s.vehicleId===v.id),'That vehicle is already inside.');
    const why=this.clash(slotId,clock(),clock()+HOUR,v);need(!why,why);
    const s={id:uid('PS'),vehicleId:v.id,slotId,resId:'',entry:clock(),exit:0,mode,amount:0};db.sessions.push(s);return s},
  /* gate readers: match a vehicle number or tag to a booking or an open session */
  findByVehicle(code){code=String(code).toUpperCase().replace(/\s/g,'');const tag=db.tags.find(t=>t.code===code);const v=tag?get('vehicles',tag.vehicleId):db.vehicles.find(x=>x.reg===code&&!x.removed);need(v,'Vehicle or tag not recognised. Use manual entry.');return v},
  delivered(c){const hours=(Math.min(clock(),c.stop||Infinity)-c.start)/HOUR;return Math.round(Math.min(c.target,c.kw*hours)*100)/100},
  doneAt:c=>c.start+c.target/c.kw*HOUR,
  startCharge(sessionId,{soc,targetPct}){const s=get('sessions',sessionId),ch=chargerAt(s.slotId),v=get('vehicles',s.vehicleId);
    need(s&&!s.exit,'Check in first.');need(ch,'This bay has no charger.');need(v.ev,'Only electric vehicles can charge.');need(ch.connector===v.connector,'Connector does not match.');
    need(ch.status==='Available','The charger is '+ch.status.toLowerCase()+'.');
    need(!db.chargingSessions.some(c=>c.sessionId===sessionId),'This visit already has a charging session.');
    soc=+soc;targetPct=+targetPct;need(soc>=0&&soc<100&&targetPct>soc&&targetPct<=100,'Target must be above the current battery level.');
    const c={id:uid('CS'),sessionId,chargerId:ch.id,start:clock(),stop:0,kw:ch.kw,soc,targetPct,target:Math.round((targetPct-soc)/100*v.battery*100)/100,rate:ch.kind==='DC'?plan().dc:plan().ac,unplugged:0,alerted:false};
    db.chargingSessions.push(c);ch.status='Charging';ch.updated=clock();return c},
  stopCharge(id){const c=get('chargingSessions',id);need(!c.unplugged,'Already unplugged.');
    const doneAt=Math.min(clock(),this.doneAt(c),c.stop||Infinity);c.stop=c.stop||doneAt;c.unplugged=clock();
    const ch=get('chargers',c.chargerId);if(ch.status==='Charging')ch.status='Available';
    c.energy=this.delivered(c);c.amount=Rules.energyCharge(c.energy,c.rate);c.idle=db.release>1?Rules.idleFee(doneAt,clock()):0},
  quote(sessionId){const s=get('sessions',sessionId),r=s.resId&&get('reservations',s.resId),lot=lotOf(s.slotId),v=get('vehicles',s.vehicleId),out=s.exit||clock();
    const lines=[];let parking=r?Rules.startedHours(r.end-r.start)*plan().parking:Rules.walkInCharge(out-s.entry,plan().parking);
    if(v.userId&&hasPass(v.userId,lot.id,s.entry))parking=0;lines.push(['Parking',parking]);
    const c=db.chargingSessions.find(x=>x.sessionId===s.id);let kwh=0;
    if(c){kwh=c.unplugged?c.energy:this.delivered(c);lines.push([`Charging ${kwh} kWh at ${money(c.rate)}`,Rules.energyCharge(kwh,c.rate)])}
    const extra=[];if(r&&db.release>1)extra.push(['Overstay',Rules.overstayFee(r.end,out)]);if(c&&c.idle)extra.push(['Idle charger',c.idle]);
    extra.filter(x=>x[1]>0).forEach(x=>lines.push(x));
    return {lines,extra:extra.filter(x=>x[1]>0),kwh,lot,total:lines.reduce((a,b)=>a+b[1],0)}},
  checkOut(sessionId,coupon){const s=get('sessions',sessionId);need(s&&!s.exit,'That vehicle has already left.');
    const c=db.chargingSessions.find(x=>x.sessionId===s.id);if(c&&!c.unplugged)this.stopCharge(c.id);
    const v=get('vehicles',s.vehicleId),q=this.quote(s.id);let total=q.total;
    if(coupon){const k=db.coupons.find(x=>x.code===coupon.trim().toUpperCase());need(k&&k.from<=clock()&&clock()<=k.to,'That coupon is not valid.');const base=q.total-q.extra.reduce((a,b)=>a+b[1],0),off=Math.round(base*k.percent)/100;q.lines.push([`Coupon ${k.code}`,-off]);total-=off}
    s.exit=clock();s.amount=q.lines[0][1];if(s.resId)get('reservations',s.resId).status='Completed';
    /* overstay and idle amounts are part of this bill; recorded here for penalty reports */
    q.extra.forEach(([type,amount])=>db.penalties.push({id:uid('PN'),userId:v.userId,type,amount,date:clock(),status:'Billed',sessionId:s.id,resId:s.resId}));
    const p={id:uid('PY'),userId:v.userId,sessionId:s.id,purpose:'Parking and charging',billed:clock(),date:0,total:Math.round(total*100)/100,method:'',status:total>0?'Unpaid':'Paid',lines:q.lines,kwh:q.kwh,lotId:q.lot.id};
    db.payments.push(p);if(v.userId)notify(v.userId,'Payment',`Bill of ${money(p.total)} raised for ${q.lot.name}.`);this.offerWaitlist(q.lot.id);return p},
  pay(kind,id,method){const item=get(kind,id);need(item.status==='Unpaid','Nothing to pay.');
    const late=Rules.lateFee(item.billed||item.date,clock()),amount=(kind==='payments'?item.total:item.amount)+late;
    if(method==='Wallet'){const u=get('users',item.userId);need(u&&u.wallet>=amount,`Wallet balance is too low. Add ${money(amount-(u?u.wallet:0))} or choose another method.`);u.wallet=Math.round((u.wallet-amount)*100)/100;db.walletTxns.unshift({id:uid('WT'),userId:u.id,type:'Debit',amount,date:clock()})}
    if(kind==='payments'){if(late){item.lines.push(['Late fee',late]);item.total=amount}Object.assign(item,{status:'Paid',method,date:clock()})}
    else{item.status='Paid';item.amount=amount;db.payments.push({id:uid('PY'),userId:item.userId,sessionId:item.sessionId||'',purpose:item.type,billed:clock(),date:clock(),total:amount,method,status:'Paid',lines:[[item.type,amount]],kwh:0,lotId:''})}
    const u=get('users',item.userId);if(u)u.points+=Math.floor(amount/50);return amount},
  topUp(userId,amount){amount=+amount;need(amount>=50&&amount<=5000,'Add between ₹50 and ₹5,000.');get('users',userId).wallet+=amount;db.walletTxns.unshift({id:uid('WT'),userId,type:'Credit',amount,date:clock()})},
  redeem(userId){const u=get('users',userId);need(u.points>=20,'You need 20 points to redeem.');u.points-=20;u.wallet+=20;db.walletTxns.unshift({id:uid('WT'),userId,type:'Credit',amount:20,date:clock()})},
  buyPass(userId,lotId){need(!hasPass(userId,lotId,clock()),'You already hold a pass for this lot.');const u=get('users',userId),price=plan().pass;need(u.wallet>=price,`A pass costs ${money(price)}. Top up your wallet first.`);u.wallet-=price;
    const p={id:uid('PY'),userId,sessionId:'',purpose:'Monthly pass',billed:clock(),date:clock(),total:price,method:'Wallet',status:'Paid',lines:[['Monthly pass',price]],kwh:0,lotId};db.payments.push(p);db.walletTxns.unshift({id:uid('WT'),userId,type:'Debit',amount:price,date:clock()});db.passes.push({id:uid('PS-M'),userId,lotId,paymentId:p.id,start:clock(),end:clock()+30*DAY})},
  joinWaitlist(userId,lotId,slotType){need(!db.waitlist.some(w=>w.userId===userId&&w.lotId===lotId&&w.status==='Waiting'),'You are already in this queue.');db.waitlist.push({id:uid('W'),userId,lotId,slotType,date:clock(),status:'Waiting'})},
  offerWaitlist(lotId){if(db.release<3)return;const w=db.waitlist.find(x=>x.lotId===lotId&&x.status==='Waiting'&&db.slots.some(s=>s.lotId===lotId&&s.type===x.slotType&&!this.clash(s.id,clock(),clock()+HOUR)));if(w){w.status='Offered';notify(w.userId,'Waitlist',`A ${w.slotType} bay is free at ${get('lots',lotId).name}. Book it now.`)}},
  report(chargerId,issue,by){need(issue&&issue.trim().length>3,'Describe the problem in a few words.');const ch=get('chargers',chargerId);ch.status='Faulty';ch.updated=clock();db.tickets.unshift({id:uid('TK'),chargerId,empId:'EMP3',issue:issue.trim(),reported:clock(),resolved:0,status:'Open'});audit(by,'Charger fault reported: '+ch.id)},
  resolve(ticketId,by){const t=get('tickets',ticketId);t.status='Resolved';t.resolved=clock();const ch=get('chargers',t.chargerId);ch.status='Available';ch.updated=clock();audit(by,'Resolved '+t.id)},
  /* time-based events: no-show release, reminders, charge complete */
  tick(){let changed=false;const now=clock();
    db.reservations.forEach(r=>{
      if(db.release>1&&r.status==='Booked'&&now>r.start+RULES.noShowAfter*MIN){r.status='No-show';r.released=now;this.penalty(r.userId,'No-show',RULES.noShowFee,{resId:r.id});this.offerWaitlist(lotOf(r.slotId).id);changed=true}
      else if(db.release===1&&r.status==='Booked'&&now>r.end){r.status='Expired';changed=true}
      if(active(r)&&!r.reminded&&r.end-now<=15*MIN&&r.end>now){r.reminded=true;notify(r.userId,'Reminder',`${r.id} ends at ${fmt(r.end)}.`);changed=true}});
    db.chargingSessions.forEach(c=>{if(!c.unplugged&&!c.alerted&&now>=this.doneAt(c)){c.alerted=true;const v=get('vehicles',get('sessions',c.sessionId).vehicleId);notify(v.userId,'Charging','Charging complete. Unplug within 10 minutes to avoid the idle fee.');changed=true}});
    return changed}
};
