"use strict";

const e = React.createElement;
const { useState, useEffect, useMemo, useCallback, useRef } = React;

// ── Helpers ──

const RIGHT_KW = ["gross", "fee", "net", "amount", "total", "balance", "count"];
const MONO_KW  = ["transaction id", "txn id"];
const DATE_KW  = ["created", "available", "date", "effective"];

function isRight(h)  { const l = h.toLowerCase(); return RIGHT_KW.some(k => l.includes(k)); }
function isMono(h)   { const l = h.toLowerCase(); return MONO_KW.some(k => l.includes(k)); }
function isDateCol(h) { const l = h.toLowerCase(); return DATE_KW.some(k => l.includes(k)); }

const FONT_SIZE_OPTIONS = [6, 7, 8, 9, 10, 11, 12];

// ── Stripe Logo ──

function StripeLogo() {
  return e("img", { src: "stripelogo.png", alt: "Stripe", height: 24, style: { display: "block" } });
}

// ── PDF Header ──

function PDFHeader({ title }) {
  return e("div", { className: "pdf-header" },
    e("div", { className: "pdf-logo" }, e(StripeLogo)),
    e("div", { className: "pdf-title" }, title)
  );
}

// ── PDF Meta ──

function PDFMeta() {
  return e("div", { className: "pdf-meta" },
    e("div", { className: "pdf-meta-left" },
      e("div", null,
        e("span", { className: "bold" }, "Rocket Rides "),
        e("span", { className: "normal" }, "(acct_1A2B3C4D5E)")
      ),
      e("div", { className: "muted" }, "123 Market Street, San Francisco, CA 94105")
    ),
    e("div", { className: "pdf-meta-right" },
      e("div", { className: "bold" }, "Mar 01, 2025 \u2013 Mar 05, 2025"),
      e("div", { className: "muted" }, "Currency \u2013 USD"),
      e("div", { className: "muted" }, "Timezone \u2013 UTC")
    )
  );
}

// ── Date Cell (stacked: date line + time line, 2px gap) ──

function DateCell({ value }) {
  const trimmed = value.trim();

  // Try splitting on a time-like pattern (HH:MM or H:MM, with optional seconds/AM/PM after)
  const timeMatch = trimmed.match(/^(.+?)\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)$/i);
  if (timeMatch) {
    return e("div", { className: "dt-stack" },
      e("span", null, timeMatch[1]),
      e("span", { className: "time" }, timeMatch[2])
    );
  }

  // Fallback: if there are 4+ space-separated tokens, split after 3rd
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 4) {
    return e("div", { className: "dt-stack" },
      e("span", null, parts.slice(0, 3).join(" ")),
      e("span", { className: "time" }, parts.slice(3).join(" "))
    );
  }

  return e("span", null, value);
}

// ── PDF Table ──

function PDFTable({ headers, rows, visible, bodyFontSize, start, end, colWidths, onColResize }) {
  const vis = headers.filter(h => visible.has(h));
  const idxs = headers.reduce((a, h, i) => { if (visible.has(h)) a.push(i); return a; }, []);
  const slice = rows.slice(start, end);

  const ratio = bodyFontSize / 8;
  const rowH = Math.round(30 * ratio);
  const tdS = { fontSize: bodyFontSize, height: rowH };

  const dragRef = useRef(null);

  const onMouseDown = useCallback((col, ev) => {
    ev.preventDefault();
    const startX = ev.clientX;
    const startW = colWidths[col] || 100;

    const onMove = (mv) => {
      const delta = mv.clientX - startX;
      const newW = Math.max(30, startW + delta);
      onColResize(col, newW);
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    dragRef.current = { col };
  }, [colWidths, onColResize]);

  return e("div", { className: "pdf-table-area" },
    e("table", { className: "pdf-table" },
      e("colgroup", null, vis.map(h =>
        e("col", { key: h, style: { width: colWidths[h] || "auto" } })
      )),
      e("thead", null,
        e("tr", null, vis.map(h =>
          e("th", { key: h, className: isRight(h) ? "r" : "" },
            e("span", { className: "th-label" }, h),
            e("span", {
              className: "col-resizer",
              onMouseDown: (ev) => onMouseDown(h, ev)
            })
          )
        ))
      ),
      e("tbody", null, slice.map((row, ri) =>
        e("tr", { key: start + ri, className: ri % 2 === 0 ? "even" : "odd" },
          idxs.map(ci => {
            const h = headers[ci];
            const v = row[ci] || "";
            const cls = [isRight(h) && "r", isMono(h) && "mono", h.toLowerCase() === "description" && "wrap"].filter(Boolean).join(" ");
            return e("td", { key: ci, className: cls, style: tdS },
              isDateCol(h) ? e(DateCell, { value: v }) : v
            );
          })
        )
      ))
    )
  );
}

// ── PDF Footer ──

function PDFFooter({ page, total }) {
  return e("div", { className: "pdf-footer" },
    e("span", null, "This is a system-generated report and does not require a signature."),
    e("span", null, "Mar 03, 2025 | Page " + page + " of " + total)
  );
}

// ── PDF Page ──

function PDFPage({ title, headers, rows, visible, bodyFontSize, page, total, start, end, colWidths, onColResize }) {
  return e("div", { className: "pdf-page" },
    e(PDFHeader, { title }),
    e(PDFMeta),
    e(PDFTable, { headers, rows, visible, bodyFontSize, start, end, colWidths, onColResize }),
    e(PDFFooter, { page, total })
  );
}

// ── Control Panel ──

function ControlPanel({ reports, reportId, onReport, view, onView, columns, visible, onToggle, bodyFontSize, onBodyFontSize }) {
  return e("div", { className: "control-panel" },
    e("h1", null, "PDF Report Simulator"),

    e("div", { className: "control-section" },
      e("div", { className: "section-label" }, "Report"),
      e("select", { value: reportId, onChange: ev => onReport(ev.target.value) },
        reports.length === 0
          ? e("option", { value: "" }, "No reports found")
          : reports.map(r => e("option", { key: r.id, value: r.id }, r.title))
      )
    ),

    e("div", { className: "control-section" },
      e("div", { className: "section-label" }, "View"),
      e("div", { className: "toggle-group" },
        e("button", { className: view === "summary" ? "active" : "", onClick: () => onView("summary") }, "Summary"),
        e("button", { className: view === "itemized" ? "active" : "", onClick: () => onView("itemized") }, "Itemized")
      )
    ),

    e("div", { className: "control-section" },
      e("div", { className: "section-label" }, "Columns"),
      e("div", { className: "column-toggles" },
        columns.length === 0
          ? e("span", { style: { fontSize: 12, color: "#50617A" } }, "Load a report to see columns")
          : columns.map(c =>
              e("label", { key: c, className: "column-toggle-item" },
                e("input", { type: "checkbox", checked: visible.has(c), onChange: () => onToggle(c) }),
                c
              )
            )
      )
    ),

    e("div", { className: "control-section" },
      e("div", { className: "section-label" }, "Body Text Size"),
      e("div", { className: "size-options" },
        FONT_SIZE_OPTIONS.map(px =>
          e("button", {
            key: px,
            className: "size-btn" + (bodyFontSize === px ? " active" : ""),
            onClick: () => onBodyFontSize(px)
          }, px + "px")
        )
      )
    )
  );
}

// ── App ──

function App() {
  const [manifest, setManifest] = useState([]);
  const [reportId, setReportId] = useState("");
  const [view, setView]         = useState("itemized");
  const [visible, setVisible]   = useState(new Set());
  const [bodyFontSize, setBodyFontSize] = useState(8);
  const [colWidths, setColWidths] = useState({});
  const [data, setData]         = useState(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState(null);

  // Load manifest
  useEffect(() => {
    fetch("reports/manifest.json")
      .then(r => r.json())
      .then(m => { setManifest(m); if (m.length) setReportId(m[0].id); })
      .catch(() => {});
  }, []);

  // Load CSV when report or view changes
  useEffect(() => {
    if (!reportId) return;
    setLoading(true);
    setError(null);
    fetch("reports/" + reportId + "/" + view + ".csv")
      .then(r => {
        if (!r.ok) throw new Error("File not found: " + view + ".csv");
        return r.text();
      })
      .then(text => {
        const result = Papa.parse(text, { skipEmptyLines: true });
        if (result.data.length > 0) {
          const headers = result.data[0];
          setData({ headers, rows: result.data.slice(1) });
          setVisible(new Set(headers));
        } else {
          setData({ headers: [], rows: [] });
        }
        setLoading(false);
      })
      .catch(err => {
        setError(err.message);
        setData(null);
        setLoading(false);
      });
  }, [reportId, view]);

  const title = useMemo(() => {
    const r = manifest.find(m => m.id === reportId);
    return r ? r.title : "Report";
  }, [manifest, reportId]);

  // Initialize default column widths when headers change
  useEffect(() => {
    if (!data?.headers?.length) return;
    const n = data.headers.length;
    const defaultW = Math.floor(762 / n);
    const widths = {};
    data.headers.forEach(h => { widths[h] = defaultW; });
    setColWidths(widths);
  }, [data?.headers]);

  const onColResize = useCallback((col, width) => {
    setColWidths(prev => ({ ...prev, [col]: width }));
  }, []);

  const toggleCol = useCallback(col => {
    setVisible(prev => {
      const next = new Set(prev);
      next.has(col) ? next.delete(col) : next.add(col);
      return next;
    });
  }, []);

  // Pagination — header row fixed at 20px, body rows scale with font size
  const TABLE_H  = 595 - 131 - 53;
  const rowsPerPage = useMemo(() => {
    const ratio = bodyFontSize / 8;
    const rowH = Math.round(30 * ratio);
    const avail = TABLE_H - 20;
    return Math.max(1, Math.floor(avail / rowH));
  }, [bodyFontSize]);

  const pages = useMemo(() => {
    if (!data) return [];
    const n = data.rows.length;
    if (n === 0) return [{ s: 0, e: 0 }];
    const out = [];
    for (let i = 0; i < n; i += rowsPerPage) out.push({ s: i, e: Math.min(i + rowsPerPage, n) });
    return out;
  }, [data, rowsPerPage]);

  // Viewer content
  let viewer;
  if (loading) {
    viewer = e("div", { className: "pdf-viewer-msg" }, "Loading report\u2026");
  } else if (error) {
    viewer = e("div", { className: "pdf-viewer-msg error" }, error);
  } else if (data) {
    viewer = pages.map((p, i) =>
      e(PDFPage, {
        key: i, title, headers: data.headers, rows: data.rows,
        visible, bodyFontSize, page: i + 1, total: pages.length,
        start: p.s, end: p.e, colWidths, onColResize
      })
    );
  } else {
    viewer = e("div", { className: "pdf-viewer-msg" }, "Select a report to preview");
  }

  return e("div", { className: "app-layout" },
    e(ControlPanel, {
      reports: manifest, reportId, onReport: setReportId,
      view, onView: setView,
      columns: data ? data.headers : [], visible, onToggle: toggleCol,
      bodyFontSize, onBodyFontSize: setBodyFontSize
    }),
    e("div", { className: "pdf-viewer" }, viewer)
  );
}

// ── Mount ──
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(e(App));
