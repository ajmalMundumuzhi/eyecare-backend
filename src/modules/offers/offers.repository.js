const Offer = require("../../models/Offer");

function findAll(filter = {}) {
  return Offer.find(filter).sort({ createdAt: -1 });
}

function findById(id) {
  return Offer.findById(id);
}

function findByPromoCode(promoCode) {
  return Offer.findOne({ promoCode });
}

function create(data) {
  return Offer.create(data);
}

function update(id, data) {
  return Offer.findByIdAndUpdate(id, data, {
    returnDocument: "after",
    runValidators: true
  });
}

function deactivate(id) {
  return Offer.findByIdAndUpdate(id, { isActive: false }, { returnDocument: "after", runValidators: true });
}

module.exports = {
  findAll,
  findById,
  findByPromoCode,
  create,
  update,
  deactivate
};

