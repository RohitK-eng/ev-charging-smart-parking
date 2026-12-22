/* Data model: one collection per entity in the ER diagram, plus audit and refunds. */
const STORE='evcsp-data-v1';
let db, offset=0, sandbox=false;
const clock=()=>Date.now()+offset;
const hash=s=>{let h=2166136261;for(const c of 'evcsp:'+s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0).toString(16)}; /* demo only: a real system hashes on the server */
const uid=p=>p+(++db.seq);
function seed(){
  db={seq:1000,release:3,offset:0,users:[],vehicles:[],lots:[],slots:[],reservations:[],sessions:[],chargers:[],chargingSessions:[],plans:[],payments:[],staff:[],tags:[],passes:[],waitlist:[],penalties:[],walletTxns:[],coupons:[],notifications:[],feedback:[],tickets:[],audit:[],refunds:[]};
  const now=clock();
  const user=(id,name,email,role,wallet=0)=>db.users.push({id,name,email,phone:'90000'+String(10000+db.users.length),pass:hash('Demo@123'),role,wallet,points:0,favs:[],active:true,blockedUntil:0,joined:now-40*DAY});
  user('U1','Rohit K','driver@demo.in','driver',500);user('U2','Anita Raman','anita@demo.in','driver',300);user('U3','Gate Attendant','attendant@demo.in','attendant');user('U4','Lot Admin','admin@demo.in','admin');user('U5','Charger Technician','tech@demo.in','technician');user('U6','Vikram S','vikram@demo.in','driver',100);
  const veh=(id,userId,reg,model,type,ev,connector,battery)=>db.vehicles.push({id,userId,reg,model,type,ev,connector,battery});
  veh('V1','U1','TN09EV2025','Tata Nexon EV','Car',true,'CCS2',40);veh('V2','U1','TN22BK4418','Honda City','Car',false,'',0);veh('V3','U2','TN10AR7781','MG ZS EV','Car',true,'CCS2',50);veh('V4','U6','TN07VS1234','Tata Tiago EV','Car',true,'Type 2',24);veh('V5','U6','TN45QX9090','TVS iQube','Two-wheeler',true,'Bharat AC-001',3);
  db.plans.push({id:'P1',name:'Standard',parking:40,ac:15,dc:22,pass:1200});
  [['L1','Velachery Central Mall','Velachery',12.978,80.221,6,23],['L2','VIT Chennai Campus','Vandalur Road',12.841,80.154,0,24],['L3','OMR Tech Park','Sholinganallur',12.901,80.228,0,24]].forEach(([id,name,area,lat,lng,open,close],li)=>{
    db.lots.push({id,name,area,lat,lng,open,close});
    for(let i=0;i<18;i++){const row=i<6?'A':i<12?'B':'C';
      const type=i<6?'EV':i===11?'Accessible':i>=15?'Two-wheeler':'Normal';
      const s={id:id+'-'+row+(i%6+1),lotId:id,no:row+(i%6+1),type,blocked:false};db.slots.push(s);
      if(i<6){const dc=i<3;db.chargers.push({id:'CH-'+id+'-'+(i+1),slotId:s.id,name:(dc?'DC fast ':'AC ')+(i+1),kind:dc?'DC':'AC',connector:dc?'CCS2':i===5?'Bharat AC-001':'Type 2',kw:dc?30:i===5?3.3:7.4,status:li===0&&i===4?'Faulty':'Available',updated:now})}}
  });
  db.tickets.push({id:'TK1',chargerId:'CH-L1-5',empId:'EMP3',issue:'Connector latch broken',reported:now-DAY,resolved:0,status:'Open'});
  db.staff.push({id:'EMP1',userId:'U3',lotId:'L2',designation:'Attendant',shift:'Day'},{id:'EMP2',userId:'U4',lotId:'L2',designation:'Lot manager',shift:'Day'},{id:'EMP3',userId:'U5',lotId:'L1',designation:'Technician',shift:'Day'});
  db.coupons.push({id:'C1',code:'GREEN10',percent:10,from:now-DAY*30,to:now+DAY*90},{id:'C2',code:'OFFPEAK20',percent:20,from:now-DAY*30,to:now+DAY*30});
  db.tags.push({id:'T1',vehicleId:'V1',type:'FASTag',code:'FT-345281',issued:now-DAY*60,expires:now+DAY*700});
  // live occupancy, so the floor is never empty
  [['L2-B1','V3','U2',-1.2,1.5],['L2-C2','V4','U6',-.5,2],['L1-B3','V3','U2',2.5,4]].forEach(([slot,v,u,a,b],i)=>{
    const r={id:'BK'+(900+i),userId:u,vehicleId:v,slotId:slot,start:now+a*HOUR,end:now+b*HOUR,status:a<0?'Checked in':'Booked',extensions:0,created:now-DAY};db.reservations.push(r);
    if(a<0)db.sessions.push({id:'PS'+(900+i),vehicleId:v,slotId:slot,resId:r.id,entry:r.start,exit:0,mode:'QR code',amount:0})});
  for(let d=1;d<=7;d++)for(let k=0;k<2+(d*3)%4;k++){const amt=80+((d*7+k*13)%9)*40,kwh=(d*5+k*7)%20;
    db.payments.push({id:'PY'+d+k,userId:'U6',sessionId:'',purpose:'Parking and charging',date:now-d*DAY+k*HOUR,billed:now-d*DAY,total:amt,method:['UPI','Cash','Wallet'][k%3],status:'Paid',lines:[['Parking',amt]],kwh,lotId:['L1','L2','L3'][k%3]})}
  db.feedback.push({id:'FB1',userId:'U2',lotId:'L2',rating:4,text:'Charger was free when the app said so.',date:now-2*DAY,status:'Closed'});
  save();
}
function save(){if(sandbox)return;db.offset=offset;try{localStorage.setItem(STORE,JSON.stringify(db))}catch(e){/* preview sandboxes may block storage; app keeps working in memory */}}
function load(){try{const raw=localStorage.getItem(STORE);if(raw){db=JSON.parse(raw);offset=db.offset||0;return}}catch(e){}seed()}
