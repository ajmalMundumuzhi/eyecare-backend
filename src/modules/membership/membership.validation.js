const {z}=require("zod");
const createSchema=z.object({name:z.string().trim().min(2).max(100),slug:z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),description:z.string().trim().max(1000).optional().default(""),discountPercentage:z.coerce.number().min(0).max(100),annualFee:z.coerce.number().min(0).optional().default(0),priority:z.coerce.number().int().optional().default(0),isActive:z.boolean().optional().default(true)}).strict();
const updateSchema=createSchema.partial().refine(v=>Object.keys(v).length>0,{message:"Provide at least one field to update"});
const assignSchema=z.object({membershipTierId:z.string().regex(/^[a-fA-F0-9]{24}$/).nullable()}).strict();
module.exports={createSchema,updateSchema,assignSchema};
