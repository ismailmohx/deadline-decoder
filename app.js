(() => {
  "use strict";
  const $ = (selector) => document.querySelector(selector);
  const storageKey = "deadline-decoder-v1";
  const inputView = $("#input-view"), planView = $("#plan-view"), briefInput = $("#brief-input");
  let plan = null, toastTimer;
  const sampleBrief = `BIOLOGY FIELD REPORT   COASTAL ECOSYSTEMS

Due: 18 June 2027 at 11:59 pm

Write a 1,500-word field report on the health of a local coastal ecosystem. Explain two human impacts and analyse one adaptation you observed. Use at least four reliable sources, including one scientific paper. Include an introduction, a labelled diagram, a results table and a conclusion. Cite sources in Harvard style and include a reference list. Submit as a PDF through the class portal.

Marking criteria: quality of evidence (30%), analysis and explanation (30%), organisation and clarity (20%), presentation and referencing (20%).`;

  const pad = (n) => String(n).padStart(2, "0");
  const localISO = (date) => `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
  const fromISO = (value) => { const [y,m,d] = value.split("-").map(Number); return new Date(y,m-1,d,12); };
  const addDays = (date, amount) => { const d = new Date(date); d.setDate(d.getDate()+amount); return d; };
  const dateLabel = (value, options={weekday:"short",month:"short",day:"numeric"}) => fromISO(value).toLocaleDateString(undefined,options);
  const dayDiff = (a,b) => Math.round((fromISO(b)-fromISO(a))/86400000);
  const safe = (value) => String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  function guessDate(text) {
    const source = text.replace(/\b(\d{1,2})(st|nd|rd|th)\b/gi,"$1");
    let match = source.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (match) { const d=new Date(+match[1],+match[2]-1,+match[3],12); if(d.getFullYear()===+match[1]&&d.getMonth()===+match[2]-1&&d.getDate()===+match[3])return localISO(d); }
    const monthNames="january february march april may june july august september october november december".split(" ");
    const months=monthNames.map((m)=>`(?:${m}|${m.slice(0,3)}\\.?)`).join("|");
    match=source.match(new RegExp(`\\b(${months})\\s+(\\d{1,2})(?:,?\\s+(20\\d{2}))?\\b`,"i")) || source.match(new RegExp(`\\b(\\d{1,2})\\s+(${months})(?:,?\\s+(20\\d{2}))?\\b`,"i"));
    if(match){let month,day,year;if(/^\d/.test(match[1])){day=+match[1];month=match[2];year=+(match[3]||new Date().getFullYear());}else{month=match[1];day=+match[2];year=+(match[3]||new Date().getFullYear());}const mi=monthNames.findIndex(m=>m.startsWith(month.toLowerCase().replace(".","")));const d=new Date(year,mi,day,12);if(d.getMonth()===mi&&d.getDate()===day){if(!match[3]&&localISO(d)<localISO(new Date()))d.setFullYear(year+1);return localISO(d);}}
    const lower=source.toLowerCase();
    match=lower.match(/\b(?:in|within)\s+(\d+)\s+days?\b/);if(match)return localISO(addDays(new Date(),+match[1]));
    if(/\b(?:due|deadline|submit|submission|hand[ -]?in)\b/.test(lower)){
      if(/\b(?:tomorrow|next day)\b/.test(lower))return localISO(addDays(new Date(),1));
      if(/\btoday\b/.test(lower))return localISO(new Date());
      if(/\bnext\s+week\b/.test(lower))return localISO(addDays(new Date(),7));
    }
    return "";
  }

  function makeRequirements(text) {
    const rules=[
      ["Word count or length",/\b\d[\d,]*\s*(?:-|to)?\s*\d*\s*(?:words?|pages?|minutes?)\b/i],
      ["Required sources or evidence",/\b(?:at least|minimum of|minimum|\d+\s+(?:reliable|academic|credible|primary|secondary)?\s*(?:sources?|references?|studies|articles?|papers?))\b/i],
      ["Citation or referencing style",/\b(?:harvard|apa|mla|chicago|ieee|vancouver|citation style|reference list|bibliography|cite sources?)\b/i],
      ["Visual or data component",/\b(?:diagram|chart|graph|table|figure|map|appendix|visual|poster)\b/i],
      ["Submission format or location",/\b(?:submit|submission|upload|hand[ -]?in|pdf|docx|portal|classroom|canvas|moodle|presentation)\b/i],
      ["Marking rubric",/\b(?:rubric|marking criteria|assessment criteria|graded on|marks?\s*\()/i]
    ];
    const found=[];for(const [name,regex] of rules){const match=text.match(regex);if(match){const i=text.toLowerCase().indexOf(match[0].toLowerCase());const line=text.slice(Math.max(0,i-55),Math.min(text.length,i+match[0].length+75)).replace(/\s+/g," ").trim();found.push({name,detail:line?` ${line} `:"Detected in your brief"});}}
    return found;
  }

  function topicFrom(text) {
    const lines=text.split(/\n+/).map(s=>s.trim()).filter(Boolean);
    const heading=lines.find(l=>l.length<90&&!/[.!?]$/.test(l)&&!/^due\b/i.test(l));
    if(heading&&heading.length>4)return heading.replace(/^[\W_]+|[\W_]+$/g,"").replace(/\s+[  -]\s+.*/,"");
    const match=text.match(/\b(?:on|about|into|of|for)\s+([a-z][a-z\s-]{2,55})/i);
    return match?match[1].split(/[.!?,;\n]/)[0].trim():"your assignment";
  }

  function buildTasks(text, due, hours, startValue) {
    const today=new Date(); today.setHours(12,0,0,0);
    let start=startValue==="tomorrow"?addDays(today,1):startValue==="monday"?addDays(today,(8-today.getDay())%7||7):today;
    const totalDays=Math.max(0,dayDiff(localISO(start),due));
    const rescue=totalDays<=2;
    const requirements=makeRequirements(text);
    const taskDefs=rescue?[
      ["Read the brief and mark the must-haves","Underline the deliverable, criteria and any non-negotiable format rules.","high",0.35],
      ["Gather the strongest evidence","Choose the most relevant notes and sources. Skip anything that doesn t answer the task.","high",0.55],
      ["Build a bare-bones structure","Map one main point to each section so you know what belongs where.","high",0.35],
      ["Make the complete first version","Get every required section in place before polishing individual sentences.","high",0.65],
      ["Check the rubric, references and format","Verify requirements against the original brief, then proofread and submit with time to spare.","medium",0.45]
    ]:[
      ["Decode the brief and marking criteria","Turn the instructions into a short checklist. Circle the verbs and note what earns marks.","high",0.3],
      ["Collect notes and useful sources","Find evidence for each part of the task. Save source details as you go.","high",0.7],
      ["Choose your main idea and make an outline","Put the points in a sensible order. Give each section a clear job.","medium",0.45],
      ["Complete the first draft or working version","Work through the outline. Leave a note where you need to check something instead of getting stuck.","high",1.1],
      ["Check evidence and fill the gaps","Make sure each main point has support and the work answers the actual question.","medium",0.6],
      ["Revise for clarity and the rubric","Improve the structure, explanations and required details. Ask someone to read it if useful.","medium",0.6],
      ["Proofread, format and submit","Check the word limit, citations, file type and upload location. Submit before the last minute.","high",0.4]
    ];
    const maxHours=Number(hours)||5;
    const workloadFactor=Math.min(1.5,Math.max(.6,5/maxHours));
    return taskDefs.map((def,i)=>{
      const fraction=(i+1)/(taskDefs.length+1);
      let date=addDays(start,Math.round(totalDays*fraction));
      if(localISO(date)>due)date=fromISO(due);
      if(localISO(date)<localISO(start))date=new Date(start);
      const minutes=Math.max(20,Math.round((def[3]*60*workloadFactor)/10)*10);
      return {id:crypto.randomUUID?crypto.randomUUID():String(Date.now()+i),title:def[0],description:def[1],priority:def[2],minutes,date:localISO(date),done:false,source:"plan"};
    });
  }

  function decode() {
    const text=briefInput.value.trim();const error=$("#error-message");error.textContent="";
    if(text.length<30){error.textContent="Add a little more of the brief first. A task and its instructions are enough to start.";briefInput.focus();return;}
    const entered=$("#deadline-input").value;const guessed=guessDate(text);const due=entered||guessed;
    if(!due){error.textContent="I couldn t find a clear deadline. Add the date above and I ll build the plan.";$("#deadline-input").focus();return;}
    if(due<localISO(new Date())){error.textContent="That date has already passed. Check the year or choose your revised deadline.";$("#deadline-input").focus();return;}
    const name=$("#assignment-name").value.trim()||topicFrom(text);
    plan={name,brief:text,due,createdAt:Date.now(),hours:Number($("#hours-input").value),tasks:buildTasks(text,due,$("#hours-input").value,$("#start-input").value),requirements:makeRequirements(text),deadlineSource:entered?"confirmed":"spotted in brief"};
    persist();showPlan();
  }

  function showPlan(){inputView.hidden=true;planView.hidden=false;$(".site-footer").hidden=true;renderPlan();window.scrollTo({top:0,behavior:"smooth"});}
  function showInput(){planView.hidden=true;inputView.hidden=false;$(".site-footer").hidden=false;window.scrollTo({top:0,behavior:"smooth"});}
  function persist(){try{localStorage.setItem(storageKey,JSON.stringify(plan));}catch{toast("Couldn t save automatically in this browser.");}}
  function renderPlan(){
    if(!plan)return;
    $("#plan-title").textContent=plan.name;
    const weeks=Math.max(1,Math.ceil(Math.max(0,dayDiff(localISO(new Date()),plan.due))/7));
    $("#plan-subtitle").textContent=`${plan.tasks.length} suggested steps   ${plan.hours} hours a week available   deadline ${dateLabel(plan.due,{month:"long",day:"numeric",year:"numeric"})}`;
    const left=dayDiff(localISO(new Date()),plan.due);$("#countdown").textContent=left===0?"Today":left===1?"1 day":`${left} days`;
    $("#deadline-display").textContent=dateLabel(plan.due,{month:"short",day:"numeric"}).toUpperCase();
    const completed=plan.tasks.filter(t=>t.done).length;const pct=plan.tasks.length?Math.round(100*completed/plan.tasks.length):0;
    $("#progress-percent").textContent=`${pct}%`;$("#progress-fill").style.width=`${pct}%`;$("#progress-detail").textContent=`${completed} of ${plan.tasks.length} steps complete`;$("#task-count").textContent=plan.tasks.length;
    $("#workload-summary").textContent=`${plan.hours} hrs / week`;$("#workload-detail").textContent=`About ${weeks} week${weeks===1?"":"s"} to work with`;
    $("#requirement-summary").textContent=`${plan.requirements.length} spotted`;$("#requirement-detail").textContent=plan.requirements.length?"items to check in your brief":"no obvious checklist items found";
    $("#requirement-count").textContent=`${plan.requirements.length} FOUND`;
    $("#requirements-list").innerHTML=plan.requirements.length?plan.requirements.map(r=>`<div class="requirement-item"><span class="req-mark"> </span><span>${safe(r.name)}<small class="req-source">${safe(r.detail)}</small></span></div>`).join(""):`<div class="requirement-item"><span class="req-mark">i</span><span>No familiar format rules spotted. Check the original brief carefully.</span></div>`;
    $("#task-list").innerHTML=plan.tasks.map(task=>`<article class="task-card ${task.done?"completed":""}" data-task="${safe(task.id)}"><input class="task-check" type="checkbox" aria-label="Mark ${safe(task.title)} complete" ${task.done?"checked":""}><div class="task-main"><div class="task-title"><input aria-label="Edit step title" maxlength="100" value="${safe(task.title)}"><span class="priority ${safe(task.priority)}">${safe(task.priority.toUpperCase())}</span></div><p class="task-desc">${safe(task.description)}</p><div class="task-meta"><span class="task-date">  ${dateLabel(task.date)}</span><span class="task-session">  ${task.minutes} min</span></div></div><button class="task-menu" aria-label="Remove ${safe(task.title)}" title="Remove step"> </button></article>`).join("");
    const next=plan.tasks.find(t=>!t.done);$("#all-done").hidden=!!next;
    if(next){$("#focus-title").textContent=next.title;$("#focus-copy").textContent=next.description;$("#focus-button").disabled=false;$("#focus-button").innerHTML='Mark this done <span> </span>';$("#focus-button").dataset.task=next.id;}else{$("#focus-title").textContent="All steps complete";$("#focus-copy").textContent="Take a moment to check the original instructions and celebrate the work you put in.";$("#focus-button").disabled=true;$("#focus-button").textContent="All done";$("#focus-button").dataset.task="";}
    bindTaskEvents();
  }

  function bindTaskEvents(){
    $("#task-list").querySelectorAll(".task-card").forEach(card=>{
      const task=plan.tasks.find(t=>t.id===card.dataset.task);
      card.querySelector(".task-check").addEventListener("change",e=>{task.done=e.target.checked;persist();renderPlan();});
      card.querySelector(".task-title input").addEventListener("change",e=>{task.title=e.target.value.trim()||"Untitled step";persist();renderPlan();});
      card.querySelector(".task-menu").addEventListener("click",()=>{plan.tasks=plan.tasks.filter(t=>t.id!==task.id);persist();renderPlan();toast("Step removed");});
    });
  }
  function addTask(){const title=prompt("What s one step you want to add?");if(!title||!title.trim())return;plan.tasks.push({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),title:title.trim().slice(0,100),description:"Your step, your way. Edit this title whenever you need.",priority:"medium",minutes:30,date:plan.due,done:false,source:"custom"});persist();renderPlan();toast("Step added to your plan");}
  function download(name,content,type){const blob=new Blob([content],{type});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);}
  function exportMarkdown(){const lines=[`# ${plan.name}`,``, `**Deadline:** ${dateLabel(plan.due,{month:"long",day:"numeric",year:"numeric"})}`,`**Time available:** ${plan.hours} hours per week`,``,`## Work plan`,...plan.tasks.map(t=>`- [${t.done?"x":" "}] ${t.title}   ${dateLabel(t.date)}   ${t.minutes} min`),``,`## Brief checklist`,...(plan.requirements.length?plan.requirements.map(r=>`- [ ] ${r.name}: ${r.detail}`):["- Review original instructions for format requirements."]),``,`_Built with Deadline Decoder. Check dates and requirements against the original brief._`];download(`${plan.name.replace(/[^a-z0-9]+/gi,"-").replace(/^-|-$/g,"").toLowerCase()||"assignment"}-plan.md`,lines.join("\n"),"text/markdown;charset=utf-8");toast("Checklist downloaded");}
  function escapeICS(v){return v.replace(/\\/g,"\\\\").replace(/\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;");}
  function exportCalendar(){const events=plan.tasks.map(t=>{const date=t.date.replaceAll("-","");const end=addDays(fromISO(t.date),1);const endDate=localISO(end).replaceAll("-","");const uid=`${t.id}@deadline-decoder`;return `BEGIN:VEVENT\nUID:${uid}\nDTSTAMP:${new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"")}\nDTSTART;VALUE=DATE:${date}\nDTEND;VALUE=DATE:${endDate}\nSUMMARY:${escapeICS(t.title)}\nDESCRIPTION:${escapeICS(`${plan.name}   ${t.minutes} minute work session`)}\nEND:VEVENT`;}).join("\n");download("deadline-decoder-plan.ics",`BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//Deadline Decoder//EN\nCALSCALE:GREGORIAN\n${events}\nEND:VCALENDAR\n`,"text/calendar;charset=utf-8");toast("Calendar file downloaded");}
  function toast(message){const el=$("#toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2200);}

  $("#decode-button").addEventListener("click",decode);
  $("#sample-button").addEventListener("click",()=>{briefInput.value=sampleBrief;$("#assignment-name").value="Coastal ecosystems field report";const sampleDate=guessDate(sampleBrief);$("#deadline-input").value=sampleDate;$("#deadline-source").textContent=sampleDate?"SPOTTED - PLEASE CHECK":"WE WILL LOOK FOR IT";updateCount();briefInput.focus();});
  $("#clear-brief").addEventListener("click",()=>{briefInput.value="";$("#assignment-name").value="";$("#deadline-input").value="";updateCount();briefInput.focus();});
  function updateCount(){const n=briefInput.value.length;$("#char-count").textContent=`${n.toLocaleString()} / 12,000`;$("#clear-brief").hidden=n===0;}
  briefInput.addEventListener("input",()=>{updateCount();const guess=guessDate(briefInput.value);if(guess&&!$("#deadline-input").value){$("#deadline-input").value=guess;$("#deadline-source").textContent="SPOTTED   PLEASE CHECK";}});
  $("#deadline-input").addEventListener("input",()=>{$("#deadline-source").textContent="SET BY YOU";});
  $("#back-button").addEventListener("click",showInput);
  $("#add-task").addEventListener("click",addTask);
  $("#focus-button").addEventListener("click",()=>{const t=plan.tasks.find(t=>t.id===$("#focus-button").dataset.task);if(t){t.done=true;persist();renderPlan();toast("Nice. One step at a time.");}});
  $("#export-md").addEventListener("click",exportMarkdown);$("#export-ics").addEventListener("click",exportCalendar);
  $("#new-plan").addEventListener("click",()=>{if(!confirm("Start a new plan? Your current plan will be cleared from this browser."))return;localStorage.removeItem(storageKey);plan=null;briefInput.value="";$("#assignment-name").value="";$("#deadline-input").value="";updateCount();showInput();});
  const about=$("#about-dialog");$("#about-open").addEventListener("click",()=>about.showModal());$("#about-close").addEventListener("click",()=>about.close());$("#about-done").addEventListener("click",()=>about.close());about.addEventListener("click",e=>{if(e.target===about)about.close();});

  try{const saved=JSON.parse(localStorage.getItem(storageKey)||"null");if(saved&&Array.isArray(saved.tasks)&&saved.brief){plan=saved;briefInput.value=plan.brief;$("#assignment-name").value=plan.name;$("#deadline-input").value=plan.due;$("#hours-input").value=String(plan.hours||5);$("#deadline-source").textContent="SET BY YOU";updateCount();showPlan();}}catch{localStorage.removeItem(storageKey);}
})();

