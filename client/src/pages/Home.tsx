import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import {
  ArrowLeft,
  ArrowUpLeft,
  BookOpen,
  Check,
  ChevronLeft,
  CircleHelp,
  Download,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  PackagePlus,
  PanelRight,
  PlayCircle,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  TrendingUp,
  Upload,
  Users,
  X,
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
  const adminProductsQuery = trpc.admin.products.useQuery(undefined, { enabled: canManage, retry: false });
  const createProductMutation = trpc.admin.createProduct.useMutation();
  const paymentStatusQuery = trpc.catalog.paymentStatus.useQuery(undefined, { retry: false });
  const createCheckoutMutation = trpc.catalog.createCheckout.useMutation({ onSuccess: (result) => { window.location.href = result.checkoutUrl; }, onError: (error) => toast(error.message || "تعذر بدء الدفع") });
  const capturePayPalMutation = trpc.catalog.capturePayPal.useMutation({ onSuccess: () => { const productId = new URLSearchParams(window.location.search).get("productId"); if (productId) setPurchased((items) => items.includes(productId) ? items : [...items, productId]); window.history.replaceState({}, "", window.location.pathname); toast("تم تأكيد الدفع وإضافة الكتاب إلى مشترياتك"); }, onError: () => toast("لم يتم تأكيد الدفع بعد") });
  const requestLogin = () => setShowLogin(true);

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
            <AdminView products={adminProductsQuery.data?.length ? adminProductsQuery.data.map((product) => ({ id: String(product.id), title: product.title, language: product.language, price: `${(product.priceCents / 100).toFixed(2)} ${product.currency}`, description: product.description, cover: product.coverUrl, format: "PDF", pages: product.pages ?? "ملف رقمي", rating: "جديد" })) : products} onAdd={() => setShowAdd(true)} onStore={() => go("store")} />
        )}
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand"><span className="brand-mark small-mark"><span>↗</span></span><strong>ردّك</strong><span>كتب رقمية عملية لأعمال أذكى</span></div>
          <div className="footer-links"><button onClick={() => toast("صفحة الأسئلة الشائعة قيد التجهيز")}>الأسئلة الشائعة</button><button onClick={() => toast("سياسة الاسترجاع قيد التجهيز")}>سياسة الاسترجاع</button><button onClick={() => toast("تواصل معنا عبر إنستغرام")}>تواصل معنا</button></div>
          <span className="footer-note">© 2026 Raddak</span>
        </div>
      </footer>

      {selected && <ProductModal product={selected} isPurchased={purchased.includes(selected.id)} onClose={() => setSelected(null)} onBuy={buy} onLibrary={() => { setSelected(null); go("library"); }} />}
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
  return <ModalShell onClose={onClose}><div className="login-modal"><div className="checkout-icon"><LockKeyhole size={22} /></div><span className="section-kicker">دخول آمن</span><h2>تسجيل الدخول إلى ردّك</h2><p>استخدم حساب Google للوصول إلى مشترياتك. سيتم تحديد صلاحية المدير من الخادم فقط.</p><GoogleLoginButton /><button className="text-button" onClick={onClose}>العودة</button></div></ModalShell>;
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

function AdminView({ products, onAdd, onStore }: { products: Product[]; onAdd: () => void; onStore: () => void }) {
  return <section className="page-section admin-page"><div className="container"><div className="page-heading"><div><span className="section-kicker">مساحتك الإدارية · adminuser</span><h1>لوحة الإدارة</h1><p>إدارة الكتب والطلبات والعملاء من مكان واحد.</p></div><button className="ghost-button" onClick={onStore}><ExternalLink size={16} /> عرض المتجر</button></div><div className="stats-grid"><Stat icon={<TrendingUp />} label="إجمالي المبيعات" value="125.00 د.أ" trend="+18% هذا الشهر" /><Stat icon={<Users />} label="العملاء" value="32" trend="+6 عملاء جدد" /><Stat icon={<ShoppingBag />} label="الطلبات" value="41" trend="متوسط 4.1 يوميًا" /><Stat icon={<BookOpen />} label="المنتجات" value={String(products.length)} trend="تُدار من هنا" /></div><div className="admin-layout"><div className="admin-panel products-panel"><div className="panel-heading"><div><h2>المنتجات</h2><p>أضف أو عدّل المنتجات الرقمية.</p></div><button className="primary-button compact" onClick={onAdd}><Plus size={16} /> إضافة منتج</button></div><div className="admin-product-list">{products.map((product) => <div className="admin-product" key={product.id}><img src={product.cover} alt="" /><div className="admin-product-info"><strong>{product.title}</strong><small>{product.language} · {product.format} · {product.pages}</small></div><span className="status-pill"><Check size={13} /> منشور</span><button className="row-action" onClick={() => alert("هذه الوظيفة ستتصل ببيانات المنتج المحفوظة")}><ArrowUpLeft size={16} /></button></div>)}</div></div><div className="admin-panel quick-panel"><span className="panel-icon"><Sparkles size={19} /></span><h2>الدفع والتسليم</h2><p>PayPal وVisa، ثم تنزيل محمي بعد تأكيد الدفع فقط.</p><ul><li><Check size={15} /> PayPal وVisa</li><li><Check size={15} /> روابط تحميل مؤقتة</li><li><Check size={15} /> مشتريات منفصلة لكل عميل</li></ul><button className="ghost-button full-width" onClick={() => alert("أضف مفاتيح PayPal من إعدادات المشروع لتفعيل الدفع الحقيقي")}>إعداد بوابة الدفع <ArrowLeft size={16} /></button></div></div></div></section>;
}

function Stat({ icon, label, value, trend }: { icon: React.ReactNode; label: string; value: string; trend: string }) { return <div className="stat-card"><span className="stat-icon">{icon}</span><small>{label}</small><strong>{value}</strong><span className="stat-trend">{trend}</span></div>; }

function ModalShell({ children, onClose, wide = false }: { children: React.ReactNode; onClose: () => void; wide?: boolean }) { return <div className="modal-backdrop" onMouseDown={onClose}><div className={`modal-card ${wide ? "wide" : ""}`} onMouseDown={(event) => event.stopPropagation()}><button className="modal-close" onClick={onClose} aria-label="إغلاق"><X size={19} /></button>{children}</div></div>; }

function ProductModal({ product, isPurchased, onClose, onBuy, onLibrary }: { product: Product; isPurchased: boolean; onClose: () => void; onBuy: (product: Product) => void; onLibrary: () => void }) { const protectedDownload = /^\d+$/.test(product.id) ? `/api/library/${product.id}/download` : null; return <ModalShell onClose={onClose} wide><div className="detail-modal"><div className="detail-cover"><img src={product.cover} alt={product.title} /></div><div className="detail-copy"><span className="product-meta"><span>{product.language}</span><span><Star size={14} fill="currentColor" /> {product.rating}</span></span><h2>{product.title}</h2><p>{product.description}</p><div className="detail-features"><span><FileText size={17} /> {product.format}</span><span><BookOpen size={17} /> {product.pages}</span><span><LockKeyhole size={17} /> وصول خاص</span></div><div className="detail-price"><strong>{product.price}</strong>{product.oldPrice && <del>{product.oldPrice}</del>}</div>{isPurchased ? <>{protectedDownload ? <a className="primary-button full-width" href={protectedDownload}><Download size={17} /> تنزيل الكتاب</a> : <button className="primary-button full-width" onClick={onLibrary}><BookOpen size={17} /> افتح من مشترياتي</button>}</> : <button className="primary-button full-width" onClick={() => onBuy(product)}>احصل على الكتاب <ArrowLeft size={17} /></button>}<small className="modal-note"><LockKeyhole size={13} /> دفع آمن وتسليم رقمي تلقائي</small></div></div></ModalShell>; }

function CheckoutModal({ product, configured, onClose, onPay }: { product: Product; configured: boolean; onClose: () => void; onPay: (savePaymentMethod: boolean) => void }) { const [savePaymentMethod, setSavePaymentMethod] = useState(false); const canPay = configured && /^\d+$/.test(product.id); return <ModalShell onClose={onClose}><div className="checkout-modal"><div className="checkout-icon"><ShoppingBag size={22} /></div><span className="section-kicker">دفع آمن</span><h2>إتمام شراء الكتاب</h2><p>اختر PayPal أو ادفع ببطاقة Visa من خلال PayPal. لا نرى رقم بطاقتك ولا نخزنه على موقعنا.</p><div className="checkout-product"><img src={product.cover} alt="" /><div><strong>{product.title}</strong><span>{product.price} · تسليم فوري بعد تأكيد الدفع</span></div></div><div className="payment-methods"><span className="payment-method active"><b>PayPal</b><small>حساب PayPal</small></span><span className="payment-method"><b>VISA</b><small>بطاقة ائتمان</small></span></div><label className="save-payment-choice"><input type="checkbox" checked={savePaymentMethod} onChange={(event) => setSavePaymentMethod(event.target.checked)} /> حفظ طريقة الدفع المشفّرة للشراء القادم عبر PayPal</label>{canPay ? <button className="primary-button full-width" onClick={() => onPay(savePaymentMethod)}>المتابعة إلى PayPal <ArrowLeft size={17} /></button> : <div className="payment-not-ready"><LockKeyhole size={17} /><span>الدفع العالمي جاهز للربط. يحتاج الموقع إلى مفاتيح PayPal من حسابك لتفعيل Visa وPayPal.</span></div>}<small className="modal-note"><LockKeyhole size={13} /> بعد الدفع المؤكد يظهر الكتاب تلقائيًا في مشترياتك.</small><button className="text-button" onClick={onClose}>العودة</button></div></ModalShell>; }

function AddProductModal({ onClose, onAdd }: { onClose: () => void; onAdd: (product: Product) => void }) { const [title, setTitle] = useState(""); const [price, setPrice] = useState("5.00 د.أ"); const [description, setDescription] = useState(""); const submit = () => { if (!title.trim()) return; onAdd({ id: `custom-${Date.now()}`, title, language: "منتج جديد", price, description: description || "وصف مختصر للمنتج الرقمي.", cover: covers.arabic, format: "PDF", pages: "ملف رقمي", rating: "جديد", badge: "جديد" }); }; return <ModalShell onClose={onClose}><div className="add-modal"><span className="checkout-icon"><PackagePlus size={22} /></span><span className="section-kicker">منتج رقمي جديد</span><h2>إضافة منتج</h2><label>اسم المنتج<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="مثال: دليل التسويق بالمحتوى" /></label><label>السعر<input value={price} onChange={(event) => setPrice(event.target.value)} placeholder="5.00 د.أ" /></label><label>الوصف<textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="اكتب وصفًا قصيرًا للمنتج..." rows={3} /></label><div className="upload-placeholder"><Upload size={18} /><span>رفع الغلاف وملف PDF <small>محاكاة في البروتوتايب</small></span></div><button className="primary-button full-width" onClick={submit} disabled={!title.trim()}>حفظ المنتج <Check size={17} /></button></div></ModalShell>; }
