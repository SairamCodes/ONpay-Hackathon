import PDFDocument from 'pdfkit';
import { query } from '../config/db.js';
import { recordAuditLog } from '../services/auditService.js';
import { hydrateTransactionRecord } from '../services/transactionService.js';

const IN_PROGRESS_STATUSES = new Set([
  'MATCHED',
  'ACCEPTED',
  'UPI_SENT',
  'CASH_HANDED_OVER',
  'ACTIVE',
]);

function buildFilterWhere({ startDate, endDate, status, campus }, alias = 't') {
  const conditions = [];
  const params = [];

  if (startDate) {
    const d = new Date(startDate);
    if (!Number.isNaN(d.getTime())) {
      params.push(d.toISOString());
      conditions.push(`${alias}.created_at >= $${params.length}::timestamptz`);
    }
  }
  if (endDate) {
    const d = new Date(endDate);
    if (!Number.isNaN(d.getTime())) {
      // Include full end day if date-only string provided
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(endDate).trim())) {
        d.setUTCHours(23, 59, 59, 999);
      }
      params.push(d.toISOString());
      conditions.push(`${alias}.created_at <= $${params.length}::timestamptz`);
    }
  }
  if (status && status !== 'ALL') {
    const upper = String(status).trim().toUpperCase();
    if (upper === 'IN_PROGRESS') {
      conditions.push(
        `${alias}.status IN ('MATCHED', 'ACCEPTED', 'UPI_SENT', 'CASH_HANDED_OVER', 'ACTIVE')`
      );
    } else if (upper !== 'PENDING') {
      params.push(upper);
      conditions.push(`${alias}.status = $${params.length}`);
    }
  }
  if (campus && campus !== 'ALL') {
    params.push(String(campus).trim());
    conditions.push(
      `COALESCE(NULLIF(TRIM(cr.location_label), ''), NULLIF(TRIM(u_need.campus), ''), 'Unknown') = $${params.length}`
    );
  }

  return {
    whereSql: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

export async function getStudentExchangeHistory(req, res) {
  try {
    const statusFilter = String(req.query.status ?? 'ALL').trim().toUpperCase();

    const txRes = await query(
      `SELECT t.*, COALESCE(NULLIF(TRIM(cr.location_label), ''), NULLIF(TRIM(u_need.campus), ''), 'Unknown') AS campus_location
       FROM transactions t
       LEFT JOIN cash_requests cr ON cr.id = t.need_cash_request_id
       LEFT JOIN users u_need ON u_need.id = t.need_cash_user_id
       WHERE t.need_cash_user_id = $1 OR t.have_cash_user_id = $1
       ORDER BY t.created_at DESC`,
      [req.user.id]
    );

    const hydrated = [];
    for (const row of txRes.rows) {
      const item = await hydrateTransactionRecord({ query }, row, req.user.id);
      hydrated.push({
        ...item,
        campusLocation: row.campus_location || 'Unknown',
      });
    }

    const pendingReqRes = await query(
      `SELECT id, request_type, amount, location_label, remarks, status, created_at, expires_at
       FROM cash_requests
       WHERE user_id = $1 AND status = 'PENDING' AND expires_at > NOW()
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    const pendingRequests = pendingReqRes.rows.map((r) => ({
      id: r.id,
      transactionType: r.request_type,
      amountInr: Number(r.amount),
      campusLocation: r.location_label || 'Unknown',
      remarks: r.remarks || '',
      status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
      expiresAt: new Date(r.expires_at).toISOString(),
    }));

    const filteredExchanges = hydrated.filter((tx) => {
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'PENDING') return false;
      if (statusFilter === 'IN_PROGRESS') return IN_PROGRESS_STATUSES.has(tx.status);
      return tx.status === statusFilter;
    });

    return res.json({
      exchanges: filteredExchanges,
      pendingRequests: statusFilter === 'ALL' || statusFilter === 'PENDING' ? pendingRequests : [],
    });
  } catch (err) {
    console.error('[ONPay History] getStudentExchangeHistory error:', err.message);
    return res.status(500).json({ error: 'Failed to load exchange history.' });
  }
}

export async function getAdminExchangeAnalytics(req, res) {
  try {
    const { startDate, endDate, status, campus } = req.query;
    const { whereSql, params } = buildFilterWhere({ startDate, endDate, status, campus }, 't');

    const baseJoin = `
      FROM transactions t
      LEFT JOIN cash_requests cr ON cr.id = t.need_cash_request_id
      LEFT JOIN users u_need ON u_need.id = t.need_cash_user_id
      ${whereSql}
    `;

    // If status === 'PENDING', transactions table has 0 PENDING rows; we still compute pending count below
    const txRowsRes = await query(
      `SELECT
         t.id,
         t.status,
         t.amount,
         t.created_at,
         COALESCE(NULLIF(TRIM(cr.location_label), ''), NULLIF(TRIM(u_need.campus), ''), 'Unknown') AS campus_location
       ${baseJoin}`,
      params
    );

    const txRows = String(status ?? '').toUpperCase() === 'PENDING' ? [] : txRowsRes.rows;

    // Pending requests count (from cash_requests)
    const pendingConds = [`cr.status = 'PENDING'`, `cr.expires_at > NOW()`];
    const pendingParams = [];
    if (startDate) {
      const d = new Date(startDate);
      if (!Number.isNaN(d.getTime())) {
        pendingParams.push(d.toISOString());
        pendingConds.push(`cr.created_at >= $${pendingParams.length}::timestamptz`);
      }
    }
    if (endDate) {
      const d = new Date(endDate);
      if (!Number.isNaN(d.getTime())) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(endDate).trim())) {
          d.setUTCHours(23, 59, 59, 999);
        }
        pendingParams.push(d.toISOString());
        pendingConds.push(`cr.created_at <= $${pendingParams.length}::timestamptz`);
      }
    }
    if (campus && campus !== 'ALL') {
      pendingParams.push(String(campus).trim());
      pendingConds.push(
        `COALESCE(NULLIF(TRIM(cr.location_label), ''), NULLIF(TRIM(u.campus), ''), 'Unknown') = $${pendingParams.length}`
      );
    }

    const pendingRes = await query(
      `SELECT COUNT(*)::int AS cnt
       FROM cash_requests cr
       LEFT JOIN users u ON u.id = cr.user_id
       WHERE ${pendingConds.join(' AND ')}`,
      pendingParams
    );
    const pendingCount =
      status && status !== 'ALL' && String(status).toUpperCase() !== 'PENDING'
        ? 0
        : Number(pendingRes.rows[0]?.cnt ?? 0);

    const byStatus = {
      PENDING: pendingCount,
      IN_PROGRESS: 0,
      COMPLETED: 0,
      CANCELLED: 0,
      EXPIRED: 0,
      DISPUTED: 0,
    };

    const hourCounts = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      count: 0,
    }));

    const campusMap = new Map();

    for (const row of txRows) {
      if (IN_PROGRESS_STATUSES.has(row.status)) {
        byStatus.IN_PROGRESS++;
      } else if (Object.prototype.hasOwnProperty.call(byStatus, row.status)) {
        byStatus[row.status]++;
      }

      // Asia/Kolkata (UTC+05:30) hourly bucket
      const dt = new Date(row.created_at);
      const istMs = dt.getTime() + 330 * 60_000;
      const istHour = new Date(istMs).getUTCHours();
      hourCounts[istHour].count++;

      const camp = row.campus_location || 'Unknown';
      campusMap.set(camp, (campusMap.get(camp) ?? 0) + 1);
    }

    const [ratingRes, trustRes, campusesRes] = await Promise.all([
      query(`SELECT COUNT(*)::int AS total_ratings, AVG(rating)::numeric(10,2) AS avg_rating FROM exchange_ratings`),
      query(`SELECT AVG(trust_score)::numeric(10,1) AS avg_trust FROM users WHERE role = 'STUDENT'`),
      query(
        `SELECT DISTINCT COALESCE(NULLIF(TRIM(cr.location_label), ''), NULLIF(TRIM(u.campus), ''), 'Unknown') AS campus_location
         FROM cash_requests cr
         LEFT JOIN users u ON u.id = cr.user_id
         ORDER BY campus_location ASC`
      ),
    ]);

    const totalExchanges = txRows.length;
    const completedExchanges = byStatus.COMPLETED;
    const cancelledExchanges = byStatus.CANCELLED;

    return res.json({
      timezone: 'Asia/Kolkata (UTC+05:30)',
      summary: {
        totalExchanges,
        completedExchanges,
        completionRate:
          totalExchanges > 0 ? Number(((completedExchanges / totalExchanges) * 100).toFixed(1)) : 0,
        cancellationRate:
          totalExchanges > 0 ? Number(((cancelledExchanges / totalExchanges) * 100).toFixed(1)) : 0,
        activeExchanges: byStatus.IN_PROGRESS,
        totalRatings: Number(ratingRes.rows[0]?.total_ratings ?? 0),
        averageRating:
          ratingRes.rows[0]?.avg_rating !== null && ratingRes.rows[0]?.avg_rating !== undefined
            ? Number(ratingRes.rows[0].avg_rating)
            : null,
        averageTrustScore:
          trustRes.rows[0]?.avg_trust !== null && trustRes.rows[0]?.avg_trust !== undefined
            ? Number(trustRes.rows[0].avg_trust)
            : 75,
      },
      byStatus,
      byHour: hourCounts,
      byCampus: Array.from(campusMap.entries())
        .map(([campusName, count]) => ({ campus: campusName, count }))
        .sort((a, b) => b.count - a.count),
      availableCampuses: campusesRes.rows.map((r) => r.campus_location),
    });
  } catch (err) {
    console.error('[ONPay Analytics] getAdminExchangeAnalytics error:', err.message);
    return res.status(500).json({ error: 'Failed to load exchange analytics.' });
  }
}

function csvEscape(val) {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function fetchFilteredExportRows({ startDate, endDate, status }) {
  const { whereSql, params } = buildFilterWhere({ startDate, endDate, status }, 't');
  const res = await query(
    `SELECT
       t.id,
       t.amount,
       t.status,
       t.created_at,
       t.completed_at,
       u_need.full_name AS need_user_name,
       u_have.full_name AS have_user_name,
       COALESCE(NULLIF(TRIM(cr.location_label), ''), NULLIF(TRIM(u_need.campus), ''), 'Unknown') AS campus_location
     FROM transactions t
     LEFT JOIN cash_requests cr ON cr.id = t.need_cash_request_id
     LEFT JOIN users u_need ON u_need.id = t.need_cash_user_id
     LEFT JOIN users u_have ON u_have.id = t.have_cash_user_id
     ${whereSql}
     ORDER BY t.created_at DESC`,
    params
  );
  return res.rows;
}

function validateDateRange(startDate, endDate) {
  let startMs = null;
  let endMs = null;
  if (startDate !== undefined && startDate !== '') {
    const d = new Date(startDate);
    if (Number.isNaN(d.getTime())) {
      return { valid: false, error: 'Invalid startDate parameter.' };
    }
    startMs = d.getTime();
  }
  if (endDate !== undefined && endDate !== '') {
    const d = new Date(endDate);
    if (Number.isNaN(d.getTime())) {
      return { valid: false, error: 'Invalid endDate parameter.' };
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(endDate).trim())) {
      d.setUTCHours(23, 59, 59, 999);
    }
    endMs = d.getTime();
  }
  if (startMs !== null && endMs !== null && startMs > endMs) {
    return { valid: false, error: 'startDate cannot be after endDate.' };
  }
  return { valid: true };
}

export async function exportExchangesCsv(req, res) {
  try {
    const { startDate, endDate, status } = req.query;
    const dateCheck = validateDateRange(startDate, endDate);
    if (!dateCheck.valid) {
      return res.status(400).json({ error: dateCheck.error });
    }
    const rows = await fetchFilteredExportRows({ startDate, endDate, status });

    const headers = [
      'Exchange ID',
      'Need Cash Participant',
      'Have Cash Participant',
      'Amount (INR)',
      'Status',
      'Campus / Location',
      'Created At (ISO)',
      'Completed At (ISO)',
    ];

    const lines = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.id,
          r.need_user_name || 'Student',
          r.have_user_name || 'Student',
          Number(r.amount),
          r.status,
          r.campus_location || 'Unknown',
          new Date(r.created_at).toISOString(),
          r.completed_at ? new Date(r.completed_at).toISOString() : '',
        ]
          .map(csvEscape)
          .join(',')
      ),
    ];

    await recordAuditLog({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'EXPORT_EXCHANGES_CSV',
      targetType: 'EXPORT',
      targetId: 'exchanges.csv',
      outcome: 'SUCCESS',
      metadata: {
        rowCount: rows.length,
        startDate: startDate || null,
        endDate: endDate || null,
        status: status || 'ALL',
      },
    }).catch(() => {});

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="onpay-exchanges-report.csv"');
    return res.send('\uFEFF' + lines.join('\n') + '\n');
  } catch (err) {
    console.error('[ONPay Export] exportExchangesCsv error:', err.message);
    return res.status(500).json({ error: 'Failed to export CSV.' });
  }
}

export async function exportExchangesPdf(req, res) {
  try {
    const { startDate, endDate, status } = req.query;
    const dateCheck = validateDateRange(startDate, endDate);
    if (!dateCheck.valid) {
      return res.status(400).json({ error: dateCheck.error });
    }
    const rows = await fetchFilteredExportRows({ startDate, endDate, status });

    const total = rows.length;
    const completed = rows.filter((r) => r.status === 'COMPLETED').length;
    const totalVolume = rows
      .filter((r) => r.status === 'COMPLETED')
      .reduce((sum, r) => sum + Number(r.amount), 0);

    const doc = new PDFDocument({ margin: 40, size: 'A4', bufferPages: true });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));

    const pdfDone = new Promise((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    // Header & Branding
    doc.fontSize(18).fillColor('#2563EB').text('ONPay', { continued: true });
    doc.fillColor('#172B4D').text(' — Exchange Analytics Report');
    doc.fontSize(9).fillColor('#475569').text(`Generated: ${new Date().toISOString()}`);
    doc.text(
      `Applied Filters: Start=${startDate || 'Any'} | End=${endDate || 'Any'} | Status=${
        status || 'ALL'
      }`
    );
    doc.moveDown(0.8);

    // Summary Box
    doc
      .fontSize(10)
      .fillColor('#172B4D')
      .text(
        `Summary: Total Exchanges = ${total}   |   Completed = ${completed}   |   Completed Volume = INR ${totalVolume}`
      );
    doc.moveDown(1);

    // Table Header
    const colX = [40, 110, 200, 290, 340, 415, 495];
    const renderTableHeader = () => {
      const y = doc.y;
      doc.fontSize(8).fillColor('#2563EB');
      doc.text('Exchange ID', colX[0], y, { width: 65 });
      doc.text('Need Cash', colX[1], y, { width: 85 });
      doc.text('Have Cash', colX[2], y, { width: 85 });
      doc.text('INR', colX[3], y, { width: 45 });
      doc.text('Status', colX[4], y, { width: 70 });
      doc.text('Campus', colX[5], y, { width: 75 });
      doc.text('Date', colX[6], y, { width: 60 });
      doc.moveDown(0.8);
      doc
        .moveTo(40, doc.y)
        .lineTo(555, doc.y)
        .strokeColor('#DCEBFF')
        .stroke();
      doc.moveDown(0.4);
    };

    renderTableHeader();

    for (const r of rows) {
      if (doc.y > 750) {
        doc.addPage();
        renderTableHeader();
      }
      const y = doc.y;
      doc.fontSize(7.5).fillColor('#172B4D');
      doc.text(String(r.id).slice(0, 8), colX[0], y, { width: 65 });
      doc.text(String(r.need_user_name || 'Student').slice(0, 16), colX[1], y, { width: 85 });
      doc.text(String(r.have_user_name || 'Student').slice(0, 16), colX[2], y, { width: 85 });
      doc.text(String(Number(r.amount)), colX[3], y, { width: 45 });
      doc.text(String(r.status), colX[4], y, { width: 70 });
      doc.text(String(r.campus_location || 'Unknown').slice(0, 14), colX[5], y, { width: 75 });
      doc.text(new Date(r.created_at).toISOString().slice(0, 10), colX[6], y, { width: 60 });
      doc.moveDown(0.9);
    }

    if (rows.length === 0) {
      doc.fontSize(10).fillColor('#718096').text('No exchange records match the selected filters.');
    }

    // Add page numbers on all pages
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .fontSize(8)
        .fillColor('#718096')
        .text(`Page ${i + 1} of ${range.count}`, 40, 800, { align: 'right', width: 515 });
    }

    doc.end();
    const pdfBuffer = await pdfDone;

    await recordAuditLog({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'EXPORT_EXCHANGES_PDF',
      targetType: 'EXPORT',
      targetId: 'exchanges.pdf',
      outcome: 'SUCCESS',
      metadata: {
        rowCount: rows.length,
        startDate: startDate || null,
        endDate: endDate || null,
        status: status || 'ALL',
      },
    }).catch(() => {});

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="onpay-exchanges-report.pdf"');
    return res.send(pdfBuffer);
  } catch (err) {
    console.error('[ONPay Export] exportExchangesPdf error:', err.message);
    return res.status(500).json({ error: 'Failed to export PDF.' });
  }
}
