import { createAuthClient } from "https://esm.sh/@neon/auth";
(() => {
 const api=((window.FEEDBACK_CONFIG||{}).API_BASE||"").replace(/\/$/,"");
 const auth=createAuthClient("https://ep-round-surf-be88xps2.neonauth.c-9.us-east-2.aws.neon.tech/feedback/auth");
 const $=id=>document.getElementById(id);
 const ADMIN_EMAIL="89181207@aliyun.com";
 let bearer="";
 const say=(s,err=false)=>{const el=$("status");el.hidden=false;el.className="result"+(err?" error":"");el.textContent=s};
 async function getBearer(loginResult=null){
   const session=await auth.getSession();
   const user=session?.data?.user;
   if(!user||String(user.email||"").toLowerCase()!==ADMIN_EMAIL)throw Error("当前账号不是授权管理员邮箱。");
   // Neon Auth 将 JWT 放在 getSession() 返回的 session.token 中。
   // 旧版 token() 调用在部分 SDK 版本中不可用，优先使用当前会话内的 JWT。
   let jwt=loginResult?.data?.token||loginResult?.data?.session?.access_token||session?.data?.session?.access_token||session?.data?.session?.token||"";
   if(!jwt){
     if(typeof auth.token!=="function")throw Error("当前加载的 Neon Auth SDK 不支持 token() 方法，请清理页面缓存后重试。");
     const token=await auth.token();
     jwt=token?.data?.token||token?.data?.access_token||"";
     if(token?.error)throw Error("Neon Auth 凭证接口返回错误："+(token.error.message||JSON.stringify(token.error)));
   }
   if(!jwt)throw Error("登录已成功，但会话中没有 JWT 凭证，请刷新页面后重新登录。");
   bearer=jwt;
   $("loginPanel").hidden=true;$("signedPanel").hidden=false;
   $("signedEmail").textContent=user.email;
 }
 async function call(path,opts={}){
   const r=await fetch(api+path,{...opts,headers:{...(opts.headers||{}),Authorization:"Bearer "+bearer}});
   const d=await r.json().catch(()=>({error:"服务器返回错误"}));
   if(!r.ok)throw Error(d.error||"请求失败");return d;
 }
 async function loadItems(){
   try{const d=await call("/api/admin/feedback");$("items").replaceChildren();say("已加载 "+d.items.length+" 条反馈。");
     d.items.forEach(item=>{
       const card=document.createElement("section");card.className="panel";card.style.marginTop="14px";
       const h=document.createElement("h3");h.textContent=(item.nickname||"访客")+" · "+item.status;
       const time=document.createElement("p");time.style.color="#91a2b8";time.textContent=new Date(item.created_at).toLocaleString();
       const msg=document.createElement("p");msg.style.whiteSpace="pre-wrap";msg.textContent=item.message;
       const ta=document.createElement("textarea");ta.placeholder="输入给用户的回复…";ta.style.marginTop="12px";
       const btn=document.createElement("button");btn.className="submit";btn.textContent="发送回复";
       btn.addEventListener("click",async()=>{btn.disabled=true;try{await call("/api/admin/reply",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message_id:item.id,body:ta.value})});ta.value="";say("回复已发送。");}catch(e){say(e.message,true)}finally{btn.disabled=false}});
       card.append(h,time,msg,ta,btn);$("items").append(card);
     });
   }catch(e){say(e.message,true);if(/身份|凭证|Unauthorized/i.test(e.message)){await auth.signOut();$("loginPanel").hidden=false;$("signedPanel").hidden=true;}}
 }
 $("login").addEventListener("click",async()=>{try{const email=$("email").value.trim().toLowerCase();if(email!==ADMIN_EMAIL)throw Error("邮箱不在管理员授权名单中。");const r=await auth.signIn.email({email,password:$("password").value});if(r?.error)throw Error(r.error.message||"邮箱或密码错误");await getBearer(r);say("登录成功。");await loadItems();}catch(e){say(e.message||"登录失败",true)}});
 $("signup").addEventListener("click",async()=>{try{const email=$("email").value.trim().toLowerCase();if(email!==ADMIN_EMAIL)throw Error("邮箱不在管理员授权名单中。");const password=$("password").value;if(password.length<8)throw Error("请先设置至少 8 位的登录密码。");const r=await auth.signUp.email({email,password,name:"尤湖沿管理员"});if(r?.error)throw Error(r.error.message||"创建账号失败");await getBearer(r);say("管理员账号创建成功。");await loadItems();}catch(e){say(e.message||"创建账号失败",true)}});
 $("load").addEventListener("click",loadItems);
 $("logout").addEventListener("click",async()=>{await auth.signOut();bearer="";$("loginPanel").hidden=false;$("signedPanel").hidden=true;$("items").replaceChildren();say("已退出登录。")});
 auth.getSession().then(async r=>{const u=r?.data?.user;if(u?.email?.toLowerCase()===ADMIN_EMAIL){try{await getBearer();await loadItems()}catch(e){say(e.message,true)}}}).catch(()=>{});
})();