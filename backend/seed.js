import {db,categories} from './common.js'
const dishes=[
 ['Garden bruschetta','Toasted sourdough, vine tomatoes, basil and extra virgin olive oil.',295,0,true],
 ['Wild mushroom pappardelle','Wide ribbons of pasta with sautéed mushrooms and aged parmesan.',545,1,true],
 ['Slow-cooked butter chicken','Tandoori chicken in a silky tomato and fenugreek gravy.',495,2,false],
 ['Cardamom panna cotta','Set cream, crushed pistachios and seasonal berries.',265,3,true],
 ['Fresh lime cooler','Freshly squeezed lime with mint and sparkling water.',145,4,true]]
await db.$transaction(async tx=>{
 await tx.restaurantSettings.upsert({where:{id:1},update:{},create:{id:1,address:'12 Garden Road, Bengaluru, India',phone:'+91 00000 00000',email:'hello@delicia.example',open:'12:00',close:'22:00'}})
 if(!await tx.restaurantTable.count()) await tx.restaurantTable.createMany({data:[2,2,4,4,6,8].map(seats=>({seats}))})
 if(!await tx.menuItem.count()) await tx.menuItem.createMany({data:dishes.map(([name,description,price,c,vegetarian])=>({name,description,price,category:categories[c],vegetarian}))})
})
await db.$disconnect()
