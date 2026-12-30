"use strict";
const SUPABASE_URL = "https://gvtgdaijmzufpqtlrzjx.supabase.co";
const KEY = "sb_publishable_Dqs5D7dWYoqCcHoDfZyZFw_ze1O6abp"; // Public browser key; never put a secret/service_role key here.
const WARRANTED_ORIGIN = "https://warranted-two.vercel.app";
const RECOVERY_REDIRECT = WARRANTED_ORIGIN + "/?flow=password-recovery";

const $ = (id) => document.getElementById(id),
  view = $("view");
const sb = supabase.createClient(SUPABASE_URL, KEY, {
  auth: { detectSessionInUrl: true },
  global: {
    fetch: (url, opt) =>
      fetch(url, { ...opt, signal: opt?.signal || AbortSignal.timeout(30000) }),
  },
});
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
let me = null,
  owner = false,
  locked = false,
  dirty = false,
  notice,
  items = [],
  pasteTarget;
const labels = {
  name: "Product or service",
  bill_number: "Bill number",
  purchase_date: "Purchase date",
  seller: "Seller",
  customer_name: "Name on bill",
  amount: "Final bill amount (₹)",
  brand: "Brand",
  serial_number: "Serial number",
  warranty_expiry: "Warranty expiry",
  notes: "Notes",
};
const kinds = {
  bill: "Purchase bill",
  warranty: "Warranty card",
  repair: "Repair invoice",
  other: "Supporting document",
};
const day = (d) =>
  d
    ? new Date(d + "T12:00").toLocaleDateString("en-IN", {
        dateStyle: "medium",
      })
    : "No expiry recorded";
function tell(s) {
  clearTimeout(notice);
  $("note").textContent = s;
  $("note").hidden = false;
  notice = setTimeout(() => ($("note").hidden = true), 6000);
}
function screen(html, key = "home") {
  dirty = false;
  items = [];
  pasteTarget = null;
  for (const id of ["home", "admin", "account"])
    $(id).classList.toggle("on", key === id);
  view.innerHTML = html;
  scrollTo(0, 0);
  view.querySelectorAll(".eye button").forEach(
    (b) =>
      (b.onclick = () => {
        const input = b.previousElementSibling,
          shown = input.type === "text";
        input.type = shown ? "password" : "text";
        b.setAttribute("aria-label", shown ? "Show password" : "Hide password");
        b.querySelector("line").style.display = shown ? "none" : "";
      }),
  );
}
function leave() {
  return !dirty || confirm("Discard your unsaved changes?");
}
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
};
function fail(e) {
  const message = e.message || "";
  if (
    e.http >= 500 ||
    e.status >= 500 ||
    /network|fetch|timeout|timed out|connection|load failed/i.test(message)
  ) {
    if (!$("down").open) $("down").showModal();
  } else {
    const s =
      e.friendly ||
      (/invalid login/i.test(message)
        ? "Email or password incorrect. Check the eye icon and try again."
        : /rate limit/i.test(message)
          ? "Too many attempts. Please wait and retry."
          : /same password|different from/i.test(message)
            ? "Choose a different password."
            : /stale/i.test(message)
              ? "This record changed elsewhere. Reopen it before saving."
              : /five products/i.test(message)
                ? "Five products already saved."
                : "Action could not be confirmed. Check your details and connection.");
    if ($("error")) $("error").textContent = s;
    tell(s);
  }
}
function warn(friendly) {
  throw { friendly };
}
async function run(fn) {
  if (locked) return;
  locked = true;
  view.inert = true;
  if ($("error")) $("error").textContent = "";
  try {
    await fn();
  } catch (e) {
    fail(e);
  } finally {
    locked = false;
    view.inert = false;
  }
}
const unwrap = (r) => {
  if (r.error) throw Object.assign(r.error, { http: r.status });
  return r.data;
};
const db = async (q) => unwrap(await q);
const store = sb.storage.from("warranted-private");
function go(fn) {
  if (!locked && leave()) return run(fn);
}
function password(id, label, newPw = true) {
  return `<label for="${id}">${label}</label><div class="eye"><input id="${id}" type="password" required minlength="${newPw ? 10 : 1}" autocomplete="${newPw ? "new" : "current"}-password"><button type="button" aria-label="Show password"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><line x1="3" y1="3" x2="21" y2="21" style="display:none"/></svg></button></div>`;
}
function checkPw() {
  const p = $("pw").value;
  if (p !== $("again").value)
    warn("Passwords differ. Use the eye icons to check each field.");
  if (p.length < 10 || new TextEncoder().encode(p).length > 72)
    warn("Use at least 10 characters and at most 72 UTF-8 bytes.");
  return p;
}
const errorBox = '<p id="error" class="err" role="alert"></p>';
async function edge(body) {
  const { data, error } = await sb.functions.invoke("warranted-access", { body });
  if (error) {
    if (error.context?.status >= 500 || /fetch/i.test(error.message)) throw Error("Network unavailable");
    warn("Account or administrator request failed. Check your permissions and connection.");
  }
  if (data?.error) warn(data.error);
  return data;
}

const RECOVERY_QUESTION_CHOICES = [
  "What was the name of your first school?",
  "What was your childhood nickname?",
  "What is the name of a memorable childhood game?",
  "What was your first hobby?",
  "What is the name of a fictional character you remember?",
  "What name would you give an imaginary pet?",
  "What was a favorite school subject?",
  "What memorable word did you choose for this question?",
  "What is the name of a book you remember?",
  "What was the name of an early personal project?"
];
const RECOVERY_NOTICE = "Do not use your date of birth, passwords, financial information, identity numbers, or facts easily found online. Optional hints may be visible to anyone attempting recovery; never include the answer or sensitive details in a hint. Case and extra spaces are ignored. At least three of your five answers must match. After five incorrect attempts, recovery is locked for 24 hours. Warranted's in-app administrator cannot read or recover your private vault, answers or password, and cannot reset your password. If you forget your answers, there is no administrator override. Supabase project operators may retain infrastructure-level access to unencrypted data.";
function login(mode="signin", email=""){
  me=null;owner=false;
  $("nav").hidden=true;$("admin").hidden=true;
  const join=mode==="signup", forgot=mode==="forgot";
  const heading=join?"Create your account":forgot?"Recover your account":"Welcome back";
  const description=join?"Create your own private vault. After signing in you must set five security questions for password recovery (any three correct answers are required).":forgot?"No email or recovery link is required. Enter your registered email to answer your five recovery questions.":"Sign in to find a bill, check a warranty or record a repair.";
  const inputs='<label>Email address<input id="email" type="email" autocomplete="username" required></label>'+
    (forgot?"":password("pw",join?"Password · 10+ characters":"Password",join))+
    (join?password("again","Confirm password"):"");
  screen('<section class="narrow"><div class="tag">Product vault</div><h1>'+heading+'</h1><p>'+description+
    '</p><form id="auth">'+inputs+errorBox+'<button class="full">'+
    (join?"Create account":forgot?"Continue to questions":"Sign in")+'</button></form>'+
    '<button class="link full" id="switch">'+(join||forgot?"Back to sign in":"Create a free account")+'</button>'+
    (join||forgot?"":'<button class="link full" id="forgot">Forgot password?</button>')+
    '<small>Warranted is an independent pilot by Toulik Talukder. The administrator can enable or disable accounts, but cannot open private vaults or reset passwords through Warranted. '+(join?esc(RECOVERY_NOTICE):'')+'</small></section>');
  $("email").value=email;
  $("switch").onclick=()=>login(join||forgot?"signin":"signup",$("email").value);
  if($("forgot"))$("forgot").onclick=()=>login("forgot",$("email").value);
  $("auth").onsubmit=(e)=>{
    e.preventDefault();
    run(async()=>{
      const address=$("email").value.trim().toLowerCase();
      if(forgot){
        const result=await edge({action:"recovery_questions",email:address});
        showRecoveryQuestions(address,result);
        return;
      }
      const p=join?checkPw():$("pw").value;
      if(join){
        const result=await db(sb.auth.signUp({
          email:address,password:p,
          options:{emailRedirectTo:WARRANTED_ORIGIN+'/' }
        }));
        if(result.session&&result.user){await enter(result.user);return;}
        login("signin",address);
        tell("If confirmation is required, check your email, then sign in.");
        return;
      }
      const result=await db(sb.auth.signInWithPassword({email:address,password:p}));
      await enter(result.user);
    });
  };
}
function setupRecovery(){
  const choices=RECOVERY_QUESTION_CHOICES.map(q=>'<option value="'+esc(q)+'">'+esc(q)+'</option>').join("");
  const groups=Array.from({length:5},(_,i)=>
    '<div class="recovery-group"><label for="question'+i+'">Question '+(i+1)+'</label>'+
    '<select id="question'+i+'" required><option value="">Select a question</option>'+choices+'<option value="custom">Write my own question</option></select>'+
    '<label id="customLabel'+i+'" hidden>Custom question<input id="custom'+i+'" maxlength="160" placeholder="Write a question you will remember"></label>'+
    '<label>Answer<input id="answer'+i+'" type="password" minlength="3" maxlength="120" autocomplete="off" required placeholder="Enter a memorable answer"></label>'+'<label>Optional hint<input id="hint'+i+'" type="text" maxlength="100" autocomplete="off" placeholder="A clue that does not reveal your answer"></label></div>'
  ).join("");
  screen('<section class="narrow"><div class="tag">Account protection</div><h1>Set up account recovery</h1>'+
    '<p>Required once for non-admin accounts. Choose five different questions and give five different answers. You will need any three correct answers if you forget your password.</p>'+
    '<form id="securitySetup">'+groups+
    '<div class="review-banner"><strong>Important security policy</strong><p>'+esc(RECOVERY_NOTICE)+'</p></div>'+
    '<label class="cleanup"><input id="acknowledge" type="checkbox" required> I understand that forgotten answers cannot be recovered by the administrator.</label>'+
    errorBox+'<button class="full">Save five security questions</button></form></section>','account');
  // Keep preset choices unique across all five selectors without blocking custom questions.
  function refreshQuestionChoices(){
    const selected=new Set(Array.from({length:5},(_,i)=>$("question"+i).value).filter(v=>v&&v!=="custom"));
    for(let i=0;i<5;i++){
      const q=$("question"+i);
      for(const option of q.options){
        option.disabled=option.value!==""&&option.value!=="custom"&&option.value!==q.value&&selected.has(option.value);
      }
    }
  }
  for(let i=0;i<5;i++){
    const q=$("question"+i);q.onchange=()=>{
      $("customLabel"+i).hidden=q.value!=="custom";
      $("custom"+i).required=q.value==="custom";
      refreshQuestionChoices();
    };
  }
  refreshQuestionChoices();
  $("securitySetup").onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const questions=[],answers=[],hints=[];
      for(let i=0;i<5;i++){
        const value=$("question"+i).value;
        const question=(value==="custom"?$("custom"+i).value:value).trim();
        const answer=$("answer"+i).value.trim();
        if(question.length<8||question.length>160||answer.length<3||new TextEncoder().encode(answer).length>72)
          warn("Each question must be 8–160 characters and each answer 3–72 UTF-8 bytes.");
        const hint=$("hint"+i).value.trim();
        if(hint.toLocaleLowerCase().replace(/\s+/g," ").includes(answer.toLocaleLowerCase().replace(/\s+/g," ")) && hint)
          warn("A hint cannot contain the answer itself. Make it less revealing.");
        questions.push(question);answers.push(answer);hints.push(hint);
      }
      if(new Set(questions.map(v=>v.toLocaleLowerCase().replace(/\\s+/g," ").trim())).size!==5)
        warn("Choose five different questions.");
      const normalized=answers.map(v=>v.toLocaleLowerCase().replace(/\s+/g," ").trim());
      if(new Set(normalized).size!==5)
        warn("Choose five different answers so they cannot all be guessed together.");
      await edge({action:"setup_recovery",questions,answers,hints});
      tell("Security questions saved. Your vault is ready.");
      await home();
    });
  };
}
function showRecoveryQuestions(email,state){
  const qs=Array.isArray(state?.questions)&&state.questions.length===5?state.questions:RECOVERY_QUESTION_CHOICES.slice(0,5);
  const left=Number.isInteger(state?.attempts_left)?state.attempts_left:5;
  const hints=Array.isArray(state?.hints)&&state.hints.length===5?state.hints:['','','','',''];
  const lock=state?.locked_until?new Date(state.locked_until):null;
  const locked=left<=0&&lock&&lock>new Date();
  const questions=qs.map((q,i)=>
    '<label>'+esc(q)+'<input type="password" id="response'+i+'" autocomplete="off" required maxlength="120" placeholder="Answer '+(i+1)+'"></label>'+
    (hints[i]?'<details><summary>Show optional hint</summary><p>'+esc(hints[i])+'</p></details>':'')
  ).join("");
  screen('<section class="narrow"><div class="tag">Password recovery</div><h1>Answer your five questions</h1>'+
    '<p>Account: '+esc(email)+'</p>'+
    '<div class="status" role="status" id="attempts"><strong>'+left+' of 5 attempts remaining</strong>'+
    (locked?'<p>Locked until '+esc(lock.toLocaleString())+'.</p>':'')+'</div>'+
    '<p>At least three of your five answers must match. Capital letters and extra whitespace do not matter. We never reveal which answers are incorrect.</p>'+
    '<form id="questionRecovery">'+questions+
    '<h2>Set a new password</h2>'+password("pw","New password · 10+ characters")+password("again","Confirm new password")+
    errorBox+'<button class="full" '+(locked?"disabled":"")+'>Verify answers and change password</button></form>'+
    '<button id="recoveryBack" class="link full">Back to sign in</button>'+
    '<div class="review-banner"><strong>Security and privacy</strong><p>'+esc(RECOVERY_NOTICE)+'</p></div></section>');
  $("recoveryBack").onclick=()=>login("signin",email);
  if(locked)return;
  $("questionRecovery").onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const passwordValue=checkPw();
      const answers=qs.map((_,i)=>$("response"+i).value);
      const result=await edge({action:"recovery_reset",email,answers,password:passwordValue});
      if(result?.ok){
        login("signin",email);
        tell("Password changed. Sign in with your new password.");
        return;
      }
      showRecoveryQuestions(email,{...state,attempts_left:result?.attempts_left??left,locked_until:result?.locked_until});
      tell("One or more answers were incorrect. Your remaining attempts have been updated.");
    });
  };
}

async function enter(u){
  const access=await edge({action:"account_status"});
  if(access.disabled){
    await sb.auth.signOut({scope:"local"});
    login();
    tell("This account has been disabled by the administrator.");
    return;
  }
  me=u;
  screen("Loading vault…");
  $("nav").hidden=false;
  owner=!!(await db(sb.from("warranted_admins").select("user_id").eq("user_id",me.id).maybeSingle()));
  $("admin").hidden=!owner;
  if(!owner){
    const status=await edge({action:"setup_status"});
    if(!status.enrolled){setupRecovery();return;}
  }
  await home();
}
async function boot(){
  // Retired recovery-email links never reset passwords; use five questions.
  if(new URLSearchParams(location.search).get("flow")==="password-recovery"){
    login("forgot");return;
  }
  const {data,error}=await sb.auth.getUser();
  if(error&&(error.status>=500||/fetch|network|timeout/i.test(error.message)))throw error;
  if(data.user)await enter(data.user);
  else login();
}
function clearSession() {
  dirty = false;
  $("preview").close();
  $("media").replaceChildren();
  $("down").close();
  $("note").hidden = true;
  login();
}
sb.auth.onAuthStateChange((event,s)=>{
  if(event==="PASSWORD_RECOVERY"){
    login("forgot");
    tell("Recovery emails are retired. Answer your five security questions instead.");
    return;
  }
  if(event==="SIGNED_OUT"||(me&&s&&s.user.id!==me.id)){
    clearSession();location.replace(location.pathname);
  }
});
$("out").onclick = async () => {
  if (!leave()) return;
  dirty = false;
  view.replaceChildren();
  $("nav").hidden = true;
  view.textContent = "Signing out…";
  try {
    const { error } = await sb.auth.signOut({ scope: "local" });
    if (error) throw error;
    clearSession();
  } catch {
    localStorage.removeItem("sb-gvtgdaijmzufpqtlrzjx-auth-token");
    clearSession();
    location.replace(location.pathname);
  }
};
$("home").onclick = $("logo").onclick = () => me && go(home);
$("account").onclick = () => go(account);
$("admin").onclick = () => owner && go(admin);
$("dismiss").onclick = () => $("down").close();
$("retry").onclick = () => {
  $("down").close();
  run(async () => {
    if (!me || !dirty) return boot();
    const { user } = await db(sb.auth.getUser());
    if (user.id !== me.id) return clearSession();
    await db(sb.from("products").select("id").limit(1));
    tell("Connected. Review the draft before retrying.");
  });
};
function account() {
  screen(
    `<section class="narrow"><div class="tag">Account</div><h2>${esc(me.email)}</h2><p>${owner ? "Administrator" : "Member"}</p><h2>Change password</h2><form id="change">${password("pw", "New password · 10+ characters") + password("again", "Confirm new password") + errorBox}<button class="full">Update password</button></form><button class="soft full" id="backup">Export my records and files</button><small>Exports contain private data. Keep them somewhere safe. Warranted administrators cannot reset other users’ passwords or view their private vault through the app. Security questions cannot be retrieved after enrollment.</small></section>`,
    "account",
  );
  $("change").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      await db(sb.auth.updateUser({ password: checkPw() }));
      account();
      tell("Password updated.");
    });
  };
  $("backup").onclick = () => run(backup);
}
async function admin(){
  screen('<section><div class="tag">Administrator</div><h2>Warranted pilot</h2><p id="stats">Checking usage…</p></section>'+
    '<section><h2>Registered accounts</h2><p>You can view account email addresses and disable or re-enable accounts. You cannot access private vaults, view recovery answers, or reset passwords from the Warranted admin interface. Supabase project operators retain separate infrastructure-level access.</p>'+
    '<div id="users" aria-live="polite">Loading accounts…</div>'+errorBox+'</section>',"admin");
  const results=await Promise.all([edge({action:"stats"}),edge({action:"users"})]);
  const s=results[0];
  $("stats").textContent=`${s.products} products · ${s.documents} documents · ${(s.bytes/1e6).toFixed(2)} MB of stored files.`;
  const users=results[1].users||[];
  $("users").innerHTML='<div class="cards">'+users.map(u=>
    '<article><div class="tag">'+(u.is_self?"Your admin account":u.disabled?"Disabled":"Active")+'</div>'+
    '<h3>'+esc(u.email||"Email unavailable")+'</h3>'+
    '<p>'+esc(u.confirmed?"Email verified":"Email unverified")+' · Joined '+esc(u.created_at?new Date(u.created_at).toLocaleDateString("en-IN"):"—")+'</p>'+
    (u.is_self?'<p>Administrator — cannot disable your own account here.</p>':
    '<button class="soft" data-user="'+esc(u.id)+'" data-disabled="'+(!u.disabled)+'">'+
    (u.disabled?"Enable account":"Disable account")+'</button>')+'</article>'
  ).join("")+'</div>';
  $("users").querySelectorAll("button[data-user]").forEach(button=>{
    button.onclick=()=>{
      const disabled=button.dataset.disabled==="true";
      const selected=users.find(u=>u.id===button.dataset.user);
      if(!selected||!confirm((disabled?"Disable ":"Enable ")+selected.email+"?"))return;
      run(async()=>{
        await edge({action:"set_status",user_id:selected.id,disabled});
        await admin();
        tell("Account "+(disabled?"disabled.":"enabled."));
      });
    };
  });
}

const list = () =>
  db(
    sb
      .from("products")
      .select("*")
      .eq("user_id", me.id)
      .order("created_at", { ascending: false }),
  );
async function docs(id) {
  let all = [];
  for (let i = 0; ; i += 100) {
    let q = sb.from("documents").select("*").eq("user_id", me.id);
    if (id) q = q.eq("product_id", id);
    const rows = await db(
      q
        .order("created_at", { ascending: false })
        .order("id")
        .range(i, i + 99),
    );
    all.push(...rows);
    if (rows.length < 100) return all;
  }
}
async function backup() {
  const products = await list(),
    documents = await docs();
  for (const d of documents) {
    const blob = await db(store.download(d.storage_path));
    d.file = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ products, documents })], {
      type: "application/json",
    }),
  );
  a.download = "Warranted-records.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function home() {
  const cards = await list();
  screen(`<div class="tag">My purchases &nbsp; / &nbsp; ${cards.length} of 5</div><div class="row between"><h1>Product vault</h1><button id="add">＋ Add product</button></div>
 ${cards.length ? '<input id="search" aria-label="Find a product" placeholder="Search products, serials or bill numbers"><div class="cards" id="cards"></div>' : ""}`);
  $("add").onclick = () =>
    cards.length >= 5
      ? tell("All five product slots are in use.")
      : editor(null);
  if (!cards.length) {
    view.insertAdjacentHTML(
      "beforeend",
      '<section class="drop"><h2>Start with your bill</h2><p>Drop a file or press Ctrl+V here. You can check every detail before saving.</p><div class="row"><button id="pick">Upload bill</button><button class="soft" id="snap">Take photo</button><button class="soft" id="paste">Paste image</button></div></section>',
    );
    for (const id of ["pick", "snap", "paste"])
      $(id).onclick = () => {
        editor(null);
        $(id).click();
      };
    pasteTarget = (fs) => {
      editor(null);
      pasteTarget(fs);
    };
    return;
  }
  const render = () => {
    const found = cards.filter((p) =>
      Object.values(p)
        .join(" ")
        .toLowerCase()
        .includes($("search").value.toLowerCase()),
    );
    $("cards").innerHTML =
      found
        .map(
          (p, i) =>
            `<article><div class="tag">${esc(p.brand || "Purchase")}</div><h2>${esc(p.name)}</h2><p>${esc(p.bill_number)} · ${day(p.purchase_date)}</p><p>Warranty · ${day(p.warranty_expiry)}</p><button class="soft" data-open="${i}">View product →</button></article>`,
        )
        .join("") || "<p>No matching products.</p>";
    view
      .querySelectorAll("[data-open]")
      .forEach(
        (b) => (b.onclick = () => run(() => detail(found[b.dataset.open]))),
      );
  };
  $("search").oninput = render;
  render();
  pasteTarget = (fs) => {
    if (cards.length >= 5) return tell("Open a product to attach this file.");
    editor(null);
    pasteTarget(fs);
  };
}
async function detail(p) {
  const files = await docs(p.id);
  files.sort((a, b) =>
    (b.repair_date || p.purchase_date).localeCompare(
      a.repair_date || p.purchase_date,
    ),
  );
  screen(`<div class="tag">Purchase · ${day(p.purchase_date)}</div><div class="row between"><h1>${esc(p.name)}</h1><button id="edit" class="soft">Edit product</button></div>
 <section class="grid">${Object.entries(labels)
   .filter(([k]) => k !== "name" && p[k] !== null && p[k] !== "")
   .map(([k, v]) => `<p><small>${v}</small><b>${esc(p[k])}</b></p>`)
   .join("")}</section>
 <h2>Documents & repairs</h2><div class="row"><button id="bill">＋ Bill</button><button id="warranty" class="soft">＋ Warranty card</button><button id="repair" class="soft">＋ Repair</button><button id="other" class="soft">＋ Other</button></div>
 ${files.map((d, i) => `<article><div class="tag">${kinds[d.kind]} · ${d.pages} page(s) ${d.repair_date ? " · " + day(d.repair_date) : ""}</div><h2>${esc(d.description || d.filename)}</h2><div class="row"><button data-view="${i}">Open file</button><button class="soft" data-update="${i}">Edit / replace</button><button class="danger" data-delete="${i}">Remove</button></div>${d.ocr_text ? '<details><summary>Recognized text</summary><p style="white-space:pre-wrap">' + esc(d.ocr_text) + "</p></details>" : ""}</article>`).join("")}<button class="danger" id="remove">Delete product</button>${errorBox}`);
  $("edit").onclick = () => editor(p);
  for (const k in kinds) $(k).onclick = () => editor(p, k);
  view
    .querySelectorAll("[data-view]")
    .forEach(
      (b) => (b.onclick = () => run(() => preview(files[b.dataset.view]))),
    );
  view.querySelectorAll("[data-update]").forEach(
    (b) =>
      (b.onclick = () => {
        const d = files[b.dataset.update];
        editor(p, d.kind, d);
      }),
  );
  view.querySelectorAll("[data-delete]").forEach(
    (b) =>
      (b.onclick = () =>
        run(async () => {
          const d = files[b.dataset.delete];
          if (!confirm("Permanently remove this document?")) return;
          await db(
            sb
              .from("documents")
              .delete()
              .eq("id", d.id)
              .eq("storage_path", d.storage_path)
              .select()
              .single(),
          );
          await clean([d.storage_path]);
          await detail(p);
        })),
  );
  $("remove").onclick = () =>
    run(async () => {
      if (!confirm("Permanently delete the product and all its documents?"))
        return;
      await db(
        sb
          .from("products")
          .delete()
          .eq("id", p.id)
          .eq("updated_at", p.updated_at)
          .select()
          .single(),
      );
      await clean(files.map((d) => d.storage_path));
      await home();
    });
  pasteTarget = (fs) => {
    editor(p, "bill");
    pasteTarget(fs);
  };
}
async function clean(paths) {
  if (!paths.length) return;
  try {
    const r = await db(store.remove(paths));
    if (r.length !== paths.length) throw Error();
  } catch {
    alert(
      "Record updated. File cleanup could not be confirmed. Check private storage before assuming deletion.",
    );
  }
}
async function preview(d, local) {
  const blob = local || (await db(store.download(d.storage_path)));
  if (!local) await valid(blob);
  const url = URL.createObjectURL(blob),
    el = document.createElement(
      d.mime_type === "application/pdf" ? "iframe" : "img",
    );
  el.src = url;
  $("media").replaceChildren(el);
  $("download").href = url;
  $("download").download = d.filename;
  $("preview").onclose = () => {
    URL.revokeObjectURL(url);
    $("media").replaceChildren();
  };
  $("done").onclick = () => $("preview").close();
  $("preview").showModal();
}
window.addEventListener("paste", (e) => {
  if (!pasteTarget || locked || $("preview").open) return;
  const data = e.clipboardData,
    fs = [...data.files];
  if (!fs.length)
    for (const i of data.items) if (i.kind === "file") fs.push(i.getAsFile());
  if (fs.length) {
    e.preventDefault();
    pasteTarget(fs);
  }
});
window.ondragover = (e) => {
  e.preventDefault();
  document.querySelector(".drop")?.classList.add("over");
};
window.ondragleave = () =>
  document.querySelector(".drop")?.classList.remove("over");
window.ondrop = (e) => {
  e.preventDefault();
  window.ondragleave();
  if (!locked && !$("preview").open && e.dataTransfer.files.length)
    pasteTarget?.([...e.dataTransfer.files]);
};

function editor(p, kind = null, old = null) {
  const product = !kind,
    scan = !p || !!kind,
    repair = kind === "repair";
  const keys = product ? Object.keys(labels) : [];
  const data = p || {},
    generated = {};
  screen(`<div class="row between"><h1>${product ? (p ? "Edit product" : "Add product") : kinds[kind]}</h1><button id="cancel" class="soft">Cancel</button></div>
 <form id="form">
 ${
   scan
     ? `<section class="drop"><div class="tag">${old ? "Replace file or keep current · " + esc(old.filename) : "01 · " + (kind ? kinds[kind] : "Scan your purchase bill")}</div><h2>Drop a file or press Ctrl+V</h2><p>Up to 3 photos or one PDF of up to 3 pages. 10 MB per file. Multiple photos are joined into one compressed JPEG.</p>
 <div class="row"><button type="button" id="pick">Upload file</button><button type="button" class="soft" id="snap">Take photo</button><button type="button" class="soft" id="paste">Paste image</button></div>
 <input hidden type="file" id="file" accept="image/png,image/jpeg,image/webp,application/pdf" multiple><input hidden type="file" id="cam" capture="environment" accept="image/*">
 <div class="row" id="thumbs"></div><label class="check" hidden id="keep"><input type="checkbox" checked id="original">Keep original image quality</label>
 <button type="button" class="soft" id="scan">Scan & autofill</button> <button id="boost" type="button" class="soft">Retry with higher contrast</button><p id="progress" role="status">Scanning starts automatically when you add a file.</p></section>
 <details ${old ? "open" : ""}><summary>Review recognized text</summary><textarea id="raw" rows="6" maxlength="50000">${esc(old?.ocr_text)}</textarea><button class="link" type="button" id="apply">Fill blank fields from text</button></details>`
     : ""
 }
 <div class="compare"><aside id="proofView" hidden></aside> <section><div class="tag">${scan ? "02 · Review" : "Review"}</div><div id="hints"></div>
 ${product ? `<div class="grid">${keys.map((k) => `<label>${labels[k]}${["bill_number", "purchase_date"].includes(k) ? " *" : ""}<input id="${k}" value="${esc(data[k])}" maxlength="${k === "notes" ? 2000 : 180}" ${["bill_number", "purchase_date"].includes(k) ? "required" : ""} type="${k === "amount" ? "number" : k.includes("date") || k === "warranty_expiry" ? "date" : "text"}" ${k === "amount" ? 'min="0" max="9999999999.99" step="0.01"' : ""}></label>`).join("")}</div><small>Enter a product, service or serial number. Warranty expiry is optional.</small>` : `<h2>${esc(p.name)}</h2>${repair ? `<label>Repair date *<input id="repairDate" type="date" min="${esc(p.purchase_date)}" value="${esc(old?.repair_date)}" required></label>` : ""}<label>${repair ? "Service, invoice number and cost" : "Description"}<input id="description" maxlength="1000" value="${esc(old?.description)}" ${repair ? "required" : ""}></label>`}
 <label class="check"><input type="checkbox" id="review" required>Human review required. I checked the details against the document and corrected any mistakes.</label>
 ${errorBox}<button id="save">${product ? "Save product" : "Save document"}</button></section></div></form>`);
  $("cancel").onclick = () => go(() => (p ? detail(p) : home()));
  $("form").oninput = (e) => {
    dirty = true;
    if (e.target.id !== "review") $("review").checked = false;
  };
  function fill(unclear = false) {
    const text = $("raw").value,
      h = candidates(text);
    if (repair) {
      h.repairDate = h.purchase_date;
      h.description = [h.seller, h.bill_number, h.amount ? "₹" + h.amount : ""]
        .filter(Boolean)
        .join(" · ");
    }
    if (kind && !repair)
      h.description = [h.seller, h.bill_number].filter(Boolean).join(" · ");
    for (const k of product
      ? keys
      : repair
        ? ["repairDate", "description"]
        : ["description"]) {
      if (h[k] && (!$(k).value || $(k).value === generated[k])) {
        $(k).value = h[k];
        generated[k] = $(k).value;
      }
    }
    const missing = product
      ? ["name", "bill_number", "purchase_date"]
          .filter((k) => !$(k).value)
          .map((k) => labels[k])
      : repair && !$("repairDate").value
        ? ["Repair date"]
        : [];
    const hints = $("hints");
    hints.replaceChildren();
    const advice = [];
    if (h.receipt)
      advice.push("Check the seller’s name against the receipt header.");
    if (h.payFallback)
      advice.push(
        "Amount suggested from PAY. Verify it against the invoice total.",
      );
    if (h.conflict)
      advice.push(
        "PAY shows ₹" +
          h.pay +
          " and the invoice total differs. Check both before saving.",
      );
    if (h.eway)
      advice.push("Possible e-way bill. Check the original purchase invoice.");
    if (h.incomplete && !h.purchase_date)
      advice.push(
        "The year is incomplete. Enter the actual date from your records.",
      );
    if (h.refs.length > 1 && product) {
      advice.push(
        "Multiple invoice numbers found. Choose the reference below.",
      );
      const row = document.createElement("div");
      row.className = "row";
      for (const ref of [...h.refs, h.refs.join(" / ")]) {
        if (ref.length > 180) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "soft";
        button.textContent = ref;
        button.onclick = () => {
          $("bill_number").value = ref;
          $("bill_number").dispatchEvent(new Event("input", { bubbles: true }));
          $("bill_number").focus();
        };
        row.append(button);
      }
      hints.append("Select an invoice reference for this record", row);
    }
    if (h.notes) {
      const line = document.createElement("p");
      line.textContent = h.notes;
      hints.append(line);
    }
    if (product && h.receipt) {
      const tip = document.createElement("small");
      tip.textContent =
        "Check the seller and bill number against the photo. Keep any double hyphens printed on the bill.";
      hints.append(tip);
      $("seller").classList.add("verify");
      $("seller").oninput = () => $("seller").classList.remove("verify");
    }
    if (missing.length)
      advice.push("Complete these fields — " + missing.join(", ") + ".");
    else if (unclear === true || text.trim().length < 20)
      advice.push("Some text was hard to read.");
    $("progress").textContent = advice.length
      ? advice.join(" ") + " Human review required."
      : "Scan complete. Verify all fields before saving.";
    $("review").checked = false;
    dirty = true;
  }
  function resetScan() {
    for (const k in generated) if ($(k).value === generated[k]) $(k).value = "";
    $("seller")?.classList.remove("verify");
    $("hints").replaceChildren();
    $("raw").value = "";
    $("review").checked = false;
    dirty = true;
  }
  async function read(boost = false) {
    if (!items.length) warn("Add a file first.");
    $("progress").textContent = "Reading document…";
    try {
      const result = await scanPages(
        items,
        (msg) => ($("progress").textContent = msg),
        boost,
      );
      if (boost && $("raw").value) {
        const score = (t) => {
          const h = candidates(t);
          return (
            [
              h.name,
              h.customer_name,
              h.bill_number,
              h.purchase_date,
              h.amount,
              h.seller,
            ].filter(Boolean).length +
            h.refs.length +
            h.breakdown.length
          );
        };
        if (score(result.text) < score($("raw").value)) {
          fill(true);
          $("progress").textContent =
            "Higher contrast found fewer details. Kept the previous scan. " +
            $("progress").textContent;
          return;
        }
      }
      resetScan();
      $("raw").value = result.text;
      fill(result.unclear);
    } catch {
      $("progress").textContent =
        "Scan unavailable or unclear. Enter the details manually. Your file is still attached.";
    }
  }
  async function add(fs) {
    const next = [];
    for (const f of fs) {
      try {
        next.push(await valid(f));
      } catch {
        warn(
          "Choose a readable JPEG, PNG, WebP or PDF up to 3 pages and 10 MB.",
        );
      }
    }
    if (
      items.length + next.length > 3 ||
      ([...items, ...next].some((x) => x.file.type === "application/pdf") &&
        items.length + next.length > 1)
    )
      warn("Remove a page first. Use up to three photos or a single PDF.");
    items.push(...next);
    resetScan();
    thumbs();
    await read();
  }
  function thumbs() {
    $("thumbs").replaceChildren();
    const panel = $("proofView");
    panel.replaceChildren();
    panel.hidden =
      items.length === 0 || items[0].file.type === "application/pdf";
    if (!panel.hidden) {
      panel.append("Compare with original");
      items.forEach(({ file }, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "paper";
        button.title = "Enlarge page " + (index + 1);
        const img = new Image();
        img.alt = "Receipt page " + (index + 1) + " · Click to enlarge";
        img.onload = img.onerror = () => URL.revokeObjectURL(img.src);
        img.src = URL.createObjectURL(file);
        button.append(img);
        panel.append(button);
        button.onclick = () =>
          run(() =>
            preview({ mime_type: file.type, filename: file.name }, file),
          );
      });
    }
    $("keep").hidden =
      items.length !== 1 || items[0].file.type === "application/pdf";
    items.forEach(({ file, pages }, i) => {
      const box = document.createElement("div");
      box.className = "thumb";
      if (file.type !== "application/pdf") {
        const im = new Image();
        im.src = URL.createObjectURL(file);
        im.onload = () => URL.revokeObjectURL(im.src);
        box.append(im);
      } else box.textContent = "PDF · " + pages + " page(s) ";
      const zoom = document.createElement("button");
      zoom.type = "button";
      zoom.textContent = "View";
      zoom.className = "soft";
      zoom.onclick = () =>
        run(() => preview({ mime_type: file.type, filename: file.name }, file));
      box.append(zoom);
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "Remove " + (i + 1);
      b.className = "soft";
      b.onclick = () =>
        run(async () => {
          items.splice(i, 1);
          resetScan();
          thumbs();
          if (items.length) await read();
          else
            $("progress").textContent = old
              ? "Keeping saved file"
              : "No file selected.";
        });
      box.append(b);
      $("thumbs").append(box);
    });
  }
  if (scan) {
    pasteTarget = (fs) => run(() => add(fs));
    $("pick").onclick = () => $("file").click();
    $("snap").onclick = () => $("cam").click();
    for (const k of ["cam", "file"])
      $(k).onchange = (e) => {
        const fs = [...e.target.files];
        e.target.value = "";
        if (fs.length) pasteTarget(fs);
      };
    $("paste").onclick = () =>
      run(async () => {
        const fs = [];
        try {
          for (const it of await navigator.clipboard.read()) {
            const mime = it.types.find(
              (t) => t.startsWith("image/") || t === "application/pdf",
            );
            if (mime)
              fs.push(
                new File([await it.getType(mime)], "clipboard", { type: mime }),
              );
          }
        } catch {
          warn("Clipboard access denied. Press Ctrl+V or choose Upload file.");
        }
        if (!fs.length) warn("Copy an image first, then press Ctrl+V.");
        await add(fs);
      });
    $("boost").onclick = () => run(() => read(true));
    $("scan").onclick = () => run(read);
    $("apply").onclick = fill;
  }
  const pid = p?.id || crypto.randomUUID(),
    did = old?.id || crypto.randomUUID();
  $("form").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      if (!$("review").checked) warn("Review the document before saving.");
      const card = product
        ? Object.fromEntries(keys.map((k) => [k, $(k).value.trim()]))
        : null;
      if (card) {
        if (!card.name && !card.serial_number)
          warn("Enter a name or serial number.");
        if (!card.bill_number) warn("Enter the bill number.");
        card.name ||= card.serial_number;
        card.amount ||= null;
        card.warranty_expiry ||= null;
        if (card.warranty_expiry && card.warranty_expiry < card.purchase_date)
          warn("Warranty ends before purchase.");
        Object.assign(card, {
          mode: p ? "edit" : "add",
          id: pid,
          updated_at: p?.updated_at,
          reviewed: true,
        });
      }
      if (kind && !items.length && !old) warn("Attach the document first.");
      let proof = old ? { ...old } : null,
        path;
      if (items.length) {
        const blob = await pack(items, $("original").checked);
        const ext = {
          "image/jpeg": "jpg",
          "image/png": "png",
          "image/webp": "webp",
          "application/pdf": "pdf",
        }[blob.type];
        path = me.id + "/" + pid + "/" + crypto.randomUUID() + "." + ext;
        proof = {
          id: did,
          product_id: pid,
          kind: kind || "bill",
          storage_path: path,
          mime_type: blob.type,
          filename: (kind || "bill") + "-" + did.slice(0, 8) + "." + ext,
          pages: items.reduce((a, x) => a + x.pages, 0),
          bytes: blob.size,
        };
        await db(
          store.upload(path, blob, { contentType: blob.type, upsert: false }),
        );
      }
      if (proof)
        Object.assign(proof, {
          description: $("description")?.value.trim() || "",
          repair_date: $("repairDate")?.value || null,
          ocr_text: $("raw").value.slice(0, 50000),
        });
      const r = await sb.rpc("warranted_save", {
        card,
        proof,
        previous_path: old?.storage_path || null,
      });
      if (r.error) {
        if (path && r.status >= 400 && r.status < 500) await clean([path]);
        if (!r.status || r.status >= 500) throw Error("Network unavailable");
        warn(
          "Save failed. Check for a newer copy or the five-product limit. Your draft is still here.",
        );
      }
      dirty = false;
      if (path && old) await clean([old.storage_path]);

      screen("Saved. Loading product…");
      tell("Saved to your vault.");
      await detail(
        await db(sb.from("products").select("*").eq("id", pid).single()),
      );
    });
  };
}
run(boot);
