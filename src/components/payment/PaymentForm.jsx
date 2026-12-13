import { useState, useEffect, useRef } from "react";
import { useLocation, useSearchParams, Link } from "react-router-dom";
import { formatInvoiceId, calculateTotalPaid, calculateRemaining, resolveInvoiceCustomer } from "../../utils/paymentUtils";
import { formatMoney } from "../../utils/shareUtils";
import { getInvoices } from "../../services/storage";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import UpiQrCode from "./UpiQrCode";
import SharePaymentRequest from "./SharePaymentRequest";

function pickFirstNonEmpty(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null) {
      const str = String(value).trim();
      if (str) return str;
    }
  }
  return "";
}

function matchesInvoiceTarget(invoice, target) {
  if (!invoice || !target) return false;
  const targetStr = String(target).trim();
  if (!targetStr) return false;
  if (String(invoice.id) === targetStr) return true;
  if (invoice.invoiceNumber && String(invoice.invoiceNumber).trim() === targetStr) {
    return true;
  }
  if (formatInvoiceId(invoice.id) === targetStr) return true;
  return false;
}

function PaymentForm({ onPaymentAdded, initialInvoiceId, selectedInvoiceId }) {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const { isCloudMode } = useAuth();
  const { invoices: allInvoices, customers, payments, addPayment } = useApp();

  const queryInvoiceId = pickFirstNonEmpty(
    searchParams.get("invoiceId"),
    searchParams.get("id"),
    searchParams.get("invoice")
  );
  const stateInvoiceId = pickFirstNonEmpty(
    location.state?.invoiceId,
    location.state?.invoice
  );
  const prefillInvoiceId = pickFirstNonEmpty(
    selectedInvoiceId,
    initialInvoiceId,
    queryInvoiceId,
    stateInvoiceId
  );
  const rawPrefillAmount = location.state?.amount;
  const rawAmountKey =
    rawPrefillAmount === undefined || rawPrefillAmount === null
      ? ""
      : String(rawPrefillAmount);
  const prefillRequestKey = prefillInvoiceId
    ? `${prefillInvoiceId}::${rawAmountKey}::${location.key || ""}`
    : "";

  const [prevPrefillKey, setPrevPrefillKey] = useState(prefillRequestKey);
  const [selectedInput, setSelectedInput] = useState("");
  const [selectedTouched, setSelectedTouched] = useState(false);
  const [amountInput, setAmountInput] = useState("");
  const [amountTouched, setAmountTouched] = useState(false);
  const [prefillConsumed, setPrefillConsumed] = useState(false);
  const [method, setMethod] = useState("Cash");
  const [date, setDate] = useState("");
  const [error, setError] = useState("");

  if (prefillRequestKey !== prevPrefillKey) {
    setPrevPrefillKey(prefillRequestKey);
    setSelectedInput("");
    setSelectedTouched(false);
    setAmountInput("");
    setAmountTouched(false);
    setPrefillConsumed(false);
    setError("");
  }

  // Warn once per prefill target if the prefilled invoice id doesn't exist in EITHER context or storage.
  const warnedMissingKeyRef = useRef("");
  useEffect(() => {
    if (
      !prefillInvoiceId ||
      prefillConsumed ||
      warnedMissingKeyRef.current === prefillRequestKey
    ) {
      return;
    }

    const inContext = allInvoices.some((inv) =>
      matchesInvoiceTarget(inv, prefillInvoiceId)
    );
    const inStorage =
      !isCloudMode &&
      getInvoices().some((inv) => matchesInvoiceTarget(inv, prefillInvoiceId));

    if (!inContext && !inStorage) {
      warnedMissingKeyRef.current = prefillRequestKey;
      toast.info("That invoice couldn't be found.");
    }
  }, [prefillInvoiceId, prefillRequestKey, prefillConsumed, allInvoices, isCloudMode, toast]);

  // Derive route prefill selection on every render until edited or consumed.
  const prefillInvoice =
    !prefillConsumed && prefillInvoiceId
      ? allInvoices.find((inv) => matchesInvoiceTarget(inv, prefillInvoiceId))
      : null;

  const prefillPaid = prefillInvoice
    ? calculateTotalPaid(payments, prefillInvoice.id)
    : 0;
  const prefillRemaining = prefillInvoice
    ? calculateRemaining(prefillInvoice.total, prefillPaid)
    : 0;

  const prefillSelected =
    prefillInvoice && prefillRemaining > 0 ? prefillInvoice.id : "";

  const selectedInvoice =
    selectedTouched || prefillConsumed ? selectedInput : prefillSelected;

  const currentInvoice = selectedInvoice
    ? allInvoices.find((inv) => String(inv.id) === String(selectedInvoice))
    : null;
  const currentInvoicePaid = currentInvoice
    ? calculateTotalPaid(payments, currentInvoice.id)
    : 0;
  const invoiceRemaining = currentInvoice
    ? calculateRemaining(currentInvoice.total, currentInvoicePaid)
    : 0;

  let defaultAmount = "";
  if (currentInvoice && invoiceRemaining > 0) {
    const isRoutePrefill =
      !prefillConsumed &&
      Boolean(prefillInvoice) &&
      String(currentInvoice.id) === String(prefillInvoice.id);
    const passedAmount = Number(rawPrefillAmount);
    const hasValidPassedAmount =
      isRoutePrefill &&
      rawPrefillAmount !== "" &&
      rawPrefillAmount !== null &&
      rawPrefillAmount !== undefined &&
      Number.isFinite(passedAmount) &&
      passedAmount > 0;
    const targetAmount = hasValidPassedAmount
      ? Math.min(passedAmount, invoiceRemaining)
      : invoiceRemaining;
    const roundedTarget = Math.round(targetAmount * 100) / 100;
    if (roundedTarget > 0) {
      defaultAmount = roundedTarget
        .toFixed(2)
        .replace(/\.00$/, "")
        .replace(/(\.\d)0$/, "$1");
    }
  }

  const amount = amountTouched ? amountInput : defaultAmount;
  const currentCustomer = resolveInvoiceCustomer(currentInvoice, customers);

  // ── Invoice availability checks ──────────────────────────────────────────
  const hasAnyInvoices = allInvoices.length > 0;
  const invoicesWithBalance = allInvoices.filter((inv) => {
    const paid = calculateTotalPaid(payments, inv.id);
    return calculateRemaining(inv.total, paid) > 0;
  });
  const hasOutstanding = invoicesWithBalance.length > 0;

  // ── Submission ───────────────────────────────────────────────────────────
  function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!selectedInvoice) {
      setError("Please select an invoice.");
      return;
    }

    const numericAmount = Number(amount);

    if (!amount || isNaN(numericAmount) || numericAmount <= 0) {
      setError("Please enter a valid amount greater than 0.");
      return;
    }

    const invoice = allInvoices.find(
      (inv) => String(inv.id) === String(selectedInvoice)
    );
    if (!invoice) {
      setError("Selected invoice could not be found.");
      return;
    }

    const alreadyPaid = calculateTotalPaid(payments, selectedInvoice);
    const remaining = calculateRemaining(invoice.total, alreadyPaid);
    const roundedAmount = Math.round(numericAmount * 100) / 100;

    if (roundedAmount > remaining) {
      setError(`Amount exceeds remaining balance of ₹${remaining}.`);
      return;
    }

    if (!date) {
      setError("Please select a payment date.");
      return;
    }

    const newPayment = {
      id: "PAY" + Date.now(),
      invoiceId: selectedInvoice,
      amount: roundedAmount,
      method: method,
      date: date,
    };

    addPayment(newPayment);
    toast.success("Payment recorded");

    setPrefillConsumed(true);
    setSelectedInput("");
    setSelectedTouched(false);
    setAmountInput("");
    setAmountTouched(false);
    setMethod("Cash");
    setDate("");

    if (onPaymentAdded) {
      onPaymentAdded();
    }
  }

  // ── Derived display values ───────────────────────────────────────────────
  const enteredAmount = parseFloat(amount);
  const isAmountWithinBalance =
    amount !== "" &&
    !isNaN(enteredAmount) &&
    enteredAmount > 0 &&
    enteredAmount <= invoiceRemaining;

  const qrAmount = isAmountWithinBalance ? enteredAmount : invoiceRemaining;
  const qrInvoiceId = currentInvoice ? formatInvoiceId(currentInvoice.id) : "";

  // ── Friendly empty states ────────────────────────────────────────────────
  if (!hasAnyInvoices) {
    return (
      <div className="card empty-state" style={{ padding: "40px 24px" }}>
        <h3>No invoices yet</h3>
        <p style={{ marginBottom: "20px" }}>
          Create an invoice first before recording a payment.
        </p>
        <Link to="/invoices" className="btn btn-primary">
          Go to Invoices
        </Link>
      </div>
    );
  }

  if (!hasOutstanding) {
    return (
      <div className="card empty-state" style={{ padding: "40px 24px" }}>
        <h3>All invoices are fully paid</h3>
        <p>There are no outstanding balances to record a payment against.</p>
      </div>
    );
  }

  // ── Normal form ──────────────────────────────────────────────────────────
  return (
    <form onSubmit={handleSubmit} className="card" style={{ padding: "24px" }}>
      <h2 style={{ marginBottom: "16px" }}>Record Payment</h2>

      {error && (
        <p style={{ color: "red", marginBottom: "12px" }}>
          {error}
        </p>
      )}

      <div className="form-row">
        <div className="form-field">
          <label>Invoice</label>
          <select
            value={selectedInvoice}
            onChange={(e) => {
              setSelectedInput(e.target.value);
              setSelectedTouched(true);
              setAmountTouched(false);
              setAmountInput("");
            }}
          >
            <option value="">-- Select an invoice --</option>
            {allInvoices.map((invoice) => {
              const resolved = resolveInvoiceCustomer(invoice, customers);
              const custName = resolved.name || "Unknown";
              const alreadyPaid = calculateTotalPaid(payments, invoice.id);
              const remaining = calculateRemaining(invoice.total, alreadyPaid);

              if (remaining <= 0) return null;

              return (
                <option key={invoice.id} value={invoice.id}>
                  {formatInvoiceId(invoice.id)} - {custName} - ₹{remaining.toFixed(2)} remaining
                </option>
              );
            })}
          </select>
        </div>

        <div className="form-field">
          <label>Payment Date</label>
          <input
            type="date"
            min="2000-01-01"
            max="2099-12-31"
            value={date}
            onChange={(e) => {
              let val = e.target.value;
              if (val) {
                const parts = val.split('-');
                if (parts[0] && parts[0].length > 4) {
                  parts[0] = parts[0].slice(0, 4);
                  val = parts.join('-');
                }
              }
              setDate(val);
            }}
          />
        </div>
      </div>

      <div className="form-row">
        <div className="form-field">
          <label>Amount</label>
          <input
            type="number"
            value={amount}
            onChange={(e) => {
              setAmountInput(e.target.value);
              setAmountTouched(true);
            }}
            placeholder="Enter amount"
          />
          {selectedInvoice && currentInvoice && (
            <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
              Remaining balance: {formatMoney(invoiceRemaining)}
            </span>
          )}
        </div>

        <div className="form-field">
          <label>Payment Method</label>
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="Cash">Cash</option>
            <option value="UPI">UPI</option>
            <option value="Card">Card</option>
            <option value="Bank Transfer">Bank Transfer</option>
          </select>
        </div>
      </div>

      {method === "UPI" && selectedInvoice && currentInvoice && (
        <div
          className="payment-form-qr-section"
          style={{
            borderTop: "1px solid #dce9ee",
            paddingTop: "16px",
            marginBottom: "20px",
          }}
        >
          <h4
            style={{
              fontSize: "14px",
              fontWeight: "600",
              marginBottom: "12px",
              color: "#4a6274",
            }}
          >
            Scan to pay
          </h4>
          <UpiQrCode amount={qrAmount} invoiceId={qrInvoiceId} />
        </div>
      )}

      {selectedInvoice && currentInvoice && (
        <SharePaymentRequest
          invoiceId={qrInvoiceId}
          amountDue={invoiceRemaining}
          customer={currentCustomer}
          dueDate={currentInvoice.dueDate}
        />
      )}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary">
          Record Payment
        </button>
      </div>

    </form>
  );
}

export default PaymentForm;
