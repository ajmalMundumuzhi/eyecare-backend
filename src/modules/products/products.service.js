
const mongoose = require("mongoose");
const repository = require("./products.repository");

const Product = require("../../models/Product");
const ProductVariant = require("../../models/ProductVariant");
const InventoryLog = require("../../models/InventoryLogs");
const ProductReview = require("../../models/ProductReview");
const Order = require("../../models/Order");
const Cart = require("../../models/Cart");
const Wishlist = require("../../models/Wishlist");

function makeError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function list(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const filter = {};
  if (query.search) {
    const term = String(query.search).trim().slice(0,120).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [{ name: { $regex: term, $options: "i" } }, { slug: { $regex: term, $options: "i" } }, { brand: { $regex: term, $options: "i" } }, { tags: { $regex: term, $options: "i" } }];
  }
  if (query.categoryId && mongoose.isValidObjectId(query.categoryId)) filter.categoryId = query.categoryId;
  if (query.brand) filter.brand = { $regex: `^${String(query.brand).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" };
  if (query.gender && ["men","women","unisex","kids"].includes(String(query.gender).toLowerCase())) filter.gender = String(query.gender).toLowerCase();
  if (query.isActive === "false" && query.adminIncludeInactive === "true") filter.isActive = false;
  else filter.isActive = true;
  if (query.isBestSeller === "true") filter.isBestSeller = true;

  const allProducts = await repository.findAll(filter);
  const ids = allProducts.map(p => p._id);
  const variants = ids.length ? await repository.findVariants(ids) : [];
  const enriched = allProducts.map(product => {
    const productVariants = variants.filter(v => String(v.productId) === String(product._id) && v.isActive !== false);
    const prices = productVariants.flatMap(v => (v.sizes||[]).filter(s=>s.isActive!==false).map(s=>Number(s.price))).filter(Number.isFinite);
    const stocks = productVariants.flatMap(v => (v.sizes||[]).filter(s=>s.isActive!==false).map(s=>Number(s.stock||0)));
    return { ...product, variants: productVariants, minPrice: prices.length?Math.min(...prices):null, maxPrice:prices.length?Math.max(...prices):null, totalStock:stocks.reduce((a,b)=>a+b,0) };
  }).filter(p => {
    if (query.minPrice !== undefined && (p.maxPrice===null || p.maxPrice < Number(query.minPrice))) return false;
    if (query.maxPrice !== undefined && (p.minPrice===null || p.minPrice > Number(query.maxPrice))) return false;
    if (query.inStock === "true" && p.totalStock <= 0) return false;
    return true;
  });
  const sort = String(query.sort||"newest");
  const sorters = {
    newest:(a,b)=>new Date(b.createdAt)-new Date(a.createdAt),
    oldest:(a,b)=>new Date(a.createdAt)-new Date(b.createdAt),
    price_asc:(a,b)=>(a.minPrice??Infinity)-(b.minPrice??Infinity),
    price_desc:(a,b)=>(b.maxPrice??-Infinity)-(a.maxPrice??-Infinity),
    name_asc:(a,b)=>String(a.name).localeCompare(String(b.name)),
    name_desc:(a,b)=>String(b.name).localeCompare(String(a.name))
  };
  (sorters[sort]||sorters.newest) && enriched.sort(sorters[sort]||sorters.newest);
  const total=enriched.length;
  const skip=(page-1)*limit;
  return { products:enriched.slice(skip,skip+limit), pagination:{ total,page,limit,totalPages:Math.ceil(total/limit) } };
}

async function listBrands() {
  const values = await Product.distinct("brand", { isActive: true, brand: { $nin: [null, ""] } });
  return values.filter(Boolean).sort((a,b)=>String(a).localeCompare(String(b)));
}

async function getById(id) {
  const product = await repository.findById(id);

  if (!product) {
    return null;
  }

  const variants = await repository.findVariantsByProductId(product._id);

  return {
    ...product,
    variants
  };
}

async function create(data) {
  const { variants, ...productData } = data;

  if (!Array.isArray(variants) || variants.length === 0) {
    throw makeError("At least one product variant is required", 400);
  }

  let product;

  try {
    product = await repository.create(productData);

    const insertedVariants = await repository.createVariants(
      product._id,
      variants
    );

    if (!insertedVariants.length) {
      throw new Error("Product variants were not saved");
    }

    const savedProduct = await getById(product._id);

    if (!savedProduct || savedProduct.variants.length === 0) {
      throw new Error(
        "Product was created, but variants could not be retrieved"
      );
    }

    return savedProduct;
  } catch (error) {
    if (product?._id) {
      await Promise.all([
        repository.deleteVariants(product._id),
        repository.deleteProduct(product._id)
      ]).catch((cleanupError) => {
        console.error("Product creation cleanup failed:", cleanupError);
      });
    }

    throw error;
  }
}

async function update(id, data) {
  if (!mongoose.isValidObjectId(id)) {
    throw makeError("Invalid product ID", 400);
  }

  const { variants, ...productData } = data;

  const product = await repository.update(id, productData);

  if (!product) {
    return null;
  }

  if (variants !== undefined) {
    await repository.deleteVariants(product._id);

    if (variants.length) {
      await repository.createVariants(product._id, variants);
    }
  }

  return getById(product._id);
}

async function deactivate(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw makeError("Invalid product ID", 400);
  }

  const product = await repository.deactivate(id);

  if (!product) {
    return null;
  }

  await repository.deactivateVariants(id);

  return product;
}

async function deletePermanently(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw makeError("Invalid product ID", 400);
  }

  const session = await mongoose.startSession();

  let deletedProduct = null;

  try {
    await session.withTransaction(async () => {
      const product = await Product.findById(id).session(session);

      if (!product) {
        throw makeError("Product not found", 404);
      }

      const existingOrder = await Order.exists({
        "items.productId": product._id
      }).session(session);

      if (existingOrder) {
        throw makeError(
          "This product cannot be permanently deleted because it is referenced by an existing order.",
          409
        );
      }

      await Cart.updateMany(
        { "items.productId": product._id },
        {
          $pull: {
            items: { productId: product._id }
          }
        },
        { session }
      );

      await Wishlist.deleteMany(
        { productId: product._id },
        { session }
      );

      await ProductReview.deleteMany(
        { productId: product._id },
        { session }
      );

      await InventoryLog.deleteMany(
        { productId: product._id },
        { session }
      );

      await ProductVariant.deleteMany(
        { productId: product._id },
        { session }
      );

      deletedProduct = await Product.findByIdAndDelete(
        product._id,
        { session }
      );

      if (!deletedProduct) {
        throw makeError("Product not found", 404);
      }
    });

    return deletedProduct;
  } finally {
    await session.endSession();
  }
}

module.exports = {
  list,
  listBrands,
  getById,
  create,
  update,
  deactivate,
  deletePermanently
};
