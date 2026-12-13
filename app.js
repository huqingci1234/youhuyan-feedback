(() => {
 const cfg=window.FEEDBACK_CONFIG||{}, api=(cfg.API_BASE||"").replace(/\/$/,"");
 const $=id=>document.getElementById(id);
 let selected=[];
 document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));$("sendView").hidden=b.dataset.view!=="send";$("lookupView").hidden=b.dataset.view!=="lookup"}));
 $("message").addEventListener("input",e=>$("count").textContent=e.target.value.length+" / 3000");
 $("images").addEventListener("change",e=>{selected=Array.from(e.target.files).slice(0,4);$("preview").replaceChildren();selected.forEach(file=>{if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024*1024)return;const img=document.createElement("img");img.src=URL.createObjectURL(file);img.alt="待上传截图";$("preview").append(img)})});
 function show(el,msg,error=false){el.hidden=false;el.className="result"+(error?" error":"");el.textContent=msg}
 async function request(path,opts={}){if(!api)throw Error("服务端尚未连接。");const r=await fetch(api+path,opts);const d=await r.json().catch(()=>({error:"服务器返回格式错误"}));if(!r.ok)throw Error(d.error||"请求失败");return d}
 $("feedbackForm").addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget,btn=form.querySelector("button[type=submit]"),out=$("submitResult");btn.disabled=true;btn.textContent="正在提交…";try{
  if(selected.length>4)throw Error("最多上传 4 张图片");
  for(const file of selected)if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024*1024)throw Error("图片仅支持 JPG、PNG、WEBP，且每张不超过 8MB");
  const attachments=selected.map(f=>({content_type:f.type,byte_size:f.size}));
  const d=await request("/api/feedback",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({nickname:$("nickname").value.trim(),message:$("message").value.trim(),attachments})});
  for(let i=0;i<(d.uploads||[]).length;i++){const u=d.uploads[i],file=selected[i];const up=await fetch(u.url,{method:"PUT",headers:{"Content-Type":u.content_type},body:file});if(!up.ok)throw Error("反馈文字已提交，但第 "+(i+1)+" 张图片上传失败。请保存查询凭证并重新反馈图片。")}
  show(out,"提交成功！请保存查询凭证："+d.ticket_code+"。凭证只显示这一次，请截图保存。");
  form.reset();selected=[];$("preview").replaceChildren();$("count").textContent="0 / 3000";
 }catch(err){show(out,err.message,true)}finally{btn.disabled=false;btn.innerHTML='提交反馈 <span>→</span>'}});
 $("lookupForm").addEventListener("submit",async e=>{e.preventDefault();const out=$("lookupResult");try{const code=$("ticket").value.trim(),d=await request("/api/feedback/"+encodeURIComponent(code));show(out,"反馈状态："+d.status+"；提交时间："+new Date(d.created_at).toLocaleString());(d.attachments||[]).forEach(a=>{const img=document.createElement("img");img.src=a.url;img.alt="反馈截图";img.style.cssText="max-width:100%;max-height:220px;border-radius:10px;margin:8px 8px 0 0";out.append(img)});(d.replies||[]).forEach(r=>{const p=document.createElement("div");p.className="reply";const small=document.createElement("small");small.textContent="管理员回复";const body=document.createElement("div");body.textContent=r.body;p.append(small,body);out.append(p)})}catch(err){show(out,err.message,true)}});
})();