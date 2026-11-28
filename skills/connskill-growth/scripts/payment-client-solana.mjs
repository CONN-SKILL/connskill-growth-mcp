// Explicitly enabled Devnet buyer. No wallet loading and no operational default.
import { createRequire } from 'node:module';
import { SOLANA_DEVNET, SOLANA_USDC, TOKEN_PROGRAM, COMPUTE_PROGRAM, MEMO_PROGRAM,
  isAddress, isSignature, base58Bytes, devnetIdentity, purchaseIdForMessage, verifyBuyerSignature, sha } from './payment-solana-policy.mjs';
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
export class SolanaPaymentClientError extends Error { constructor(code) { super(code); this.code = code; } }
const fail = code => { throw new SolanaPaymentClientError(code); };
const stable = v => JSON.stringify(v, (_, x) => object(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
const capOf = v => { if (typeof v !== 'string' || !/^(0|[1-9]\d{0,12})(\.\d{1,6})?$/.test(v)) fail('payment_cap_invalid'); const [a,b=''] = v.split('.'); return BigInt(a)*1000000n+BigInt(b.padEnd(6,'0')); };
const defaultSdkLoader = async () => {
  const local = createRequire(import.meta.url), svmRequire = createRequire(local.resolve('@x402/svm/exact/client'));
  const [svm, core] = await Promise.all([import('@x402/svm/exact/client'), import('@x402/core/client')]);
  return { ...svm, ...core, kit: svmRequire('@solana/kit'), findAssociatedTokenPda: svmRequire('@solana-program/token-2022').findAssociatedTokenPda };
};
function decodeHeader(value, max = 32768) {
  if (typeof value !== 'string' || value.length > max || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || Buffer.from(value,'base64').toString('base64') !== value) fail('payment_header_invalid');
  try { return JSON.parse(Buffer.from(value,'base64').toString('utf8')); } catch { fail('payment_header_invalid'); }
}
function containsPaymentProof(value, proofs) {
  const pending = [value];
  while (pending.length) {
    const item = pending.pop();
    if (typeof item === 'string' && proofs.some(proof => item.includes(proof))) return true;
    if (Array.isArray(item)) { for (const child of item) pending.push(child); }
    else if (object(item)) { for (const [key, child] of Object.entries(item)) pending.push(key, child); }
  }
  return false;
}
function storeCall(store, method, ...args) { let r; try { r = store[method](...args); } catch { fail('payment_attempt_store_unavailable'); } if (r?.then) fail('payment_attempt_store_unavailable'); return r; }
function bounded(promise, signal) { return new Promise((resolve,reject) => { if (signal.aborted) return reject(new SolanaPaymentClientError('payment_request_timeout')); const abort=()=>reject(new SolanaPaymentClientError('payment_request_timeout')); signal.addEventListener('abort',abort,{once:true}); Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort)); }); }
async function textOf(response, limit, signal) { const reader=response.body?.getReader(); if (!reader) return ''; let length=0; const parts=[]; try { while (true) { const r=await bounded(reader.read(),signal); if (r.done) break; length+=r.value.byteLength; if (length>limit) fail('payment_response_too_large'); parts.push(Buffer.from(r.value)); } return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)); } finally { reader.cancel().catch(()=>{}); } }
export function createSolanaPaymentClient({ enabled=false, origin, networkPreference, assetPreference, limitsByNetworkAsset, maxUsd='1.00',
  payTo, feePayer, signer, attemptStore, fetchImpl=globalThis.fetch, rpcUrl, chainContextProvider, sdkLoader=defaultSdkLoader,
  timeoutMs=90000, maxResponseBytes=1048576, maxRequestBytes=65536 }={}) {
  if (!enabled || !devnetIdentity(networkPreference,assetPreference)) fail('payment_network_asset_not_enabled');
  let root, rpc; try { root=new URL(origin); rpc=new URL(rpcUrl); } catch { fail('payment_origin_invalid'); }
  for (const u of [root,rpc]) if (u.protocol!=='https:' || u.username || u.password || u.hash || u.search) fail('payment_origin_invalid');
  if (root.pathname!=='/' || typeof fetchImpl!=='function' || typeof sdkLoader!=='function' || typeof chainContextProvider!=='function'
    || !isAddress(payTo) || !isAddress(feePayer) || !isAddress(signer?.address) || typeof signer.signTransactions!=='function'
    || signer.address===feePayer || signer.address===payTo || feePayer===payTo) fail('payment_signer_or_policy_invalid');
  const limitKey=SOLANA_DEVNET+':'+SOLANA_USDC;
  if (!object(limitsByNetworkAsset) || !Object.hasOwn(limitsByNetworkAsset,limitKey)) fail('payment_network_asset_limit_required');
  const a=capOf(maxUsd), b=capOf(limitsByNetworkAsset[limitKey]), cap=a<b?a:b;
  if (!cap || cap>18446744073709551615n) fail('payment_cap_invalid');
  if (!attemptStore || !['ensureInitialized','begin','markDispatch','finalize','release'].every(k=>typeof attemptStore[k]==='function')) fail('payment_attempt_store_required');
  if (!Number.isSafeInteger(timeoutMs)||timeoutMs<10||timeoutMs>120000||!Number.isSafeInteger(maxResponseBytes)||maxResponseBytes<1||maxResponseBytes>1048576||!Number.isSafeInteger(maxRequestBytes)||maxRequestBytes<1||maxRequestBytes>65536) fail('payment_client_configuration_invalid');
  const wallet=signer.address, merchant=payTo, sponsor=feePayer;
  async function request(pathOrURL, options={}, intent={paid:false}) {
    if (!object(options)||!object(intent)||typeof intent.paid!=='boolean'||intent.newPurchase!==undefined&&typeof intent.newPurchase!=='boolean') fail('payment_request_invalid');
    let url; try { url=new URL(pathOrURL,root); } catch { fail('payment_target_invalid'); }
    if (typeof pathOrURL!=='string'||/[\u0000-\u0020\\]/.test(pathOrURL)||url.origin!==root.origin||url.username||url.password||url.hash
      || !(pathOrURL.startsWith('/')&&!pathOrURL.startsWith('//')||pathOrURL.startsWith(root.origin+'/'))||url.href!==(pathOrURL.startsWith('/')?root.origin+pathOrURL:pathOrURL)) fail('payment_target_invalid');
    const method=options.method||'GET', body=options.body;
    if (!['GET','POST'].includes(method)||body!==undefined&&(method==='GET'||typeof body!=='string'||Buffer.byteLength(body)>maxRequestBytes)) fail('payment_body_invalid');
    let normalized=''; if (body!==undefined) { try { normalized=stable(JSON.parse(body)); } catch { fail('payment_body_invalid'); } }
    let headers; try { headers=new Headers(options.headers||{}); } catch { fail('payment_request_header_invalid'); }
    for (const [name] of headers) if (!['accept','content-type','user-agent'].includes(name)) fail('payment_request_header_invalid');
    if (body!==undefined) { if (headers.has('content-type')&&!/^application\/json(?:;\s*charset=utf-8)?$/i.test(headers.get('content-type'))) fail('payment_content_type_invalid'); headers.set('content-type','application/json'); }
    if (options.signal&&typeof options.signal.addEventListener!=='function') fail('payment_signal_invalid');
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),timeoutMs), abort=()=>controller.abort();
    if (options.signal?.aborted) controller.abort(); else options.signal?.addEventListener('abort',abort,{once:true});
    let active=true, handle=null, attempt=null, dispatched=false, messageHash=null, receipt=null, paymentHeader=null, signedBytes=null;
    const check=()=>{if(!active||controller.signal.aborted)fail('payment_request_timeout');};
    const view=(state,delivery='unknown')=>({state,delivery,network:SOLANA_DEVNET,asset:SOLANA_USDC,doNotPayAgain:state!=='unpaid',...(attempt?{attemptId:attempt.attemptId}:{}),...(messageHash?{purchaseId:purchaseIdForMessage(messageHash)}:attempt?.purchaseId?{purchaseId:attempt.purchaseId}:{}),...(receipt?{receipt}:{})});
    const uncertain=()=>{const payment=view('state_unclear'),json={error:'payment_outcome_unclear',...payment};return{ok:false,status:503,json,text:JSON.stringify(json),headers:{'content-type':'application/json'},payment};};
    const record=(state,status,text,receiptHeader)=>storeCall(attemptStore,'finalize',handle,{state,...(receipt?{receipt}:{}),...(status?{httpStatus:status}:{}),...(text!==undefined?{responseSha256:sha(text)}:{}),...(receiptHeader?{paymentResponseSha256:sha(receiptHeader)}:{})});
    const binding={wallet,network:SOLANA_DEVNET,asset:SOLANA_USDC,origin:root.origin,method,requestFingerprint:sha(stable({url:url.href,method,bodySha256:sha(normalized),merchant,sponsor}))};
    async function send(proof) { check(); const outgoing=new Headers(headers); if(proof) outgoing.set('payment-signature',proof); const response=await bounded(fetchImpl(url.href,{method,headers:outgoing,body,redirect:'error',signal:controller.signal}),controller.signal);check();if(response.redirected||response.url&&response.url!==url.href)fail('payment_response_origin_changed');return response; }
    try {
      check();
      // Acquire before any request: a repeated or ambiguous intent never reaches the seller again.
      if (intent.paid) {
        storeCall(attemptStore,'ensureInitialized'); const acquired=storeCall(attemptStore,'begin',binding,{newPurchase:intent.newPurchase===true});
        if (!object(acquired)||typeof acquired.acquired!=='boolean'||!object(acquired.attempt)) fail('payment_attempt_store_unavailable'); attempt=acquired.attempt;
        if(!acquired.acquired){receipt=attempt.receipt||null;const payment=view(attempt.state==='delivered'?'confirmed':'state_unclear',attempt.state==='delivered'?'delivered':'unknown'),json={error:'payment_attempt_exists',previousState:attempt.state,...payment};return{ok:false,status:409,json,text:JSON.stringify(json),headers:{'content-type':'application/json'},payment};}
        handle=acquired.handle; if(!handle)fail('payment_attempt_store_unavailable');
      }
      const first=await send(), firstText=await textOf(first,maxResponseBytes,controller.signal); check();
      if (!intent.paid||first.status!==402) { if(handle)storeCall(attemptStore,'release',handle);handle=null;let json=null;try{json=JSON.parse(firstText);}catch{}return{ok:first.ok,status:first.status,text:firstText,json,headers:{'content-type':'application/json'},payment:view('unpaid','none')}; }
      const challenge=decodeHeader(first.headers.get('payment-required'));
      if(challenge?.x402Version!==2||challenge.resource?.url!==url.href||!Array.isArray(challenge.accepts)||challenge.accepts.length>32)fail('payment_challenge_invalid');
      const candidates=challenge.accepts.filter(r=>r?.scheme==='exact'&&devnetIdentity(r.network,r.asset)&&r.payTo===merchant&&r.extra?.feePayer===sponsor
        &&typeof r.amount==='string'&&/^[1-9]\d{0,19}$/.test(r.amount)&&BigInt(r.amount)<=cap&&Number.isSafeInteger(r.maxTimeoutSeconds)&&r.maxTimeoutSeconds>=1&&r.maxTimeoutSeconds<=120
        &&(r.maxAmountRequired===undefined||r.maxAmountRequired===r.amount)&&(r.resource===undefined||r.resource===url.href)
        &&Object.keys(r.extra).every(k=>k==='feePayer'));
      if(candidates.length!==1)fail('payment_requirements_denied');
      const selected=structuredClone(candidates[0]), selectedAt=Date.now();
      const sdk=await bounded(sdkLoader(),controller.signal); check();
      const [sourceAta]=await bounded(sdk.findAssociatedTokenPda({mint:SOLANA_USDC,owner:wallet,tokenProgram:TOKEN_PROGRAM}),controller.signal);
      const [destinationAta]=await bounded(sdk.findAssociatedTokenPda({mint:SOLANA_USDC,owner:merchant,tokenProgram:TOKEN_PROGRAM}),controller.signal);
      const context=structuredClone(await bounded(chainContextProvider({network:SOLANA_DEVNET,signal:controller.signal}),controller.signal)); check();
      const contextValid=()=>devnetIdentity(context?.network,context?.asset)&&isAddress(context.blockhash)&&typeof context.currentBlockHeight==='bigint'&&typeof context.lastValidBlockHeight==='bigint'
        &&context.currentBlockHeight>=0n&&context.lastValidBlockHeight>context.currentBlockHeight&&context.lastValidBlockHeight-context.currentBlockHeight<=300n
        &&Number.isSafeInteger(context.observedAt)&&context.observedAt<=Date.now()+1000&&Date.now()-context.observedAt<=30000;
      if(!contextValid())fail('payment_blockhash_context_invalid');
      const guardedSigner={address:wallet,async signTransactions(txs){
        check(); if(signedBytes||!Array.isArray(txs)||txs.length!==1||!contextValid()||Date.now()>=selectedAt+selected.maxTimeoutSeconds*1000)fail('payment_signing_denied');
        const tx=txs[0], bytes=Buffer.from(tx.messageBytes), msg=sdk.kit.getCompiledTransactionMessageDecoder().decode(bytes), accounts=msg.staticAccounts, ix=msg.instructions;
        const canonical=Buffer.from(sdk.kit.getCompiledTransactionMessageEncoder().encode(msg));
        if(!bytes.equals(canonical)||msg.version!==0||msg.addressTableLookups?.length||msg.lifetimeToken!==context.blockhash||tx.lifetimeConstraint?.lastValidBlockHeight!==context.lastValidBlockHeight
          ||msg.header.numSignerAccounts!==2||msg.header.numReadonlySignerAccounts!==1||msg.header.numReadonlyNonSignerAccounts!==4
          ||accounts.length!==8||new Set(accounts).size!==8||accounts[0]!==sponsor||accounts[1]!==wallet
          ||!accounts.includes(sourceAta)||!accounts.includes(destinationAta)||accounts.indexOf(sourceAta)>3||accounts.indexOf(destinationAta)>3
          ||!Array.isArray(ix)||ix.length!==4)fail('payment_transaction_denied');
        const program=n=>accounts[ix[n].programAddressIndex], data=n=>Buffer.from(ix[n].data||[]), noAccounts=n=>!ix[n].accountIndices?.length;
        const transfer=data(2);
        if(program(0)!==COMPUTE_PROGRAM||!noAccounts(0)||data(0).toString('hex')!=='02204e0000'||program(1)!==COMPUTE_PROGRAM||!noAccounts(1)||data(1).toString('hex')!=='030100000000000000'
          ||program(2)!==TOKEN_PROGRAM||JSON.stringify(ix[2].accountIndices?.map(i=>accounts[i]))!==JSON.stringify([sourceAta,SOLANA_USDC,destinationAta,wallet])
          ||transfer.length!==10||transfer[0]!==12||transfer.readBigUInt64LE(1)!==BigInt(selected.amount)||transfer[9]!==6
          ||program(3)!==MEMO_PROGRAM||!noAccounts(3)||!/^[a-f0-9]{32}$/.test(data(3).toString('utf8'))
          ||Object.keys(tx.signatures).sort().join(',')!==[wallet,sponsor].sort().join(',')||Object.values(tx.signatures).some(s=>s!==null))fail('payment_transaction_denied');
        // Give the signer an isolated copy; only its exact signature is accepted back.
        signedBytes=bytes; messageHash=sha(bytes);
        const result=await bounded(signer.signTransactions([structuredClone(tx)]),controller.signal); check();
        if(!Array.isArray(result)||result.length!==1||Object.keys(result[0]).join(',')!==wallet||!verifyBuyerSignature(wallet,bytes,result[0][wallet]))fail('payment_signature_invalid');
        return [{[wallet]:Buffer.from(result[0][wallet])}];
      }};
      const client=new sdk.x402Client().register(SOLANA_DEVNET,new sdk.ExactSvmScheme(guardedSigner,{rpcUrl:rpc.href}));
      const sanitized={x402Version:2,resource:{url:url.href,mimeType:'application/json'},accepts:[selected]};
      const payload=await bounded(client.createPaymentPayload(sanitized),controller.signal);check();
      if(!signedBytes||payload.x402Version!==2||payload.resource?.url!==url.href||stable(payload.accepted)!==stable(selected)||Object.keys(payload.payload||{}).join(',')!=='transaction')fail('payment_payload_denied');
      const wire=Buffer.from(payload.payload.transaction,'base64'), transaction=sdk.kit.getTransactionDecoder().decode(wire);
      if(wire.toString('base64')!==payload.payload.transaction||!Buffer.from(transaction.messageBytes).equals(signedBytes)||!verifyBuyerSignature(wallet,signedBytes,transaction.signatures[wallet])
        ||transaction.signatures[sponsor]!==null||Object.keys(transaction.signatures).length!==2)fail('payment_payload_denied');
      paymentHeader=new sdk.x402HTTPClient(client).encodePaymentSignatureHeader(payload)['PAYMENT-SIGNATURE'];
      if(typeof paymentHeader!=='string'||paymentHeader.length>32768||!contextValid())fail('payment_payload_denied');
      check();if(Date.now()>=selectedAt+selected.maxTimeoutSeconds*1000)fail('payment_requirements_expired');
      storeCall(attemptStore,'markDispatch',handle,{messageHash,purchaseId:purchaseIdForMessage(messageHash)});
      // No await between the durable seal and the sole paid transport call.
      dispatched=true; const paid=await send(paymentHeader); const text=await textOf(paid,maxResponseBytes,controller.signal);check();
      if(containsPaymentProof(text,[paymentHeader,payload.payload.transaction]))fail('payment_proof_echo_denied');
      let json=null;try{json=JSON.parse(text);}catch{}
      if(containsPaymentProof(json,[paymentHeader,payload.payload.transaction]))fail('payment_proof_echo_denied');
      const receiptHeader=paid.headers.get('payment-response');
      try {const r=decodeHeader(receiptHeader,8192); if(devnetIdentity(r.network,r.asset===undefined?SOLANA_USDC:r.asset)&&r.payer===wallet&&typeof r.success==='boolean'&&(r.success ? isSignature(r.transaction)&&verifyBuyerSignature(sponsor,signedBytes,base58Bytes(r.transaction,64)) : r.transaction===''))receipt={success:r.success,transaction:r.transaction,network:SOLANA_DEVNET,asset:SOLANA_USDC,payer:wallet};}catch{}
      if(paid.ok&&paid.status!==202&&receipt?.success===true){record('delivered',paid.status,text,receiptHeader);handle=null;return{ok:true,status:paid.status,text,json,headers:{'content-type':'application/json'},payment:view('confirmed','delivered')};}
      if(paid.status===402&&receipt?.success===false&&receipt.transaction===''&&!json?.stateUnclear&&!json?.settlementAttempted&&!/unknown|unclear|timeout/i.test(String(json?.error||''))){record('rejected',402,text,receiptHeader);handle=null;return{ok:false,status:402,text,json,headers:{'content-type':'application/json'},payment:view('rejected')};}
      record('unknown',paid.status,text,receiptHeader);handle=null;return uncertain();
    }catch(e){if(dispatched){if(handle)try{record('unknown');}catch{}return uncertain();}if(handle)try{storeCall(attemptStore,'release',handle);}catch{fail('payment_attempt_store_unavailable');}if(e instanceof SolanaPaymentClientError)throw e;fail('payment_request_failed');}
    finally{active=false;clearTimeout(timer);options.signal?.removeEventListener('abort',abort);controller.abort();}
  }
  return Object.freeze({request,origin:root.origin,maxAtomic:cap,network:SOLANA_DEVNET,asset:SOLANA_USDC});
}
