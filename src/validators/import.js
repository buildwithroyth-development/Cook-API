import { parseCsv } from "../utils/csv.js";
import { httpError } from "../utils/httpError.js";
import { slugify } from "../utils/slugify.js";
import { parseProduct } from "./product.js";

const REQUIRED = ["name", "category", "size", "price", "stock"];
export const MAX_ROWS = 400;

// Works out what an import would do, without saving anything.
// One row is one pack size; rows with the same product name become one product.
export function planImport(text, { categories, productNames }) {
  const [header, ...rows] = parseCsv(text);
  const columns = (header?.cells ?? []).map((c) => c.toLowerCase());
  const absent = REQUIRED.filter((c) => !columns.includes(c));
  if (absent.length) throw httpError(400, `The first line must name the columns. Missing: ${absent.join(", ")}`);
  if (!rows.length) throw httpError(400, "The file has no products");
  if (rows.length > MAX_ROWS) throw httpError(400, `Import at most ${MAX_ROWS} rows at a time`);

  const known = new Map(categories.map((c) => [slugify(c.name), c.id]));
  const ids = new Set(categories.map((c) => c.id));
  const taken = new Set(productNames.map((n) => n.toLowerCase()));
  const products = new Map();
  const newCategories = new Map();
  const skipped = [];

  for (const { line, cells } of rows) {
    const row = Object.fromEntries(columns.map((c, i) => [c, cells[i] ?? ""]));
    try {
      const empty = REQUIRED.filter((c) => !row[c]);
      if (empty.length) throw new Error(`Missing ${empty.join(", ")}`);
      if (taken.has(row.name.toLowerCase())) throw new Error(`"${row.name}" already exists`);

      const slug = slugify(row.category);
      if (!slug || row.category.length > 60 || slug.length > 80) throw new Error("Category name is not valid");
      // A new name whose slug is another category's old id gets a different one.
      let categoryId = known.get(slug) ?? slug;
      while (!known.has(slug) && ids.has(categoryId)) categoryId += "-2";

      const key = row.name.toLowerCase();
      const earlier = products.get(key);
      if (earlier && earlier.categoryId !== categoryId) throw new Error("Same product with a different category");

      const size = {
        w: row.size,
        price: Number(row.price),
        mrp: row.mrp ? Number(row.mrp) : null,
        stock: Number(row.stock),
      };
      // Imported products start hidden, so they can be checked before shoppers see them.
      const product = parseProduct({
        name: earlier?.name ?? row.name,
        categoryId,
        visible: false,
        sizes: [...(earlier?.sizes ?? []), size],
      });

      products.set(key, product);
      if (!known.has(slug)) newCategories.set(categoryId, newCategories.get(categoryId) ?? row.category);
    } catch (err) {
      skipped.push({ line, reason: err.message });
    }
  }

  return {
    products: [...products.values()],
    newCategories: [...newCategories].map(([id, name]) => ({ id, name })),
    skipped,
  };
}
