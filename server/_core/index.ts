import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { getProductById, hasPaidPurchase, recordPaidPurchase } from "../db";
import { getPaymentProvider, verifyPayPalWebhook } from "../payments";
import { storageGetSignedUrl } from "../storage";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.post("/api/payments/lemonsqueezy/webhook", express.raw({ type: "application/json" }), async (req, res) => {
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "";
    const signature = req.header("X-Signature");
    if (!getPaymentProvider().verifyWebhook(rawBody, signature)) {
      res.status(401).json({ error: "Invalid webhook signature" });
      return;
    }
    try {
      const payload = JSON.parse(rawBody) as { meta?: { event_name?: string; custom_data?: { productId?: string; userId?: string } }; data?: { id?: string } };
      const custom = payload.meta?.custom_data;
      if (payload.meta?.event_name === "order_created" && custom?.productId && custom?.userId) {
        await recordPaidPurchase({ userId: Number(custom.userId), productId: Number(custom.productId), externalOrderId: payload.data?.id });
      }
      res.status(200).json({ received: true });
    } catch (error) {
      console.error("[Payments] Webhook processing failed:", error);
      res.status(400).json({ error: "Invalid webhook payload" });
    }
  });
  app.post("/api/payments/paypal/webhook", express.raw({ type: "application/json" }), async (req, res) => {
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "";
    const verified = await verifyPayPalWebhook(rawBody, { transmissionId: req.header("paypal-transmission-id") ?? undefined, transmissionTime: req.header("paypal-transmission-time") ?? undefined, certUrl: req.header("paypal-cert-url") ?? undefined, authAlgo: req.header("paypal-auth-algo") ?? undefined, transmissionSig: req.header("paypal-transmission-sig") ?? undefined });
    if (!verified) { res.status(401).json({ error: "Invalid PayPal webhook" }); return; }
    try {
      const payload = JSON.parse(rawBody) as { event_type?: string; resource?: { id?: string; custom_id?: string; purchase_units?: Array<{ custom_id?: string }> } };
      const customId = payload.resource?.custom_id ?? payload.resource?.purchase_units?.[0]?.custom_id;
      if ((payload.event_type === "CHECKOUT.ORDER.COMPLETED" || payload.event_type === "PAYMENT.CAPTURE.COMPLETED") && customId) {
        const [userId, productId] = customId.split(":").map(Number);
        if (Number.isInteger(userId) && Number.isInteger(productId)) await recordPaidPurchase({ userId, productId, externalOrderId: payload.resource?.id, paymentProvider: "paypal" });
      }
      res.status(200).json({ received: true });
    } catch (error) { console.error("[Payments] PayPal webhook processing failed:", error); res.status(400).json({ error: "Invalid PayPal payload" }); }
  });
  app.get("/api/library/:productId/download", async (req, res) => {
    try {
      const context = await createContext({ req, res } as any);
      if (!context.user) { res.status(401).json({ error: "Login required" }); return; }
      const productId = Number(req.params.productId);
      const product = await getProductById(productId);
      if (!product || !(await hasPaidPurchase(context.user.id, productId))) { res.status(403).json({ error: "Purchase required" }); return; }
      const signedUrl = await storageGetSignedUrl(product.fileKey);
      res.redirect(302, signedUrl);
    } catch (error) {
      console.error("[Library] Protected download failed:", error);
      res.status(500).json({ error: "Download unavailable" });
    }
  });
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
