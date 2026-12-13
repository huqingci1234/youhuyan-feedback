(() => {
 const cfg=window.FEEDBACK_CONFIG||{}, api=(cfg.API_BASE||"").replace(/\/$/,"");
 const $=id=>document.getElementById(id);
 document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));$("sendView").hidden=b.dataset.view!=="send";$("lookupView").hidden=b.dataset.view!=="lookup"}));
 $("message").addEventListener("input",e=>$("count").textContent=e.target.value.length+" / 3000");
 function show(el,msg,error=false){el.hidden=false;el.className="result"+(error?" error":"");el.textContent=msg}
 async function request(path,opts={}){if(!api)throw Error("服务端尚未连接。");const r=await fetch(api+path,opts);const d=await r.json().catch(()=>({error:"服务器返回格式错误"}));if(!r.ok)throw Error(d.error||"请求失败");return d}
 $("feedbackForm").addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget,btn=form.querySelector("button[type=submit]"),out=$("submitResult");btn.disabled=true;btn.textContent="正在提交…";try{
  const d=await request("/api/feedback",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({nickname:$("nickname").value.trim(),message:$("message").value.trim()})});
  show(out,"提交成功！请保存查询凭证："+d.ticket_code+"。凭证只显示这一次，请截图保存。");
  form.reset();$("count").textContent="0 / 3000";
 }catch(err){show(out,err.message,true)}finally{btn.disabled=false;btn.innerHTML='提交反馈 <span>→</span>'}});
 $("lookupForm").addEventListener("submit",async e=>{e.preventDefault();const out=$("lookupResult");try{const code=$("ticket").value.trim(),d=await request("/api/feedback/"+encodeURIComponent(code));show(out,"反馈状态："+d.status+"；提交时间："+new Date(d.created_at).toLocaleString());(d.replies||[]).forEach(r=>{const p=document.createElement("div");p.className="reply";const small=document.createElement("small");small.textContent="管理员回复";const body=document.createElement("div");body.textContent=r.body;p.append(small,body);out.append(p)})}catch(err){show(out,err.message,true)}});
})();