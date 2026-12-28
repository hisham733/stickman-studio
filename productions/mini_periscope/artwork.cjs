// Standalone vector plates generated from the actual animated React drawings.
const fs=require('fs'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
require.extensions['.tsx']=(mod,name)=>mod._compile(ts.transpileModule(fs.readFileSync(name,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,name);
const {Park}=require('./park'),{Hero,Bench}=require('./workshop'),{Paint}=require('./art');
fs.mkdirSync('deliverables/artwork',{recursive:true});
const font=fs.readFileSync('public/Fredoka.ttf').toString('base64');
for(const [name,C,f] of [['jump',Park,20],['materials',Bench,103],['insertion',Bench,133],['cutaway',Bench,154],['light',Park,240],['view',Park,265],['hero',Hero,290]]){
 const content=renderToStaticMarkup(React.createElement(C,{f}));
 fs.writeFileSync(`deliverables/artwork/${name}.svg`,`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920" stroke-linecap="round" stroke-linejoin="round" font-family="Bubble" font-weight="700"><style>@font-face{font-family:Bubble;font-weight:300 700;src:url(data:font/ttf;base64,${font})}</style>${renderToStaticMarkup(React.createElement(Paint))}${content}</svg>`);
}
