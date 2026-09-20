import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import {
  ArrowLeft,
  ArrowUpLeft,
  BookOpen,
  BarChart3,
  Check,
  ChevronLeft,
  CircleHelp,
  Download,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LockKeyhole,
  LogIn,
  Mail,
  Menu,
  MessageCircle,
  PackagePlus,
  PanelRight,
  PlayCircle,
  Plus,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Star,
  TrendingUp,
  Upload,
  UserCircle,
  Users,
  X,
  KeyRound,
} from "lucide-react";

type Product = {
  id: string;
  title: string;
  language: string;
  price: string;
  oldPrice?: string;
  description: string;
  cover: string;
  badge?: string;
  format: string;
  pages: string;
  rating: string;
};

const covers = {
  arabic: "/manus-storage/raddak-arabic-cover_ff21579a.png",
  english: "/manus-storage/raddak-english-cover_56f6ac03.png",
};

const initialProducts: Product[] = [
  {
    id: "arabic-guide",
    title: "دليل أتمتة خدمة العملاء",
    language: "النسخة العربية",
    price: "5.00 د.أ",
    oldPrice: "7.00 د.أ",
    description:
      "دليل عملي يساعدك على تنظيم محادثات العملاء، إعداد الردود الذكية، وتحويل الاستفسارات إلى مبيعات وحجوزات.",
    cover: covers.arabic,
    badge: "الأكثر طلبًا",
    format: "PDF",
    pages: "15 صفحة",
    rating: "4.9",
  },
  {
    id: "english-guide",
    title: "Customer Service Automation Guide",
    language: "English edition",
    price: "$5.00",
    description:
      "A practical guide to faster replies, organized conversations, and a smarter customer-service workflow.",
    cover: covers.english,
    badge: "English",
    format: "PDF",
    pages: "14 pages",
    rating: "4.8",
  },
];

type View = "store" | "library" | "admin";

export default function Home() {
  const [view, setView] = useState<View>("store");
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [purchased, setPurchased] = useState<string[]>([]);
  const [selected, setSelected] = useState<Product | null>(null);
  const [checkoutProduct, setCheckoutProduct] = useState<Product | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [showLogin, setShowLogin] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const canManage = user?.role === "admin";
  const catalogQuery = trpc.catalog.list.useQuery(undefined, { retry: false });
  const libraryQuery = trpc.library.mine.useQuery(undefined, { enabled: isAuthenticated, retry: false });
  const adminProductsQuery = trpc.admin.products.useQuery(undefined, { enabled: canManage, retry: false });
  const analyticsQuery = trpc.admin.analytics.useQuery(undefined, { enabled: canManage, retry: false });
  const createProductMutation = trpc.admin.createProduct.useMutation();
  const paymentStatusQuery = trpc.catalog.paymentStatus.useQuery(undefined, { retry: false });
  const createCheckoutMutation = trpc.catalog.createCheckout.useMutation({ onSuccess: (result) => { window.location.href = result.checkoutUrl; }, onError: (error) => toast(error.message || "تعذر بدء الدفع") });
  const capturePayPalMutation = trpc.catalog.capturePayPal.useMutation({ onSuccess: () => { const productId = new URLSearchParams(window.location.search).get("productId"); if (productId) setPurchased((items) => items.includes(productId) ? items : [...items, productId]); window.history.replaceState({}, "", window.location.pathname); toast("تم تأكيد الدفع وإضافة الكتاب إلى مشترياتك"); }, onError: () => toast("لم يتم تأكيد الدفع بعد") });
  const requestLogin = () => setShowLogin(true);

  useEffect(() => {
    if (!libraryQuery.data) return;
    setPurchased(libraryQuery.data.map((item) => String(item.productId)));
  }, [libraryQuery.data]);

  useEffect(() => {
    if (view === "admin" && !canManage) setView("store");
  }, [canManage, view]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("token");
    const productId = Number(params.get("productId"));
    if (isAuthenticated && orderId && Number.isInteger(productId) && productId > 0 && !capturePayPalMutation.isPending) capturePayPalMutation.mutate({ orderId, productId });
  }, [isAuthenticated]);

  useEffect(() => {
    if (!catalogQuery.data?.length) return;
    setProducts(catalogQuery.data.map((product) => ({
      id: String(product.id), title: product.title, language: product.language === "ar" ? "النسخة العربية" : product.language,
      price: `${(product.priceCents / 100).toFixed(2)} ${product.currency}`, description: product.description,
      cover: product.coverUrl, format: "PDF", pages: product.pages ?? "ملف رقمي", rating: "جديد",
    })));
  }, [catalogQuery.data]);

  const visibleProducts = useMemo(
    () =>
      products.filter((product) =>
        `${product.title} ${product.language}`.toLowerCase().includes(searchTerm.toLowerCase()),
      ),
    [products, searchTerm],
  );

  const go = (nextView: View) => {
    if (nextView === "admin" && !canManage) {
      requestLogin();
      return;
    }
    setView(nextView);
    setMobileMenu(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toast = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 3200);
  };

  const buy = (product: Product) => {
    if (!isAuthenticated) { requestLogin(); return; }
    setCheckoutProduct(product);
    setSelected(null);
  };

  const completePurchase = () => {
    if (!checkoutProduct) return;
    if (!purchased.includes(checkoutProduct.id)) {
      setPurchased((items) => [...items, checkoutProduct.id]);
    }
    setCheckoutProduct(null);
    setView("library");
    toast("تمت إضافة المنتج إلى مشترياتك — هذه عملية دفع تجريبية");
  };

  const startPayment = (savePaymentMethod = false) => {
    if (!checkoutProduct) return;
    const productId = Number(checkoutProduct.id);
    const amountCents = Math.round(Number(checkoutProduct.price.replace(/[^0-9.]/g, "")) * 100);
    if (!Number.isInteger(productId) || !amountCents) return;
    createCheckoutMutation.mutate({ productId, title: checkoutProduct.title, amountCents, currency: checkoutProduct.price.includes("$") ? "USD" : "JOD", email: user?.email ?? undefined, savePaymentMethod });
  };

  const addProduct = (product: Product) => {
    setProducts((items) => [...items, product]);
    createProductMutation.mutate({
      slug: product.id,
      title: product.title,
      language: "ar",
      description: product.description,
      priceCents: Math.round(Number(product.price.replace(/[^0-9.]/g, "")) * 100) || 500,
      currency: "JOD",
      coverUrl: product.cover,
      fileKey: product.cover.replace("/manus-storage/", ""),
      fileName: `${product.id}.pdf`,
      pages: product.pages,
    });
    setShowAdd(false);
    toast("تمت إضافة المنتج — سيظهر بعد حفظه في قاعدة البيانات");
  };

  return (
    <div className="app-shell" dir="rtl">
      <div className="announcement-bar"><span><Sparkles size={13} /> Raddak / Digital knowledge for ambitious builders</span><span className="announcement-status"><i /> شحن رقمي فوري حول العالم</span></div>
      <header className="site-header">
        <div className="container header-inner">
          <button className="brand" onClick={() => go("store")} aria-label="العودة للرئيسية">
            <span className="brand-mark"><span>↗</span></span>
            <span><strong>ردّك</strong><small>Raddak digital books</small></span>
          </button>
          <button className="mobile-menu-button" onClick={() => setMobileMenu((open) => !open)} aria-label="فتح القائمة"><Menu size={21} /></button>
          <nav className={`main-nav ${mobileMenu ? "is-open" : ""}`}>
            <button className={view === "store" ? "active" : ""} onClick={() => go("store")}>المتجر</button>
            <button onClick={() => document.getElementById("why-raddak")?.scrollIntoView({ behavior: "smooth" })}>لماذا ردّك؟</button>
            <button className={view === "library" ? "active" : ""} onClick={() => isAuthenticated ? go("library") : requestLogin()}><ShoppingBag size={16} /> مشترياتي <span className="nav-count">{isAuthenticated ? purchased.length : ""}</span></button>
            {canManage && <button className={view === "admin" ? "active" : ""} onClick={() => go("admin")}><LayoutDashboard size={16} /> لوحة الإدارة</button>}
            {!isAuthenticated && <button className="mobile-login-action" onClick={() => { setMobileMenu(false); requestLogin(); }}><LogIn size={16} /> تسجيل الدخول</button>}
          </nav>
          <div className="header-actions">
            <button className="icon-button" aria-label="مساعدة"><CircleHelp size={18} /></button>
            {isAuthenticated ? <button className="avatar" onClick={() => void logout()} title="تسجيل الخروج">{(user?.name || "م").slice(0, 1)}</button> : <button className="google-header-button" onClick={requestLogin}><span className="google-g">G</span> تسجيل الدخول</button>}
          </div>
        </div>
      </header>

      <main>
        {view === "store" && (
            <StoreView
            products={visibleProducts}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            onSelect={setSelected}
            onBuy={buy}
            onLibrary={() => go("library")}
          />
        )}
        {view === "library" && (
          isAuthenticated ? <LibraryView products={products.filter((product) => purchased.includes(product.id))} onSelect={setSelected} onStore={() => go("store")} /> : <LoginView onLogin={requestLogin} />
        )}
        {view === "admin" && canManage && (
            <AdminView products={adminProductsQuery.data?.length ? adminProductsQuery.data.map((product) => ({ id: String(product.id), title: product.title, language: product.language, price: `${(product.priceCents / 100).toFixed(2)} ${product.currency}`, description: product.description, cover: product.coverUrl, format: "PDF", pages: product.pages ?? "ملف رقمي", rating: "جديد" })) : products} analytics={analyticsQuery.data} onAdd={() => setShowAdd(true)} onStore={() => go("store")} />
        )}
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand"><span className="brand-mark small-mark"><span>↗</span></span><strong>ردّك</strong><span>كتب رقمية عملية لأعمال أذكى</span></div>
          <div className="footer-links"><button onClick={() => toast("صفحة الأسئلة الشائعة قيد التجهيز")}>الأسئلة الشائعة</button><button onClick={() => toast("سياسة الاسترجاع قيد التجهيز")}>سياسة الاسترجاع</button><button onClick={() => toast("تواصل معنا عبر إنستغرام")}>تواصل معنا</button></div>
          <span className="footer-note">© 2026 Raddak</span>
        </div>
      </footer>

      {selected && <ProductModal product={selected} isPurchased={purchased.includes(selected.id)} isAuthenticated={isAuthenticated} onLogin={requestLogin} onClose={() => setSelected(null)} onBuy={buy} onLibrary={() => { setSelected(null); go("library"); }} />}
      {checkoutProduct && <CheckoutModal product={checkoutProduct} configured={Boolean(paymentStatusQuery.data?.configured)} onClose={() => setCheckoutProduct(null)} onPay={startPayment} />}
      {showLogin && <LoginModal onClose={() => setShowLogin(false)} />}
      {showAdd && <AddProductModal onClose={() => setShowAdd(false)} onAdd={addProduct} />}
      {notice && <div className="toast"><Check size={17} /> {notice}</div>}
    </div>
  );
}

function StoreView({ products, searchTerm, setSearchTerm, onSelect, onBuy, onLibrary }: { products: Product[]; searchTerm: string; setSearchTerm: (value: string) => void; onSelect: (product: Product) => void; onBuy: (product: Product) => void; onLibrary: () => void }) {
  return (
    <>
      <section className="hero-section">
        <div className="container hero-grid">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> Raddak digital knowledge house</div>
            <h1>أفكار أوضح.<br /><span>أعمال أذكى.</span></h1>
            <p>كتب رقمية منتقاة لأصحاب المشاريع الذين يريدون أن يردّوا أسرع، يبيعوا بذكاء، ويبنون أنظمة تكبر معهم.</p>
            <div className="hero-buttons"><button className="primary-button hero-cta" onClick={() => document.getElementById("products")?.scrollIntoView({ behavior: "smooth" })}>استكشف المجموعة <ArrowLeft size={18} /></button><button className="ghost-button" onClick={onLibrary}>مكتبتك الخاصة <ShoppingBag size={17} /></button></div>
            <div className="hero-proof"><div className="avatars"><span>ر</span><span>س</span><span>م</span></div><div><strong>مختصر، عملي، قابل للتطبيق</strong><small>مصمم بعقلية عالمية وبروح عربية</small></div></div>
            <div className="hero-stats"><div><strong>02</strong><span>إصدارات جاهزة</span></div><div><strong>24/7</strong><span>وصول لمكتبتك</span></div><div><strong>PDF</strong><span>تنزيل فوري</span></div></div>
          </div>
          <div className="hero-visual">
            <div className="glow-orb orb-one" /><div className="glow-orb orb-two" />
            <div className="floating-card card-top"><span className="mini-icon cyan"><Check size={15} /></span><span><b>رد أسرع</b><small>تواصل أفضل</small></span></div>
            <div className="book-stack"><div className="book-shadow" /><img src={covers.arabic} alt="غلاف دليل أتمتة خدمة العملاء" /><span className="book-chip">EDITORIAL 01 · PDF</span></div>
            <div className="floating-card card-bottom"><span className="mini-icon coral"><TrendingUp size={15} /></span><span><b>مبيعات أكثر</b><small>نظام قابل للتطبيق</small></span></div>
          </div>
        </div>
      </section>

      <section className="benefit-strip" id="why-raddak"><div className="container benefits"><Benefit icon={<LockKeyhole />} title="مكتبتك، أينما كنت" text="وصول خاص وآمن من أي جهاز" /><Benefit icon={<BookOpen />} title="أفكار بدون ضجيج" text="محتوى مركز يحترم وقتك" /><Benefit icon={<PlayCircle />} title="من القراءة إلى الفعل" text="خطوات وقوالب تبدأ بها اليوم" /></div></section>

      <section className="products-section" id="products">
        <div className="container">
          <div className="section-heading"><div><span className="section-kicker">THE COLLECTION · 01</span><h2>مختارات تبني <span>زخمك</span></h2><p>لا مزيد من المحتوى المكرر. خذ الفكرة، طبّقها، وشاهد الفرق.</p></div><div className="search-box"><Search size={18} /><input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="ابحث في المجموعة..." /></div></div>
          <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} onSelect={onSelect} onBuy={onBuy} />)}</div>
          {products.length === 0 && <div className="empty-state"><Search size={28} /><h3>لا توجد نتائج</h3><p>جرّب كلمة بحث مختلفة.</p></div>}
        </div>
      </section>
      <section className="social-proof"><div className="container proof-card"><div className="quote-mark">“</div><div><p>الكتاب مصمم ليعطيك خريطة طريق عملية بدل الكلام النظري. افتح، طبّق، وطوّر طريقة ردّك.</p><span>— فريق ردّك</span></div><div className="proof-stars"><span>★★★★★</span><small>تجربة أولى موثوقة</small></div></div></section>
    </>
  );
}

function Benefit({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) { return <div className="benefit"><span className="benefit-icon">{icon}</span><span><b>{title}</b><small>{text}</small></span></div>; }

function ProductCard({ product, onSelect, onBuy }: { product: Product; onSelect: (product: Product) => void; onBuy: (product: Product) => void }) {
  return <article className="product-card"><div className="product-cover-wrap"><img src={product.cover} alt={product.title} /><span className="product-badge">{product.badge || "DIGITAL EDITION"}</span><button className="cover-view" onClick={() => onSelect(product)} aria-label={`عرض ${product.title}`}><ExternalLink size={16} /></button></div><div className="product-card-body"><div className="product-meta"><span>{product.language}</span><span><Star size={13} fill="currentColor" /> {product.rating}</span></div><div className="edition-label">{product.format} · {product.pages}</div><h3>{product.title}</h3><p>{product.description}</p><div className="product-bottom"><div><strong>{product.price}</strong>{product.oldPrice && <del>{product.oldPrice}</del>}</div><div className="product-actions"><button className="small-button" onClick={() => onSelect(product)}>استكشف <ChevronLeft size={15} /></button><button className="buy-button" onClick={() => onBuy(product)}>احصل عليه <ShoppingBag size={15} /></button></div></div></div></article>;
}

function LoginView({ onLogin }: { onLogin: () => void }) {
  return <section className="page-section"><div className="container empty-state login-state"><span className="login-lock"><LockKeyhole size={26} /></span><span className="section-kicker">منطقة العملاء</span><h1>سجّل دخولك للوصول إلى مشترياتك</h1><p>كل عميل يرى كتبه التي اشتراها فقط، بينما تبقى لوحة الإدارة خاصة بصاحب المتجر.</p><button className="primary-button" onClick={onLogin}>تسجيل الدخول الآمن <ArrowLeft size={17} /></button></div></section>;
}

function LoginModal({ onClose }: { onClose: () => void }) {
  return <ModalShell onClose={onClose}><div className="login-modal"><div className="checkout-icon"><LockKeyhole size={22} /></div><span className="section-kicker">دخول آمن</span><h2>أهلًا بك في ردّك</h2><p>ادخل إلى مكتبتك الخاصة، أو استخدم Google للوصول السريع.</p><GoogleLoginButton /><div className="login-divider"><span>أو بالبريد الإلكتروني</span></div><EmailPasswordForm /><button className="text-button" onClick={onClose}>العودة</button></div></ModalShell>;
}

function EmailPasswordForm() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const loginMutation = trpc.auth.passwordLogin.useMutation({ onSuccess: () => window.location.reload(), onError: (err) => setError(err.message) });
  const registerMutation = trpc.auth.register.useMutation({ onSuccess: (result) => { if (result.requiresLogin) { setMode("login"); setPassword(""); setError("هذا البريد مسجل مسبقًا. سجّل الدخول بدلًا من إنشاء حساب جديد."); return; } window.location.reload(); }, onError: (err) => setError(err.message) });
  const pending = loginMutation.isPending || registerMutation.isPending;
  const submit = (event: React.FormEvent) => { event.preventDefault(); setError(null); if (mode === "login") loginMutation.mutate({ email, password }); else registerMutation.mutate({ email, password, name }); };
  return <div className="password-form"><div className="auth-tabs"><button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>تسجيل الدخول</button><button className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>حساب جديد</button></div><form onSubmit={submit}>{mode === "register" && <label><span>الاسم</span><div className="field-shell"><UserCircle size={16} /><input value={name} onChange={(event) => setName(event.target.value)} placeholder="اسمك" required /></div></label>}<label><span>البريد أو اسم المستخدم</span><div className="field-shell"><Mail size={16} /><input value={email} onChange={(event) => setEmail(event.target.value)} placeholder={mode === "login" ? "admin أو بريدك" : "you@example.com"} required /></div></label><label><span>كلمة المرور</span><div className="field-shell"><KeyRound size={16} /><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={mode === "login" ? "كلمة المرور" : "8 أحرف على الأقل"} minLength={mode === "register" ? 8 : 1} required /></div></label>{mode === "login" && <small className="demo-hint">للدخول الأولي للمدير: <b>admin</b> / <b>admin</b> — غيّرها قبل الإطلاق.</small>}{error && <div className="form-error">{error}</div>}<button className="primary-button full-width" type="submit" disabled={pending}>{pending ? "جارٍ التحقق..." : mode === "login" ? <><LogIn size={16} /> دخول بالبريد</> : "إنشاء الحساب"}</button></form></div>;
}

function GoogleLoginButton() {
  const containerRef = useRef<HTMLDivElement>(null);
  const loginMutation = trpc.auth.googleLogin.useMutation({ onSuccess: () => window.location.reload() });
  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
    if (!clientId) return;
    let attempts = 0;
    const render = () => {
      const google = (window as unknown as { google?: { accounts?: { id?: { initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void; renderButton: (element: HTMLElement, options: Record<string, unknown>) => void } } } }).google;
      if (!google?.accounts?.id || !containerRef.current) { if (attempts++ < 20) window.setTimeout(render, 250); return; }
      google.accounts.id.initialize({ client_id: clientId, callback: (response) => loginMutation.mutate({ credential: response.credential }) });
      containerRef.current.replaceChildren();
      google.accounts.id.renderButton(containerRef.current, { theme: "outline", size: "large", width: 300, text: "signin_with", locale: "ar" });
    };
    render();
  }, [loginMutation]);
  if (!import.meta.env.VITE_GOOGLE_CLIENT_ID) return <div className="google-not-ready">أضف `VITE_GOOGLE_CLIENT_ID` إلى إعدادات الواجهة لتفعيل زر Google.</div>;
  return <div className="google-login-wrap"><div ref={containerRef} /><small>تسجيل الدخول محمي عبر Google</small></div>;
}

function LibraryView({ products, onSelect, onStore }: { products: Product[]; onSelect: (product: Product) => void; onStore: () => void }) {
  return <section className="page-section"><div className="container"><div className="page-heading"><div><span className="section-kicker">منطقتك الخاصة</span><h1>مشترياتي</h1><p>كل الكتب التي حصلت عليها محفوظة هنا، ويمكنك الوصول إليها في أي وقت.</p></div><button className="primary-button" onClick={onStore}>تصفح المتجر <ArrowLeft size={18} /></button></div><div className="library-banner"><div className="library-banner-icon"><LockKeyhole /></div><div><strong>محتوى خاص بك</strong><p>الملفات لا تظهر إلا داخل حساب المشتري.</p></div><span className="secure-pill"><Check size={14} /> محمي</span></div>{products.length ? <div className="library-grid">{products.map((product) => <article className="library-card" key={product.id}><img src={product.cover} alt={product.title} /><div><span className="owned-pill"><Check size={13} /> تم الشراء</span><h3>{product.title}</h3><p>{product.format} · {product.pages}</p><button className="primary-button compact" onClick={() => onSelect(product)}><BookOpen size={16} /> فتح الكتاب</button></div></article>)}</div> : <div className="empty-state"><ShoppingBag size={30} /><h3>مشترياتك فارغة</h3><p>ابدأ بكتاب عملي من متجر ردّك.</p><button className="primary-button compact" onClick={onStore}>اذهب إلى المتجر</button></div>}</div></section>;
}

type AnalyticsData = { totalSalesCents: number; paidOrders: number; customers: number; reviews: number; topProducts: Array<{ productId: number; title: string; coverUrl: string; orders: number; salesCents: number }> };
function AdminView({ products, analytics, onAdd, onStore }: { products: Product[]; analytics?: AnalyticsData; onAdd: () => void; onStore: () => void }) {
  const totalSales = `${((analytics?.totalSalesCents ?? 0) / 100).toFixed(2)} د.أ`;
  return <section className="page-section admin-page"><div className="container"><div className="page-heading"><div><span className="section-kicker">CONTROL ROOM · adminuser</span><h1>لوحة الإدارة</h1><p>أرقام حقيقية تساعدك على معرفة ما يشتريه جمهورك وما يستحق التطوير.</p></div><button className="ghost-button" onClick={onStore}><ExternalLink size={16} /> عرض المتجر</button></div><div className="stats-grid"><Stat icon={<TrendingUp />} label="إجمالي المبيعات" value={totalSales} trend="من الطلبات المدفوعة" /><Stat icon={<Users />} label="العملاء" value={String(analytics?.customers ?? 0)} trend="عملاء اشتروا فعليًا" /><Stat icon={<ShoppingBag />} label="الطلبات المدفوعة" value={String(analytics?.paidOrders ?? 0)} trend="مؤكدة عبر PayPal" /><Stat icon={<MessageCircle />} label="المراجعات" value={String(analytics?.reviews ?? 0)} trend="من العملاء المشترين" /></div><div className="admin-layout"><div className="admin-panel products-panel"><div className="panel-heading"><div><h2>المنتجات</h2><p>أضف أو عدّل المنتجات الرقمية.</p></div><button className="primary-button compact" onClick={onAdd}><Plus size={16} /> إضافة منتج</button></div><div className="admin-product-list">{products.map((product) => <div className="admin-product" key={product.id}><img src={product.cover} alt="" /><div className="admin-product-info"><strong>{product.title}</strong><small>{product.language} · {product.format} · {product.pages}</small></div><span className="status-pill"><Check size={13} /> منشور</span><button className="row-action" onClick={() => alert("هذه الوظيفة ستتصل ببيانات المنتج المحفوظة")}><ArrowUpLeft size={16} /></button></div>)}</div></div><div className="admin-panel analytics-panel"><div className="panel-heading"><div><h2><BarChart3 size={17} /> الأكثر طلبًا</h2><p>ترتيب حسب الطلبات المدفوعة</p></div><span className="live-badge"><i /> LIVE</span></div>{analytics?.topProducts.length ? <div className="top-products">{analytics.topProducts.map((item, index) => <div className="top-product" key={item.productId}><span className="rank">0{index + 1}</span><img src={item.coverUrl} alt="" /><div className="top-product-copy"><strong>{item.title}</strong><small>{item.orders} طلب · {(item.salesCents / 100).toFixed(2)} د.أ</small><span className="bar"><i style={{ width: `${Math.min(100, (item.orders / Math.max(...analytics.topProducts.map((entry) => entry.orders))) * 100)}%` }} /></span></div></div>)}</div> : <div className="analytics-empty"><BarChart3 size={24} /><span>ستظهر التحليلات هنا بعد أول عملية شراء.</span></div>}</div></div><div className="admin-panel admin-insight"><span className="panel-icon"><Sparkles size={19} /></span><div><h2>قراءة سريعة</h2><p>{analytics?.topProducts[0] ? `كتاب «${analytics.topProducts[0].title}» يقود المجموعة حاليًا. استخدم المراجعات لفهم سبب اختياره وكرر ما ينجح.` : "ابدأ ببيع أول كتاب لتظهر لك مؤشرات الطلب والمبيعات هنا."}</p></div><span className="insight-chip"><MessageCircle size={14} /> {analytics?.reviews ?? 0} مراجعة</span></div></div></section>;
}

function Stat({ icon, label, value, trend }: { icon: React.ReactNode; label: string; value: string; trend: string }) { return <div className="stat-card"><span className="stat-icon">{icon}</span><small>{label}</small><strong>{value}</strong><span className="stat-trend">{trend}</span></div>; }

function ModalShell({ children, onClose, wide = false }: { children: React.ReactNode; onClose: () => void; wide?: boolean }) { return <div className="modal-backdrop" onMouseDown={onClose}><div className={`modal-card ${wide ? "wide" : ""}`} onMouseDown={(event) => event.stopPropagation()}><button className="modal-close" onClick={onClose} aria-label="إغلاق"><X size={19} /></button>{children}</div></div>; }

function ProductModal({ product, isPurchased, isAuthenticated, onLogin, onClose, onBuy, onLibrary }: { product: Product; isPurchased: boolean; isAuthenticated: boolean; onLogin: () => void; onClose: () => void; onBuy: (product: Product) => void; onLibrary: () => void }) {
  const protectedDownload = /^\d+$/.test(product.id) ? `/api/library/${product.id}/download` : null;
  const numericProductId = Number(product.id);
  const desktopAction = isPurchased ? (protectedDownload ? <a className="primary-button full-width" href={protectedDownload}><Download size={17} /> تنزيل الكتاب</a> : <button className="primary-button full-width" onClick={onLibrary}><BookOpen size={17} /> افتح من مشترياتي</button>) : <button className="primary-button full-width" onClick={() => onBuy(product)}>احصل على الكتاب <ArrowLeft size={17} /></button>;
  const mobileAction = isPurchased ? (protectedDownload ? <a className="primary-button full-width" href={protectedDownload}><Download size={17} /> تنزيل الكتاب الآن</a> : <button className="primary-button full-width" onClick={onLibrary}><BookOpen size={17} /> افتح الكتاب</button>) : <button className="primary-button full-width" onClick={() => onBuy(product)}><ShoppingBag size={17} /> احصل على الكتاب · {product.price}</button>;
  return <ModalShell onClose={onClose} wide><div className="detail-modal"><div className="detail-cover"><img src={product.cover} alt={product.title} /></div><div className="detail-copy"><span className="product-meta"><span>{product.language}</span><span><Star size={14} fill="currentColor" /> {product.rating}</span></span><h2>{product.title}</h2><p>{product.description}</p><div className="detail-features"><span><FileText size={17} /> {product.format}</span><span><BookOpen size={17} /> {product.pages}</span><span><LockKeyhole size={17} /> وصول خاص</span></div><div className="detail-price"><strong>{product.price}</strong>{product.oldPrice && <del>{product.oldPrice}</del>}</div>{desktopAction}<small className="modal-note"><LockKeyhole size={13} /> دفع آمن وتسليم رقمي تلقائي</small><ReviewPanel productId={numericProductId} isPurchased={isPurchased} isAuthenticated={isAuthenticated} onLogin={onLogin} /></div><div className="mobile-book-bar">{mobileAction}</div></div></ModalShell>;
}

function ReviewPanel({ productId, isPurchased, isAuthenticated, onLogin }: { productId: number; isPurchased: boolean; isAuthenticated: boolean; onLogin: () => void }) {
  const validId = Number.isInteger(productId) && productId > 0;
  const reviewsQuery = trpc.reviews.forProduct.useQuery({ productId }, { enabled: validId, retry: false });
  const myReviewQuery = trpc.reviews.mine.useQuery({ productId }, { enabled: validId && isAuthenticated && isPurchased, retry: false });
  const utils = trpc.useUtils();
  const reviewMutation = trpc.reviews.upsert.useMutation({ onSuccess: () => { void utils.reviews.forProduct.invalidate({ productId }); void utils.reviews.mine.invalidate({ productId }); } });
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  useEffect(() => { if (!myReviewQuery.data) return; setRating(myReviewQuery.data.rating); setTitle(myReviewQuery.data.title ?? ""); setBody(myReviewQuery.data.body); }, [myReviewQuery.data]);
  if (!validId) return null;
  const reviews = reviewsQuery.data ?? [];
  const average = reviews.length ? (reviews.reduce((total, review) => total + review.rating, 0) / reviews.length).toFixed(1) : "—";
  return <section className="reviews-panel"><div className="reviews-heading"><div><span className="section-kicker">COMMUNITY NOTES</span><h3><MessageCircle size={17} /> آراء القرّاء</h3></div><span className="review-average"><Star size={14} fill="currentColor" /> {average} <small>({reviews.length})</small></span></div>{isAuthenticated && isPurchased ? <form className="review-form" onSubmit={(event) => { event.preventDefault(); reviewMutation.mutate({ productId, rating, title: title || undefined, body }); }}><div className="star-picker" aria-label="اختر تقييمًا">{[1, 2, 3, 4, 5].map((value) => <button type="button" key={value} className={value <= rating ? "selected" : ""} onClick={() => setRating(value)} aria-label={`${value} نجوم`}><Star size={18} fill="currentColor" /></button>)}</div><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="عنوان قصير (اختياري)" /><textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder="ما أكثر شيء أفادك في هذا الكتاب؟" rows={3} required /><button className="small-button review-submit" type="submit" disabled={reviewMutation.isPending || body.trim().length < 8}><Send size={14} /> {myReviewQuery.data ? "تحديث مراجعتك" : "نشر مراجعتك"}</button>{reviewMutation.error && <small className="form-error">{reviewMutation.error.message}</small>}</form> : <div className="review-gate">{!isAuthenticated ? <><LockKeyhole size={16} /><span>سجّل الدخول وشارك رأيك بعد القراءة.</span><button className="text-button" onClick={onLogin}>تسجيل الدخول</button></> : <><BookOpen size={16} /><span>المراجعات متاحة للعملاء الذين اشتروا الكتاب.</span></>}</div>}{reviews.length ? <div className="review-list">{reviews.slice(0, 4).map((review) => <article className="review-item" key={review.id}><div className="review-item-top"><strong>{review.userName || "قارئ ردّك"}</strong><span>{[1, 2, 3, 4, 5].map((value) => <Star key={value} size={11} fill={value <= review.rating ? "currentColor" : "none"} />)}</span></div>{review.title && <b>{review.title}</b>}<p>{review.body}</p></article>)}</div> : <div className="no-reviews">كن أول من يكتب ملاحظة عن هذا الكتاب.</div>}</section>;
}

function CheckoutModal({ product, configured, onClose, onPay }: { product: Product; configured: boolean; onClose: () => void; onPay: (savePaymentMethod: boolean) => void }) { const [savePaymentMethod, setSavePaymentMethod] = useState(false); const canPay = configured && /^\d+$/.test(product.id); return <ModalShell onClose={onClose}><div className="checkout-modal"><div className="checkout-icon"><ShoppingBag size={22} /></div><span className="section-kicker">دفع آمن</span><h2>إتمام شراء الكتاب</h2><p>اختر PayPal أو ادفع ببطاقة Visa من خلال PayPal. لا نرى رقم بطاقتك ولا نخزنه على موقعنا.</p><div className="checkout-product"><img src={product.cover} alt="" /><div><strong>{product.title}</strong><span>{product.price} · تسليم فوري بعد تأكيد الدفع</span></div></div><div className="payment-methods"><span className="payment-method active"><b>PayPal</b><small>حساب PayPal</small></span><span className="payment-method"><b>VISA</b><small>بطاقة ائتمان</small></span></div><label className="save-payment-choice"><input type="checkbox" checked={savePaymentMethod} onChange={(event) => setSavePaymentMethod(event.target.checked)} /> حفظ طريقة الدفع المشفّرة للشراء القادم عبر PayPal</label>{canPay ? <button className="primary-button full-width" onClick={() => onPay(savePaymentMethod)}>المتابعة إلى PayPal <ArrowLeft size={17} /></button> : <div className="payment-not-ready"><LockKeyhole size={17} /><span>الدفع العالمي جاهز للربط. يحتاج الموقع إلى مفاتيح PayPal من حسابك لتفعيل Visa وPayPal.</span></div>}<small className="modal-note"><LockKeyhole size={13} /> بعد الدفع المؤكد يظهر الكتاب تلقائيًا في مشترياتك.</small><button className="text-button" onClick={onClose}>العودة</button></div></ModalShell>; }

function AddProductModal({ onClose, onAdd }: { onClose: () => void; onAdd: (product: Product) => void }) { const [title, setTitle] = useState(""); const [price, setPrice] = useState("5.00 د.أ"); const [description, setDescription] = useState(""); const submit = () => { if (!title.trim()) return; onAdd({ id: `custom-${Date.now()}`, title, language: "منتج جديد", price, description: description || "وصف مختصر للمنتج الرقمي.", cover: covers.arabic, format: "PDF", pages: "ملف رقمي", rating: "جديد", badge: "جديد" }); }; return <ModalShell onClose={onClose}><div className="add-modal"><span className="checkout-icon"><PackagePlus size={22} /></span><span className="section-kicker">منتج رقمي جديد</span><h2>إضافة منتج</h2><label>اسم المنتج<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="مثال: دليل التسويق بالمحتوى" /></label><label>السعر<input value={price} onChange={(event) => setPrice(event.target.value)} placeholder="5.00 د.أ" /></label><label>الوصف<textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="اكتب وصفًا قصيرًا للمنتج..." rows={3} /></label><div className="upload-placeholder"><Upload size={18} /><span>رفع الغلاف وملف PDF <small>محاكاة في البروتوتايب</small></span></div><button className="primary-button full-width" onClick={submit} disabled={!title.trim()}>حفظ المنتج <Check size={17} /></button></div></ModalShell>; }
