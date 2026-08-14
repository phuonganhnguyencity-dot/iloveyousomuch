import {getStore} from "@netlify/blobs";
import bcrypt from "bcryptjs";

const store=getStore("iloveyousomuch-data");

// Thông tin đăng nhập giáo viên: ƯU TIÊN lấy từ Environment Variables trên Netlify
// (Site settings → Environment variables → TEACHER_EMAIL / TEACHER_PASSWORD)
// để KHÔNG lưu email/mật khẩu dưới dạng chữ thường trong source code / README.
// Nếu chưa cấu hình env var, dùng tạm giá trị mặc định bên dưới (đổi ngay khi có thể).
const TEACHER_EMAIL=(process.env.TEACHER_EMAIL||"danthanquanglavi145@gmail.com").trim().toLowerCase();
const TEACHER_PASSWORD_BOOTSTRAP=process.env.TEACHER_PASSWORD||"loigiaibaihoceiltschitiet";

const uid=()=>crypto.randomUUID();
const json=(d,s=200,headers={})=>new Response(JSON.stringify(d),{status:s,headers:{"content-type":"application/json; charset=utf-8",...headers}});
const empty=()=>({users:[],classes:[],exams:[],attempts:[]});
function sid(req){let c=req.headers.get("cookie")||"",m=c.match(/(?:^|;\s*)ilove_session=([^;]+)/);return m?.[1]?decodeURIComponent(m[1]):null}
function pub(u){return u&&{id:u.id,name:u.name,role:u.role}}
const body=async req=>await req.json().catch(()=>({}));

// ---- Optimistic-concurrency write helper -------------------------------
// Nhiều học sinh có thể ghi dữ liệu gần như cùng lúc (đăng nhập, vào lớp...).
// Đọc-sửa-ghi trực tiếp trên 1 blob JSON dùng chung sẽ làm mất dữ liệu của
// người đến sau (request nào ghi sau cùng sẽ đè lên request trước). mutate()
// đọc lại bản mới nhất ngay trước khi ghi, dùng "onlyIfMatch" (etag) để chỉ
// ghi thành công nếu không ai khác vừa ghi đè lên; nếu xung đột thì đọc lại
// và thử lại. Đây là cơ chế "compare-and-swap" cơ bản, không phải transaction
// thật sự — nếu lớp học rất đông và ghi đồng thời liên tục, nên cân nhắc
// chuyển sang Postgres/Supabase như README đã khuyến nghị.
async function mutate(mutator){
  let lastErr=null;
  for(let attempt=0;attempt<12;attempt++){
    let entry;
    try{ entry=await store.getWithMetadata("db",{type:"json"}); }
    catch{ entry=null; }
    const data=entry?.data||empty();
    const etag=entry?.etag;
    const out=await mutator(data);
    try{
      const opts=etag?{onlyIfMatch:etag}:{onlyIfNew:true};
      const ok=await store.setJSON("db",data,opts);
      if(ok===false){ continue; } // ai đó vừa ghi trước — đọc lại và thử lại
      return out;
    }catch(err){
      lastErr=err;
      continue; // một số phiên bản ném lỗi thay vì trả về false khi xung đột
    }
  }
  throw lastErr||Object.assign(new Error("Hệ thống đang bận, vui lòng thử lại."),{status:429});
}
async function db(){ const entry=await store.getWithMetadata("db",{type:"json"}); return entry?.data||empty(); }
async function user(req,d){let s=sid(req);return d.users.find(u=>u.session===s)||null}

// ---- Đảo câu hỏi theo cụm (các câu liên tiếp cùng dạng sẽ đổi chỗ cho nhau,
// và với câu trắc nghiệm thì thứ tự các phương án A/B/C/D cũng được đảo) ----
function shuffleArr(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function clusterShuffle(qs){
  const out=[];let i=0;
  while(i<qs.length){
    let j=i;while(j<qs.length&&qs[j].type===qs[i].type)j++;
    const cluster=shuffleArr(qs.slice(i,j)).map(q=>q.type==="Multiple Choice"&&Array.isArray(q.options)?{...q,options:shuffleArr(q.options)}:q);
    out.push(...cluster);i=j;
  }
  return out;
}

export default async function handler(req){
 let d=await db();

 // Khởi tạo tài khoản giáo viên CHỈ khi thật sự chưa tồn tại — trước đây 2
 // lệnh mutate() (đọc+ghi có kiểm tra xung đột) này chạy VÔ ĐIỀU KIỆN trên
 // MỌI request kể cả khi tài khoản đã có sẵn từ lâu, cộng thêm việc luôn
 // gọi thêm /me ngay sau khi đăng nhập, khiến mỗi lần đăng nhập tốn nhiều
 // vòng gọi mạng hơn cần thiết và cảm giác chậm/phải thử lại nhiều lần.
 // Giờ chỉ đọc (rẻ) để kiểm tra trước; chỉ thật sự ghi (đắt) đúng 1 lần duy
 // nhất — lần đầu tiên web được mở sau khi triển khai.
 if(!d.users.find(u=>u.role==="teacher"&&u.email===TEACHER_EMAIL)){
   await mutate(data=>{
     if(!data.users.find(u=>u.role==="teacher"&&u.email===TEACHER_EMAIL)){
       data.users.push({id:uid(),name:"Teacher",email:TEACHER_EMAIL,passwordHash:null,__needsHash:true,role:"teacher",session:null});
     }
   });
   await mutate(async data=>{
     const t=data.users.find(u=>u.role==="teacher"&&u.email===TEACHER_EMAIL&&u.__needsHash);
     if(t){ t.passwordHash=await bcrypt.hash(TEACHER_PASSWORD_BOOTSTRAP,12); delete t.__needsHash; }
   });
   d=await db(); // đọc lại 1 lần để phần xử lý bên dưới thấy dữ liệu mới nhất
 }

 const u=await user(req,d);
 const path=new URL(req.url).pathname.replace(/^\/api/,"")||"/";

 if(path==="/me")return json({user:pub(u)});

 if(path==="/logout"&&req.method==="POST"){
   if(u) await mutate(data=>{const x=data.users.find(x=>x.id===u.id);if(x)x.session=null});
   return json({ok:true},200,{"set-cookie":"ilove_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"});
 }

 if(path==="/login"&&req.method==="POST"){
   let b=await body(req),email=String(b.email||"").trim().toLowerCase(),pass=String(b.password||"");
   let x=d.users.find(x=>x.role==="teacher"&&x.email===email);
   if(!x||!x.passwordHash||!(await bcrypt.compare(pass,x.passwordHash)))return json({error:"Thông tin đăng nhập không chính xác."},401);
   const session=uid();
   await mutate(data=>{const t=data.users.find(t=>t.id===x.id);if(t)t.session=session});
   // Trả thẳng thông tin user để frontend không cần gọi thêm /me sau khi đăng
   // nhập — giảm 1 vòng round-trip mạng, đăng nhập cảm giác nhanh & dứt khoát hơn.
   return json({ok:true,user:pub({...x,session})},200,{"set-cookie":`ilove_session=${session}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200`});
 }

 if(path==="/student-login"&&req.method==="POST"){
   let b=await body(req),name=String(b.name||"").trim(),pw=String(b.password||"");
   if(!name||!pw)return json({error:"Nhập tên và mật khẩu."},400);
   if(pw.length<4)return json({error:"Mật khẩu quá ngắn (tối thiểu 4 ký tự)."},400);
   const session=uid();
   let result;
   try{
     result=await mutate(async data=>{
       let x=data.users.find(x=>x.role==="student"&&x.name.toLowerCase()===name.toLowerCase());
       if(!x){
         // Chỉ băm mật khẩu (bcrypt cố tình chạy chậm) khi THẬT SỰ là tài khoản
         // mới — trước đây băm ngay từ đầu cho MỌI lần đăng nhập kể cả học sinh
         // đã có tài khoản rồi, tốn thời gian một cách không cần thiết mỗi lần.
         const passwordHash=await bcrypt.hash(pw,8);
         x={id:uid(),name,passwordHash,role:"student",session};
         data.users.push(x);
         return {ok:true,user:pub(x)};
       }
       if(!(await bcrypt.compare(pw,x.passwordHash))) return {error:"Mật khẩu không đúng."};
       x.session=session; return {ok:true,user:pub({...x,session})};
     });
   }catch(e){ return json({error:"Có lỗi khi đăng nhập, thử lại giúp mình nhé."},500); }
   if(result.error) return json({error:result.error},401);
   return json(result,200,{"set-cookie":`ilove_session=${session}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200`});
 }

 if(!u)return json({error:"Bạn chưa đăng nhập."},401);

 // ---------------- TEACHER: classes ----------------
 if(path==="/teacher/classes"&&req.method==="GET"){
   if(u.role!=="teacher")return json({error:"Forbidden"},403);
   return json(d.classes.filter(c=>c.teacherId===u.id).map(c=>({...c,studentCount:c.members.length})));
 }
 if(path==="/teacher/classes"&&req.method==="POST"){
   if(u.role!=="teacher")return json({error:"Forbidden"},403);
   let b=await body(req),name=String(b.name||"").trim(),code=String(b.code||"").trim().toUpperCase(),max=Math.min(50,Math.max(1,Number(b.max_students||50)));
   if(!name||!code)return json({error:"Tên lớp và mã lớp là bắt buộc."},400);
   // Mã lớp do CHÍNH giáo viên đặt (không tự sinh) — chỉ kiểm tra trùng lặp.
   const result=await mutate(data=>{
     if(data.classes.some(c=>c.code===code)) return {error:"Mã lớp đã tồn tại."};
     data.classes.push({id:uid(),name,code,maxStudents:max,teacherId:u.id,members:[]});
     return {ok:true};
   });
   if(result.error) return json({error:result.error},409);
   return json({ok:true});
 }
 let mm=path.match(/^\/teacher\/classes\/([^/]+)\/members$/);
 if(mm&&req.method==="GET"){let c=d.classes.find(c=>c.id===mm[1]&&c.teacherId===u.id);if(!c)return json({error:"Không tìm thấy lớp."},404);return json(c.members.map(id=>pub(d.users.find(x=>x.id===id))).filter(Boolean));}
 let kk=path.match(/^\/teacher\/classes\/([^/]+)\/members\/([^/]+)$/);
 if(kk&&req.method==="DELETE"){
   // Kick: chỉ gỡ khỏi LỚP NÀY, tài khoản và dữ liệu làm bài của học sinh vẫn giữ nguyên.
   await mutate(data=>{const c=data.classes.find(c=>c.id===kk[1]&&c.teacherId===u.id);if(c)c.members=c.members.filter(x=>x!==kk[2])});
   return json({ok:true});
 }
 let dd=path.match(/^\/teacher\/students\/([^/]+)$/);
 if(dd&&req.method==="DELETE"){
   // Xóa vĩnh viễn tài khoản học sinh: gỡ khỏi mọi lớp của giáo viên này,
   // xóa toàn bộ lịch sử làm bài, và xóa hẳn tài khoản (phiên đăng nhập của
   // học sinh đó sẽ tự động vô hiệu vì tài khoản không còn tồn tại nữa).
   if(u.role!=="teacher")return json({error:"Forbidden"},403);
   const result=await mutate(data=>{
     const target=data.users.find(x=>x.id===dd[1]&&x.role==="student");
     const ownsAny=data.classes.some(c=>c.teacherId===u.id&&c.members.includes(dd[1]));
     if(!target||!ownsAny) return {error:"Không tìm thấy học sinh trong lớp của bạn."};
     data.classes.forEach(c=>{ if(c.teacherId===u.id) c.members=c.members.filter(x=>x!==dd[1]); });
     data.attempts=data.attempts.filter(a=>a.studentId!==dd[1]);
     data.users=data.users.filter(x=>x.id!==dd[1]);
     return {ok:true};
   });
   if(result.error)return json({error:result.error},404);
   return json({ok:true});
 }

 // ---------------- STUDENT: classes ----------------
 if(path==="/student/classes"&&req.method==="GET")return json(d.classes.filter(c=>c.members.includes(u.id)).map(c=>({id:c.id,name:c.name,code:c.code,maxStudents:c.maxStudents,teacherName:d.users.find(x=>x.id===c.teacherId)?.name||"Teacher"})));
 if(path==="/student/join"&&req.method==="POST"){
   let b=await body(req),code=String(b.code||"").trim().toUpperCase();
   const result=await mutate(data=>{
     const c=data.classes.find(c=>c.code===code);
     if(!c) return {error:"Mã lớp chưa được khởi tạo hoặc không chính xác.",status:404};
     if(c.members.includes(u.id)) return {error:"Bạn đã ở trong lớp này.",status:409};
     if(c.members.length>=c.maxStudents) return {error:"Lớp đã đủ thành viên.",status:409};
     c.members.push(u.id);
     return {ok:true};
   });
   if(result.error)return json({error:result.error},result.status||400);
   return json({ok:true});
 }

 // ---------------- TEACHER: exams (tạo / xem danh sách / sửa) ----------------
 if(path==="/teacher/exams"&&req.method==="GET"){
   if(u.role!=="teacher")return json({error:"Forbidden"},403);
   return json(d.exams.filter(e=>{const c=d.classes.find(c=>c.id===e.classId);return c&&c.teacherId===u.id}).map(e=>({
     id:e.id,classId:e.classId,className:d.classes.find(c=>c.id===e.classId)?.name||"",title:e.title,
     duration:e.duration,maxAttempts:e.maxAttempts,showAnswers:e.showAnswers,shuffle:!!e.shuffle,
     revision:e.revision,questionCount:(e.payload?.questions||[]).length
   })));
 }
 if(path==="/teacher/exams"&&req.method==="POST"){
   let b=await body(req);
   const result=await mutate(data=>{
     const c=data.classes.find(c=>c.id===b.class_id&&c.teacherId===u.id);
     if(!c) return {error:"Lớp không hợp lệ."};
     const e={id:uid(),classId:c.id,title:String(b.title||"Untitled"),duration:Math.max(1,Number(b.duration||60)),
       maxAttempts:Math.max(1,Number(b.max_attempts||1)),showAnswers:!!b.show_answers,shuffle:!!b.shuffle,
       published:true,revision:1,payload:b.payload||{}};
     data.exams.push(e);
     return {ok:true,id:e.id};
   });
   if(result.error)return json({error:result.error},404);
   return json(result);
 }
 let ge=path.match(/^\/teacher\/exams\/([^/]+)$/);
 if(ge&&req.method==="GET"){
   if(u.role!=="teacher")return json({error:"Forbidden"},403);
   const e=d.exams.find(e=>e.id===ge[1]),c=e&&d.classes.find(c=>c.id===e.classId);
   if(!e||!c||c.teacherId!==u.id)return json({error:"Không tìm thấy bài thi."},404);
   return json(e); // đầy đủ, gồm cả đáp án + giải thích, để giáo viên sửa lại
 }
 if(ge&&req.method==="PUT"){
   let b=await body(req);
   const result=await mutate(data=>{
     const e=data.exams.find(e=>e.id===ge[1]);
     const oldClass=e&&data.classes.find(c=>c.id===e.classId);
     if(!e||!oldClass||oldClass.teacherId!==u.id) return {error:"Không tìm thấy bài thi."};
     const newClass=data.classes.find(c=>c.id===b.class_id&&c.teacherId===u.id)||oldClass;
     e.classId=newClass.id;
     e.title=String(b.title||e.title);
     e.duration=Math.max(1,Number(b.duration||e.duration));
     e.maxAttempts=Math.max(1,Number(b.max_attempts||e.maxAttempts));
     e.showAnswers=!!b.show_answers;
     e.shuffle=!!b.shuffle;
     e.payload=b.payload||e.payload;
     e.revision=(e.revision||1)+1;
     // Yêu cầu: sửa đề đã xuất bản thì dữ liệu làm bài trước đó của học sinh phải reset.
     data.attempts=data.attempts.filter(a=>a.examId!==e.id);
     return {ok:true};
   });
   if(result.error)return json({error:result.error},404);
   return json({ok:true});
 }

 // ---------------- TEACHER: theo dõi tiến độ ----------------
 if(path==="/teacher/progress"&&req.method==="GET"){
   if(u.role!=="teacher")return json({error:"Forbidden"},403);
   const myClassIds=new Set(d.classes.filter(c=>c.teacherId===u.id).map(c=>c.id));
   const myExams=d.exams.filter(e=>myClassIds.has(e.classId));
   const rows=d.attempts.filter(a=>myExams.some(e=>e.id===a.examId)).map(a=>{
     const e=myExams.find(e=>e.id===a.examId);
     const c=d.classes.find(c=>c.id===e.classId);
     const s=d.users.find(x=>x.id===a.studentId);
     return {studentName:s?.name||"(đã xóa)",className:c?.name||"",examTitle:e?.title||"",
       attemptNo:a.attemptNo,maxAttempts:e?.maxAttempts||1,score:a.score,submittedAt:a.submittedAt};
   }).sort((x,y)=>(y.submittedAt||y.startedAt||0)-(x.submittedAt||x.startedAt||0));
   return json(rows);
 }

 // ---------------- STUDENT: làm bài ----------------
 if(path==="/student/exams"&&req.method==="GET"){
   return json(d.exams.filter(e=>e.published&&d.classes.find(c=>c.id===e.classId)?.members.includes(u.id)).map(e=>({...e,payload:undefined,attemptCount:d.attempts.filter(a=>a.examId===e.id&&a.studentId===u.id).length,className:d.classes.find(c=>c.id===e.classId)?.name})));
 }
 let ee=path.match(/^\/student\/exams\/([^/]+)$/);
 if(ee&&req.method==="GET"){
   let e=d.exams.find(e=>e.id===ee[1]),c=e&&d.classes.find(c=>c.id===e.classId);
   if(!e||!e.published||!c?.members.includes(u.id))return json({error:"Bài thi không tồn tại hoặc bạn chưa thuộc lớp."},404);
   let n=d.attempts.filter(a=>a.examId===e.id&&a.studentId===u.id).length;
   if(n>=e.maxAttempts)return json({error:"Bạn đã hết số lần làm bài."},409);
   let safe=structuredClone(e);
   let qs=safe.payload.questions||[];
   if(e.shuffle) qs=clusterShuffle(qs);
   safe.payload.questions=qs.map(q=>{let x={...q};delete x.answer;delete x.explanation;return x});
   return json({...safe,attemptCount:n});
 }
 let st=path.match(/^\/student\/exams\/([^/]+)\/start$/);
 if(st&&req.method==="POST"){
   const result=await mutate(data=>{
     const e=data.exams.find(e=>e.id===st[1]),c=e&&data.classes.find(c=>c.id===e.classId);
     if(!e||!e.published||!c?.members.includes(u.id)) return {error:"Không hợp lệ.",status:404};
     const n=data.attempts.filter(a=>a.examId===e.id&&a.studentId===u.id).length;
     if(n>=e.maxAttempts) return {error:"Đã hết số lần làm bài.",status:409};
     const a={id:uid(),examId:e.id,studentId:u.id,attemptNo:n+1,answers:{},score:null,startedAt:Date.now(),submittedAt:null};
     data.attempts.push(a);
     return {ok:true,attempt_id:a.id,duration:e.duration};
   });
   if(result.error)return json({error:result.error},result.status||400);
   return json(result);
 }
 let su=path.match(/^\/student\/attempts\/([^/]+)\/submit$/);
 if(su&&req.method==="POST"){
   let b=await body(req),answers=b.answers||{};
   const result=await mutate(data=>{
     const a=data.attempts.find(a=>a.id===su[1]&&a.studentId===u.id&&!a.submittedAt);
     if(!a) return {error:"Attempt không tồn tại hoặc đã nộp."};
     const e=data.exams.find(e=>e.id===a.examId),qs=e?.payload?.questions||[];
     let total=0,correct=0;
     qs.forEach(q=>{
       const accepted=Array.isArray(q.acceptedAnswers)&&q.acceptedAnswers.length?q.acceptedAnswers:(q.answer!=null&&q.answer!==""?[q.answer]:[]);
       if(!accepted.length)return;
       total++;
       const given=String(answers[q.id]??"").trim().toLowerCase();
       if(accepted.some(x=>String(x).trim().toLowerCase()===given))correct++;
     });
     a.answers=answers;a.score=total?Math.round(correct/total*10000)/100:0;a.submittedAt=Date.now();
     const out={ok:true,score:a.score,correct,total};
     if(e?.showAnswers){
       out.review=qs.map(q=>{const accepted=Array.isArray(q.acceptedAnswers)&&q.acceptedAnswers.length?q.acceptedAnswers:(q.answer!=null&&q.answer!==""?[q.answer]:[]);const given=String(answers[q.id]??"").trim().toLowerCase();return {prompt:q.prompt,given:answers[q.id]??null,correct:accepted[0]??null,isCorrect:accepted.length>0&&accepted.some(x=>String(x).trim().toLowerCase()===given),explanation:q.explanation||""};});
     }
     return out;
   });
   if(result.error)return json({error:result.error},404);
   return json(result);
 }

 return json({error:"Not found"},404);
}
