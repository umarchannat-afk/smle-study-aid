import type { Activity } from "@/lib/schema/lecture";

export const slides = [
  ["Production and transport", "Macrophages break down heme to biliverdin and then bilirubin. Unconjugated pigment travels bound to albumin. It cannot normally be filtered into urine."],
  ["Conjugation and excretion", "Hepatocytes use UGT1A1 to attach glucuronic acid. Conjugated pigment is water soluble and enters bile. In the intestine, bacteria form urobilinogen. Stool pigments derive from this pathway."],
  ["An indirect-predominant result", "Separate increased production from impaired conjugation. Anemia with rising reticulocytes, high LDH and low haptoglobin favors hemolysis. Isolated intermittent indirect elevation after fasting with normal counts and enzymes suggests Gilbert syndrome."],
  ["A direct-predominant result", "Conjugated pigment can reach urine when excretion fails. A positive urine bilirubin test supports a conjugated component. Dark urine alone is less specific because hemoglobin can also darken urine."],
  ["Enzymes locate the injury", "Compare ALT and alkaline phosphatase (ALP) as multiples of their respective upper limits. Predominant ALT elevation suggests hepatocellular injury. Predominant ALP elevation with elevated GGT supports hepatobiliary cholestasis. Neither pattern identifies a specific cause."],
  ["Case conference: the missing pigment", "An adult has itching, pale stools and dark urine. Total bilirubin is 8 mg/dL, direct 6.5 mg/dL. ALP is five times its upper limit, ALT twice its upper limit. Ultrasound shows a dilated common bile duct. Together these findings favor extrahepatic obstruction. The underlying cause still needs investigation."],
  ["Diagnostic traps", "A normal-caliber duct does not exclude early obstruction. Pale stools suggest reduced delivery of pigment to the bowel. Jaundice with fever and right upper quadrant pain raises concern for acute cholangitis and warrants urgent clinical assessment."],
];

const terms = [
  ["Albumin", "Plasma protein that carries unconjugated pigment"],
  ["Hemolysis", "Accelerated red cell destruction that increases pigment production"],
  ["Cholestasis", "Impaired formation or flow of bile"],
  ["Bilirubin", "Yellow pigment formed during heme breakdown"],
  ["Gilbert", "Syndrome associated with mild intermittent indirect hyperbilirubinemia"],
  ["Bile", "Fluid through which hepatocytes excrete conjugated pigment"],
  ["Urobilinogen", "Intestinal bacterial product of bilirubin metabolism"],
  ["Haptoglobin", "Protein depleted when it binds free plasma hemoglobin"],
];
export const route = ["Heme breakdown", "Albumin transport", "Conjugation", "Biliary secretion", "Intestinal metabolism"];
const detail = ["Macrophages form bilirubin via biliverdin.", slides[0][1], "UGT1A1 adds glucuronic acid.", "Conjugated bilirubin enters bile.", "Bacteria form urobilinogen."];
export const questions = [
  ["Which carrier transports unconjugated pigment?", "Albumin", "Haptoglobin", "Transferrin", "Albumin carries the poorly water-soluble pigment to the liver.",1],
  ["Which fraction appears on a urine bilirubin strip?", "Conjugated", "Unconjugated", "Albumin-bound indirect", "Water-soluble conjugated bilirubin can be filtered.",4],
  ["Anemia, reticulocytosis and indirect predominance point to what process?", "Hemolysis", "Duct obstruction", "Isolated cholestasis", "Increased red cell turnover increases bilirubin production.",3],
  ["Which enzyme conjugates bilirubin?", "UGT1A1", "ALT", "GGT", "UGT1A1 attaches glucuronic acid in hepatocytes.",2],
  ["Fasting triggers mild isolated indirect elevation with normal counts. What fits best?", "Gilbert syndrome", "Cholangitis", "Biliary obstruction", "Reduced conjugating capacity can become apparent with fasting.",3],
  ["What does ALP predominance with elevated GGT suggest?", "Cholestasis", "Isolated hemolysis", "Gilbert syndrome", "This enzyme pattern supports impaired bile flow.",5],
  ["What best explains the findings in the case conference?", "Extrahepatic obstruction", "Reduced conjugation alone", "Isolated hemolysis", "A dilated duct adds anatomical evidence to a cholestatic biochemical pattern.",6],
  ["Why might stool become pale?", "Less pigment reaches the gut", "More albumin enters urine", "Accelerated heme breakdown alone", "Less biliary substrate reaches intestinal bacteria.",7],
].map(([q,correct,b,c,explanation,page],i) => {
  const options = [String(b),String(c)]; const answer=i%3; options.splice(answer,0,String(correct));
  return {q:String(q),options,answer,explanation:String(explanation),page:Number(page)};
});
const patterns = [
  ["Hemolysis","Indirect predominance","Reticulocytosis","Low haptoglobin"],
  ["Biliary obstruction","Direct predominance","Dilated bile duct","Pale stools"],
];
const cases = [
  {clues:["An adult has scleral icterus and fatigue.","Hemoglobin is low and reticulocytes are increased.","Indirect bilirubin predominates and haptoglobin is low."],options:["Hemolysis","Gilbert syndrome","Duct obstruction"],answer:0,explanation:questions[2].explanation},
  {clues:["An adult reports pruritus and pale stools.","ALP predominates over ALT; urine bilirubin is positive.","Ultrasound shows bile duct dilatation."],options:["Hemolysis","Biliary obstruction","Gilbert syndrome"],answer:1,explanation:questions[6].explanation},
];
const causes = [
  {cause:"Increase red cell destruction",effects:["Increased pigment production"],explanation:questions[2].explanation},
  {cause:"Block bile delivery to the intestine",effects:["Reduced stool pigment"],explanation:questions[7].explanation},
];
type Payload<A = Activity> = A extends Activity ? Omit<A,"id"|"concept"|"pages"|"title"|"instructions"> : never;
function game(title:string,pages:number[],payload:Payload):Activity {
  return {...payload,id:"jaundice-"+payload.type,title,concept:"Jaundice",pages,instructions:title+"."};
}
export const games:Activity[] = [
  game("Trace bilirubin metabolism",[1,2],{type:"mechanism",steps:route.map((title,i)=>({title,detail:detail[i],actors:[title]}))}),
  game("Explore the pigment pathway",[1,2],{type:"hotspots",centerLabel:"Bilirubin",spots:route.map((label,i)=>({label,info:detail[i]}))}),
  game("Predict the downstream finding",[3,7],{type:"causeEffect",causes,decoys:["Greater conjugating capacity"]}),
  game("Follow pigment from heme to gut",[1,2],{type:"timeline",events:route.map((label,i)=>({label,detail:detail[i]}))}),
  game("Pass each metabolic checkpoint",[1,2],{type:"pathway",cyclic:false,nodes:route.map((label,i)=>({label,detail:detail[i],checkpoint:i===1?questions[0]:i===2?questions[3]:undefined}))}),
  game("Compare indirect and direct pigment",[1,2,4],{type:"beforeAfter",left:{title:"Before conjugation",features:["Poor water solubility","Albumin-bound in plasma"]},right:{title:"After conjugation",features:["Water soluble","Can appear in urine"]},question:questions[1]}),
  game("Label the metabolic stages",[1,2],{type:"labeling",structure:"Pigment handling",targets:route.map((label,i)=>({label,clue:detail[i]}))}),
  game("Match the clinical terms",[1,2,3,5],{type:"keywordSentence",pairs:terms.map(([keyword,sentence])=>({keyword,sentence}))}),
  game("Pair terms with their meanings",[1,2,3,5],{type:"memoryPairs",pairs:terms.slice(0,5).map(([a,b])=>({a,b}))}),
  game("Rebuild the metabolic sequence",[1,2],{type:"sequence",steps:route}),
  game("Sort two classic case patterns",[3,6],{type:"sorting",categories:patterns.map(p=>p[0]),items:patterns.flatMap(([category,...items])=>items.map(text=>({text,category})))}),
  game("Localize the indirect elevation",[3],{type:"decisionTree",start:"fraction",nodes:[{id:"fraction",prompt:"Only indirect bilirubin is high. Which assessment best separates increased production from reduced conjugation?",options:[{label:"Check counts and hemolysis markers",next:"markers",correct:true},{label:"Assume duct obstruction",result:"Reconsider the indirect fraction.",correct:false}]},{id:"markers",prompt:"Reticulocytes are high and haptoglobin low. Which mechanism fits?",options:[{label:"Hemolysis",result:"Increased production explains the indirect fraction.",correct:true},{label:"Gilbert syndrome alone",result:"Gilbert syndrome alone does not explain hemolysis markers.",correct:false}]}]}),
  game("Investigate pruritus and pale stools",[4,5,6],{type:"virtualLab",scenario:"An adult presents with jaundice, itching and pale stools.",tests:[{name:"Fractionated bilirubin",result:"Direct 6.5 of total 8 mg/dL",interpretation:"Direct predominance",useful:true},{name:"ALP and ALT",result:"ALP 5× ULN; ALT 2× ULN",interpretation:"Cholestatic pattern",useful:true},{name:"Ultrasound",result:"Common bile duct dilated",interpretation:"Supports downstream obstruction",useful:true}],question:questions[6]}),
  game("Identify the pattern from the clues",[3,5,6],{type:"identification",items:[2,5,6].map(i=>({...questions[i],prompt:questions[i].q}))}),
  game("Map findings to mechanisms",[3,6],{type:"buildDiagram",center:"Jaundice",branches:patterns.map(([label,...leaves])=>({label,leaves}))}),
  game("Solve two jaundice cases",[3,6],{type:"clinicalDetective",cases}),
  game("Rapid recall round",[1,2,3,4,5,6,7],{type:"rapidFire",seconds:15,questions}),
  game("Solve the hepatology crossword",[1,2,3,5],{type:"crossword",entries:terms.map(([answer,clue])=>({answer,clue}))}),
  game("Reconstruct clinical terms",[1,2,3,5],{type:"wordReconstruct",words:terms.map(([word,definition])=>({word,definition}))}),
  game("Complete the definitions",[1,2,3,5],{type:"fillBlank",items:terms.map(([answer,def],i)=>({answer,sentence:"___ — "+def,options:[terms[(i+1)%terms.length][0],answer,terms[(i+2)%terms.length][0]]}))}),
  game("Challenge common misconceptions",[1,2,3,4,5,6,7],{type:"trueFalse",statements:[["Unconjugated pigment normally appears on urine bilirubin strips.",false,3],["Albumin carries unconjugated pigment.",true,0],["An elevated ALP alone proves a duct stone.",false,4],["Hemolysis can raise indirect bilirubin.",true,2],["Normal duct caliber excludes early obstruction.",false,6],["A dilated duct supports obstruction in the case conference.",true,5]].map(([s,b,i])=>({text:String(s),isTrue:Boolean(b),why:slides[Number(i)][1]}))}),
  game("Distinguish two textbook patterns",[3,6],{type:"spotDifference",a:"Isolated hemolysis",b:"Complete duct obstruction",features:[["Predominant fraction","Indirect","Direct"],["Urine bilirubin","Absent","Often present"],["Stool pigment","Preserved or increased","Reduced"],["Reticulocytosis","Expected with marrow response","Not expected from obstruction alone"],["Visible scleral icterus","Possible","Possible"]].map(([feature,a,b])=>({feature,a,b,differs:a!==b}))}),
  game("Predict changes in pigment balance",[2,3,7],{type:"variableExplorer",targets:["Indirect bilirubin","Stool pigment"],variables:[{name:"Increase heme breakdown",effects:[{target:"Indirect bilirubin",direction:"up",note:"Pigment production increases."}]},{name:"Completely obstruct the bile duct",effects:[{target:"Stool pigment",direction:"down",note:"Less pigment enters the bowel."}]}]}),
  game("Unlock the diagnostic sequence",[3,4,6],{type:"escapeRoom",rooms:[1,2,6].map((i,n)=>({...questions[i],title:["Fraction","Production","Localization"][n],code:String(n+4)}))}),
  game("Defend your final diagnosis",[1,2,3,4,5,6,7],{type:"bossBattle",boss:"The jaundice case conference",tiers:["Metabolism","Laboratory clues","Clinical synthesis"].map((name,i)=>({name,questions:questions.slice(i*3,i*3+3)}))}),
];
