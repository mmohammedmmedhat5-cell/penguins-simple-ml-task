/* FastAPI Client — Penguin ML Studio */

async function requestJSON(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      headers: options.body instanceof FormData ? {} : { "Content-Type": "application/json" },
      ...options,
    });
  } catch (networkErr) {
    throw new Error(`Network error reaching backend (${networkErr.message || "connection refused"}).`);
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      throw new Error(`Malformed JSON response from ${url} (HTTP ${response.status}).`);
    }
  } else {
    const txt = await response.text();
    if (!response.ok) {
      throw new Error(txt || `Request failed with HTTP ${response.status}.`);
    }
    return txt;
  }

  if (!response.ok) {
    const detail = data?.detail
      ? Array.isArray(data.detail)
        ? data.detail.map((d) => `${d.loc?.slice(-1)[0] || "field"}: ${d.msg}`).join("; ")
        : String(data.detail)
      : `Request failed with HTTP ${response.status}.`;
    throw new Error(detail);
  }
  return data;
}

export const api = {
  getOverview: () => requestJSON("/api/overview"),
  getExplorer: (params) => {
    const qs = new URLSearchParams(params).toString();
    return requestJSON(`/api/explorer?${qs}`);
  },
  getPreprocessing: () => requestJSON("/api/preprocessing"),
  getPredictionSchema: () => requestJSON("/api/prediction/schema"),
  predict: (payload) =>
    requestJSON("/api/predict", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getPerformance: () => requestJSON("/api/performance"),
  uploadDataset: (file) => {
    const form = new FormData();
    form.append("file", file);
    return requestJSON("/api/dataset/upload", {
      method: "POST",
      body: form,
    });
  },
  resetDataset: () => requestJSON("/api/dataset/reset", { method: "POST" }),
};
