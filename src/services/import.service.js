import { db } from "../config/firebase.js";
import { planImport } from "../validators/import.js";
import { listCategories } from "./category.service.js";
import { addProducts, listProducts } from "./product.service.js";

export async function importProducts(csv, { dryRun }) {
  const [categories, existing] = await Promise.all([listCategories(), listProducts()]);
  const plan = planImport(csv, { categories, productNames: existing.map((p) => p.name) });

  if (!dryRun && plan.products.length) {
    // A transaction is all or nothing. MAX_ROWS keeps this under Firestore's write limit.
    await addProducts(plan.products, (transaction, now) => {
      for (const { id, name } of plan.newCategories) {
        transaction.set(db.collection("categories").doc(id), { name, image: "", visible: true, createdAt: now });
      }
    });
  }

  return {
    imported: !dryRun,
    products: plan.products.map((p) => ({ name: p.name, sizes: p.sizes.length })),
    newCategories: plan.newCategories.map((c) => c.name),
    skipped: plan.skipped,
  };
}
