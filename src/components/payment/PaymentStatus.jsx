function PaymentStatus({ status }) {
  const colors = {
    "PAID": "#158058",
    "PARTIALLY PAID": "#b4690e",
    "OVERDUE": "#c9343b",
    "PENDING": "#4a6274",
  };

  return (
    <span style={{ color: colors[status], fontWeight: "bold" }}>
      {status}
    </span>
  );
}

export default PaymentStatus;