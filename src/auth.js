/* Sign in, registration, OTP reset and CAPTCHA */
let me=null, authTab='login', captchaCode='', otp=null;
const DEMO=[['driver','driver@demo.in','Driver'],['attendant','attendant@demo.in','Attendant'],['admin','admin@demo.in','Admin'],['technician','tech@demo.in','Technician']];
const checkCaptcha=(input,code)=>String(input).trim().toUpperCase()===code;
function drawCaptcha(){const c=$('#captcha');if(!c)return;const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';captchaCode=Array.from({length:5},()=>chars[Math.random()*chars.length|0]).join('');
  const x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);
  for(let i=0;i<7;i++){x.strokeStyle=['#f4c01e','#0b7d55','#8a999f'][i%3];x.beginPath();x.moveTo(Math.random()*160,Math.random()*46);x.lineTo(Math.random()*160,Math.random()*46);x.stroke()}
  [...captchaCode].forEach((ch,i)=>{x.save();x.translate(20+i*29,31);x.rotate((Math.random()-.5)*.6);x.fillStyle='#172730';x.font='bold 28px "Barlow Condensed",sans-serif';x.fillText(ch,-7,0);x.restore()})}
const captchaField=()=>`<div class="wide"><div class="captcha"><canvas id="captcha" width="160" height="46" aria-label="CAPTCHA image"></canvas><button type="button" class="link" data-a="newCaptcha">New code</button></div>${field('Type the characters shown','captcha','text','required autocomplete="off"')}</div>`;
function authView(){
  const forms={login:`<form class="form" data-f="login">${field('Email or mobile number','id','text','required',true)}${field('Password','password','password','required',true)}${captchaField()}<div class="wide row between"><button class="btn go">Sign in</button><button type="button" class="link" data-a="forgot">Forgot password?</button></div></form>`,
  register:`<form class="form" data-f="register">${field('Full name','name','text','required',true)}${field('Email','email','email','required')}${field('Mobile number','phone','tel','required maxlength="10"')}${field('Password (8+, letter and number)','password','password','required',true)}${captchaField()}<div class="wide"><button class="btn go">Create account</button></div></form>`};
  return `<div class="gate"><div class="art"><div class="brand"><span class="sign">${icon('p')}</span>EV Charging &amp; Smart Parking Management System</div>
  <div><h1>Know your bay before you arrive.</h1><p style="margin-top:18px">Book a parking space, charge your electric vehicle in it, and leave with one clear bill.</p></div>
  <div class="deck"><div class="bays lower">${['#e8ebe9','','#f4c01e','','#0b9a69','#e8ebe9'].map((c,i)=>`<div class="bay"><b>A${i+1}</b>${c?carSvg(c):'<span class="st" style="color:#8ee0bd">Free</span>'}<span></span></div>`).join('')}</div></div><div class="barrier"></div></div>
  <div class="form-side"><div class="tabs" role="tablist"><button role="tab" aria-selected="${authTab==='login'}" data-a="authTab" data-id="login">Sign in</button><button role="tab" aria-selected="${authTab==='register'}" data-a="authTab" data-id="register">Create account</button></div>${forms[authTab]}
  <div class="demo" style="margin-top:28px"><h3>Demonstration accounts</h3><p class="muted">Fills the form for you. Password for all: Demo@123</p>${DEMO.map(d=>`<button class="btn ghost sm" data-a="fill" data-id="${d[1]}">${d[2]}</button>`).join('')}</div></div></div>`}
function setUser(u){me=u?u.id:null;try{u?sessionStorage.setItem('evcsp-user',u.id):sessionStorage.removeItem('evcsp-user')}catch(e){}}
const currentUser=()=>me&&get('users',me);
