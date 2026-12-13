use std::fs;
use std::path::Path;
use chrono::Utc;
use rusqlite::{params, Connection, Result};
use sha2::{Digest, Sha256};
use uuid::Uuid;

pub fn sha256_hex(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    let mut out = String::with_capacity(digest.len() * 2);
    for b in digest {
        out.push_str(&format!("{:02x}", b));
    }
    out
}

use crate::models::{
    CreateRecordRequest, CreateTemplateRequest, DailyTrendPoint, DashboardStats, ExtractedRecord,
    MonitorConfig, MonitorLog, NotificationItem, NotificationsResponse, PdfFile, RecordFieldValue,
    Template, TemplateBreakdown, TemplateField, UpdateMonitorConfigRequest, UpdateRecordRequest,
    UpdateTemplateRequest,
};
use crate::sample_pdf::generate_sample_pdf;

pub fn init_db(conn: &Connection, storage_dir: &Path) -> Result<()> {
    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA busy_timeout = 5000;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS templates (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            color TEXT NOT NULL DEFAULT '#3182CE',
            sample_file_id TEXT,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS template_fields (
            id TEXT PRIMARY KEY,
            template_id TEXT NOT NULL,
            field_key TEXT NOT NULL,
            label TEXT NOT NULL,
            data_type TEXT NOT NULL DEFAULT 'text',
            page_number INTEGER NOT NULL DEFAULT 1,
            x REAL NOT NULL,
            y REAL NOT NULL,
            width REAL NOT NULL,
            height REAL NOT NULL,
            sort_order INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS pdf_files (
            id TEXT PRIMARY KEY,
            filename TEXT NOT NULL,
            file_size INTEGER NOT NULL,
            page_count INTEGER NOT NULL DEFAULT 1,
            storage_path TEXT NOT NULL,
            content_hash TEXT,
            template_id TEXT,
            status TEXT NOT NULL DEFAULT 'uploaded',
            uploaded_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS extracted_records (
            id TEXT PRIMARY KEY,
            pdf_file_id TEXT NOT NULL,
            template_id TEXT NOT NULL,
            review_status TEXT NOT NULL DEFAULT 'pending',
            avg_confidence REAL NOT NULL DEFAULT 100.0,
            extracted_at TEXT NOT NULL,
            FOREIGN KEY (pdf_file_id) REFERENCES pdf_files(id) ON DELETE CASCADE,
            FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS record_values (
            id TEXT PRIMARY KEY,
            record_id TEXT NOT NULL,
            field_key TEXT NOT NULL,
            label TEXT NOT NULL,
            data_type TEXT NOT NULL DEFAULT 'text',
            value TEXT NOT NULL,
            confidence REAL NOT NULL DEFAULT 100.0,
            page_number INTEGER NOT NULL DEFAULT 1,
            x REAL NOT NULL,
            y REAL NOT NULL,
            width REAL NOT NULL,
            height REAL NOT NULL,
            FOREIGN KEY (record_id) REFERENCES extracted_records(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS monitor_config (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            enabled INTEGER NOT NULL DEFAULT 0,
            watch_dir TEXT NOT NULL DEFAULT '',
            template_id TEXT,
            poll_interval_secs INTEGER NOT NULL DEFAULT 3,
            last_scan_at TEXT
        );

        INSERT OR IGNORE INTO monitor_config (id, enabled, watch_dir, template_id, poll_interval_secs)
        VALUES (1, 0, '', NULL, 3);

        CREATE TABLE IF NOT EXISTS monitor_logs (
            id TEXT PRIMARY KEY,
            filename TEXT NOT NULL,
            status TEXT NOT NULL,
            message TEXT NOT NULL DEFAULT '',
            pdf_file_id TEXT,
            record_id TEXT,
            template_id TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notifications (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            message TEXT NOT NULL DEFAULT '',
            level TEXT NOT NULL DEFAULT 'info',
            filename TEXT,
            pdf_file_id TEXT,
            record_id TEXT,
            is_read INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );
        ",
    )?;

    // Safe migration for existing databases without content_hash column
    let has_hash_col: bool = {
        let mut stmt = conn.prepare("PRAGMA table_info(pdf_files)")?;
        let cols = stmt.query_map([], |r| r.get::<_, String>(1))?;
        let mut found = false;
        for c in cols {
            if c? == "content_hash" {
                found = true;
                break;
            }
        }
        found
    };
    if !has_hash_col {
        conn.execute("ALTER TABLE pdf_files ADD COLUMN content_hash TEXT", [])?;
    }

    // Backfill content_hash for any existing rows missing it
    {
        let mut stmt = conn.prepare(
            "SELECT id, storage_path FROM pdf_files WHERE content_hash IS NULL OR content_hash = ''",
        )?;
        let missing: Vec<(String, String)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
            .filter_map(|r| r.ok())
            .collect();
        for (id, path) in missing {
            if let Ok(bytes) = fs::read(&path) {
                let hash = sha256_hex(&bytes);
                let _ = conn.execute(
                    "UPDATE pdf_files SET content_hash = ?1 WHERE id = ?2",
                    params![hash, id],
                );
            }
        }
    }

    // Deduplicate any pre-existing duplicate pdf_files rows before enforcing UNIQUE index
    {
        let mut stmt = conn.prepare(
            "SELECT id, content_hash, storage_path FROM pdf_files
             WHERE content_hash IS NOT NULL AND content_hash != ''
             ORDER BY uploaded_at ASC",
        )?;
        let rows: Vec<(String, String, String)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .filter_map(|r| r.ok())
            .collect();

        let mut canonical_by_hash: std::collections::HashMap<String, String> =
            std::collections::HashMap::new();
        for (id, hash, path) in rows {
            if let Some(keep_id) = canonical_by_hash.get(&hash) {
                let _ = conn.execute(
                    "UPDATE extracted_records SET pdf_file_id = ?1 WHERE pdf_file_id = ?2",
                    params![keep_id, &id],
                );
                let _ = conn.execute(
                    "UPDATE templates SET sample_file_id = ?1 WHERE sample_file_id = ?2",
                    params![keep_id, &id],
                );
                let _ = conn.execute("DELETE FROM pdf_files WHERE id = ?1", params![&id]);
                let _ = fs::remove_file(&path);
            } else {
                canonical_by_hash.insert(hash, id);
            }
        }
    }

    // Enforce strict database-level uniqueness on PDF content_hash
    conn.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_pdf_files_content_hash
         ON pdf_files(content_hash)
         WHERE content_hash IS NOT NULL AND content_hash != ''",
        [],
    )?;

    let tpl_count: i64 = conn.query_row("SELECT COUNT(*) FROM templates", [], |r| r.get(0))?;
    if tpl_count == 0 {
        seed_demo_data(conn, storage_dir)?;
    }
    Ok(())
}

fn seed_demo_data(conn: &Connection, storage_dir: &Path) -> Result<()> {
    let _ = fs::create_dir_all(storage_dir);

    struct SeedDoc<'a> {
        tpl_id: &'a str,
        tpl_name: &'a str,
        tpl_desc: &'a str,
        color: &'a str,
        filename: &'a str,
        title: &'a str,
        subtitle: &'a str,
        doc_no: &'a str,
        doc_date: &'a str,
        party_a_label: &'a str,
        party_a: &'a str,
        party_b_label: &'a str,
        party_b: &'a str,
        item_desc: &'a str,
        total_label: &'a str,
        total_value: &'a str,
        numeric_raw: &'a str,
        status: &'a str,
        confidence: f64,
        extracted_at: &'a str,
    }

    let seeds = vec![
        SeedDoc {
            tpl_id: "tpl-invoice",
            tpl_name: "Commercial Invoice",
            tpl_desc: "Standard A4 VAT & Commercial Invoice template",
            color: "#3182CE",
            filename: "INV-2026-0881_ApexTech.pdf",
            title: "COMMERCIAL INVOICE",
            subtitle: "ELECTRONIC TAX & BILLING STATEMENT",
            doc_no: "INV-2026-0881",
            doc_date: "2026-12-10",
            party_a_label: "BUYER / BILL TO",
            party_a: "Apex Intelligent Systems Ltd.",
            party_b_label: "SELLER / ISSUER",
            party_b: "CloudSail Supply Chain Inc.",
            item_desc: "Industrial Precision Sensor Module (Series-X)",
            total_label: "TOTAL AMOUNT DUE (USD)",
            total_value: "48600.00",
            numeric_raw: "48600.00",
            status: "confirmed",
            confidence: 99.0,
            extracted_at: "2026-12-10T14:20:00Z",
        },
        SeedDoc {
            tpl_id: "tpl-invoice",
            tpl_name: "Commercial Invoice",
            tpl_desc: "Standard A4 VAT & Commercial Invoice template",
            color: "#3182CE",
            filename: "INV-2026-0885_VisionMech.pdf",
            title: "COMMERCIAL INVOICE",
            subtitle: "ELECTRONIC TAX & BILLING STATEMENT",
            doc_no: "INV-2026-0885",
            doc_date: "2026-12-11",
            party_a_label: "BUYER / BILL TO",
            party_a: "Vision Precision Mechanics Co.",
            party_b_label: "SELLER / ISSUER",
            party_b: "CloudSail Supply Chain Inc.",
            item_desc: "Automated Optical Inspection Unit (AOI-V4)",
            total_label: "TOTAL AMOUNT DUE (USD)",
            total_value: "129500.00",
            numeric_raw: "129500.00",
            status: "pending",
            confidence: 87.5,
            extracted_at: "2026-12-11T16:05:00Z",
        },
        SeedDoc {
            tpl_id: "tpl-lab",
            tpl_name: "Quality Inspection Report",
            tpl_desc: "CNAS Lab quality pass-rate & batch test certificate",
            color: "#38A169",
            filename: "LAB-2026-0441_CellBatchA9.pdf",
            title: "QUALITY INSPECTION REPORT",
            subtitle: "LABORATORY COMPLIANCE CERTIFICATE",
            doc_no: "QC-2026-0441",
            doc_date: "2026-12-12",
            party_a_label: "SAMPLE BATCH",
            party_a: "Lithium Cell Batch #A9-2026",
            party_b_label: "TESTING LAB",
            party_b: "East-China CNAS Testing Center",
            item_desc: "Thermal Cycle & Dimensional Tolerance Test",
            total_label: "OVERALL PASS RATE (%)",
            total_value: "99.4",
            numeric_raw: "99.4",
            status: "confirmed",
            confidence: 98.2,
            extracted_at: "2026-12-12T10:15:00Z",
        },
        SeedDoc {
            tpl_id: "tpl-waybill",
            tpl_name: "Logistics Settlement",
            tpl_desc: "Freight & cold-chain carrier settlement statement",
            color: "#805AD5",
            filename: "WB-2026-7731_ColdChain.pdf",
            title: "LOGISTICS SETTLEMENT",
            subtitle: "FREIGHT CARRIER BILLING SUMMARY",
            doc_no: "WB-2026-7731",
            doc_date: "2026-12-13",
            party_a_label: "CARRIER",
            party_a: "SwiftEast Cold-Chain Logistics",
            party_b_label: "SETTLEMENT HUB",
            party_b: "Hangzhou Regional Distribution",
            item_desc: "Dedicated Refrigerated Line-Haul Transport",
            total_label: "TOTAL FREIGHT CHARGE (USD)",
            total_value: "18400.00",
            numeric_raw: "18400.00",
            status: "confirmed",
            confidence: 96.5,
            extracted_at: "2026-12-13T09:30:00Z",
        },
    ];

    let now = Utc::now().to_rfc3339();
    let mut created_templates = std::collections::HashSet::new();

    for (idx, s) in seeds.iter().enumerate() {
        let file_id = format!("pdf-seed-{}", idx + 1);
        let pdf_bytes = generate_sample_pdf(
            s.title,
            s.subtitle,
            s.doc_no,
            s.doc_date,
            s.party_a_label,
            s.party_a,
            s.party_b_label,
            s.party_b,
            s.item_desc,
            s.total_label,
            s.total_value,
        );
        let disk_path = storage_dir.join(format!("{}.pdf", file_id));
        let _ = fs::write(&disk_path, &pdf_bytes);

        if created_templates.insert(s.tpl_id) {
            conn.execute(
                "INSERT INTO templates (id, name, description, color, sample_file_id, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![s.tpl_id, s.tpl_name, s.tpl_desc, s.color, &file_id, &now],
            )?;

            let fields = vec![
                ("doc_no", "Document No", "text", 68.5, 5.4, 26.0, 3.6),
                ("doc_date", "Document Date", "date", 68.5, 8.3, 26.0, 3.6),
                ("party_a", "Primary Party / Batch", "text", 7.8, 20.6, 39.5, 4.4),
                ("party_b", "Issuer / Lab / Hub", "text", 53.0, 20.6, 39.5, 4.4),
                (
                    "total_value",
                    if s.tpl_id == "tpl-lab" {
                        "Pass Rate (%)"
                    } else {
                        "Total Amount"
                    },
                    if s.tpl_id == "tpl-lab" {
                        "number"
                    } else {
                        "currency"
                    },
                    66.5,
                    56.8,
                    26.5,
                    4.8,
                ),
            ];

            for (order, (key, label, dtype, x, y, w, h)) in fields.iter().enumerate() {
                conn.execute(
                    "INSERT INTO template_fields (id, template_id, field_key, label, data_type, page_number, x, y, width, height, sort_order)
                     VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?7, ?8, ?9, ?10)",
                    params![
                        Uuid::new_v4().to_string(),
                        s.tpl_id,
                        key,
                        label,
                        dtype,
                        x,
                        y,
                        w,
                        h,
                        order as i32
                    ],
                )?;
            }
        }

        let hash = sha256_hex(&pdf_bytes);
        conn.execute(
            "INSERT INTO pdf_files (id, filename, file_size, page_count, storage_path, content_hash, template_id, status, uploaded_at)
             VALUES (?1, ?2, ?3, 1, ?4, ?5, ?6, ?7, ?8)",
            params![
                &file_id,
                s.filename,
                pdf_bytes.len() as i64,
                disk_path.to_string_lossy().to_string(),
                &hash,
                s.tpl_id,
                s.status,
                s.extracted_at
            ],
        )?;

        let rec_id = format!("rec-seed-{}", idx + 1);
        conn.execute(
            "INSERT INTO extracted_records (id, pdf_file_id, template_id, review_status, avg_confidence, extracted_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![&rec_id, &file_id, s.tpl_id, s.status, s.confidence, s.extracted_at],
        )?;

        let vals = vec![
            ("doc_no", "Document No", "text", s.doc_no, 99.0, 68.5, 5.4, 26.0, 3.6),
            ("doc_date", "Document Date", "date", s.doc_date, 98.5, 68.5, 8.3, 26.0, 3.6),
            ("party_a", "Primary Party / Batch", "text", s.party_a, s.confidence, 7.8, 20.6, 39.5, 4.4),
            ("party_b", "Issuer / Lab / Hub", "text", s.party_b, 97.0, 53.0, 20.6, 39.5, 4.4),
            (
                "total_value",
                if s.tpl_id == "tpl-lab" {
                    "Pass Rate (%)"
                } else {
                    "Total Amount"
                },
                if s.tpl_id == "tpl-lab" {
                    "number"
                } else {
                    "currency"
                },
                s.numeric_raw,
                s.confidence,
                66.5,
                56.8,
                26.5,
                4.8,
            ),
        ];

        for (key, label, dtype, val, conf, x, y, w, h) in vals {
            conn.execute(
                "INSERT INTO record_values (id, record_id, field_key, label, data_type, value, confidence, page_number, x, y, width, height)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, ?8, ?9, ?10, ?11)",
                params![Uuid::new_v4().to_string(), &rec_id, key, label, dtype, val, conf, x, y, w, h],
            )?;
        }
    }

    Ok(())
}

// ---------- Templates ----------
pub fn list_templates(conn: &Connection) -> Result<Vec<Template>> {
    let mut stmt = conn.prepare(
        "SELECT id, name, description, color, sample_file_id, updated_at
         FROM templates ORDER BY updated_at DESC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(Template {
            id: row.get(0)?,
            name: row.get(1)?,
            description: row.get(2)?,
            color: row.get(3)?,
            sample_file_id: row.get(4)?,
            updated_at: row.get(5)?,
            fields: vec![],
        })
    })?;

    let mut templates = Vec::new();
    for r in rows {
        let mut t = r?;
        t.fields = get_template_fields(conn, &t.id)?;
        templates.push(t);
    }
    Ok(templates)
}

pub fn get_template_fields(conn: &Connection, template_id: &str) -> Result<Vec<TemplateField>> {
    let mut stmt = conn.prepare(
        "SELECT id, field_key, label, data_type, page_number, x, y, width, height
         FROM template_fields WHERE template_id = ?1 ORDER BY sort_order ASC",
    )?;
    let rows = stmt.query_map(params![template_id], |row| {
        Ok(TemplateField {
            id: row.get(0)?,
            field_key: row.get(1)?,
            label: row.get(2)?,
            data_type: row.get(3)?,
            page_number: row.get(4)?,
            x: row.get(5)?,
            y: row.get(6)?,
            width: row.get(7)?,
            height: row.get(8)?,
        })
    })?;
    let mut fields = Vec::new();
    for r in rows {
        fields.push(r?);
    }
    Ok(fields)
}

pub fn create_template(conn: &Connection, req: &CreateTemplateRequest) -> Result<Template> {
    let id = format!("tpl-{}", &Uuid::new_v4().to_string()[..8]);
    let now = Utc::now().to_rfc3339();
    let desc = req.description.clone().unwrap_or_default();
    let color = req.color.clone().unwrap_or_else(|| "#3182CE".to_string());

    conn.execute(
        "INSERT INTO templates (id, name, description, color, sample_file_id, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![&id, &req.name, &desc, &color, &req.sample_file_id, &now],
    )?;

    for (idx, f) in req.fields.iter().enumerate() {
        let fid = f
            .id
            .clone()
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        conn.execute(
            "INSERT INTO template_fields (id, template_id, field_key, label, data_type, page_number, x, y, width, height, sort_order)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                fid,
                &id,
                &f.field_key,
                &f.label,
                &f.data_type,
                f.page_number,
                f.x,
                f.y,
                f.width,
                f.height,
                idx as i32
            ],
        )?;
    }

    let fields = get_template_fields(conn, &id)?;
    Ok(Template {
        id,
        name: req.name.clone(),
        description: desc,
        color,
        sample_file_id: req.sample_file_id.clone(),
        updated_at: now,
        fields,
    })
}

pub fn update_template(
    conn: &Connection,
    id: &str,
    req: &UpdateTemplateRequest,
) -> Result<Option<Template>> {
    let exists: i64 = conn.query_row(
        "SELECT COUNT(*) FROM templates WHERE id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    if exists == 0 {
        return Ok(None);
    }

    let now = Utc::now().to_rfc3339();
    let desc = req.description.clone().unwrap_or_default();
    let color = req.color.clone().unwrap_or_else(|| "#3182CE".to_string());

    conn.execute(
        "UPDATE templates SET name = ?1, description = ?2, color = ?3, sample_file_id = COALESCE(?4, sample_file_id), updated_at = ?5 WHERE id = ?6",
        params![&req.name, &desc, &color, &req.sample_file_id, &now, id],
    )?;

    conn.execute("DELETE FROM template_fields WHERE template_id = ?1", params![id])?;
    for (idx, f) in req.fields.iter().enumerate() {
        let fid = f
            .id
            .clone()
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        conn.execute(
            "INSERT INTO template_fields (id, template_id, field_key, label, data_type, page_number, x, y, width, height, sort_order)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                fid,
                id,
                &f.field_key,
                &f.label,
                &f.data_type,
                f.page_number,
                f.x,
                f.y,
                f.width,
                f.height,
                idx as i32
            ],
        )?;
    }

    let sample_file_id: Option<String> = conn.query_row(
        "SELECT sample_file_id FROM templates WHERE id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    let fields = get_template_fields(conn, id)?;
    Ok(Some(Template {
        id: id.to_string(),
        name: req.name.clone(),
        description: desc,
        color,
        sample_file_id,
        updated_at: now,
        fields,
    }))
}

pub fn delete_template(conn: &Connection, id: &str) -> Result<bool> {
    let affected = conn.execute("DELETE FROM templates WHERE id = ?1", params![id])?;
    Ok(affected > 0)
}

// ---------- PDF Files ----------
pub fn find_pdf_by_hash(conn: &Connection, hash: &str) -> Result<Option<PdfFile>> {
    let mut stmt = conn.prepare(
        "SELECT f.id, f.filename, f.file_size, f.page_count, f.content_hash, f.template_id, t.name, f.status, f.uploaded_at,
                (SELECT COUNT(*) FROM extracted_records r WHERE r.pdf_file_id = f.id) as rec_count
         FROM pdf_files f
         LEFT JOIN templates t ON f.template_id = t.id
         WHERE f.content_hash = ?1
         LIMIT 1",
    )?;
    let mut rows = stmt.query(params![hash])?;
    if let Some(row) = rows.next()? {
        Ok(Some(PdfFile {
            id: row.get(0)?,
            filename: row.get(1)?,
            file_size: row.get(2)?,
            page_count: row.get(3)?,
            content_hash: row.get(4)?,
            template_id: row.get(5)?,
            template_name: row.get(6)?,
            status: row.get(7)?,
            uploaded_at: row.get(8)?,
            record_count: row.get(9)?,
        }))
    } else {
        Ok(None)
    }
}

pub fn insert_pdf_file(
    conn: &Connection,
    id: &str,
    filename: &str,
    file_size: i64,
    page_count: i32,
    storage_path: &str,
    content_hash: &str,
    template_id: Option<&str>,
) -> Result<PdfFile> {
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO pdf_files (id, filename, file_size, page_count, storage_path, content_hash, template_id, status, uploaded_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'uploaded', ?8)",
        params![id, filename, file_size, page_count, storage_path, content_hash, template_id, &now],
    )?;

    Ok(PdfFile {
        id: id.to_string(),
        filename: filename.to_string(),
        file_size,
        page_count,
        content_hash: Some(content_hash.to_string()),
        template_id: template_id.map(|s| s.to_string()),
        template_name: None,
        status: "uploaded".to_string(),
        uploaded_at: now,
        record_count: 0,
    })
}

pub fn list_pdf_files(conn: &Connection) -> Result<Vec<PdfFile>> {
    let mut stmt = conn.prepare(
        "SELECT f.id, f.filename, f.file_size, f.page_count, f.content_hash, f.template_id, t.name, f.status, f.uploaded_at,
                (SELECT COUNT(*) FROM extracted_records r WHERE r.pdf_file_id = f.id) as rec_count
         FROM pdf_files f
         LEFT JOIN templates t ON f.template_id = t.id
         ORDER BY f.uploaded_at DESC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(PdfFile {
            id: row.get(0)?,
            filename: row.get(1)?,
            file_size: row.get(2)?,
            page_count: row.get(3)?,
            content_hash: row.get(4)?,
            template_id: row.get(5)?,
            template_name: row.get(6)?,
            status: row.get(7)?,
            uploaded_at: row.get(8)?,
            record_count: row.get(9)?,
        })
    })?;
    let mut files = Vec::new();
    for r in rows {
        files.push(r?);
    }
    Ok(files)
}

pub fn get_pdf_file_path(conn: &Connection, id: &str) -> Result<Option<(String, String)>> {
    let mut stmt = conn.prepare("SELECT storage_path, filename FROM pdf_files WHERE id = ?1")?;
    let mut rows = stmt.query(params![id])?;
    if let Some(row) = rows.next()? {
        Ok(Some((row.get(0)?, row.get(1)?)))
    } else {
        Ok(None)
    }
}

pub fn delete_pdf_file(conn: &Connection, id: &str) -> Result<Option<String>> {
    let path = get_pdf_file_path(conn, id)?.map(|(p, _)| p);
    let affected = conn.execute("DELETE FROM pdf_files WHERE id = ?1", params![id])?;
    if affected > 0 {
        Ok(path)
    } else {
        Ok(None)
    }
}

// ---------- Records ----------
pub fn list_records(
    conn: &Connection,
    template_id: Option<&str>,
    status: Option<&str>,
    search: Option<&str>,
) -> Result<Vec<ExtractedRecord>> {
    let mut stmt = conn.prepare(
        "SELECT r.id, r.pdf_file_id, f.filename, f.file_size, f.page_count,
                r.template_id, t.name, r.review_status, r.avg_confidence, r.extracted_at
         FROM extracted_records r
         JOIN pdf_files f ON r.pdf_file_id = f.id
         JOIN templates t ON r.template_id = t.id
         ORDER BY r.extracted_at DESC",
    )?;

    let rows = stmt.query_map([], |row| {
        Ok(ExtractedRecord {
            id: row.get(0)?,
            pdf_file_id: row.get(1)?,
            pdf_filename: row.get(2)?,
            pdf_file_size: row.get(3)?,
            pdf_page_count: row.get(4)?,
            template_id: row.get(5)?,
            template_name: row.get(6)?,
            review_status: row.get(7)?,
            avg_confidence: row.get(8)?,
            extracted_at: row.get(9)?,
            values: vec![],
        })
    })?;

    let q_lower = search.map(|s| s.trim().to_lowercase()).filter(|s| !s.is_empty());
    let mut out = Vec::new();
    for r in rows {
        let mut rec = r?;
        if let Some(tid) = template_id {
            if !tid.is_empty() && tid != "all" && rec.template_id != tid {
                continue;
            }
        }
        if let Some(st) = status {
            if !st.is_empty() && st != "all" && rec.review_status != st {
                continue;
            }
        }
        rec.values = get_record_values(conn, &rec.id)?;

        if let Some(ref q) = q_lower {
            let in_file = rec.pdf_filename.to_lowercase().contains(q);
            let in_tpl = rec.template_name.to_lowercase().contains(q);
            let in_vals = rec
                .values
                .iter()
                .any(|v| v.value.to_lowercase().contains(q) || v.label.to_lowercase().contains(q));
            if !in_file && !in_tpl && !in_vals {
                continue;
            }
        }
        out.push(rec);
    }
    Ok(out)
}

pub fn get_record_values(conn: &Connection, record_id: &str) -> Result<Vec<RecordFieldValue>> {
    let mut stmt = conn.prepare(
        "SELECT field_key, label, data_type, value, confidence, page_number, x, y, width, height
         FROM record_values WHERE record_id = ?1",
    )?;
    let rows = stmt.query_map(params![record_id], |row| {
        Ok(RecordFieldValue {
            field_key: row.get(0)?,
            label: row.get(1)?,
            data_type: row.get(2)?,
            value: row.get(3)?,
            confidence: row.get(4)?,
            page_number: row.get(5)?,
            x: row.get(6)?,
            y: row.get(7)?,
            width: row.get(8)?,
            height: row.get(9)?,
        })
    })?;
    let mut vals = Vec::new();
    for r in rows {
        vals.push(r?);
    }
    Ok(vals)
}

pub fn create_record(conn: &Connection, req: &CreateRecordRequest) -> Result<ExtractedRecord> {
    let id = format!("rec-{}", &Uuid::new_v4().to_string()[..8]);
    let now = Utc::now().to_rfc3339();
    let status = req
        .review_status
        .clone()
        .unwrap_or_else(|| "confirmed".to_string());
    let avg_conf = if req.values.is_empty() {
        100.0
    } else {
        req.values.iter().map(|v| v.confidence).sum::<f64>() / (req.values.len() as f64)
    };

    conn.execute(
        "INSERT INTO extracted_records (id, pdf_file_id, template_id, review_status, avg_confidence, extracted_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![&id, &req.pdf_file_id, &req.template_id, &status, avg_conf, &now],
    )?;

    for v in &req.values {
        conn.execute(
            "INSERT INTO record_values (id, record_id, field_key, label, data_type, value, confidence, page_number, x, y, width, height)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                Uuid::new_v4().to_string(),
                &id,
                &v.field_key,
                &v.label,
                &v.data_type,
                &v.value,
                v.confidence,
                v.page_number,
                v.x,
                v.y,
                v.width,
                v.height
            ],
        )?;
    }

    conn.execute(
        "UPDATE pdf_files SET template_id = ?1, status = ?2 WHERE id = ?3",
        params![&req.template_id, &status, &req.pdf_file_id],
    )?;

    let all = list_records(conn, None, None, None)?;
    Ok(all.into_iter().find(|r| r.id == id).unwrap())
}

pub fn update_record(
    conn: &Connection,
    id: &str,
    req: &UpdateRecordRequest,
) -> Result<Option<ExtractedRecord>> {
    let exists: i64 = conn.query_row(
        "SELECT COUNT(*) FROM extracted_records WHERE id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    if exists == 0 {
        return Ok(None);
    }

    let status = req
        .review_status
        .clone()
        .unwrap_or_else(|| "confirmed".to_string());
    let avg_conf = if req.values.is_empty() {
        100.0
    } else {
        req.values.iter().map(|v| v.confidence).sum::<f64>() / (req.values.len() as f64)
    };

    conn.execute(
        "UPDATE extracted_records SET review_status = ?1, avg_confidence = ?2 WHERE id = ?3",
        params![&status, avg_conf, id],
    )?;

    conn.execute("DELETE FROM record_values WHERE record_id = ?1", params![id])?;
    for v in &req.values {
        conn.execute(
            "INSERT INTO record_values (id, record_id, field_key, label, data_type, value, confidence, page_number, x, y, width, height)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                Uuid::new_v4().to_string(),
                id,
                &v.field_key,
                &v.label,
                &v.data_type,
                &v.value,
                v.confidence,
                v.page_number,
                v.x,
                v.y,
                v.width,
                v.height
            ],
        )?;
    }

    let pdf_id: String = conn.query_row(
        "SELECT pdf_file_id FROM extracted_records WHERE id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    conn.execute(
        "UPDATE pdf_files SET status = ?1 WHERE id = ?2",
        params![&status, &pdf_id],
    )?;

    let all = list_records(conn, None, None, None)?;
    Ok(all.into_iter().find(|r| r.id == id))
}

pub fn delete_record(conn: &Connection, id: &str) -> Result<bool> {
    let affected = conn.execute("DELETE FROM extracted_records WHERE id = ?1", params![id])?;
    Ok(affected > 0)
}

// ---------- Dashboard ----------
fn parse_numeric(raw: &str) -> f64 {
    let cleaned: String = raw
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == '.' || *c == '-')
        .collect();
    cleaned.parse::<f64>().unwrap_or(0.0)
}

pub fn get_dashboard_stats(
    conn: &Connection,
    template_id: Option<&str>,
) -> Result<DashboardStats> {
    let records = list_records(conn, template_id, None, None)?;
    let templates = list_templates(conn)?;
    let total_pdfs: i64 = if let Some(tid) = template_id.filter(|t| !t.is_empty() && *t != "all") {
        conn.query_row(
            "SELECT COUNT(*) FROM pdf_files WHERE template_id = ?1",
            params![tid],
            |r| r.get(0),
        )?
    } else {
        conn.query_row("SELECT COUNT(*) FROM pdf_files", [], |r| r.get(0))?
    };

    let total_records = records.len() as i64;
    let pending_records = records.iter().filter(|r| r.review_status == "pending").count() as i64;
    let confirmed_records = total_records - pending_records;
    let avg_confidence = if records.is_empty() {
        0.0
    } else {
        (records.iter().map(|r| r.avg_confidence).sum::<f64>() / (records.len() as f64) * 10.0)
            .round()
            / 10.0
    };

    let mut total_numeric_sum = 0.0;
    let mut tpl_map: std::collections::HashMap<String, (i64, f64)> =
        std::collections::HashMap::new();
    let mut date_map: std::collections::BTreeMap<String, (i64, f64)> =
        std::collections::BTreeMap::new();

    for r in &records {
        let mut rec_amount = 0.0;
        for v in &r.values {
            if v.data_type == "currency" {
                rec_amount += parse_numeric(&v.value);
            }
        }
        total_numeric_sum += rec_amount;

        let entry = tpl_map.entry(r.template_id.clone()).or_insert((0, 0.0));
        entry.0 += 1;
        entry.1 += rec_amount;

        let day = r.extracted_at.get(0..10).unwrap_or("2026-12-13").to_string();
        let d_entry = date_map.entry(day).or_insert((0, 0.0));
        d_entry.0 += 1;
        d_entry.1 += rec_amount;
    }

    let by_template = templates
        .iter()
        .map(|t| {
            let (count, sum) = tpl_map.get(&t.id).copied().unwrap_or((0, 0.0));
            TemplateBreakdown {
                template_id: t.id.clone(),
                template_name: t.name.clone(),
                color: t.color.clone(),
                count,
                numeric_sum: sum,
            }
        })
        .collect();

    let daily_trend = date_map
        .into_iter()
        .map(|(date, (count, amount))| DailyTrendPoint {
            date,
            records: count,
            amount,
        })
        .collect();

    let recent_records = records.into_iter().take(6).collect();

    Ok(DashboardStats {
        total_pdfs,
        total_records,
        pending_records,
        confirmed_records,
        avg_confidence,
        total_numeric_sum,
        by_template,
        daily_trend,
        recent_records,
    })
}

// ---------- Monitor Config & Logs ----------
pub fn get_monitor_config(conn: &Connection) -> Result<MonitorConfig> {
    conn.query_row(
        "SELECT enabled, watch_dir, template_id, poll_interval_secs, last_scan_at
         FROM monitor_config WHERE id = 1",
        [],
        |row| {
            let enabled_int: i64 = row.get(0)?;
            let watch_dir: String = row.get(1)?;
            let dir_exists = !watch_dir.trim().is_empty() && Path::new(watch_dir.trim()).is_dir();
            Ok(MonitorConfig {
                enabled: enabled_int != 0,
                watch_dir,
                template_id: row.get(2)?,
                poll_interval_secs: row.get(3)?,
                last_scan_at: row.get(4)?,
                dir_exists,
            })
        },
    )
}

pub fn update_monitor_config(
    conn: &Connection,
    req: &UpdateMonitorConfigRequest,
) -> Result<MonitorConfig> {
    let interval = req.poll_interval_secs.unwrap_or(3).clamp(2, 86400);
    let clean_dir = req.watch_dir.trim().to_string();
    let tpl_id = req
        .template_id
        .as_ref()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    conn.execute(
        "UPDATE monitor_config
         SET enabled = ?1, watch_dir = ?2, template_id = ?3, poll_interval_secs = ?4
         WHERE id = 1",
        params![if req.enabled { 1 } else { 0 }, clean_dir, tpl_id, interval],
    )?;

    get_monitor_config(conn)
}

pub fn touch_monitor_last_scan(conn: &Connection) -> Result<()> {
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE monitor_config SET last_scan_at = ?1 WHERE id = 1",
        params![now],
    )?;
    Ok(())
}

pub fn insert_monitor_log(
    conn: &Connection,
    filename: &str,
    status: &str,
    message: &str,
    pdf_file_id: Option<&str>,
    record_id: Option<&str>,
    template_id: Option<&str>,
) -> Result<MonitorLog> {
    let id = format!("mlog-{}", &Uuid::new_v4().to_string()[..8]);
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO monitor_logs (id, filename, status, message, pdf_file_id, record_id, template_id, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![&id, filename, status, message, pdf_file_id, record_id, template_id, &now],
    )?;
    Ok(MonitorLog {
        id,
        filename: filename.to_string(),
        status: status.to_string(),
        message: message.to_string(),
        pdf_file_id: pdf_file_id.map(|s| s.to_string()),
        record_id: record_id.map(|s| s.to_string()),
        template_id: template_id.map(|s| s.to_string()),
        created_at: now,
    })
}

pub fn update_monitor_log_completed(
    conn: &Connection,
    pdf_file_id: &str,
    record_id: &str,
    field_count: usize,
) -> Result<()> {
    conn.execute(
        "UPDATE monitor_logs
         SET status = 'completed', record_id = ?1, message = ?2
         WHERE pdf_file_id = ?3 AND status = 'pending_extract'",
        params![
            record_id,
            format!("已自动提取 {} 个字段并入库", field_count),
            pdf_file_id
        ],
    )?;
    Ok(())
}

pub fn list_monitor_logs(conn: &Connection, limit: i64) -> Result<Vec<MonitorLog>> {
    let mut stmt = conn.prepare(
        "SELECT id, filename, status, message, pdf_file_id, record_id, template_id, created_at
         FROM monitor_logs
         ORDER BY created_at DESC
         LIMIT ?1",
    )?;
    let rows = stmt.query_map(params![limit], |row| {
        Ok(MonitorLog {
            id: row.get(0)?,
            filename: row.get(1)?,
            status: row.get(2)?,
            message: row.get(3)?,
            pdf_file_id: row.get(4)?,
            record_id: row.get(5)?,
            template_id: row.get(6)?,
            created_at: row.get(7)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn clear_monitor_logs(conn: &Connection) -> Result<()> {
    conn.execute("DELETE FROM monitor_logs", [])?;
    Ok(())
}

pub fn insert_monitored_pdf(
    conn: &Connection,
    id: &str,
    filename: &str,
    file_size: i64,
    storage_path: &str,
    content_hash: &str,
    template_id: &str,
) -> Result<()> {
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO pdf_files (id, filename, file_size, page_count, storage_path, content_hash, template_id, status, uploaded_at)
         VALUES (?1, ?2, ?3, 1, ?4, ?5, ?6, 'pending_extract', ?7)",
        params![id, filename, file_size, storage_path, content_hash, template_id, &now],
    )?;
    Ok(())
}

pub fn list_pending_monitor_pdfs(conn: &Connection) -> Result<Vec<PdfFile>> {
    let mut stmt = conn.prepare(
        "SELECT f.id, f.filename, f.file_size, f.page_count, f.content_hash, f.template_id, t.name, f.status, f.uploaded_at, 0
         FROM pdf_files f
         LEFT JOIN templates t ON f.template_id = t.id
         WHERE f.status = 'pending_extract'
         ORDER BY f.uploaded_at ASC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(PdfFile {
            id: row.get(0)?,
            filename: row.get(1)?,
            file_size: row.get(2)?,
            page_count: row.get(3)?,
            content_hash: row.get(4)?,
            template_id: row.get(5)?,
            template_name: row.get(6)?,
            status: row.get(7)?,
            uploaded_at: row.get(8)?,
            record_count: row.get(9)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn update_pdf_page_count(conn: &Connection, pdf_file_id: &str, page_count: i32) -> Result<()> {
    conn.execute(
        "UPDATE pdf_files SET page_count = ?1 WHERE id = ?2",
        params![page_count.max(1), pdf_file_id],
    )?;
    Ok(())
}

// ---------- Notifications ----------
pub fn create_notification(
    conn: &Connection,
    title: &str,
    message: &str,
    level: &str,
    filename: Option<&str>,
    pdf_file_id: Option<&str>,
    record_id: Option<&str>,
) -> Result<NotificationItem> {
    let id = format!("ntf-{}", &Uuid::new_v4().to_string()[..8]);
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO notifications (id, title, message, level, filename, pdf_file_id, record_id, is_read, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8)",
        params![&id, title, message, level, filename, pdf_file_id, record_id, &now],
    )?;
    Ok(NotificationItem {
        id,
        title: title.to_string(),
        message: message.to_string(),
        level: level.to_string(),
        filename: filename.map(|s| s.to_string()),
        pdf_file_id: pdf_file_id.map(|s| s.to_string()),
        record_id: record_id.map(|s| s.to_string()),
        is_read: false,
        created_at: now,
    })
}

pub fn update_notification_for_completed_pdf(
    conn: &Connection,
    pdf_file_id: &str,
    record_id: &str,
    template_name: &str,
    field_count: usize,
) -> Result<()> {
    let updated = conn.execute(
        "UPDATE notifications
         SET title = '新文件已自动提取入库',
             message = ?1,
             level = 'success',
             record_id = ?2,
             is_read = 0
         WHERE pdf_file_id = ?3",
        params![
            format!("已使用模板「{}」提取 {} 个字段并入库，点击查看详情", template_name, field_count),
            record_id,
            pdf_file_id
        ],
    )?;
    if updated == 0 {
        let _ = create_notification(
            conn,
            "新文件已自动提取入库",
            &format!("已使用模板「{}」提取 {} 个字段并入库，点击查看详情", template_name, field_count),
            "success",
            None,
            Some(pdf_file_id),
            Some(record_id),
        );
    }
    Ok(())
}

pub fn list_notifications(conn: &Connection, limit: i64) -> Result<NotificationsResponse> {
    let unread_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM notifications WHERE is_read = 0",
        [],
        |r| r.get(0),
    )?;
    let mut stmt = conn.prepare(
        "SELECT id, title, message, level, filename, pdf_file_id, record_id, is_read, created_at
         FROM notifications
         ORDER BY created_at DESC
         LIMIT ?1",
    )?;
    let rows = stmt.query_map(params![limit], |row| {
        let is_read_int: i64 = row.get(7)?;
        Ok(NotificationItem {
            id: row.get(0)?,
            title: row.get(1)?,
            message: row.get(2)?,
            level: row.get(3)?,
            filename: row.get(4)?,
            pdf_file_id: row.get(5)?,
            record_id: row.get(6)?,
            is_read: is_read_int != 0,
            created_at: row.get(8)?,
        })
    })?;
    let mut items = Vec::new();
    for r in rows {
        items.push(r?);
    }
    Ok(NotificationsResponse {
        unread_count,
        items,
    })
}

pub fn mark_notification_read(conn: &Connection, id: &str) -> Result<bool> {
    let affected = conn.execute(
        "UPDATE notifications SET is_read = 1 WHERE id = ?1",
        params![id],
    )?;
    Ok(affected > 0)
}

pub fn mark_all_notifications_read(conn: &Connection) -> Result<()> {
    conn.execute("UPDATE notifications SET is_read = 1 WHERE is_read = 0", [])?;
    Ok(())
}

pub fn clear_notifications(conn: &Connection) -> Result<()> {
    conn.execute("DELETE FROM notifications", [])?;
    Ok(())
}
