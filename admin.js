(() => {
 const $=id=>document.getElementById(id), ADMIN_EMAIL="89181207@aliyun.com";
 const say=(s,err=false)=>{const el=$("status");el.hidden=false;el.className="result"+(err?" error":"");el.textContent=s};
 async function call(path,opts={}){const r=await fetch(path,{credentials:"same-origin",...opts});const d=await r.json().catch(()=>({error:"服务器返回错误"}));if(!r.ok)throw Error(d.error||"请求失败");return d}
 function showSigned(email){$("loginPanel").hidden=true;$("signedPanel").hidden=false;$("signedEmail").textContent=email}
 async function loadItems(){
  try{const d=await call("/api/admin/feedback");$("items").replaceChildren();say("已加载 "+d.items.length+" 条反馈。");
   d.items.forEach(item=>{const card=document.createElement("section");card.className="panel";card.style.marginTop="14px";
    const h=document.createElement("h3");h.textContent=(item.nickname||"访客")+" · "+item.status;
    const time=document.createElement("p");time.style.color="#91a2b8";time.textContent=new Date(item.created_at).toLocaleString();
    const msg=document.createElement("p");msg.style.whiteSpace="pre-wrap";msg.textContent=item.message;card.append(h,time,msg);
    (item.attachments||[]).forEach(a=>{const img=document.createElement("img");img.src=a.url;img.alt="反馈截图";img.style.cssText="max-width:100%;max-height:180px;border-radius:10px;margin:8px 8px 0 0";card.append(img)});
    const ta=document.createElement("textarea");ta.placeholder="输入给用户的回复…";ta.style.marginTop="12px";
    const btn=document.createElement("button");btn.className="submit";btn.textContent="发送回复";
    btn.addEventListener("click",async()=>{btn.disabled=true;try{await call("/api/admin/reply",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message_id:item.id,body:ta.value})});ta.value="";say("回复已发送。");await loadItems()}catch(e){say(e.message,true)}finally{btn.disabled=false}});
    card.append(ta,btn);$("items").append(card);
   });
  }catch(e){say(e.message,true);if(/登录|身份|Unauthorized/i.test(e.message)){$("loginPanel").hidden=false;$("signedPanel").hidden=true;}}
 }
 $("login").addEventListener("click",async()=>{try{const email=$("email").value.trim().toLowerCase();if(email!==ADMIN_EMAIL)throw Error("邮箱不在管理员授权名单中。");const d=await call("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password:$("password").value})});showSigned(d.email);$("password").value="";say("登录成功。");await loadItems()}catch(e){say(e.message,true)}});
 $("load").addEventListener("click",loadItems);
 $("logout").addEventListener("click",async()=>{try{await call("/api/admin/logout",{method:"POST"})}finally{$("loginPanel").hidden=false;$("signedPanel").hidden=true;$("items").replaceChildren();say("已退出登录。")}});
 call("/api/admin/session").then(d=>{showSigned(d.email);loadItems()}).catch(()=>{});
})();