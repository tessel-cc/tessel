import{a as F,b as j}from"./c-MMX3X5LE.js";import{a as z}from"./c-7YZDCJPA.js";import{g as P}from"./c-DIXJ4WGN.js";import{a as I}from"./c-DYVBWJRZ.js";import{M as O}from"./c-MTETY2VI.js";import"./c-ZVPTVZMI.js";import"./c-AMD77VHF.js";import"./c-KZ6WV6GA.js";import{b as d}from"./c-YSLZ75PC.js";import{A as x,B as E}from"./c-5AUKHIMD.js";import"./c-742WGUBT.js";import"./c-TMJ4JSS7.js";import"./c-DAG42I32.js";import"./c-O3PNJ57O.js";import"./c-RJ4F2B7C.js";import"./c-IQF5V5HP.js";import"./c-D3ZDLAZO.js";import{L,O as A,Q as f,bb as N,vb as U,xb as M}from"./c-DXZK7HIC.js";import{a as K,b as Q}from"./c-NL5RTHTT.js";import"./c-FDA7I3I5.js";import{b as v}from"./c-XU4X24N3.js";import"./c-VAIIVVNE.js";import"./c-RDVM66R6.js";import"./c-VPOP62R3.js";import"./c-QG2QNYQT.js";import"./c-W6PIYSJC.js";import"./c-47BJBZCE.js";import{A as D,f as R}from"./c-Z2EEMSUC.js";import"./c-EKLFCSSZ.js";import{e as _}from"./c-7SW4JVF5.js";var t=_(Q(),1);var a=_(K(),1);var B=d.img`
  && {
    height: ${e=>e.size==="sm"?"65px":"140px"};
    width: ${e=>e.size==="sm"?"65px":"140px"};
    border-radius: 16px;
    margin-bottom: 12px;
  }
`,X=e=>{if(!R(e))return e;try{let i=D(e);return i.includes("\uFFFD")?e:i}catch{return e}},Y=e=>{try{let i=v.decode(e),o=new TextDecoder().decode(i);return o.includes("\uFFFD")?e:o}catch{return e}},Z=e=>{let{types:i,primaryType:o,...l}=e.typedData;return(0,t.jsxs)(t.Fragment,{children:[(0,t.jsx)(ie,{data:l}),(0,t.jsx)(z,{text:(s=e.typedData,JSON.stringify(s,null,2)),itemName:"full payload to clipboard"})," "]});var s},ee=({method:e,messageData:i,copy:o,iconUrl:l,isLoading:s,success:p,walletProxyIsLoading:g,errorMessage:u,isCancellable:h,onSign:c,onCancel:C,onClose:m})=>(0,t.jsx)(I,{title:o.title,subtitle:o.description,showClose:!0,onClose:m,icon:O,iconVariant:"subtle",helpText:u?(0,t.jsx)(re,{children:u}):void 0,primaryCta:{label:o.buttonText,onClick:c,disabled:s||p||g,loading:s},secondaryCta:h?{label:"Not now",onClick:C,disabled:s||p||g}:void 0,watermark:!0,children:(0,t.jsxs)(P,{children:[l?(0,t.jsx)(B,{style:{alignSelf:"center"},size:"sm",src:l,alt:"app image"}):null,(0,t.jsxs)(te,{children:[e==="personal_sign"&&(0,t.jsx)(k,{children:X(i)}),e==="eth_signTypedData_v4"&&(0,t.jsx)(Z,{typedData:i}),e==="solana_signMessage"&&(0,t.jsx)(k,{children:Y(i)})]})]})}),Ee={component:()=>{let{authenticated:e}=M(),{initializeWalletProxy:i,closePrivyModal:o}=N(),{navigate:l,data:s,onUserCloseViaDialogOrKeybindRef:p}=U(),[g,u]=(0,a.useState)(!0),[h,c]=(0,a.useState)(""),[C,m]=(0,a.useState)(),[S,w]=(0,a.useState)(null),[q,b]=(0,a.useState)(!1);(0,a.useEffect)((()=>{e||l("LandingScreen")}),[e]),(0,a.useEffect)((()=>{i(3e4).then((r=>{u(!1),r||(c("An error has occurred, please try again."),m(new E(new x(h,f.E32603_DEFAULT_INTERNAL_ERROR.eipCode))))}))}),[]);let{method:V,data:J,confirmAndSign:W,onSuccess:$,onFailure:G,uiOptions:n}=s.signMessage,H={title:n?.title||"Sign message",description:n?.description||"Signing this message will not cost you any fees.",buttonText:n?.buttonText||"Sign and continue"},y=r=>{r?$(r):G(C||new E(new x("The user rejected the request.",f.E4001_USER_REJECTED_REQUEST.eipCode))),o({shouldCallAuthOnSuccess:!1}),setTimeout((()=>{w(null),c(""),m(void 0)}),200)};return p.current=()=>{y(S)},(0,t.jsx)(ee,{method:V,messageData:J,copy:H,iconUrl:n?.iconUrl&&typeof n.iconUrl=="string"?n.iconUrl:void 0,isLoading:q,success:S!==null,walletProxyIsLoading:g,errorMessage:h,isCancellable:n?.isCancellable,onSign:async()=>{b(!0),c("");try{let r=await W();w(r),b(!1),setTimeout((()=>{y(r)}),1400)}catch(r){console.error(r);let T=r instanceof A&&r.code===L.MISSING_MFA_ENROLLMENT?r.message:"An error has occurred, please try again.";c(T),m(new E(new x(T,f.E32603_DEFAULT_INTERNAL_ERROR.eipCode))),b(!1)}},onCancel:()=>y(null),onClose:()=>y(S)})}},te=d.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
`,re=d.p`
  && {
    margin: 0;
    width: 100%;
    text-align: center;
    color: var(--privy-color-error-dark);
    font-size: 14px;
    line-height: 22px;
  }
`,ie=d(j)`
  margin-top: 0;
`,k=d(F)`
  margin-top: 0;
`;export{Ee as SignRequestScreen,ee as SignRequestView,Ee as default};
