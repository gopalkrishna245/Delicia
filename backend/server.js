import express from 'express'
import {rateLimit} from 'express-rate-limit'
import {z} from 'zod'
import {randomBytes,createHash,timingSafeEqual,randomUUID} from 'node:crypto'
import {db,hash,categories,events} from './common.js'
import path from 'node:path'
const app=express(), production=process.argv.includes('--production')||process.env.NODE_ENV==='production'
const port=Number(process.env.PORT||3000), origin=process.env.ORIGIN||'http://localhost:'+port
app.disable('x-powered-by')
app.use(express.json({limit:'20kb'}))
app.use('/api',(q,r,next)=>{
 r.set('Cache-Control','no-store')
 if(!['GET','HEAD'].includes(q.method) && (q.headers.origin!==origin || !q.is('application/json'))) return r.status(403).json({error:'Request origin or format rejected'})
 next()
})
const limit=n=>rateLimit({windowMs:900000,limit:n,message:{error:'Too many attempts. Try again later.'}})
const str=n=>z.string().trim().min(1).max(n), email=z.string().trim().email().max(254), phone=z.string().regex(/^\+?[\d ()-]{7,20}$/)
const clock=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{const d=new Date(s+'T12:00:00');return !isNaN(d)&&d.getDate()===Number(s.slice(-2))&&new Date(s+'T23:59:59')>=new Date()})
const people={name:str(100),email,phone,date,guests:z.number().int().positive(),message:z.string().trim().max(2000).default('')}
const menu=z.object({name:str(100),description:str(600),price:z.number().int().nonnegative(),category:z.enum(categories),vegetarian:z.boolean(),available:z.boolean(),image:z.string().url().startsWith('https://').or(z.literal('')).default('')})
const id=q=>z.coerce.number().int().positive().parse(q.params.id)
const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
function fail(message,status=400){throw Object.assign(Error(message),{status})}
app.get('/api/menu',async(q,r)=>r.json(await db.menuItem.findMany({orderBy:{id:'asc'}})))
app.get('/api/menu/:id',async(q,r)=>r.json(await db.menuItem.findUniqueOrThrow({where:{id:id(q)}})))
app.get('/api/restaurant',async(q,r)=>r.json(await db.restaurantSettings.findUniqueOrThrow({where:{id:1}})))
app.post('/api/reservations',limit(30),async(q,r)=>{
 const data=z.object({...people,time:clock}).parse(q.body)
 const result=await db.$transaction(async tx=>{
 const hours=await tx.restaurantSettings.findUniqueOrThrow({where:{id:1}})
 const start=mins(data.time)
 if(new Date(data.date+'T'+data.time)<=new Date()||start<mins(hours.open)||start+90>mins(hours.close)) fail('Choose a future time with 90 minutes available before closing.')
 const tables=await tx.restaurantTable.findMany({where:{seats:{gte:data.guests}},orderBy:{seats:'asc'},include:{reservations:{where:{date:data.date,status:{in:['Pending','Approved']}}}}})
 const table=tables.find(t=>t.reservations.every(b=>Math.abs(start-mins(b.time))>=90))
 if(!table) fail('No table is available for this party and time.',409)
 return tx.reservation.create({data:{...data,reference:randomUUID(),tableId:table.id},select:{reference:true,status:true}})
 })
 r.status(201).json(result)
})
app.post('/api/events/enquiries',limit(30),async(q,r)=>{await db.eventEnquiry.create({data:z.object({...people,eventType:z.enum(events)}).parse(q.body)});r.status(201).json({ok:true})})
app.post('/api/contact',limit(30),async(q,r)=>{await db.contactMessage.create({data:z.object({name:str(100),email,message:str(2000)}).parse(q.body)});r.status(201).json({ok:true})})
const digest=s=>createHash('sha256').update(s).digest('hex')
const cookie={httpOnly:true,secure:production,sameSite:'strict',path:'/api/admin'}
app.post('/api/admin/login',limit(8),async(q,r)=>{
 const input=z.object({email,password:str(512)}).parse(q.body)
 const user=await db.adminUser.findUnique({where:{email:input.email.toLowerCase()}})
 const stored=user?.password||'0000:'+ '0'.repeat(128)
 if(!timingSafeEqual(Buffer.from(stored),Buffer.from(hash(input.password,stored.split(':')[0])))||!user) fail('Invalid credentials',401)
 const token=randomBytes(32).toString('hex'),maxAge=8*3600000
 await db.session.create({data:{adminId:user.id,token:digest(token),expires:new Date(Date.now()+maxAge)}})
 r.cookie('session',token,{...cookie,maxAge}).json({ok:true})
})
app.use('/api/admin',async(q,r,next)=>{
 q.token=digest(q.headers.cookie?.match(/(?:^|; )session=([a-f0-9]+)/)?.[1]||'')
 const session=await db.session.findUnique({where:{token:q.token}})
 if(!session||session.expires<=new Date()) fail('Please sign in.',401)
 next()
})
app.get('/api/admin/session',(q,r)=>r.json({ok:true}))
app.post('/api/admin/logout',async(q,r)=>{await db.session.deleteMany({where:{token:q.token}});r.clearCookie('session',cookie).json({ok:true})})
for(const [route,model] of Object.entries({menu:'menuItem',reservations:'reservation',events:'eventEnquiry',messages:'contactMessage'}))
 app.get('/api/admin/'+route,async(q,r)=>r.json(await db[model].findMany({orderBy:{id:'desc'}})))
app.post('/api/admin/menu',async(q,r)=>r.status(201).json(await db.menuItem.create({data:menu.parse(q.body)})))
app.get('/api/admin/menu/:id',async(q,r)=>r.json(await db.menuItem.findUniqueOrThrow({where:{id:id(q)}})))
app.patch('/api/admin/menu/:id',async(q,r)=>r.json(await db.menuItem.update({where:{id:id(q)},data:menu.partial().parse(q.body)})))
app.delete('/api/admin/menu/:id',async(q,r)=>r.json(await db.menuItem.delete({where:{id:id(q)}})))
app.patch('/api/admin/reservations/:id',async(q,r)=>{
 const status=z.enum(['Approved','Rejected','Cancelled']).parse(q.body.status)
 const changed=await db.reservation.updateMany({where:{id:id(q),status:{in:status==='Cancelled'?['Pending','Approved']:['Pending']}},data:{status}})
 if(!changed.count) fail('Reservation status has changed.',409)
 r.json({status})
})
app.patch('/api/admin/events/:id',async(q,r)=>r.json(await db.eventEnquiry.update({where:{id:id(q)},data:{status:z.enum(['New','Contacted','Closed']).parse(q.body.status)}})))
app.get('/api/admin/settings',async(q,r)=>r.json(await db.restaurantSettings.findUniqueOrThrow({where:{id:1}})))
app.patch('/api/admin/settings',async(q,r)=>{
 const data=z.object({address:str(300),phone,email,open:clock,close:clock}).refine(v=>mins(v.close)-mins(v.open)>=90).parse(q.body)
 r.json(await db.restaurantSettings.update({where:{id:1},data}))
})
app.use('/api',(q,r)=>r.status(404).json({error:'Endpoint not found'}))
app.use((e,q,r,next)=>r.status(e instanceof z.ZodError?400:e.code==='P2025'?404:e.status||500).json({error:e instanceof z.ZodError?'Check '+(e.issues[0].path.join(' ')||'the supplied values')+'.':e.status?e.message:e.code==='P2025'?'Record not found':'Unable to complete request.'}))
if(production){app.use(express.static('frontend/dist'));app.get('/{*path}',(q,r)=>r.sendFile(path.resolve('frontend/dist/index.html')))}
else app.use((await (await import('vite')).createServer({root:'frontend',server:{middlewareMode:true},appType:'spa'})).middlewares)
app.listen(port,()=>console.log('Delicia listening on '+port))

