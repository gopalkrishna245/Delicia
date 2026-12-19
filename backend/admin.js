import {db,hash} from './common.js'
const {ADMIN_EMAIL:email,ADMIN_PASSWORD:password}=process.env
if(!email?.includes('@') || !password || password.length<14) throw Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (14+ characters)')
await db.adminUser.create({data:{email:email.trim().toLowerCase(),password:hash(password)}})
await db.$disconnect()
