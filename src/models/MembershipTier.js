const mongoose=require("mongoose");
const schema=new mongoose.Schema({name:{type:String,required:true,trim:true,maxlength:100},slug:{type:String,required:true,unique:true,trim:true,lowercase:true},description:{type:String,trim:true,default:""},discountPercentage:{type:Number,required:true,min:0,max:100,default:0},annualFee:{type:Number,min:0,default:0},priority:{type:Number,default:0},isActive:{type:Boolean,default:true}},{timestamps:true});
schema.index({isActive:1,priority:-1});
module.exports=mongoose.models.MembershipTier||mongoose.model("MembershipTier",schema);
