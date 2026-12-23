import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/hooks/useAuth'
import { DarkModeProvider } from '@/hooks/useDarkMode'
import DashboardLayout from '@/components/layout/DashboardLayout'
import Login        from '@/pages/Login'
import Dashboard    from '@/pages/Dashboard'
import Products     from '@/pages/Products'
import Inventory    from '@/pages/Inventory'
import Movements    from '@/pages/Movements'
import Quotations   from '@/pages/Quotations'
import Billing      from '@/pages/Billing'
import SalesReports from '@/pages/SalesReports'
import Leads        from '@/pages/Leads'
import Clients      from '@/pages/Clients'
import Purchases    from '@/pages/Purchases'
import Suppliers    from '@/pages/Suppliers'
import Outstanding  from '@/pages/Outstanding'
import ProfitLoss   from '@/pages/ProfitLoss'
import GstReports   from '@/pages/GstReports'
import Users        from '@/pages/Users'
import Settings     from '@/pages/Settings'
import MaterialFlow    from '@/pages/MaterialFlow'
import Challans        from '@/pages/Challans'
import CoatingRecon    from '@/pages/CoatingRecon'
import CoatingBilling  from '@/pages/CoatingBilling'
import Locations       from '@/pages/Locations'
import ItemMaster      from '@/pages/ItemMaster'
import AiCapture       from '@/pages/AiCapture'
import GstRecon        from '@/pages/GstRecon'
import StockAudit      from '@/pages/StockAudit'
import PurchaseOrders  from '@/pages/PurchaseOrders'
import Alerts          from '@/pages/Alerts'
import SupplierRecon   from '@/pages/SupplierRecon'
import Returns         from '@/pages/Returns'
import GateRegister    from '@/pages/GateRegister'
import BankRecon       from '@/pages/BankRecon'
import QuickBill       from '@/pages/QuickBill'
import GateCheck       from '@/pages/GateCheck'
import Payments        from '@/pages/Payments'
import CoaterBillRecon from '@/pages/CoaterBillRecon'
import WeightLots      from '@/pages/WeightLots'
import PriceWatch      from '@/pages/PriceWatch'
import Projects        from '@/pages/Projects'
import Proforma        from '@/pages/Proforma'
import Ledgers         from '@/pages/Ledgers'
import CutList         from '@/pages/CutList'
import Warehouse       from '@/pages/Warehouse'
import Barcodes        from '@/pages/Barcodes'
import AuditLog        from '@/pages/AuditLog'
import Salesmen        from '@/pages/Salesmen'
import Valuation       from '@/pages/Valuation'
import Contra          from '@/pages/Contra'
import PackGoods       from '@/pages/PackGoods'
import ShortageOrder   from '@/pages/ShortageOrder'
import RateCards       from '@/pages/RateCards'
import PurchaseDC      from '@/pages/PurchaseDC'
import CoatBook        from '@/pages/CoatBook'
import DcFlow          from '@/pages/DcFlow'
import Stats           from '@/pages/Stats'
import CalendarPage    from '@/pages/Calendar'
import ChatPdf         from '@/pages/ChatPdf'
import ScanDc          from '@/pages/ScanDc'

/* ── Signing in, and landing where you were going ──────────────────────────
   A QR on a challan is scanned on a phone that may not be signed in, and
   sending it to the dashboard's front page loses the challan it was pointed
   at — the man in the yard then has to find it by hand, which is the whole
   thing the square was printed to save. So where he was going is carried
   through the sign-in and he arrives on it. */
function Guard({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const loc = useLocation()
  if (user) return <>{children}</>
  return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      {/* A scanned challan opens on its own, without the sidebar and the rest
          of the dashboard around it — it is read on a phone in a yard. It is
          still behind the sign-in: it is the shop's own book. */}
      <Route path="/scan/dc/:id" element={<Guard><ScanDc /></Guard>} />
      <Route path="/*" element={
        <Guard>
          <DashboardLayout>
            <Routes>
              <Route path="/"              element={<Dashboard    />} />
              <Route path="/products"      element={<Products     />} />
              <Route path="/inventory"     element={<Inventory    />} />
              <Route path="/movements"     element={<Movements    />} />
              <Route path="/quotation"     element={<Quotations kind="Quotation" />} />
              <Route path="/estimate"      element={<Quotations kind="Estimate" />} />
              <Route path="/proforma-invoice" element={<Quotations kind="Proforma Invoice" />} />
              <Route path="/tax-invoice"   element={<Quotations kind="Tax Invoice" />} />
              <Route path="/billing"       element={<Billing      />} />
              <Route path="/sales-reports" element={<SalesReports />} />
              <Route path="/leads"         element={<Leads        />} />
              <Route path="/clients"       element={<Clients      />} />
              <Route path="/purchases"     element={<Purchases    />} />
              <Route path="/suppliers"     element={<Suppliers    />} />
              <Route path="/outstanding"   element={<Outstanding  />} />
              <Route path="/profit-loss"   element={<ProfitLoss   />} />
              <Route path="/gst-reports"   element={<GstReports   />} />
              <Route path="/users"         element={<Users        />} />
              <Route path="/settings"      element={<Settings     />} />
              <Route path="/material-flow"   element={<MaterialFlow   />} />
              <Route path="/challans"        element={<Challans       />} />
              <Route path="/coating-recon"   element={<CoatingRecon   />} />
              <Route path="/coating-billing" element={<CoatingBilling />} />
              <Route path="/locations"       element={<Locations      />} />
              <Route path="/item-master"     element={<ItemMaster     />} />
              <Route path="/ai-capture"      element={<AiCapture      />} />
              <Route path="/gst-recon"       element={<GstRecon       />} />
              <Route path="/stock-audit"     element={<StockAudit     />} />
              <Route path="/purchase-orders" element={<PurchaseOrders />} />
              <Route path="/alerts"          element={<Alerts         />} />
              <Route path="/supplier-recon"  element={<SupplierRecon  />} />
              <Route path="/returns"         element={<Returns        />} />
              <Route path="/gate-register"   element={<GateRegister   />} />
              <Route path="/bank"            element={<BankRecon      />} />
              <Route path="/quick-bill"      element={<QuickBill       />} />
              <Route path="/gate-check"      element={<GateCheck       />} />
              <Route path="/payments"        element={<Payments        />} />
              <Route path="/coater-bill"     element={<CoaterBillRecon />} />
              <Route path="/lots"            element={<WeightLots      />} />
              <Route path="/price-watch"     element={<PriceWatch      />} />
              <Route path="/projects"        element={<Projects        />} />
              <Route path="/proforma"        element={<Proforma        />} />
              <Route path="/books"           element={<Ledgers         />} />
              <Route path="/cut-list"        element={<CutList         />} />
              <Route path="/warehouse"       element={<Warehouse       />} />
              <Route path="/barcodes"        element={<Barcodes        />} />
              <Route path="/audit-log"       element={<AuditLog        />} />
              <Route path="/salesmen"        element={<Salesmen        />} />
              <Route path="/valuation"       element={<Valuation       />} />
              <Route path="/contra"          element={<Contra          />} />
              <Route path="/pack-goods"      element={<PackGoods       />} />
              <Route path="/shortage-order"  element={<ShortageOrder   />} />
              <Route path="/rate-cards"      element={<RateCards       />} />
              <Route path="/purchase-dc"     element={<PurchaseDC      />} />
              <Route path="/coat-book"       element={<CoatBook        />} />
              <Route path="/dc-flow"         element={<DcFlow          />} />
              <Route path="/stats"           element={<Stats           />} />
              <Route path="/calendar"        element={<CalendarPage    />} />
              <Route path="/chat-pdf"        element={<ChatPdf         />} />
              <Route path="*"              element={<Navigate to="/" replace />} />
            </Routes>
          </DashboardLayout>
        </Guard>
      } />
    </Routes>
  )
}

export default function App() {
  return (
    <HashRouter>
      <DarkModeProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </DarkModeProvider>
    </HashRouter>
  )
}
