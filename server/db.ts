import { and, asc, count, desc, eq, sql, sum } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertProduct, InsertPurchase, products, purchases, InsertUser, users, savedPaymentMethods, reviews, InsertReview } from "../drizzle/schema";
import { ENV } from "./_core/env";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

let _db: ReturnType<typeof drizzle> | null = null;
export async function getDb() { if (!_db && process.env.DATABASE_URL) { try { _db = drizzle(process.env.DATABASE_URL); } catch (error) { console.warn("[Database] Failed to connect:", error); _db = null; } } return _db; }

export function hashPassword(password: string) { const salt = randomBytes(16).toString("hex"); const hash = scryptSync(password, salt, 64).toString("hex"); return `${salt}:${hash}`; }
export function verifyPassword(password: string, stored: string) { const [salt, hash] = stored.split(":"); if (!salt || !hash) return false; const candidate = scryptSync(password, salt, 64); const expected = Buffer.from(hash, "hex"); return expected.length === candidate.length && timingSafeEqual(candidate, expected); }
export function localOpenId(email: string) { return `local-${createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 48)}`; }

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb(); if (!db) return;
  const isOwner = user.openId === ENV.ownerOpenId || (!!ENV.adminEmail && user.email?.toLowerCase() === ENV.adminEmail.toLowerCase());
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod", "passwordHash"] as const;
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
export async function getUserByEmail(email: string) { const db = await getDb(); if (!db) return undefined; const result = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1); return result[0]; }
export async function getUserByUsername(username: string) { const db = await getDb(); if (!db) return undefined; const result = await db.select().from(users).where(eq(users.username, username)).limit(1); return result[0]; }
export async function createLocalUser(input: { email: string; password: string; name?: string; role?: "user" | "admin" }) {
  const email = input.email.trim().toLowerCase();
  const username = input.role === "admin" ? "adminuser" : undefined;
  const existing = await getUserByEmail(email) ?? (username ? await getUserByUsername(username) : undefined);
  const passwordHash = hashPassword(input.password);
  if (existing) {
    const db = await getDb();
    if (!db) throw new Error("Database is not configured");
    await db.update(users).set({ email, name: input.name ?? existing.name, passwordHash, loginMethod: "password", ...(input.role ? { role: input.role } : {}), ...(username ? { username } : {}), lastSignedIn: new Date() }).where(eq(users.id, existing.id));
    return getUserByOpenId(existing.openId);
  }
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const user = { openId: localOpenId(email), email, name: input.name ?? email.split("@")[0], passwordHash, loginMethod: "password", role: input.role ?? "user", username };
  await db.insert(users).values(user);
  return getUserByOpenId(user.openId);
}
export async function updateLastSignedIn(userId: number) { const db = await getDb(); if (!db) return; await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, userId)); }

export async function listPublishedProducts() { const db = await getDb(); if (!db) return []; return db.select({ id: products.id, slug: products.slug, title: products.title, language: products.language, description: products.description, priceCents: products.priceCents, currency: products.currency, coverUrl: products.coverUrl, pages: products.pages, published: products.published }).from(products).where(eq(products.published, 1)).orderBy(desc(products.createdAt)); }
export async function listAllProducts() { const db = await getDb(); if (!db) return []; return db.select().from(products).orderBy(desc(products.createdAt)); }
export async function createProduct(product: InsertProduct) { const db = await getDb(); if (!db) throw new Error("Database is not configured"); await db.insert(products).values(product); const result = await db.select().from(products).where(eq(products.slug, product.slug)).limit(1); return result[0]; }
export async function getProductById(productId: number) { const db = await getDb(); if (!db) return undefined; const result = await db.select().from(products).where(eq(products.id, productId)).limit(1); return result[0]; }
export async function listUserPurchases(userId: number) { const db = await getDb(); if (!db) return []; return db.select({ id: purchases.id, status: purchases.status, createdAt: purchases.createdAt, productId: products.id, slug: products.slug, title: products.title, language: products.language, coverUrl: products.coverUrl, fileName: products.fileName, pages: products.pages }).from(purchases).innerJoin(products, eq(purchases.productId, products.id)).where(and(eq(purchases.userId, userId), eq(purchases.status, "paid"))).orderBy(desc(purchases.createdAt)); }
export async function hasPaidPurchase(userId: number, productId: number) { const db = await getDb(); if (!db) return false; const result = await db.select({ id: purchases.id }).from(purchases).where(and(eq(purchases.userId, userId), eq(purchases.productId, productId), eq(purchases.status, "paid"))).limit(1); return result.length > 0; }
export async function createPurchase(purchase: InsertPurchase) { const db = await getDb(); if (!db) throw new Error("Database is not configured"); await db.insert(purchases).values(purchase); return purchase; }
export async function recordPaidPurchase(input: { userId: number; productId: number; externalOrderId?: string; paymentProvider?: string }) { const db = await getDb(); if (!db) throw new Error("Database is not configured"); if (input.externalOrderId) { const existing = await db.select({ id: purchases.id }).from(purchases).where(eq(purchases.externalOrderId, input.externalOrderId)).limit(1); if (existing.length) return existing[0]; } await db.insert(purchases).values({ userId: input.userId, productId: input.productId, externalOrderId: input.externalOrderId, paymentProvider: input.paymentProvider ?? "paypal", status: "paid" }); const result = await db.select({ id: purchases.id }).from(purchases).where(and(eq(purchases.userId, input.userId), eq(purchases.productId, input.productId), eq(purchases.status, "paid"))).orderBy(desc(purchases.createdAt)).limit(1); return result[0]; }

export async function savePaymentVault(input: { userId: number; provider: string; vaultToken: string; brand?: string; last4?: string }) { const db = await getDb(); if (!db) throw new Error("Database is not configured"); await db.insert(savedPaymentMethods).values({ userId: input.userId, provider: input.provider, vaultToken: input.vaultToken, brand: input.brand, last4: input.last4 }); }
export async function listSavedPaymentMethods(userId: number) { const db = await getDb(); if (!db) return []; return db.select({ id: savedPaymentMethods.id, provider: savedPaymentMethods.provider, brand: savedPaymentMethods.brand, last4: savedPaymentMethods.last4, consentedAt: savedPaymentMethods.consentedAt }).from(savedPaymentMethods).where(eq(savedPaymentMethods.userId, userId)).orderBy(desc(savedPaymentMethods.createdAt)); }

export async function listProductReviews(productId: number) { const db = await getDb(); if (!db) return []; return db.select({ id: reviews.id, rating: reviews.rating, title: reviews.title, body: reviews.body, createdAt: reviews.createdAt, userName: users.name }).from(reviews).innerJoin(users, eq(reviews.userId, users.id)).where(and(eq(reviews.productId, productId), eq(reviews.status, "published"))).orderBy(desc(reviews.createdAt)); }
export async function getUserReview(userId: number, productId: number) { const db = await getDb(); if (!db) return undefined; const result = await db.select().from(reviews).where(and(eq(reviews.userId, userId), eq(reviews.productId, productId))).limit(1); return result[0]; }
export async function upsertReview(input: InsertReview) { const db = await getDb(); if (!db) throw new Error("Database is not configured"); await db.insert(reviews).values(input).onDuplicateKeyUpdate({ set: { rating: input.rating, title: input.title, body: input.body, status: "published", updatedAt: new Date() } }); return getUserReview(input.userId, input.productId); }

export async function getAnalytics() {
  const db = await getDb();
  if (!db) return { totalSalesCents: 0, paidOrders: 0, customers: 0, reviews: 0, topProducts: [] as Array<{ productId: number; title: string; coverUrl: string; orders: number; salesCents: number }> };
  const [summary, customers, reviewCount, topProducts] = await Promise.all([
    db.select({ totalSalesCents: sum(products.priceCents), paidOrders: count() }).from(purchases).innerJoin(products, eq(purchases.productId, products.id)).where(eq(purchases.status, "paid")),
    db.select({ value: sql<number>`count(distinct ${purchases.userId})` }).from(purchases).where(eq(purchases.status, "paid")),
    db.select({ value: count() }).from(reviews).where(eq(reviews.status, "published")),
    db.select({ productId: products.id, title: products.title, coverUrl: products.coverUrl, orders: count(), salesCents: sum(products.priceCents) }).from(purchases).innerJoin(products, eq(purchases.productId, products.id)).where(eq(purchases.status, "paid")).groupBy(products.id, products.title, products.coverUrl).orderBy(desc(count())).limit(5),
  ]);
  return { totalSalesCents: Number(summary[0]?.totalSalesCents ?? 0), paidOrders: Number(summary[0]?.paidOrders ?? 0), customers: Number(customers[0]?.value ?? 0), reviews: Number(reviewCount[0]?.value ?? 0), topProducts: topProducts.map((item) => ({ ...item, orders: Number(item.orders), salesCents: Number(item.salesCents ?? 0) })) };
}
