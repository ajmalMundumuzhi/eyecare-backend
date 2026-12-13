const { sendEmail } = require("../../config/email");

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[character]));
}

async function sendOrderConfirmation(order, paymentConfirmed = false) {
  if (!order?.customerEmail) return false;
  const orderNumber = order.orderNumber || String(order._id);
  const amount = `${order.currency || "AUD"} ${Number(order.totalAmount || 0).toFixed(2)}`;
  const storeName = String(process.env.STORE_NAME || "Your Store");
  const subject = paymentConfirmed ? `Payment confirmed — order ${orderNumber}` : `Order received — ${orderNumber}`;
  const statusText = paymentConfirmed ? "Your payment has been confirmed." : "We have received your order and will process it according to the selected payment method.";
  const itemRows = (order.items || []).map(item => `<tr><td>${escapeHtml(item.productName)} — ${escapeHtml(item.variantColor)} / ${escapeHtml(item.selectedSize)}</td><td>${Number(item.quantity || 0)}</td><td>${escapeHtml(order.currency)} ${Number(item.subtotal || 0).toFixed(2)}</td></tr>`).join("");
  const text = `Hello ${order.customerName || "Customer"},\n\n${statusText}\nOrder: ${orderNumber}\nTotal: ${amount}\n\nThank you for shopping with ${storeName}.`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#222"><h2>Thank you for your order from ${escapeHtml(storeName)}</h2><p>${escapeHtml(statusText)}</p><p><strong>Order:</strong> ${escapeHtml(orderNumber)}<br><strong>Total:</strong> ${escapeHtml(amount)}</p><table style="width:100%;border-collapse:collapse"><thead><tr><th align="left">Item</th><th>Qty</th><th align="right">Subtotal</th></tr></thead><tbody>${itemRows}</tbody></table><p>We appreciate your business.</p></div>`;
  return sendEmail({ to: order.customerEmail, subject, text, html });
}

module.exports = { sendOrderConfirmation };
