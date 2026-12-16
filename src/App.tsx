import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { BrainCircuit, Database, GitBranch, Layers3, Menu, PanelLeftClose, PanelLeftOpen, ShoppingBag, UserRound, X } from "lucide-react";
import Logo from "./components/Logo";
import { CustomerSelect, PageHeading, ProductDrawer, ResourceNotice } from "./components/WorkspaceUI";
import { api } from "./services/api";
import { useResource } from "./services/useResource";
import type { DashboardSummary, ProductRecommendation } from "./types/api";
import Discover from "./workspaces/Discover";

const CustomerIntelligence = lazy(() => import("./workspaces/Customers"));
const SegmentationLab = lazy(() => import("./workspaces/Segmentation"));
const ProductAffinity = lazy(() => import("./workspaces/Affinity"));
const ModelIntelligence = lazy(() => import("./workspaces/Model"));

const navItems = [
  { id: "discover", label: "Discover", Icon: ShoppingBag },
  { id: "segments", label: "Segmentation Lab", Icon: Layers3 },
  { id: "customer", label: "Customer Intelligence", Icon: UserRound },
  { id: "affinity", label: "Product Affinity", Icon: GitBranch },
  { id: "model", label: "Model Intelligence", Icon: BrainCircuit },
] as const;
type Workspace = (typeof navItems)[number]["id"];
type Location = { workspace: Workspace; customer?: string; product?: string; compare?: string };

function readLocation(navigationWindow: Window): Location {
  const params = new URLSearchParams(navigationWindow.location.search);
  const workspace = navItems.find((item) => item.id === params.get("workspace"))?.id ?? "discover";
  return {
    workspace, customer: params.get("customer") || undefined,
    product: params.get("product") || undefined, compare: params.get("compare") || undefined,
  };
}

function CustomerWorkspace({ page, customerId, summary, compareId, setCustomer, setCompareId, openProduct, openAffinity }: {
  page: "discover" | "customer"; customerId: string; summary: DashboardSummary; compareId: string;
  setCustomer: (id: string) => void; setCompareId: (id: string) => void;
  openProduct: (item: ProductRecommendation) => void; openAffinity: (code: string) => void;
}) {
  const customer = useResource((signal) => api.customer(customerId, signal), customerId);
  if (!customer.data) {
    const title = page === "discover" ? "Discover products that fit your shopping patterns." : "Behavior within the observed period.";
    return <div className="page">
      <PageHeading eyebrow={page === "discover" ? "Personalized storefront" : "Customer intelligence"}
        title={title} description="Explore historical purchase behavior."
        aside={<CustomerSelect value={customerId} onChange={setCustomer} />} />
      <ResourceNotice resource={customer} loadingText="Loading the selected customer…" />
    </div>;
  }
  const props = { customer: customer.data, summary, compareId, setCustomer, setCompareId, openProduct };
  return page === "discover" ? <Discover {...props} /> : <CustomerIntelligence {...props} openAffinity={openAffinity} />;
}

export default function App({ navigationWindow = window }: { navigationWindow?: Window }) {
  const [location, setLocation] = useState(() => readLocation(navigationWindow));
  const [drawerItem, setDrawerItem] = useState<ProductRecommendation | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 900px)").matches);
  const summary = useResource(api.summary, "dashboard");
  const sidebar = useRef<HTMLElement>(null);
  const openNav = useRef<HTMLButtonElement>(null);
  const closeNav = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const page = location.workspace;
  const active = navItems.find((item) => item.id === page)!;
  const customerId = location.customer ?? summary.data?.defaultCustomerId;
  const compareId = location.compare ?? summary.data?.comparisonCustomerId;
  const productCode = location.product ?? summary.data?.defaultProductCode;

  useEffect(() => {
    const update = () => { setLocation(readLocation(navigationWindow)); setDrawerItem(null); setSidebarOpen(false); };
    navigationWindow.addEventListener("popstate", update);
    return () => navigationWindow.removeEventListener("popstate", update);
  }, [navigationWindow]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 900px)");
    const update = () => { setMobile(query.matches); if (!query.matches) setSidebarOpen(false); };
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return;
    const frame = requestAnimationFrame(() => closeNav.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [sidebarOpen]);

  useEffect(() => {
    main.current?.scrollTo({ top: 0, behavior: "instant" });
    const title = "ShopSense AI | " + (page === "discover" ? "Customer Intelligence" : active.label);
    document.title = title;
    navigationWindow.document.title = title;
  }, [active.label, navigationWindow, page]);

  function navigate(change: Partial<Location>) {
    const next = { ...location, ...change };
    const url = new URL(navigationWindow.location.href);
    Object.entries(next).forEach(([key, value]) => {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    });
    if (url.href !== navigationWindow.location.href) {
      navigationWindow.history.pushState(navigationWindow.history.state, "", url);
    }
    setLocation(next);
  }

  function dismissSidebar() {
    setSidebarOpen(false);
    requestAnimationFrame(() => openNav.current?.focus());
  }

  const setCustomer = (id: string) => { navigate({ customer: id }); setDrawerItem(null); };
  const setCompareId = (id: string) => navigate({ compare: id });
  const openAffinity = (code: string) => { setDrawerItem(null); navigate({ workspace: "affinity", product: code }); };

  return <MotionConfig reducedMotion="user">
    <div className={"app-shell" + (collapsed ? " sidebar-collapsed" : "")}>
      <a href="#main-content" className="skip-link" inert={sidebarOpen}>Skip to content</a>
      <AnimatePresence>{sidebarOpen && <motion.button className="mobile-scrim" onClick={dismissSidebar} initial={{ opacity: 0 }}
        animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-hidden="true" tabIndex={-1} />}</AnimatePresence>
      <aside ref={sidebar} id="workspace-navigation" className={"sidebar" + (sidebarOpen ? " mobile-open" : "")}
        inert={mobile && !sidebarOpen} role={mobile ? "dialog" : undefined} aria-modal={mobile && sidebarOpen ? true : undefined}
        aria-label="Workspace navigation" onKeyDown={(event) => {
          if (!sidebarOpen) return;
          if (event.key === "Escape") dismissSidebar();
          if (event.key !== "Tab") return;
          const buttons = sidebar.current?.querySelectorAll<HTMLButtonElement>(".mobile-close, nav button");
          if (!buttons?.length) return;
          const first = buttons[0];
          const last = buttons[buttons.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }}>
        <div className="sidebar-brand"><Logo compact={collapsed && !mobile} />
          <button ref={closeNav} className="icon-button mobile-close" onClick={dismissSidebar} aria-label="Close navigation"><X size={18} /></button>
        </div>
        <nav aria-label="Primary navigation">{navItems.map(({ id, label, Icon }) => <button key={id}
          className={page === id ? "active" : ""} aria-label={label} aria-current={page === id ? "page" : undefined}
          onClick={() => { navigate({ workspace: id }); if (sidebarOpen) dismissSidebar(); }} title={collapsed ? label : undefined}>
          <Icon size={18} /><span>{label}</span>{page === id && <motion.i layoutId="nav-active" />}
        </button>)}</nav>
        <div className="sidebar-info"><div className="dbscan-glyph" aria-hidden="true"><span /><span /><span /><span /></div>
          <strong>Explainable intelligence</strong><p>DBSCAN segmentation and purchase-based recommendations.</p>
        </div>
        <button className="collapse-button" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}<span>Collapse sidebar</span>
        </button>
      </aside>
      <div className="main-column" inert={sidebarOpen}>
        <header className="topbar">
          <div className="topbar-left"><button ref={openNav} className="icon-button menu-button" onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation" aria-expanded={sidebarOpen} aria-controls="workspace-navigation"><Menu size={19} /></button>
            <span>Workspaces</span><i>/</i><strong>{active.label}</strong>
          </div>
          <div className="topbar-right">
            <div className="dataset-chip"><Database size={14} /><span>Online Retail II</span></div>
            {summary.data && <div className="status-chip"><i /> Historical data</div>}
            {customerId && <CustomerSelect compact label="Active customer" value={customerId} onChange={setCustomer} />}
          </div>
        </header>
        <main className="main-scroll" id="main-content" ref={main} tabIndex={-1}>
          {summary.data && customerId && compareId && productCode ? <AnimatePresence mode="wait">
            <motion.div key={page} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }} transition={{ duration: .18 }}>
              <Suspense fallback={<div className="page"><p className="resource-notice" role="status">Loading workspace…</p></div>}>
                {(page === "discover" || page === "customer") && <CustomerWorkspace page={page} customerId={customerId}
                summary={summary.data} compareId={compareId} setCustomer={setCustomer} setCompareId={setCompareId}
                openProduct={setDrawerItem} openAffinity={openAffinity} />}
                {page === "segments" && <SegmentationLab customerId={customerId} selectCustomer={setCustomer}
                openCustomer={(id) => navigate({ workspace: "customer", customer: id })} />}
                {page === "affinity" && <ProductAffinity productCode={productCode} setProduct={(code) => navigate({ product: code })} />}
                {page === "model" && <ModelIntelligence summary={summary.data} />}
              </Suspense>
            </motion.div>
          </AnimatePresence> : <div className="page">
            <PageHeading eyebrow="ShopSense AI" title={active.label} description="Customer intelligence from historical retail transactions." />
            <ResourceNotice resource={summary} loadingText="Connecting to the historical data service…" />
          </div>}
          <footer><Logo /><p>Online Retail II · Historical purchases in GBP</p><span>Portfolio project · Read-only</span></footer>
        </main>
      </div>
      <ProductDrawer item={drawerItem} onClose={() => setDrawerItem(null)} onAffinity={openAffinity} />
    </div>
  </MotionConfig>;
}
