import { and, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertProduct, InsertPurchase, products, purchases, InsertUser, users, savedPaymentMethods } from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;
export async function getDb() { if (!_db && process.env.DATABASE_URL) { try { _db = drizzle(process.env.DATABASE_URL); } catch (error) { console.warn("[Database] Failed to connect:", error); _db = null; } } return _db; }

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb(); if (!db) return;
  const isOwner = user.openId === ENV.ownerOpenId || (!!ENV.adminEmail && user.email?.toLowerCase() === ENV.adminEmail.toLowerCase());
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod"] as const;
  for (const field of textFields) { if (user[field] !== undefined) { values[field] = user[field] ?? null; updateSet[field] = user[field] ?? null; } }
  if (user.username !== undefined) { values.username = user.username; updateSet.username = user.username; }
  if (isOwner) { values.username = "adminuser"; values.role = "admin"; updateSet.username = "adminuser"; updateSet.role = "admin"; }
  else if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; }
  if (user.lastSignedIn !== undefined) { values.lastSignedIn = user.lastSignedIn; updateSet.lastSignedIn = user.lastSignedIn; }
  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (!Object.keys(updateSet).length) updateSet.lastSignedIn = new Date();
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) { const db = await getDb(); if (!db) return undefined; const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1); return result[0]; }
export async function listPublishedProducts() { const db = await getDb(); if (!db) return []; return db.select({ id: products.id, slug: products.slug, title: products.title, language: products.language, description: products.description, priceCents: products.priceCents, currency: products.currency, coverUrl: products.coverUrl, pages: products.pages, published: products.published }).from(products).where(eq(products.published, 1)).orderBy(desc(products.createdAt)); }
export async function listAllProducts() { const db = await getDb(); if (!db) return []; return db.select().from(products).orderBy(desc(products.createdAt)); }
export async function createProduct(product: InsertProduct) { const db = await getDb(); if (!db) throw new Error("Database is not configured"); await db.insert(products).values(product); const result = await db.select().from(products).where(eq(products.slug, product.slug)).limit(1); return result[0]; }
export async function getProductById(productId: number) { const db = await getDb(); if (!db) return undefined; const result = await db.select().from(products).where(eq(products.id, productId)).limit(1); return result[0]; }
export async function listUserPurchases(userId: number) { const db = await getDb(); if (!db) return []; return db.select({ id: purchases.id, status: purchases.status, createdAt: purchases.createdAt, productId: products.id, slug: products.slug, title: products.title, language: products.language, coverUrl: products.coverUrl, fileName: products.fileName, pages: products.pages }).from(purchases).innerJoin(products, eq(purchases.productId, products.id)).where(and(eq(purchases.userId, userId), eq(purchases.status, "paid"))).orderBy(desc(purchases.createdAt)); }
export async function hasPaidPurchase(userId: number, productId: number) { const db = await getDb(); if (!db) return false; const result = await db.select({ id: purchases.id }).from(purchases).where(and(eq(purchases.userId, userId), eq(purchases.productId, productId), eq(purchases.status, "paid"))).limit(1); return result.length > 0; }
export async function createPurchase(purchase: InsertPurchase) { const db = await getDb(); if (!db) throw new Error("Database is not configured"); await db.insert(purchases).values(purchase); return purchase; }
export async function recordPaidPurchase(input: { userId: number; productId: number; externalOrderId?: string; paymentProvider?: string }) { const db = await getDb(); if (!db) throw new Error("Database is not configured"); if (input.externalOrderId) { const existing = await db.select({ id: purchases.id }).from(purchases).where(eq(purchases.externalOrderId, input.externalOrderId)).limit(1); if (existing.length) return existing[0]; } await db.insert(purchases).values({ userId: input.userId, productId: input.productId, externalOrderId: input.externalOrderId, paymentProvider: input.paymentProvider ?? "paypal", status: "paid" }); const result = await db.select({ id: purchases.id }).from(purchases).where(and(eq(purchases.userId, input.userId), eq(purchases.productId, input.productId), eq(purchases.status, "paid"))).orderBy(desc(purchases.createdAt)).limit(1); return result[0]; }

export async function savePaymentVault(input: { userId: number; provider: string; vaultToken: string; brand?: string; last4?: string }) {
  const db = await getDb(); if (!db) throw new Error("Database is not configured");
  await db.insert(savedPaymentMethods).values({ userId: input.userId, provider: input.provider, vaultToken: input.vaultToken, brand: input.brand, last4: input.last4 });
}

export async function listSavedPaymentMethods(userId: number) {
  const db = await getDb(); if (!db) return [];
  return db.select({ id: savedPaymentMethods.id, provider: savedPaymentMethods.provider, brand: savedPaymentMethods.brand, last4: savedPaymentMethods.last4, consentedAt: savedPaymentMethods.consentedAt }).from(savedPaymentMethods).where(eq(savedPaymentMethods.userId, userId)).orderBy(desc(savedPaymentMethods.createdAt));
}
