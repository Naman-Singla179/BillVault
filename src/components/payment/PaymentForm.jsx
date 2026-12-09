import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { getPayments, savePayments, getInvoices, getCustomers } from "../../services/storage";
import { formatInvoiceId, calculateTotalPaid, calculateRemaining } from "../../utils/paymentUtils";
import { useToast } from "../../context/ToastContext";
import UpiQrCode from "./UpiQrCode";

function PaymentForm({ onPaymentAdded }) {
  const location = useLocation();
  const toast = useToast();
  const [selectedInvoice, setSelectedInvoice] = useState(location.state?.invoiceId || "");
  const [amount, setAmount] = useState(location.state?.amount || "");
  const [method, setMethod] = useState("Cash");
  const [date, setDate] = useState("");
  const [error, setError] = useState("");
  const [allInvoices, setAllInvoices] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [payments, setPayments] = useState([]);

  function loadData() {
    const savedInvoices = getInvoices();
    const savedCustomers = getCustomers();
    const savedPayments = getPayments();

    setAllInvoices(savedInvoices);
    setCustomers(savedCustomers);
    setPayments(savedPayments);
  }

  useEffect(() => {
    loadData();
  }, []);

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

    const invoice = allInvoices.find((inv) => String(inv.id) === String(selectedInvoice));
    if (!invoice) {
      setError("Selected invoice could not be found.");
      return;
    }

    const existingPayments = getPayments();
    const alreadyPaid = calculateTotalPaid(existingPayments, selectedInvoice);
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

    const updatedPayments = [...existingPayments, newPayment];
    savePayments(updatedPayments);
    toast.success("Payment recorded");

    setSelectedInvoice("");
    setAmount("");
    setMethod("Cash");
    setDate("");

    loadData();

    if (onPaymentAdded) {
      onPaymentAdded();
    }
  }

  const currentInvoice = allInvoices.find((inv) => String(inv.id) === String(selectedInvoice));
  const currentInvoicePaid = currentInvoice ? calculateTotalPaid(payments, currentInvoice.id) : 0;
  const invoiceRemaining = currentInvoice ? Math.max(0, Number(currentInvoice.total) - currentInvoicePaid) : 0;

  const enteredAmount = parseFloat(amount);
  const isAmountWithinBalance =
    amount !== "" &&
    !isNaN(enteredAmount) &&
    enteredAmount > 0 &&
    enteredAmount <= invoiceRemaining;

  const qrAmount = isAmountWithinBalance ? enteredAmount : invoiceRemaining;
  const qrInvoiceId = currentInvoice ? formatInvoiceId(currentInvoice.id) : "";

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
            onChange={(e) => setSelectedInvoice(e.target.value)}
          >
            <option value="">-- Select an invoice --</option>
            {allInvoices.map((invoice) => {
              const customer = customers.find(c => String(c.id) === String(invoice.customerId));
              const custName = customer ? customer.name : (invoice.customerName || invoice.customerId || "Unknown");
              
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
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Enter amount"
          />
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
            borderTop: "1px solid rgb(38, 43, 54)",
            paddingTop: "16px",
            marginBottom: "20px",
          }}
        >
          <h4
            style={{
              fontSize: "14px",
              fontWeight: "600",
              marginBottom: "12px",
              color: "rgb(154, 161, 175)",
            }}
          >
            Scan to pay
          </h4>
          <UpiQrCode amount={qrAmount} invoiceId={qrInvoiceId} />
        </div>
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