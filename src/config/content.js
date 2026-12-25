// The website's words as first published. The admin's edits (Website content) are stored in the
// database and replace these, section by section. "Reset all" goes back to them.
// "*text*" highlights words in a headline, "**text**" is bold, pages use "## Heading" and "- bullet".
export const DEFAULT_CONTENT = {
  promoOn: true,
  promo: "Use code **WELCOME10** on your first order.",
  slides: [
    { on: true, eyebrow: "Manakka Manakka · Fresh ground masalas", h: "Authentic South Indian flavours, *ground fresh* by Sangeetha", p: "Small-batch masalas, instant mixes and podis from Bangalore, made the way they are made at home, with no added colour or preservatives.", btn: "Shop all products", link: "/shop?c=all" },
    { on: true, eyebrow: "Quick & tasty · Millet mixes", h: "Healthy breakfasts, *ready in minutes*", p: "Ragi, kavuni, kodo and foxtail millet dosa mixes, health mixes and malts. Nutritious mornings without the long prep.", btn: "Explore mixes", link: "/shop?c=flour" },
    { on: true, eyebrow: "Combo packs · Better savings", h: "Curated combos, *made to save*", p: "Breakfast, health and masala combos picked by our kitchen. Add a whole pack to your cart in one tap, and use WELCOME10 for 10% off your first order.", btn: "See combos", link: "#combos" },
  ],
  about: {
    sub: "Homestyle South Indian food, made with love",
    p1: "Cook with Sangeetha Masala began in a home kitchen in Bangalore with one idea: everyone should be able to taste traditional South Indian food without spending hours in the kitchen. Today we make instant dosa and idli mixes, fresh-ground masalas, podis, health mixes, malts and thokku in small batches.",
    p2: "Our recipes use natural ingredients, with no added colour and no preservatives. Millets such as ragi, kavuni, kodo and foxtail are at the heart of many of our mixes, so a quick breakfast is also a healthy one.",
  },
  faq: [
    { q: "Is cash on delivery available?", a: "Yes, COD is available on all orders. You can also pay by UPI or card." },
    { q: "Do your products contain preservatives?", a: "No. We use natural ingredients and no added colour or preservatives. Check the shelf life on each product page." },
    { q: "What if my order arrives damaged?", a: "We replace defective or wrong items if you inform us within 48 hours of delivery with a video of opening the parcel." },
    { q: "Can I cancel an order?", a: "Orders can be cancelled before they are packed. Contact us on WhatsApp or phone. Refunds are processed in 5–7 working days." },
  ],
  pages: {
    terms: "## Terms & conditions\nBy using this website and placing an order you agree to these terms. Cook with Sangeetha Masala may update them from time to time.\n## Products and prices\nPrices are in Indian rupees and include GST. We may change prices or withdraw products without notice. Product images are for illustration.\n## Orders\nAn order is confirmed once payment is received or a COD order is accepted. We may cancel an order if an item is unavailable and will refund any payment made.\n## Use of the site\nPlease provide accurate details and do not misuse the website.",
    privacy: "## Privacy policy\nWe collect your name, phone number, email and address only to process orders and provide support.\n- We do not sell your personal data.\n- Payments are handled by our payment provider; we never store card details.\n- We may send order updates by email and WhatsApp. You can opt out of marketing at any time.\nTo request deletion of your data, write to cwsmasala@gmail.com.",
    returns: "## Returns & refunds\nBecause our products are food items, we do not accept returns.\n## Replacement\nIf you receive a defective or wrong item, tell us within **48 hours** of delivery and share a video of opening the parcel. We will send a replacement.\n## Refunds\nRefunds for cancelled orders or failed payments are processed within 5–7 working days to the original payment method.",
  },
  contact: {
    phone: "+91 90350 18089",
    whatsapp: "919035018089",
    email: "cwsmasala@gmail.com",
    address: "Babusapalya 2nd Cross,\nN-40 Mallappalout, Kalyan Nagar,\nBangalore, Karnataka 560043",
  },
};
