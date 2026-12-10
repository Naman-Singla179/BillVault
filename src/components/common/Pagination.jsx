function Pagination({ page, pageCount, total, from, to, onPageChange }) {
  if (!total || pageCount <= 1) {
    return null;
  }

  const pages = Array.from({ length: pageCount }, (_, i) => i + 1);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        marginTop: '16px',
      }}
    >
      <span style={{ fontSize: '13px', opacity: 0.75 }}>
        Showing {from}–{to} of {total}
      </span>

      <nav
        aria-label="Pagination"
        style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}
      >
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
        >
          Previous
        </button>

        {pages.map((p) => (
          <button
            key={p}
            type="button"
            className={p === page ? 'btn btn-primary' : 'btn btn-secondary'}
            onClick={() => onPageChange(p)}
            aria-current={p === page ? 'page' : undefined}
          >
            {p}
          </button>
        ))}

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
        >
          Next
        </button>
      </nav>
    </div>
  );
}

export default Pagination;
