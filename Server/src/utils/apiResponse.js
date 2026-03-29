function buildPagination({ page = 1, pageSize = 20, total = 0 } = {}) {
  const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
  const safePageSize = Number.isFinite(pageSize)
    ? Math.max(1, Math.floor(pageSize))
    : 20;
  const safeTotal = Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0;
  const totalPages = Math.max(1, Math.ceil(safeTotal / safePageSize));

  return {
    page: safePage,
    pageSize: safePageSize,
    total: safeTotal,
    totalPages,
    hasPrev: safePage > 1,
    hasNext: safePage < totalPages,
  };
}

function success(
  res,
  { status = 200, message = "OK", data = null, meta = null } = {},
) {
  const payload = {
    success: true,
    message,
    data,
  };

  if (meta) {
    payload.meta = meta;
  }

  return res.status(status).json(payload);
}

function fail(
  res,
  {
    status = 500,
    code = "INTERNAL_ERROR",
    message = "Something went wrong!",
    details = null,
  } = {},
) {
  const payload = {
    success: false,
    error: {
      code,
      message,
    },
  };

  if (details) {
    payload.error.details = details;
  }

  return res.status(status).json(payload);
}

module.exports = {
  buildPagination,
  success,
  fail,
};
