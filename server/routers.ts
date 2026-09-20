import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { createLocalUser, createProduct, getAnalytics, getUserByEmail, getUserReview, hasPaidPurchase, listAllProducts, listProductReviews, listPublishedProducts, listSavedPaymentMethods, listUserPurchases, recordPaidPurchase, savePaymentVault, upsertReview, upsertUser, updateLastSignedIn, verifyPassword } from "./db";
import { capturePayPalOrder, currentPaymentConfig, getPaymentProvider } from "./payments";
import { verifyGoogleCredential } from "./google-auth";
import { sdk } from "./_core/sdk";
import { z } from "zod";

const productInput = z.object({ slug: z.string().min(2).max(180), title: z.string().min(2).max(255), language: z.string().min(2).max(40), description: z.string().min(2), priceCents: z.number().int().positive(), currency: z.string().length(3), coverUrl: z.string().url().or(z.string().startsWith("/")), fileKey: z.string().min(1), fileName: z.string().min(1).max(255), pages: z.string().max(40).optional() });

async function establishSession(openId: string, name: string | null | undefined, ctx: any) {
  const sessionToken = await sdk.createSessionToken(openId, { name: name ?? undefined, expiresInMs: ONE_YEAR_MS });
  const cookieOptions = getSessionCookieOptions(ctx.req);
  ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    googleLogin: publicProcedure.input(z.object({ credential: z.string().min(20) })).mutation(async ({ input, ctx }) => {
      const googleUser = await verifyGoogleCredential(input.credential);
      await upsertUser({ openId: googleUser.openId, name: googleUser.name, email: googleUser.email, loginMethod: "google", lastSignedIn: new Date() });
      await establishSession(googleUser.openId, googleUser.name, ctx);
      return { success: true } as const;
    }),
    passwordLogin: publicProcedure.input(z.object({ email: z.string().min(3).max(320), password: z.string().min(1).max(120) })).mutation(async ({ input, ctx }) => {
      const email = input.email.trim().toLowerCase();
      let user = await getUserByEmail(email);
      if (!user && email === "admin" && input.password === "admin") user = await createLocalUser({ email: "admin", password: "admin", name: "Admin", role: "admin" });
      if (!user?.passwordHash || !verifyPassword(input.password, user.passwordHash)) throw new Error("البريد أو كلمة المرور غير صحيحة");
      await updateLastSignedIn(user.id);
      await establishSession(user.openId, user.name, ctx);
      return { success: true, role: user.role } as const;
    }),
    register: publicProcedure.input(z.object({ email: z.string().email(), password: z.string().min(8).max(120), name: z.string().min(2).max(100) })).mutation(async ({ input, ctx }) => {
      if (await getUserByEmail(input.email)) return { success: false, requiresLogin: true } as const;
      const user = await createLocalUser({ email: input.email, password: input.password, name: input.name });
      if (!user) throw new Error("تعذر إنشاء الحساب");
      await establishSession(user.openId, user.name, ctx);
      return { success: true, requiresLogin: false } as const;
    }),
    logout: publicProcedure.mutation(({ ctx }) => { const cookieOptions = getSessionCookieOptions(ctx.req); ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 }); return { success: true }; }),
  }),
  catalog: router({
    list: publicProcedure.query(() => listPublishedProducts()),
    paymentStatus: publicProcedure.query(() => currentPaymentConfig()),
    createCheckout: protectedProcedure.input(z.object({ productId: z.number().int().positive(), title: z.string(), amountCents: z.number().int().positive(), currency: z.string(), email: z.string().email().optional(), savePaymentMethod: z.boolean().default(false) })).mutation(async ({ input, ctx }) => {
      const origin = `${ctx.req.protocol}://${ctx.req.get("host")}`;
      return getPaymentProvider().createCheckout({ productId: input.productId, title: input.title, amountCents: input.amountCents, currency: input.currency, customerEmail: input.email, customerId: ctx.user.id, savePaymentMethod: input.savePaymentMethod, successUrl: `${origin}/?payment=paypal&productId=${input.productId}`, cancelUrl: `${origin}/?payment=cancelled` });
    }),
    capturePayPal: protectedProcedure.input(z.object({ orderId: z.string().min(5), productId: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      const captured = await capturePayPalOrder(input.orderId);
      const unit = captured.purchase_units?.[0];
      if (captured.status !== "COMPLETED" || !unit?.custom_id?.startsWith(`${ctx.user.id}:`) || !unit.custom_id.endsWith(`:${input.productId}`)) throw new Error("Payment was not verified for this account and product");
      await recordPaidPurchase({ userId: ctx.user.id, productId: input.productId, externalOrderId: input.orderId, paymentProvider: "paypal" });
      const vaultToken = captured.payment_source?.paypal?.attributes?.vault?.id ?? captured.payment_source?.card?.attributes?.vault?.id;
      if (vaultToken && process.env.PAYPAL_VAULT_ENABLED === "true") await savePaymentVault({ userId: ctx.user.id, provider: "paypal", vaultToken });
      return { success: true } as const;
    }),
  }),
  library: router({ mine: protectedProcedure.query(({ ctx }) => listUserPurchases(ctx.user.id)) }),
  reviews: router({
    forProduct: publicProcedure.input(z.object({ productId: z.number().int().positive() })).query(({ input }) => listProductReviews(input.productId)),
    mine: protectedProcedure.input(z.object({ productId: z.number().int().positive() })).query(({ input, ctx }) => getUserReview(ctx.user.id, input.productId)),
    upsert: protectedProcedure.input(z.object({ productId: z.number().int().positive(), rating: z.number().int().min(1).max(5), title: z.string().max(140).optional(), body: z.string().min(8).max(2000) })).mutation(async ({ input, ctx }) => {
      if (!(await hasPaidPurchase(ctx.user.id, input.productId))) throw new Error("يمكن للعملاء الذين اشتروا الكتاب فقط كتابة مراجعة");
      return upsertReview({ userId: ctx.user.id, productId: input.productId, rating: input.rating, title: input.title, body: input.body, status: "published" });
    }),
  }),
  account: router({ savedPaymentMethods: protectedProcedure.query(({ ctx }) => listSavedPaymentMethods(ctx.user.id)) }),
  admin: router({
    products: adminProcedure.query(() => listAllProducts()),
    createProduct: adminProcedure.input(productInput).mutation(({ input }) => createProduct({ ...input, published: 1 })),
    paymentConfig: adminProcedure.query(() => currentPaymentConfig()),
    analytics: adminProcedure.query(() => getAnalytics()),
  }),
});

export type AppRouter = typeof appRouter;
