import 'dotenv/config'
import {PrismaClient} from '@prisma/client'
import {scryptSync,randomBytes} from 'node:crypto'
process.env.TZ ||= 'Asia/Kolkata'
export const db=new PrismaClient()
export function hash(password,salt=randomBytes(16).toString('hex')){
 return salt+':'+scryptSync(password,salt,64).toString('hex')
}
export const categories=['Starters','Main Course','Indian Specialties','Desserts','Beverages']
export const events=['Birthday Celebrations','Family Gatherings','Anniversary Dinners','Private Dining','Small Corporate Events']

