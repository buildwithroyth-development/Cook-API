// Shop rules and details used by the storefront API and its emails.
// Prices are in whole rupees and include GST.
const env = process.env;
export const isProduction = env.NODE_ENV === "production" || Boolean(env.VERCEL);

export const SHOP = {
  name: env.SHOP_NAME || "Cook with Sangeetha Masala",
  email: "cwsmasala@gmail.com", // shown to customers
  alertEmail: env.SHOP_EMAIL || "cwsmasala@gmail.com", // receives the new-order alerts
  defaultAlertEmail: env.SHOP_EMAIL || "cwsmasala@gmail.com",
  phone: env.SHOP_PHONE || "+91 90350 18089",
  address: env.SHOP_ADDRESS || "Babusapalya 2nd Cross, N-40 Mallappalout, Kalyan Nagar, Bangalore, Karnataka 560043",
  websiteUrl: (env.WEBSITE_URL || "http://localhost:5173").replace(/\/$/, ""),
  adminUrl: (env.ADMIN_URL || "http://localhost:5174").replace(/\/$/, ""),
};

export const RULES = {
  freeDeliveryAbove: 499,
  deliveryFee: 50,
  expressFee: 60,
  maxQtyPerLine: 50,
  maxLines: 50,
};

// Delivery estimate in working days, shown to customers and in emails.
export const DELIVERY_DAYS = { standard: 5, express: 2 };
