import { db } from "../config/firebase.js";
import { planImport } from "../validators/import.js";
import { listCategories } from "./category.service.js";
import { listProducts } from "./product.service.js";

export async function importProducts(csv, { dryRun }) {
  const [categories, existing] = await Promise.all([listCategories(), listProducts()]);
  const plan = planImport(csv, { categories, productNames: existing.map((p) => p.name) });

  if (!dryRun && plan.products.length) {
    const now = new Date().toISOString();
    // A batch is all or nothing. MAX_ROWS keeps this under Firestore's batch size.
    const batch = db.batch();
    for (const { id, name } of plan.newCategories) {
      batch.set(db.collection("categories").doc(id), { name, image: "", visible: true, createdAt: now });
    }
    for (const product of plan.products) {
      batch.set(db.collection("products").doc(), { ...product, createdAt: now, updatedAt: now });
    }
    await batch.commit();
  }

  return {
    imported: !dryRun,
    products: plan.products.map((p) => ({ name: p.name, sizes: p.sizes.length })),
    newCategories: plan.newCategories.map((c) => c.name),
    skipped: plan.skipped,
  };
}
