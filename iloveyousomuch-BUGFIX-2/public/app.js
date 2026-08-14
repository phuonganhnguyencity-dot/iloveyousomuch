let me=null,questions=[],editingExamId=null,disarmExit=null;
const $=s=>document.querySelector(s);
async function api(path,opt={}){const r=await fetch("/api"+path,{headers:{"content-type":"application/json",...(opt.headers||{})},...opt});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Có lỗi.");return d}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function toast(t){let x=document.createElement("div");x.className="toast";x.textContent=t;document.body.append(x);setTimeout(()=>x.remove(),2500)}
function modal(html){$("#modal").innerHTML=`<div class="dialog">${html}</div>`;$("#modal").classList.remove("hidden")}
function closeModal(){$("#modal").classList.add("hidden")}

// Mở web/refresh trang: kiểm tra phiên đăng nhập hiện có (cookie) qua /me.
// Vẫn BẮT BUỘC đăng nhập nếu chưa có phiên hợp lệ, nhưng không còn bắt
// đăng nhập lại từ đầu mỗi lần tải trang như trước (đó là nguyên nhân gây
// cảm giác "đăng nhập mãi mới vào được").
async function boot(){
  await enterApp();
}
async function enterApp(){
  try{
    const r=await api("/me");
    me=r.user||null;
    if(!me){ loginGate(); return; }
    nav();
    home();
  }catch(e){
    me=null;
    nav();
    loginGate();
  }
}
function loginGate(){
  $("#app").innerHTML=`<section class="landing"><div class="hero">
    <div class="eyebrow">IELTS PRACTICE STUDIO</div>
    <h1>iloveyousomuch</h1>
    <p class="muted">Đăng nhập để tiếp tục.</p>
    <div class="actions">
      <button onclick="teacherLogin()">Teacher login</button>
      <button class="secondary" onclick="studentLogin()">Student login</button>
    </div>
  </div></section>`;
}
// Trước đây nút "Exercises" hiện cho CẢ giáo viên — nhưng /student/exams chỉ
// trả bài của những user có mặt trong "members" của lớp, mà tài khoản giáo
// viên thì không bao giờ là member, nên bấm vào luôn thấy trống ("Chưa có bài
// được giao"), gây cảm giác bài đã giao mà không hiện. Giáo viên xem đề đã
// giao qua "Teacher Studio" (mục Exams) và "Progress", không cần "Exercises".
function nav(){
  if(!me){$("#nav").innerHTML="";return}
  if(me.role==="teacher"){
    $("#nav").innerHTML=`<button onclick="home()">Home</button><button onclick="teacher()">Teacher Studio</button><button onclick="progress()">Progress</button><button onclick="logout()">Log out</button>`;
  }else{
    $("#nav").innerHTML=`<button onclick="home()">Home</button><button onclick="exercises()">Exercises</button><button onclick="classes()">Classes</button><button onclick="logout()">Log out</button>`;
  }
}
function home(){if(!me){loginGate();return}
$("#app").innerHTML=`<section class="page"><div class="eyebrow">WELCOME</div><h2>${me.role==="teacher"?"Teacher Studio":"Your practice space"}</h2><p class="muted">${me.role==="teacher"?"Tạo đề, quản lý lớp, theo dõi tiến độ.":"Xem bài được giao và luyện tập."}</p><div class="grid"><div class="card"><h3>${me.role==="teacher"?"Exam Builder":"Exercises"}</h3><button onclick="${me.role==="teacher"?"builder()":"exercises()"}">Open</button></div><div class="card"><h3>${me.role==="teacher"?"Classes":"Classes"}</h3><button onclick="${me.role==="teacher"?"teacher()":"classes()"}">Open</button></div>${me.role==="teacher"?'<div class="card"><h3>Progress</h3><button onclick="progress()">Open</button></div>':""}</div></section>`}
function teacherLogin(){modal(`<div class="row"><h2>Teacher</h2><button class="secondary" onclick="closeModal()">×</button></div><label>Email</label><input id="email"><label>Password</label><input id="pass" type="password"><button id="tloginBtn" style="margin-top:12px" onclick="tlogin()">Sign in</button>`)}
function studentLogin(){modal(`<div class="row"><h2>Student</h2><button class="secondary" onclick="closeModal()">×</button></div><label>Name</label><input id="sname"><label>Password</label><input id="spass" type="password"><p class="small">Học sinh chỉ cần tên + mật khẩu.</p><button id="sloginBtn" onclick="slogin()">Enter</button>`)}
// Đăng nhập trả thẳng thông tin user trong response (thay vì phải gọi thêm /me
// sau đó) để chỉ cần 1 lượt round-trip mạng — giảm cảm giác "phải đăng nhập
// nhiều lần" do chờ lâu. Nút cũng tự khoá + hiện "Đang đăng nhập..." để tránh
// bấm trùng nhiều lần trong lúc chờ.
async function tlogin(){
  const btn=$("#tloginBtn");if(btn){btn.disabled=true;btn.textContent="Đang đăng nhập..."}
  try{
    const r=await api("/login",{method:"POST",body:JSON.stringify({email:$("#email").value,password:$("#pass").value})});
    me=r.user;closeModal();nav();home();
  }catch(e){toast(e.message)}
  finally{ if(btn){btn.disabled=false;btn.textContent="Sign in"} }
}
async function slogin(){
  const btn=$("#sloginBtn");if(btn){btn.disabled=true;btn.textContent="Đang đăng nhập..."}
  try{
    const r=await api("/student-login",{method:"POST",body:JSON.stringify({name:$("#sname").value,password:$("#spass").value})});
    me=r.user;closeModal();nav();home();
  }catch(e){toast(e.message)}
  finally{ if(btn){btn.disabled=false;btn.textContent="Enter"} }
}
async function logout(){await api("/logout",{method:"POST"});me=null;nav();loginGate()}

// ---------------- Teacher: classes & exams ----------------
async function teacher(){
  if(!me||me.role!=="teacher"){home();return}
  let [cs,exs]=await Promise.all([api("/teacher/classes"),api("/teacher/exams")]);
  $("#app").innerHTML=`<section class="page">
    <div class="row"><h2>Teacher Studio</h2><div style="display:flex;gap:8px"><button class="secondary" onclick="progress()">Progress</button><button onclick="builder()">+ Exam</button></div></div>
    <h3 style="margin-top:22px">Classes</h3>
    <div class="grid">${cs.map(c=>`<div class="card"><h3>${esc(c.name)}</h3><p class="small">Code: ${esc(c.code)}</p><p>${c.studentCount}/${c.maxStudents} students</p><button onclick="members('${c.id}')">Members</button></div>`).join("")}</div>
    <div class="card" style="margin-top:15px"><h3>Create class</h3><label>Name</label><input id="cname"><label>Class code (do bạn tự đặt)</label><input id="ccode"><label>Maximum students</label><input id="cmax" type="number" min="1" max="50" value="50"><button style="margin-top:10px" onclick="createClass()">Create</button></div>
    <h3 style="margin-top:30px">Exams</h3>
    <div class="grid">${exs.map(e=>`<div class="card"><h3>${esc(e.title)}</h3><p class="small">${esc(e.className)} · rev ${e.revision}</p><p class="small">${e.questionCount} câu · ${e.duration} phút · ${e.maxAttempts} lượt${e.shuffle?" · đảo câu":""}</p><button onclick="builder('${e.id}')">Edit</button></div>`).join("")||"<p class='muted small'>Chưa có bài thi nào.</p>"}</div>
  </section>`;
}
async function createClass(){try{await api("/teacher/classes",{method:"POST",body:JSON.stringify({name:$("#cname").value,code:$("#ccode").value,max_students:+$("#cmax").value})});toast("Đã tạo lớp.");teacher()}catch(e){toast(e.message)}}
async function members(id){
  let m=await api(`/teacher/classes/${id}/members`);
  modal(`<div class="row"><h2>Members</h2><button class="secondary" onclick="closeModal()">×</button></div>${
    m.map(x=>`<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line)"><span>${esc(x.name)}</span><div style="display:flex;gap:6px"><button class="secondary" onclick="kick('${id}','${x.id}')">Kick</button><button class="danger" onclick="deleteStudent('${x.id}')">Xóa tài khoản</button></div></div>`).join("")||"<p class='small'>No students.</p>"
  }`);
}
async function kick(c,s){try{await api(`/teacher/classes/${c}/members/${s}`,{method:"DELETE"});toast("Đã kick khỏi lớp.");closeModal();teacher()}catch(e){toast(e.message)}}
async function deleteStudent(sid){
  if(!confirm("Xóa VĨNH VIỄN tài khoản học sinh này? Toàn bộ lịch sử làm bài của em ấy sẽ mất và không thể khôi phục."))return;
  try{await api(`/teacher/students/${sid}`,{method:"DELETE"});toast("Đã xóa tài khoản học sinh.");closeModal();teacher()}catch(e){toast(e.message)}
}
async function progress(){
  if(!me||me.role!=="teacher"){home();return}
  let rows=await api("/teacher/progress");
  $("#app").innerHTML=`<section class="page"><div class="row"><h2>Progress</h2><button class="secondary" onclick="teacher()">Back</button></div>
    <div class="card" style="overflow:auto;margin-top:15px"><table class="progress-table"><thead><tr><th>Học sinh</th><th>Lớp</th><th>Bài thi</th><th>Lần</th><th>Điểm</th><th>Nộp lúc</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${esc(r.studentName)}</td><td>${esc(r.className)}</td><td>${esc(r.examTitle)}</td><td>${r.attemptNo}/${r.maxAttempts}</td><td>${r.score==null?"Đang làm":r.score+"%"}</td><td>${r.submittedAt?new Date(r.submittedAt).toLocaleString("vi-VN"):"—"}</td></tr>`).join("")||`<tr><td colspan="6" class="muted small">Chưa có dữ liệu.</td></tr>`}
    </tbody></table></div></section>`;
}

// ---------------- Exam builder (tạo mới + sửa đề đã xuất bản) ----------------
function builder(existingId){
  if(!me||me.role!=="teacher"){home();return}
  api("/teacher/classes").then(async cs=>{
    let ex=null;
    if(existingId){ try{ ex=await api(`/teacher/exams/${existingId}`); }catch(e){ toast(e.message); } }
    editingExamId=existingId||null;
    questions=ex?(ex.payload.questions||[]).map(q=>({...q})):[];
    $("#app").innerHTML=`<section class="page"><h2>${ex?"Edit Exam":"Exam Builder"}</h2>
    <div class="card"><label>Class</label><select id="classid">${cs.map(c=>`<option value="${c.id}" ${ex&&ex.classId===c.id?"selected":""}>${esc(c.name)} — ${esc(c.code)}</option>`).join("")}</select>
    <label>Title</label><input id="etitle" value="${esc(ex?.title||"IELTS Reading Practice")}">
    <div class="grid"><div><label>Minutes</label><input id="duration" type="number" value="${ex?.duration||60}"></div><div><label>Max attempts</label><input id="attempts" type="number" value="${ex?.maxAttempts||1}"></div></div>
    <label><input id="answers" type="checkbox" style="width:auto" ${ex?.showAnswers?"checked":""}> Show answers &amp; explanations after submission</label>
    <label><input id="shuffle" type="checkbox" style="width:auto" ${ex?.shuffle?"checked":""}> Đảo thứ tự câu hỏi theo từng cụm dạng câu (và đảo cả thứ tự đáp án trắc nghiệm)</label>
    </div>
    <div class="card" style="margin-top:15px"><label>Reading passage</label><div class="toolbar"><button onclick="fmt('bold')"><b>B</b></button><button onclick="fmt('italic')"><i>I</i></button><button onclick="fmt('underline')"><u>U</u></button><button onclick="fmt('removeFormat')">Clear</button><select onchange="font(this.value)"><option value="">Font</option><option>Arial</option><option>Georgia</option><option>Times New Roman</option><option>Verdana</option></select></div><div id="readingEditor" class="editor" contenteditable="true">${ex?.payload?.reading||""}</div><p class="small">Dán rich text từ Word/Google Docs vào đây — chữ đậm, nghiêng, gạch chân và font chữ sẽ được giữ nguyên.</p></div>
    <div class="card" style="margin-top:15px"><div class="row"><h3>Questions</h3><button onclick="addQuestion()">+ Question</button></div><div id="questionList"></div><button onclick="publish()" style="margin-top:10px">${ex?"Save changes":"Publish"}</button>${ex?'<button class="secondary" onclick="teacher()" style="margin-top:10px;margin-left:8px">Cancel</button>':""}</div>
    </section>`;
    wireReadingPaste();
    if(ex){ renderQuestions(); } else { addQuestion(); }
  });
}
function fmt(cmd){document.execCommand(cmd,false,null)}
function font(v){if(v)document.execCommand("fontName",false,v)}

// Giữ nguyên định dạng (in đậm, font chữ...) khi dán từ Word/Google Docs,
// đồng thời lọc bỏ script/style/thuộc tính nguy hiểm trước khi chèn vào bài.
function sanitizePastedHtml(html){
  const doc=new DOMParser().parseFromString(html,"text/html");
  const allowedTags=new Set(["B","STRONG","I","EM","U","SPAN","P","DIV","BR","UL","OL","LI","H1","H2","H3","H4","SUB","SUP","FONT","TABLE","THEAD","TBODY","TR","TD","TH"]);
  const allowedStyle=["font-weight","font-style","text-decoration","font-family","font-size","color","background-color","text-align"];
  (function clean(node){
    [...node.childNodes].forEach(child=>{
      if(child.nodeType===1){
        if(!allowedTags.has(child.tagName)){
          while(child.firstChild) node.insertBefore(child.firstChild,child);
          node.removeChild(child); return;
        }
        [...child.attributes].forEach(attr=>{
          if(/^on/i.test(attr.name)) child.removeAttribute(attr.name);
          else if(attr.name==="style"){
            const kept=attr.value.split(";").map(s=>s.trim()).filter(s=>allowedStyle.includes((s.split(":")[0]||"").trim().toLowerCase())).join(";");
            if(kept) child.setAttribute("style",kept); else child.removeAttribute("style");
          } else if(attr.name!=="face" && attr.name!=="color"){ child.removeAttribute(attr.name); }
        });
        clean(child);
      } else if(child.nodeType===8){ node.removeChild(child); }
    });
  })(doc.body);
  return doc.body.innerHTML;
}
function wireReadingPaste(){
  const ed=$("#readingEditor"); if(!ed) return;
  ed.addEventListener("paste",e=>{
    e.preventDefault();
    const html=e.clipboardData?.getData("text/html");
    const text=e.clipboardData?.getData("text/plain")||"";
    if(html) document.execCommand("insertHTML",false,sanitizePastedHtml(html));
    else document.execCommand("insertText",false,text);
  });
}

const types=["True / False / Not Given","Yes / No / Not Given","Multiple Choice","Matching Headings","Matching Information","Matching Features","Matching Sentence Endings","Sentence Completion","Summary Completion","Note Completion","Table Completion","Flow-chart Completion","Diagram Label","Short Answer"];
const skills={
  "True / False / Not Given":"Đối chiếu thông tin",
  "Yes / No / Not Given":"Quan điểm tác giả",
  "Multiple Choice":"Hiểu + suy luận",
  "Matching Headings":"Main idea",
  "Matching Information":"Locate information",
  "Matching Features":"Ghép người/sự vật/thông tin",
  "Matching Sentence Endings":"Hiểu quan hệ ý",
  "Sentence Completion":"Tìm từ chính xác",
  "Summary Completion":"Hiểu và tổng hợp",
  "Note Completion":"Tìm chi tiết",
  "Table Completion":"Tìm + phân loại dữ liệu",
  "Flow-chart Completion":"Trình tự/quy trình",
  "Diagram Label":"Nhận diện bộ phận",
  "Short Answer":"Tìm thông tin trực tiếp"
};
const fixedAnswers={
  "True / False / Not Given":["True","False","Not Given"],
  "Yes / No / Not Given":["Yes","No","Not Given"]
};
const matchingTypes=new Set(["Matching Headings","Matching Information","Matching Features","Matching Sentence Endings"]);
const completionTypes=new Set(["Sentence Completion","Summary Completion","Note Completion","Table Completion","Flow-chart Completion","Short Answer"]);

function escAttr(v){return esc(v).replace(/`/g,"&#96;")}
function defaultQuestion(type="Multiple Choice"){
  const q={id:crypto.randomUUID(),type,prompt:"",answer:"",explanation:"",options:[]};
  if(type==="Multiple Choice") q.options=["A","B","C","D"],q.answer="A";
  if(fixedAnswers[type]) q.answer=fixedAnswers[type][0];
  if(matchingTypes.has(type)) q.options=["Option A","Option B","Option C","Option D"],q.answer="Option A";
  if(completionTypes.has(type)) q.acceptedAnswers=[""];
  if(type==="Diagram Label") q.options=["Label A","Label B"],q.answer="Label A";
  return q;
}
function addQuestion(){questions.push(defaultQuestion());renderQuestions()}

function richToolbar(id){
  return `<div class="toolbar">
    <button type="button" onclick="richCmd('${id}','bold')"><b>B</b></button>
    <button type="button" onclick="richCmd('${id}','italic')"><i>I</i></button>
    <button type="button" onclick="richCmd('${id}','underline')"><u>U</u></button>
    <button type="button" onclick="richCmd('${id}','removeFormat')">Clear</button>
    <select onchange="richFont('${id}',this.value)"><option value="">Font</option><option>Arial</option><option>Georgia</option><option>Times New Roman</option><option>Verdana</option><option>Courier New</option></select>
    <select onchange="richSize('${id}',this.value)"><option value="">Size</option><option value="2">Small</option><option value="3">Normal</option><option value="4">Large</option><option value="5">XL</option></select>
  </div>`;
}
function richCmd(id,cmd){const el=document.getElementById(id);if(!el)return;el.focus();document.execCommand(cmd,false,null)}
function richFont(id,v){if(v){const el=document.getElementById(id);el?.focus();document.execCommand("fontName",false,v)}}
function richSize(id,v){if(v){const el=document.getElementById(id);el?.focus();document.execCommand("fontSize",false,v)}}
function updateRich(id,qid,key){
  const el=document.getElementById(id),q=questions.find(x=>x.id===qid);
  if(el&&q)q[key]=sanitizePastedHtml(el.innerHTML);
}
function wireRichPasteFor(id){
  const ed=document.getElementById(id);if(!ed||ed.dataset.pasteWired)return;
  ed.dataset.pasteWired="1";
  ed.addEventListener("paste",e=>{
    e.preventDefault();
    const html=e.clipboardData?.getData("text/html"),text=e.clipboardData?.getData("text/plain")||"";
    document.execCommand("insertHTML",false,html?sanitizePastedHtml(html):esc(text).replace(/\n/g,"<br>"));
  });
}
function questionOptionsEditor(q){
  return `<label>Options / items (mỗi dòng một lựa chọn)</label>
  <textarea oninput="qset('${q.id}','options',this.value.split('\\n').filter(x=>x.trim()!=='') )">${esc((q.options||[]).join("\n"))}</textarea>`;
}
function answerControl(q){
  if(fixedAnswers[q.type]){
    return `<label>Correct answer</label><select onchange="qset('${q.id}','answer',this.value)">${fixedAnswers[q.type].map(x=>`<option ${q.answer===x?"selected":""}>${x}</option>`).join("")}</select>`;
  }
  if(q.type==="Multiple Choice"||matchingTypes.has(q.type)||q.type==="Diagram Label"){
    const opts=(q.options||[]).filter(x=>x.trim());
    return `<label>Correct answer</label><select onchange="qset('${q.id}','answer',this.value)">${opts.map(x=>`<option ${q.answer===x?"selected":""}>${esc(x)}</option>`).join("")}</select>`;
  }
  if(completionTypes.has(q.type)){
    const ans=q.acceptedAnswers||[q.answer||""];
    return `<label>Accepted answer(s) — có thể nhập nhiều đáp án đúng</label>
      <textarea oninput="qset('${q.id}','acceptedAnswers',this.value.split('\\n'));qset('${q.id}','answer',this.value.split('\\n').find(x=>x.trim())||'')">${esc(ans.join("\n"))}</textarea>`;
  }
  return `<label>Correct answer</label><input value="${escAttr(q.answer||"")}" oninput="qset('${q.id}','answer',this.value)">`;
}
function typeSpecificFields(q){
  let html=`<p class="small"><b>Kỹ năng chính:</b> ${esc(skills[q.type]||"")}</p>`;
  if(q.type==="Multiple Choice") html+=questionOptionsEditor(q);
  else if(matchingTypes.has(q.type)) html+=questionOptionsEditor(q);
  else if(q.type==="Diagram Label"){
    html+=`<label>Diagram / image (tuỳ chọn)</label><input value="${escAttr(q.diagramUrl||"")}" placeholder="Dán URL ảnh sơ đồ hoặc để trống" oninput="qset('${q.id}','diagramUrl',this.value)">`;
    html+=questionOptionsEditor(q);
  } else if(completionTypes.has(q.type)){
    html+=`<label>Hướng dẫn / giới hạn từ (tuỳ chọn)</label><input value="${escAttr(q.instruction||"")}" placeholder="Ví dụ: NO MORE THAN TWO WORDS" oninput="qset('${q.id}','instruction',this.value)">`;
  }
  return html;
}
function renderQuestions(){
  const box=$("#questionList");if(!box)return;
  box.innerHTML=questions.map((q,i)=>`<div class="question builder-question">
    <div class="row"><b>Question ${i+1}</b><div style="display:flex;gap:6px"><button type="button" class="secondary" onclick="moveQuestion('${q.id}',-1)">↑</button><button type="button" class="secondary" onclick="moveQuestion('${q.id}',1)">↓</button><button type="button" class="danger" onclick="removeQuestion('${q.id}')">Remove</button></div></div>
    <label>Type</label><select onchange="changeQuestionType('${q.id}',this.value)">${types.map(t=>`<option ${q.type===t?"selected":""}>${t}</option>`).join("")}</select>
    <div class="type-hint">${esc(skills[q.type]||"")}</div>
    <label>Question / statement</label>${richToolbar(`qprompt-${q.id}`)}
    <div id="qprompt-${q.id}" class="editor compact-editor" contenteditable="true">${q.prompt||""}</div>
    ${typeSpecificFields(q)}
    ${answerControl(q)}
    <label>Explanation — giải thích đáp án cho câu này</label>${richToolbar(`qexp-${q.id}`)}
    <div id="qexp-${q.id}" class="editor explanation-editor" contenteditable="true" placeholder="Giải thích đáp án cho câu này...">${q.explanation||""}</div>
  </div>`).join("");
  questions.forEach(q=>{
    const p=document.getElementById(`qprompt-${q.id}`),e=document.getElementById(`qexp-${q.id}`);
    if(p){p.oninput=()=>updateRich(`qprompt-${q.id}`,q.id,"prompt");wireRichPasteFor(`qprompt-${q.id}`)}
    if(e){e.oninput=()=>updateRich(`qexp-${q.id}`,q.id,"explanation");wireRichPasteFor(`qexp-${q.id}`)}
  });
}
function changeQuestionType(id,type){
  const i=questions.findIndex(q=>q.id===id);if(i<0)return;
  const old=questions[i],n=defaultQuestion(type);n.id=old.id;n.prompt=old.prompt;n.explanation=old.explanation;n.instruction=old.instruction;n.diagramUrl=old.diagramUrl;
  questions[i]=n;renderQuestions();
}
function qset(id,k,v){const q=questions.find(x=>x.id===id);if(q)q[k]=v}
function removeQuestion(id){questions=questions.filter(x=>x.id!==id);renderQuestions()}
function moveQuestion(id,dir){const i=questions.findIndex(x=>x.id===id),j=i+dir;if(j<0||j>=questions.length)return;[questions[i],questions[j]]=[questions[j],questions[i]];renderQuestions()}

async function publish(){
  try{
    const cleanQuestions=questions.map(q=>({...q,prompt:sanitizePastedHtml(q.prompt||""),explanation:sanitizePastedHtml(q.explanation||""),options:Array.isArray(q.options)?q.options.map(x=>String(x)):[],acceptedAnswers:Array.isArray(q.acceptedAnswers)?q.acceptedAnswers.map(x=>String(x).trim()).filter(Boolean):[]}));
    const payload={class_id:$("#classid").value,title:$("#etitle").value,duration:+$("#duration").value,max_attempts:+$("#attempts").value,show_answers:$("#answers").checked,shuffle:$("#shuffle").checked,published:true,payload:{reading:$("#readingEditor").innerHTML,questions:cleanQuestions}};
    if(editingExamId){
      if(!confirm("Lưu thay đổi sẽ RESET toàn bộ dữ liệu làm bài trước đó của học sinh cho bài thi này. Tiếp tục?"))return;
      await api(`/teacher/exams/${editingExamId}`,{method:"PUT",body:JSON.stringify(payload)});
      toast("Đã lưu thay đổi — dữ liệu làm bài cũ đã được reset.");
    }else{
      await api("/teacher/exams",{method:"POST",body:JSON.stringify(payload)});
      toast("Đã xuất bản.");
    }
    editingExamId=null;teacher();
  }catch(e){toast(e.message)}
}

// ---------------- Student ----------------
async function classes(){let cs=await api("/student/classes");$("#app").innerHTML=`<section class="page"><h2>Classes</h2><div class="grid">${cs.map(c=>`<div class="card"><h3>${esc(c.name)}</h3><p>${esc(c.teacherName)}</p><p class="small">${esc(c.code)}</p></div>`).join("")}</div><div class="card" style="margin-top:15px"><h3>Join class</h3><input id="joincode" placeholder="Class code"><button style="margin-top:10px" onclick="joinClass()">Join</button></div></section>`}
async function joinClass(){try{await api("/student/join",{method:"POST",body:JSON.stringify({code:$("#joincode").value})});toast("Đã tham gia lớp.");classes()}catch(e){toast(e.message)}}
async function exercises(){let es=await api("/student/exams");$("#app").innerHTML=`<section class="page"><h2>Exercises</h2><div class="grid">${es.map(e=>`<div class="card"><h3>${esc(e.title)}</h3><p>${esc(e.className)} · ${e.duration} minutes</p><p class="small">${e.attemptCount}/${e.maxAttempts} attempts</p><button onclick="startExam('${e.id}')" ${e.attemptCount>=e.maxAttempts?"disabled":""}>${e.attemptCount>=e.maxAttempts?"Hết lượt":"Start"}</button></div>`).join("")||"<p class='muted'>Chưa có bài được giao.</p>"}</div></section>`}
async function startExam(id){try{let e=await api(`/student/exams/${id}`),a=await api(`/student/exams/${id}/start`,{method:"POST"});renderExam(e,a)}catch(e){toast(e.message)}}

function renderStudentQuestion(q,i){
  const type=q.type;
  let body="";
  if(type==="True / False / Not Given"){
    body=`<div class="choice-list">${["True","False","Not Given"].map(o=>`<label><input type="radio" name="q_${q.id}" value="${escAttr(o)}" style="width:auto"> ${o}</label>`).join("")}</div>`;
  }else if(type==="Yes / No / Not Given"){
    body=`<div class="choice-list">${["Yes","No","Not Given"].map(o=>`<label><input type="radio" name="q_${q.id}" value="${escAttr(o)}" style="width:auto"> ${o}</label>`).join("")}</div>`;
  }else if(type==="Multiple Choice"){
    body=`<div class="choice-list">${(q.options||[]).map((o,j)=>`<label><input type="radio" name="q_${q.id}" value="${escAttr(o)}" style="width:auto"> <b>${String.fromCharCode(65+j)}.</b> ${esc(o)}</label>`).join("")}</div>`;
  }else if(matchingTypes.has(type)||type==="Diagram Label"){
    body=`<div class="student-match"><select data-answer="${q.id}"><option value="">Select an answer</option>${(q.options||[]).map(o=>`<option value="${escAttr(o)}">${esc(o)}</option>`).join("")}</select></div>`;
    if(type==="Diagram Label"&&q.diagramUrl) body=`<img class="diagram-image" src="${escAttr(q.diagramUrl)}" alt="Diagram">${body}`;
  }else{
    body=`<input class="student-text-answer" data-answer="${q.id}" autocomplete="off" placeholder="${escAttr(q.instruction||"Your answer")}">`;
    if(q.instruction) body=`<p class="small">${esc(q.instruction)}</p>${body}`;
  }
  return `<div class="question student-question"><div class="question-number">${i+1}</div><div class="student-prompt">${q.prompt||""}</div>${body}</div>`;
}
function renderExam(e,a){
  let qs=e.payload.questions||[];
  $("#app").innerHTML=`<div class="exam"><section class="reading" id="readingPane"><div class="timer" id="t1"></div><article id="passage">${e.payload.reading||""}</article></section><div class="splitter" id="splitter"></div><section class="questions" id="questionPane"><div class="timer" id="t2"></div>${qs.map(renderStudentQuestion).join("")}<button onclick="submitExam('${a.attempt_id}')">Submit</button></section></div>`;
  enableHighlight();enableSplitter();runTimer(e.duration,a.attempt_id);
  window.onbeforeunload=()=>true;
  disarmExit=armExitGuard(a.attempt_id);
}

// Rời khỏi tab (chuyển tab/ứng dụng) trong lúc thi = tự động nộp bài ngay lần đầu tiên.
function armExitGuard(attemptId){
  let triggered=false;
  function onHide(){
    if(triggered||document.visibilityState!=="hidden")return;
    triggered=true;
    document.removeEventListener("visibilitychange",onHide);
    toast("Bạn đã rời khỏi bài thi — bài đã được tự động nộp.");
    submitExam(attemptId);
  }
  document.addEventListener("visibilitychange",onHide);
  return ()=>{ triggered=true; document.removeEventListener("visibilitychange",onHide); };
}

// ---------------- Highlight (đánh dấu khi làm bài) ----------------
// 5 màu để chọn. Click lại vào đúng đoạn đã tô để XÓA riêng đoạn đó.
const HL_COLORS=[
  {cls:"hl-yellow",label:"Vàng"},
  {cls:"hl-green", label:"Xanh lá"},
  {cls:"hl-blue",  label:"Xanh dương"},
  {cls:"hl-pink",  label:"Hồng"},
  {cls:"hl-orange",label:"Cam"},
];
let pendingHlRange=null;
function enableHighlight(){
  const p=$("#passage"); if(!p) return;
  p.addEventListener("mouseup",e=>{
    if(e.target.closest(".highlight"))return; // để click-để-xoá xử lý riêng
    const sel=getSelection();
    if(!sel||sel.isCollapsed||!sel.toString().trim()){ hideHlPopup(); return; }
    const range=sel.getRangeAt(0);
    if(!p.contains(range.commonAncestorContainer))return;
    pendingHlRange=range.cloneRange();
    showHlPopup(range);
  });
  p.addEventListener("click",e=>{
    const span=e.target.closest(".highlight");
    if(!span)return;
    const sel=getSelection();
    if(sel&&sel.toString().trim())return; // vừa kéo chọn chữ mới, không phải click để xóa
    const parent=span.parentNode;
    while(span.firstChild)parent.insertBefore(span.firstChild,span);
    parent.removeChild(span);
    parent.normalize();
  });
}
function showHlPopup(range){
  hideHlPopup();
  const rect=range.getBoundingClientRect();
  const bar=document.createElement("div");
  bar.id="hlPopup";
  bar.className="hl-popup";
  bar.style.top=Math.max(8,window.scrollY+rect.top-44)+"px";
  bar.style.left=Math.max(8,window.scrollX+rect.left)+"px";
  bar.innerHTML=HL_COLORS.map(c=>`<button type="button" class="hl-swatch ${c.cls}" title="${c.label}" onclick="applyPendingHighlight('${c.cls}')"></button>`).join("")+
    `<button type="button" class="hl-swatch hl-cancel" title="Bỏ qua" onclick="hideHlPopup()">×</button>`;
  document.body.appendChild(bar);
}
function hideHlPopup(){ const b=$("#hlPopup"); if(b) b.remove(); }
function applyPendingHighlight(colorClass){
  if(pendingHlRange){
    highlightRange($("#passage"),pendingHlRange,colorClass);
    pendingHlRange=null;
  }
  getSelection()?.removeAllRanges();
  hideHlPopup();
}
document.addEventListener("click",e=>{
  const bar=$("#hlPopup");
  if(!bar)return;
  if(bar.contains(e.target))return;
  const p=$("#passage");
  if(p&&p.contains(e.target))return; // do mouseup của #passage tự xử lý
  hideHlPopup();
});

// Tô màu theo TỪNG TEXT NODE giao với vùng chọn (tách node bằng splitText),
// thay vì "cắt rồi chèn lại" cả khối như trước — cách cũ khi vùng chọn đi
// qua nhiều đoạn <p> sẽ chèn nhầm thẻ khối vào giữa đoạn văn khác, làm gãy
// dòng/tách chữ sai vị trí (đúng lỗi bạn gặp khi bôi qua 2 đoạn). Cách này
// không di chuyển/nhân bản thẻ khối nào cả nên cấu trúc đoạn văn luôn nguyên vẹn.
function highlightRange(root,range,colorClass){
  if(!root||range.collapsed)return;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const nodes=[];
  let n;
  while(n=walker.nextNode()){ if(range.intersectsNode(n)) nodes.push(n); }
  nodes.forEach(node=>{
    let start=0,end=node.length;
    if(node===range.startContainer) start=range.startOffset;
    if(node===range.endContainer) end=range.endOffset;
    if(start>=end)return;
    let middle=node;
    if(end<node.length) node.splitText(end);
    if(start>0) middle=node.splitText(start);
    if(!middle.textContent) return;
    const span=document.createElement("span");
    span.className="highlight "+colorClass;
    middle.parentNode.insertBefore(span,middle);
    span.appendChild(middle);
  });
}

function enableSplitter(){let down=false;$("#splitter").onmousedown=()=>down=true;window.onmouseup=()=>down=false;window.onmousemove=e=>{if(!down)return;let p=Math.max(25,Math.min(75,e.clientX/innerWidth*100));$("#readingPane").style.width=p+"%";$("#questionPane").style.width=(100-p)+"%"}}
function runTimer(minutes,id){let s=minutes*60;function tick(){let x=Math.max(0,s--),t=`${String(Math.floor(x/60)).padStart(2,"0")}:${String(x%60).padStart(2,"0")}`;$("#t1").textContent=t;$("#t2").textContent=t;if(x===0)submitExam(id);else setTimeout(tick,1000)}tick()}

async function submitExam(id){
  if(disarmExit){disarmExit();disarmExit=null}
  window.onbeforeunload=null;
  let answers={};
  document.querySelectorAll('input[type=radio]:checked').forEach(x=>answers[x.name.slice(2)]=x.value);
  document.querySelectorAll("[data-answer]").forEach(x=>answers[x.dataset.answer]=x.value);
  try{
    let r=await api(`/student/attempts/${id}/submit`,{method:"POST",body:JSON.stringify({answers})});
    $("#app").innerHTML=`<section class="page"><div class="hero" style="margin:0 auto 25px;text-align:center"><div class="eyebrow">SUBMITTED</div><h1 style="font-size:60px">${r.score}%</h1><p>${r.correct}/${r.total} correct</p></div>
    ${r.review?`<div class="card"><h3>Đáp án &amp; giải thích</h3>${r.review.map((q,i)=>`<div class="question"><b>${i+1}. ${q.prompt}</b><p class="small">Đáp án của bạn: <b>${esc(q.given??"—")}</b>${q.correct!=null?(q.isCorrect?" ✅":` ❌ — Đáp án đúng: <b>${esc(q.correct)}</b>`):""}</p>${q.explanation?`<div class="small muted explanation-render">${q.explanation}</div>`:""}</div>`).join("")}</div>`:""}
    <div style="text-align:center;margin-top:20px"><button onclick="exercises()">Back to exercises</button></div></section>`;
  }catch(e){toast(e.message)}
}
boot();
