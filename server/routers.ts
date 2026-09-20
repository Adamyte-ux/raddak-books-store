import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { createProduct, listAllProducts, listPublishedProducts, listUserPurchases } from "./db";
import { getPaymentProvider, paymentProviderConfig } from "./payments";
import { z } from "zod";

const productInput = z.object({ slug: z.string().min(2).max(180), title: z.string().min(2).max(255), language: z.string().min(2).max(40), description: z.string().min(2), priceCents: z.number().int().positive(), currency: z.string().length(3), coverUrl: z.string().url().or(z.string().startsWith("/")), fileKey: z.string().min(1), fileName: z.string().min(1).max(255), pages: z.string().max(40).optional() });

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => { const cookieOptions = getSessionCookieOptions(ctx.req); ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 }); return { success: true } as const; }),
  }),
  catalog: router({
    list: publicProcedure.query(() => listPublishedProducts()),
    paymentStatus: publicProcedure.query(() => paymentProviderConfig()),
    createCheckout: protectedProcedure.input(z.object({ productId: z.number().int().positive(), title: z.string(), amountCents: z.number().int().positive(), currency: z.string(), email: z.string().email().optional() })).mutation(async ({ input, ctx }) => getPaymentProvider().createCheckout({ productId: input.productId, title: input.title, amountCents: input.amountCents, currency: input.currency, customerEmail: input.email, customerId: ctx.user.id, successUrl: "/library?payment=success", cancelUrl: "/?payment=cancelled" })),
  }),
  library: router({ mine: protectedProcedure.query(({ ctx }) => listUserPurchases(ctx.user.id)) }),
  admin: router({
    products: adminProcedure.query(() => listAllProducts()),
    createProduct: adminProcedure.input(productInput).mutation(({ input }) => createProduct({ ...input, published: 1 })),
    paymentConfig: adminProcedure.query(() => paymentProviderConfig()),
  }),
});

export type AppRouter = typeof appRouter;
