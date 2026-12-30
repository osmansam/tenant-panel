// Local-only HTTPS pilot: own each process, key, DB and provider realm. No app .env.
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, cpSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import net from 'node:net';
import https from 'node:https';
import http from 'node:http';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const backend=resolve(process.env.PILOT_BACKEND_DIR || resolve(root,'../autotable-Go'));
const providerHome=resolve(process.env.SECURITY_PILOT_KEYCLOAK_HOME || resolve(backend,'.tools/security-pilot/keycloak-26.8.4'));
if(!existsSync(resolve(providerHome,'bin/kc.sh'))) throw new Error('Set SECURITY_PILOT_KEYCLOAK_HOME to Keycloak 26.8.4; see the staging pilot guide');
const temporary=mkdtempSync(resolve(tmpdir(),'autotable-security-pilot-'));
const children=[];let edge;let ready;let stopping=false;
const output=resolve(root,'output/playwright/security-pilot');mkdirSync(output,{recursive:true});
const descriptor=resolve(output,'fixture.json');
const lock=resolve(output,'stack.lock');
async function cleanup(code=0){
 if(stopping)return;stopping=true;edge?.close();ready?.close();
 if(existsSync(descriptor) && JSON.parse(readFileSync(descriptor,'utf8')).controlKey===controlKey) rmSync(descriptor,{force:true});
 for(const child of [...children].reverse()){
  if(child.exitCode!==null || child.signalCode!==null)continue;
  await new Promise(done=>{const timer=setTimeout(()=>{child.kill('SIGKILL');done();},8000);child.once('exit',()=>{clearTimeout(timer);done();});child.kill('SIGTERM');});
 }
 if(existsSync(lock) && JSON.parse(readFileSync(lock,'utf8')).controlKey===controlKey)rmSync(lock,{force:true});
 rmSync(temporary,{recursive:true,force:true});process.exit(code);
}
process.on('SIGINT',()=>void cleanup());process.on('SIGTERM',()=>void cleanup());
function start(command,args,env,cwd){
 const child=spawn(command,args,{cwd,env,stdio:['ignore','pipe','pipe']});children.push(child);
 // Provider/API logs contain no request bodies; retain them only in the private temp directory.
 const path=resolve(temporary,`process-${children.length}.log`);let text='';
 const collect=data=>{text+=String(data);if(text.length>200000)text=text.slice(-200000);writeFileSync(path,text,{mode:0o600});};child.stdout.on('data',collect);child.stderr.on('data',collect);
 child.on('error',error=>{console.error(error.message);void cleanup(1);});
 child.on('exit',code=>{if(!stopping){console.error(`${command} exited (${code}): ${text.slice(-6000)}`);void cleanup(1);}});return child;
}
const port=()=>new Promise((accept,reject)=>{const s=net.createServer();s.on('error',reject);s.listen(0,'127.0.0.1',()=>{const n=s.address().port;s.close(()=>accept(n));});});
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
async function waitFor(check,label){for(let i=0;i<360;i++){if(await check())return;await sleep(250);}throw new Error(`${label} timed out`);}
const baseEnv={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR || tmpdir(),GOCACHE:process.env.GOCACHE || '/private/tmp/autotable-sso-go-cache',GOPATH:process.env.GOPATH};
const host='panel.autotable.test',identityHost='identity.autotable-idp.test';
const localPassword=randomBytes(18).toString('base64url'),idpPassword=randomBytes(18).toString('base64url'),clientSecret=randomBytes(32).toString('hex'),controlKey=randomBytes(32).toString('hex'),redisPassword=randomBytes(32).toString('hex');
try{
 writeFileSync(lock,JSON.stringify({pid:process.pid,controlKey}),{mode:0o600,flag:'wx'});
 const [mongoPort,redisPort,apiPort,idpPort,edgePort]=await Promise.all([port(),port(),port(),port(),port()]);
 const mongoDirectory=resolve(temporary,'mongo');mkdirSync(mongoDirectory);
 const mongo=process.env.MONGOD_BIN || '/opt/homebrew/opt/mongodb-community@5.0/bin/mongod';
 const shell=process.env.MONGO_SHELL_BIN || resolve(dirname(mongo),'mongo');
 const mongoProcess=start(mongo,['--dbpath',mongoDirectory,'--port',String(mongoPort),'--bind_ip','127.0.0.1','--replSet','security-pilot','--logpath',resolve(temporary,'mongo.log')],baseEnv,temporary);
 const direct=`mongodb://127.0.0.1:${mongoPort}/?directConnection=true&serverSelectionTimeoutMS=500`;
 const evaluate=script=>{try{execFileSync(shell,[direct,'--quiet','--eval',script],{stdio:'ignore'});return true;}catch{return false;}};
 await waitFor(()=>evaluate('quit(db.adminCommand({ping:1}).ok ? 0 : 1)'),'Mongo startup');
 if(!evaluate(`const cmd=db.adminCommand({getCmdLineOpts:1}),status=db.serverStatus();if(cmd.parsed.storage.dbPath!==${JSON.stringify(mongoDirectory)} || Number(status.pid)!==${mongoProcess.pid})throw Error('Task ownership mismatch');if(!rs.initiate({_id:'security-pilot',members:[{_id:0,host:'127.0.0.1:${mongoPort}'}]}).ok)throw Error('Replica initialization failed')`))throw new Error('Refusing an unowned database');
 await waitFor(()=>evaluate('quit(db.hello().isWritablePrimary ? 0 : 1)'),'Mongo primary'); console.log('Pilot Mongo primary ready');
 const redisProcess=start(process.env.REDIS_SERVER_BIN || 'redis-server',['--bind','127.0.0.1','--port',String(redisPort),'--requirepass',redisPassword,'--save','','--appendonly','no','--dir',temporary],baseEnv,temporary);
 await waitFor(()=>{try{const info=execFileSync('redis-cli',['-h','127.0.0.1','-p',String(redisPort),'INFO','server'],{env:{...baseEnv,REDISCLI_AUTH:redisPassword},encoding:'utf8',stdio:['ignore','pipe','ignore']});return info.includes(`process_id:${redisProcess.pid}\r\n`);}catch{return false;}},'Redis ownership'); console.log('Pilot Redis ownership verified');
 const cert=resolve(temporary,'tls.crt'),key=resolve(temporary,'tls.key');
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-sha256','-days','1','-keyout',key,'-out',cert,'-subj',`/CN=${host}`,'-addext',`subjectAltName=DNS:${host},DNS:${identityHost}`],{stdio:'ignore'});
 const copy=resolve(temporary,'keycloak');cpSync(providerHome,copy,{recursive:true,filter:path=>path!==resolve(providerHome,'data')});mkdirSync(resolve(copy,'data/import'),{recursive:true});
 writeFileSync(resolve(copy,'data/import/autotable-pilot-realm.json'),JSON.stringify({realm:'autotable-pilot',enabled:true,sslRequired:'external',registrationAllowed:false,clients:[{clientId:'autotable-pilot',secret:clientSecret,enabled:true,protocol:'openid-connect',publicClient:false,standardFlowEnabled:true,directAccessGrantsEnabled:false,redirectUris:[`https://${host}/api/v1/tenant/auth/sso/callback`],webOrigins:[`https://${host}`],attributes:{'pkce.code.challenge.method':'S256'}}],users:[{username:'owner',email:'owner@pilot.test',emailVerified:true,enabled:true,firstName:'Pilot',lastName:'Owner',credentials:[{type:'password',value:idpPassword,temporary:false}]}]}),{mode:0o600});
 start(resolve(copy,'bin/kc.sh'),['start-dev','--import-realm','--http-host=127.0.0.1',`--http-port=${idpPort}`,`--hostname=https://${identityHost}`,'--hostname-strict=true','--proxy-headers=xforwarded'],{...baseEnv,JAVA_HOME:process.env.JAVA_HOME},temporary);
 await waitFor(async()=>{try{return (await fetch(`http://127.0.0.1:${idpPort}/realms/autotable-pilot/.well-known/openid-configuration`,{signal:AbortSignal.timeout(2000)})).ok;}catch{return false;}},'Keycloak startup'); console.log('Pilot Keycloak ready');
 const config=resolve(temporary,'app.json');writeFileSync(config,JSON.stringify({corsWhitelist:[`https://${host}`],panel:{host:`https://${host}`}}),{mode:0o600});
 const apiFixture=resolve(temporary,'api-fixture.json');
 const environment={...baseEnv,NODE_ENV:'production',AUTOTABLE_CONFIG_FILE:config,COLLECTION_NAME:`autotable_pilot_${randomBytes(12).toString('hex')}`,PILOT_MONGO_URI:`mongodb://127.0.0.1:${mongoPort}/?replicaSet=security-pilot`,PILOT_REDIS_ADDRESS:`127.0.0.1:${redisPort}`,PILOT_REDIS_PASSWORD:redisPassword,PILOT_LISTEN:`127.0.0.1:${apiPort}`,PILOT_TLS_ADDRESS:`127.0.0.1:${edgePort}`,PILOT_TLS_CA:cert,PILOT_FIXTURE_FILE:apiFixture,PILOT_CONTROL_KEY:controlKey,PILOT_LOCAL_PASSWORD:localPassword,JWT_SECRET:randomBytes(40).toString('hex'),TENANT_JWT_SECRET:randomBytes(40).toString('hex'),MANAGEMENT_MFA_ENCRYPTION_KEY:randomBytes(32).toString('base64'),MANAGEMENT_SSO_ENCRYPTION_KEY:randomBytes(32).toString('base64'),MANAGEMENT_SSO_CALLBACK_URL:`https://${host}/api/v1/tenant/auth/sso/callback`,MANAGEMENT_SSO_PANEL_URL:`https://${host}/auth/sso/callback`,MANAGEMENT_SSO_ALLOWED_HOSTS:identityHost,WORKFLOW_CALL_API_ALLOWED_DOMAINS:'unrelated-workflow.example.test'};
 const executable=resolve(temporary,'api');execFileSync('go',['build','-tags=integration','-o',executable,'./cmd/autotable-security-pilot'],{cwd:backend,env:{...process.env,GOCACHE:baseEnv.GOCACHE},stdio:'inherit'});
 start(executable,[],environment,temporary);
 await waitFor(async()=>{try{return (await fetch(`http://127.0.0.1:${apiPort}/health`,{signal:AbortSignal.timeout(2000)})).ok;}catch{return false;}},'API startup'); console.log('Pilot API ready');
 const dist=resolve(temporary,'panel');
 execFileSync(process.execPath,[resolve(root,'node_modules/vite/bin/vite.js'),'build','--config',resolve(root,'vite.security-pilot.config.ts'),'--outDir',dist,'--emptyOutDir'],{cwd:root,env:{...baseEnv,PILOT_TMPDIR:temporary,VITE_API_URL:'/api/v1',VITE_RUNTIME_APP_URL:`https://${host}`,VITE_APP_ENV:'security-pilot',SENTRY_AUTH_TOKEN:''},stdio:'inherit'});
 const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.json':'application/json'};
 edge=https.createServer({key:readFileSync(key),cert:readFileSync(cert),minVersion:'TLSv1.2'},(request,response)=>{
  const hostname=(request.headers.host || '').split(':')[0];
  if(hostname!==host && hostname!==identityHost){response.writeHead(421);response.end();return;}
  const pathname=new URL(request.url,'https://'+hostname).pathname;
  if(hostname===identityHost || pathname.startsWith('/api/')){
   const upstream=http.request({hostname:'127.0.0.1',port:hostname===identityHost?idpPort:apiPort,path:request.url,method:request.method,headers:{...request.headers,'x-forwarded-proto':'https','x-forwarded-host':hostname,'x-forwarded-port':'443'}},source=>{response.writeHead(source.statusCode,source.headers);source.pipe(response);});
   upstream.on('error',()=>{response.writeHead(502);response.end();});request.pipe(upstream);return;
  }
  if(pathname==='/csp-report'){request.resume();response.writeHead(204);response.end();return;}
  let file=resolve(dist,'.'+decodeURIComponent(pathname));
  if(!file.startsWith(dist+sep)){response.writeHead(400);response.end();return;}
  if(!existsSync(file) || !statSync(file).isFile())file=resolve(dist,'index.html');
  response.setHeader('Content-Type',types[extname(file)] || 'application/octet-stream');response.setHeader('Cache-Control',file.endsWith('index.html')?'no-store':'public, max-age=31536000, immutable');
  response.setHeader('Strict-Transport-Security','max-age=86400');response.setHeader('X-Content-Type-Options','nosniff');response.setHeader('Referrer-Policy','no-referrer');response.setHeader('X-Frame-Options','DENY');response.end(readFileSync(file));
 });
 await new Promise((accept,reject)=>{edge.once('error',reject);edge.listen(edgePort,'127.0.0.1',accept);});
 writeFileSync(descriptor,JSON.stringify({...JSON.parse(readFileSync(apiFixture)),edgePort,origin:`https://${host}`,issuer:`https://${identityHost}/realms/autotable-pilot`,idpPassword,clientSecret,clientId:'autotable-pilot'}),{mode:0o600,flag:'wx'});
 // The Playwright readiness probe never receives the private fixture.
 console.log(`Security pilot ready; HTTPS routes use task-only browser DNS mapping to loopback port ${edgePort}`);
 // Keep readiness HTTP separate from HTTPS application/provider addresses.
 ready=http.createServer((_,response)=>{response.end('ready');});await new Promise((accept,reject)=>{ready.once('error',reject);ready.listen(4186,'127.0.0.1',accept);});
}catch(error){console.error(error.message);await cleanup(1);}
