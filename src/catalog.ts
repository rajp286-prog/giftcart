export type Product={id:string;sku:string;name:string;category:string;description:string;tags:string[];price:number;art:string;personalized:boolean;available:number;lead_days:number}
const data=[
['CANDLE','The Slow Sunday','Self-care','A warm amber scented candle in a reusable glass jar.',69900,'candle',false,['birthday','friend','relax','thank you']],
['MUG','Your Everyday Cup','Personalised','A ceramic mug with a name made just for them.',49900,'mug',true,['birthday','couple','office','personalised']],
['HAMPER','Little Joys Hamper','Hampers','A curated collection of everyday comforts.',149900,'box',false,['birthday','anniversary','thank you','friend']],
['FRAME','A Moment in Time','Personalised','A soft oak frame for a favourite memory.',89900,'frame',true,['anniversary','couple','parents','birthday']],
['JOURNAL','The Next Chapter','Stationery','An understated fabric-bound notebook.',59900,'journal',true,['graduation','office','friend','birthday']],
['PLANT','A Little Green','Home','A small decorative potted plant for a happy desk.',79900,'plant',false,['housewarming','office','thank you','friend']]
] as const;
export const catalog:Product[]=data.map((d,i)=>({id:'10000000-0000-4000-8000-00000000000'+(i+1),sku:'GC-'+d[0],name:d[1],category:d[2],description:d[3],price:d[4],art:d[5],personalized:d[6],tags:[...d[7]],available:12,lead_days:d[6]?3:2}));
