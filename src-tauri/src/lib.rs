use aes_gcm::{Aes256Gcm, Nonce as AesNonce};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::{engine::general_purpose, Engine as _};
use chacha20poly1305::aead::{Aead, KeyInit, Payload};
use chacha20poly1305::{ChaCha20Poly1305, Nonce as ChaChaNonce};
use fast_qr::qr::QRBuilder;
use image::{imageops, GrayImage, ImageFormat, Luma, Rgba, RgbaImage};
use qr_code_styling::types::DotType;
use qr_code_styling::{
    Color, CornerDotType, CornerSquareType, CornersDotOptions, CornersSquareOptions, DotsOptions,
    ErrorCorrectionLevel, Gradient, ImageOptions, QRCodeStyling, QROptions, ShapeType,
};
use rand_core::{OsRng, RngCore};
use printpdf::{Image as PdfImage, ImageTransform, Mm, PdfDocument, Pt};
use std::collections::HashMap;
use std::fmt::Write as _;
use std::io::Cursor;
use tauri::Manager;
use tauri_plugin_shell::ShellExt;

#[cfg(target_os = "android")]
use jni::objects::{JClass, JObject, JString, JValue};
#[cfg(target_os = "android")]
use std::sync::mpsc;
#[cfg(target_os = "android")]
use std::time::Duration;

const ENCRYPTED_QR_PREFIX: &str = "QRU1:";
const ENCRYPTED_QR_VERSION: &str = "QRU1";
const ENCRYPTED_QR_KDF: &str = "argon2id";
const ENCRYPTED_QR_ALGORITHM_CHACHA20: &str = "chacha20-poly1305";
const ENCRYPTED_QR_ALGORITHM_AES256: &str = "aes-256-gcm";
const QR_KEY_LEN: usize = 32;
const QR_SALT_LEN: usize = 16;
const QR_NONCE_LEN: usize = 12;
const QR_ARGON2_MEMORY_KIB: u32 = 19_456;
const QR_ARGON2_ITERATIONS: u32 = 2;
const QR_ARGON2_PARALLELISM: u32 = 1;

#[derive(serde::Serialize, serde::Deserialize)]
struct EncryptedQrPayload {
    version: String,
    kdf: String,
    algorithm: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    created_date: Option<String>,
    salt: String,
    nonce: String,
    ciphertext: String,
}

fn qr_argon2() -> Result<Argon2<'static>, String> {
    let params = Params::new(
        QR_ARGON2_MEMORY_KIB,
        QR_ARGON2_ITERATIONS,
        QR_ARGON2_PARALLELISM,
        Some(QR_KEY_LEN),
    )
    .map_err(|_| "Could not configure QR encryption.".to_string())?;

    Ok(Argon2::new(Algorithm::Argon2id, Version::V0x13, params))
}

fn derive_qr_key(passphrase: &str, salt: &[u8]) -> Result<[u8; QR_KEY_LEN], String> {
    let mut key = [0u8; QR_KEY_LEN];
    qr_argon2()?
        .hash_password_into(passphrase.as_bytes(), salt, &mut key)
        .map_err(|_| "Could not derive encryption key.".to_string())?;
    Ok(key)
}

fn decode_payload_field(value: &str, label: &str) -> Result<Vec<u8>, String> {
    general_purpose::URL_SAFE_NO_PAD
        .decode(value)
        .map_err(|_| format!("Invalid encrypted QR payload: {label} is not valid base64url."))
}

fn normalize_qr_algorithm(algorithm: Option<String>) -> Result<&'static str, String> {
    match algorithm
        .as_deref()
        .unwrap_or(ENCRYPTED_QR_ALGORITHM_CHACHA20)
        .trim()
        .to_ascii_lowercase()
        .as_str()
    {
        "" | ENCRYPTED_QR_ALGORITHM_CHACHA20 | "chacha20poly1305" => {
            Ok(ENCRYPTED_QR_ALGORITHM_CHACHA20)
        }
        ENCRYPTED_QR_ALGORITHM_AES256 | "aes256-gcm" | "aes-gcm" => {
            Ok(ENCRYPTED_QR_ALGORITHM_AES256)
        }
        _ => Err("Unsupported encryption algorithm.".to_string()),
    }
}

fn normalize_forensic_date(date: Option<String>) -> Result<Option<String>, String> {
    let Some(raw_date) = date else {
        return Ok(None);
    };
    let trimmed = raw_date.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }

    let parts: Vec<&str> = trimmed.split('/').collect();
    if parts.len() != 3
        || parts[0].len() != 2
        || parts[1].len() != 2
        || parts[2].len() != 4
        || !parts
            .iter()
            .all(|part| part.chars().all(|ch| ch.is_ascii_digit()))
    {
        return Err("Forensic date must use day/month/year format.".to_string());
    }

    let day = parts[0]
        .parse::<u32>()
        .map_err(|_| "Forensic date day is invalid.".to_string())?;
    let month = parts[1]
        .parse::<u32>()
        .map_err(|_| "Forensic date month is invalid.".to_string())?;
    let year = parts[2]
        .parse::<u32>()
        .map_err(|_| "Forensic date year is invalid.".to_string())?;

    if !(1..=12).contains(&month) || year == 0 {
        return Err("Forensic date must use a valid day/month/year value.".to_string());
    }

    let leap_year = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
    let days_in_month = match month {
        2 if leap_year => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    };

    if day == 0 || day > days_in_month {
        return Err("Forensic date must use a valid day/month/year value.".to_string());
    }

    Ok(Some(trimmed.to_string()))
}

#[tauri::command]
fn encrypt_qr_payload(
    plaintext: String,
    passphrase: String,
    encryption_algorithm: Option<String>,
    forensic_date: Option<String>,
) -> Result<String, String> {
    if plaintext.is_empty() {
        return Err("Enter text to encrypt.".to_string());
    }
    if passphrase.is_empty() {
        return Err("Enter a passphrase.".to_string());
    }
    let algorithm = normalize_qr_algorithm(encryption_algorithm)?;
    let created_date = normalize_forensic_date(forensic_date)?;
    let aad = created_date.as_deref().unwrap_or("").as_bytes();

    let mut salt = [0u8; QR_SALT_LEN];
    let mut nonce = [0u8; QR_NONCE_LEN];
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce);

    let key = derive_qr_key(&passphrase, &salt)?;
    let ciphertext = match algorithm {
        ENCRYPTED_QR_ALGORITHM_AES256 => {
            let cipher = Aes256Gcm::new_from_slice(&key)
                .map_err(|_| "Could not initialize QR encryption.".to_string())?;
            cipher
                .encrypt(
                    AesNonce::from_slice(&nonce),
                    Payload {
                        msg: plaintext.as_bytes(),
                        aad,
                    },
                )
                .map_err(|_| "Could not encrypt QR payload.".to_string())?
        }
        ENCRYPTED_QR_ALGORITHM_CHACHA20 => {
            let cipher = ChaCha20Poly1305::new_from_slice(&key)
                .map_err(|_| "Could not initialize QR encryption.".to_string())?;
            cipher
                .encrypt(
                    ChaChaNonce::from_slice(&nonce),
                    Payload {
                        msg: plaintext.as_bytes(),
                        aad,
                    },
                )
                .map_err(|_| "Could not encrypt QR payload.".to_string())?
        }
        _ => return Err("Unsupported encryption algorithm.".to_string()),
    };

    let payload = EncryptedQrPayload {
        version: ENCRYPTED_QR_VERSION.to_string(),
        kdf: ENCRYPTED_QR_KDF.to_string(),
        algorithm: algorithm.to_string(),
        created_date,
        salt: general_purpose::URL_SAFE_NO_PAD.encode(salt),
        nonce: general_purpose::URL_SAFE_NO_PAD.encode(nonce),
        ciphertext: general_purpose::URL_SAFE_NO_PAD.encode(ciphertext),
    };
    let json = serde_json::to_vec(&payload)
        .map_err(|_| "Could not serialize encrypted QR payload.".to_string())?;

    Ok(format!(
        "{}{}",
        ENCRYPTED_QR_PREFIX,
        general_purpose::URL_SAFE_NO_PAD.encode(json)
    ))
}

#[tauri::command]
fn decrypt_qr_payload(encrypted_payload: String, passphrase: String) -> Result<String, String> {
    if passphrase.is_empty() {
        return Err("Enter a passphrase.".to_string());
    }

    let encoded = encrypted_payload
        .trim()
        .strip_prefix(ENCRYPTED_QR_PREFIX)
        .ok_or_else(|| "Invalid encrypted QR payload: expected QRU1 prefix.".to_string())?;
    let json = general_purpose::URL_SAFE_NO_PAD
        .decode(encoded)
        .map_err(|_| "Invalid encrypted QR payload: body is not valid base64url.".to_string())?;
    let payload: EncryptedQrPayload = serde_json::from_slice(&json)
        .map_err(|_| "Invalid encrypted QR payload: body is not valid JSON.".to_string())?;

    if payload.version != ENCRYPTED_QR_VERSION || payload.kdf != ENCRYPTED_QR_KDF {
        return Err("Unsupported encrypted QR payload version or algorithm.".to_string());
    }
    let algorithm = normalize_qr_algorithm(Some(payload.algorithm.clone()))?;
    let aad = payload.created_date.as_deref().unwrap_or("").as_bytes();

    let salt = decode_payload_field(&payload.salt, "salt")?;
    let nonce = decode_payload_field(&payload.nonce, "nonce")?;
    let ciphertext = decode_payload_field(&payload.ciphertext, "ciphertext")?;
    if salt.len() != QR_SALT_LEN || nonce.len() != QR_NONCE_LEN {
        return Err("Invalid encrypted QR payload: salt or nonce length is incorrect.".to_string());
    }

    let key = derive_qr_key(&passphrase, &salt)?;
    let plaintext = match algorithm {
        ENCRYPTED_QR_ALGORITHM_AES256 => {
            let cipher = Aes256Gcm::new_from_slice(&key)
                .map_err(|_| "Could not initialize QR decryption.".to_string())?;
            cipher
                .decrypt(
                    AesNonce::from_slice(&nonce),
                    Payload {
                        msg: ciphertext.as_ref(),
                        aad,
                    },
                )
                .map_err(|_| {
                    "Decryption failed. Check the passphrase and encrypted QR payload.".to_string()
                })?
        }
        ENCRYPTED_QR_ALGORITHM_CHACHA20 => {
            let cipher = ChaCha20Poly1305::new_from_slice(&key)
                .map_err(|_| "Could not initialize QR decryption.".to_string())?;
            cipher
                .decrypt(
                    ChaChaNonce::from_slice(&nonce),
                    Payload {
                        msg: ciphertext.as_ref(),
                        aad,
                    },
                )
                .map_err(|_| {
                    "Decryption failed. Check the passphrase and encrypted QR payload.".to_string()
                })?
        }
        _ => return Err("Unsupported encrypted QR payload version or algorithm.".to_string()),
    };

    String::from_utf8(plaintext)
        .map_err(|_| "Decryption succeeded, but the plaintext was not valid UTF-8.".to_string())
}

fn hex_to_rgba(hex: &str) -> Rgba<u8> {
    let hex = hex.trim_start_matches('#');
    if hex.len() == 3 {
        let r = u8::from_str_radix(&hex[0..1], 16).unwrap_or(0);
        let g = u8::from_str_radix(&hex[1..2], 16).unwrap_or(0);
        let b = u8::from_str_radix(&hex[2..3], 16).unwrap_or(0);
        return Rgba([r * 17, g * 17, b * 17, 255]);
    }
    if hex.len() != 6 {
        return Rgba([0, 0, 0, 255]);
    }
    let r = u8::from_str_radix(&hex[0..2], 16).unwrap_or(0);
    let g = u8::from_str_radix(&hex[2..4], 16).unwrap_or(0);
    let b = u8::from_str_radix(&hex[4..6], 16).unwrap_or(0);
    Rgba([r, g, b, 255])
}

#[allow(dead_code)]
fn point_in_shape(shape: &str, x: f32, y: f32, size: f32) -> bool {
    point_in_shape_rect(shape, x, y, size, size)
}

fn point_in_shape_rect(shape: &str, x: f32, y: f32, width: f32, height: f32) -> bool {
    let half_w = width / 2.0;
    let half_h = height / 2.0;
    let dx = x - half_w;
    let dy = y - half_h;
    let ndx = if half_w > 0.0 { dx / half_w } else { 0.0 };
    let ndy = if half_h > 0.0 { dy / half_h } else { 0.0 };
    let adx = ndx.abs();
    let ady = ndy.abs();

    match shape {
        "circle" => ndx * ndx + ndy * ndy <= 1.0,
        "diamond" => adx + ady <= 1.0,
        "octagon" => {
            let side = 0.56;
            adx <= 1.0 && ady <= 1.0 && (adx + ady) <= (1.0 + side)
        }
        "rounded" => {
            let radius = 0.2;
            let inner_x = 1.0 - radius;
            let inner_y = 1.0 - radius;
            if adx <= inner_x || ady <= inner_y {
                true
            } else {
                let cx = adx - inner_x;
                let cy = ady - inner_y;
                cx * cx + cy * cy <= radius * radius
            }
        }
        _ => adx <= 1.0 && ady <= 1.0,
    }
}

fn trim_transparent_logo(logo: &RgbaImage) -> RgbaImage {
    let mut min_x = logo.width();
    let mut min_y = logo.height();
    let mut max_x = 0;
    let mut max_y = 0;
    let mut found = false;

    for y in 0..logo.height() {
        for x in 0..logo.width() {
            if logo.get_pixel(x, y)[3] > 8 {
                min_x = min_x.min(x);
                min_y = min_y.min(y);
                max_x = max_x.max(x);
                max_y = max_y.max(y);
                found = true;
            }
        }
    }

    if !found {
        return logo.clone();
    }

    image::imageops::crop_imm(logo, min_x, min_y, max_x - min_x + 1, max_y - min_y + 1).to_image()
}

fn fit_contain_dimensions(source_width: u32, source_height: u32, max_size: u32) -> (u32, u32) {
    if source_width == 0 || source_height == 0 || max_size == 0 {
        return (max_size.max(1), max_size.max(1));
    }

    if source_width >= source_height {
        let width = max_size;
        let height = ((max_size as f32) * (source_height as f32 / source_width as f32))
            .round()
            .max(1.0) as u32;
        (width, height)
    } else {
        let height = max_size;
        let width = ((max_size as f32) * (source_width as f32 / source_height as f32))
            .round()
            .max(1.0) as u32;
        (width, height)
    }
}

fn blend_pixel(dst: &mut Rgba<u8>, src: Rgba<u8>) {
    let alpha = src[3] as f32 / 255.0;
    let inv_alpha = 1.0 - alpha;

    dst[0] = (src[0] as f32 * alpha + dst[0] as f32 * inv_alpha).round() as u8;
    dst[1] = (src[1] as f32 * alpha + dst[1] as f32 * inv_alpha).round() as u8;
    dst[2] = (src[2] as f32 * alpha + dst[2] as f32 * inv_alpha).round() as u8;
    dst[3] = ((src[3] as f32) + dst[3] as f32 * inv_alpha)
        .round()
        .clamp(0.0, 255.0) as u8;
}

fn gradient_color_at(
    c1: Rgba<u8>,
    c2: Rgba<u8>,
    c3: Rgba<u8>,
    c4: Option<Rgba<u8>>,
    factor: f32,
    stops: Option<[f32; 4]>,
) -> Rgba<u8> {
    let factor = factor.clamp(0.0, 1.0);
    let (s1, s2, s3, s4) = if let Some(s) = stops {
        (s[0] / 100.0, s[1] / 100.0, s[2] / 100.0, s[3] / 100.0)
    } else if c4.is_some() {
        (0.0, 1.0 / 3.0, 2.0 / 3.0, 1.0)
    } else {
        (0.0, 0.5, 1.0, 1.0)
    };

    let (start, end, local_factor) = if let Some(c4) = c4 {
        if factor <= s2 {
            (
                c1,
                c2,
                if s2 > s1 {
                    (factor - s1) / (s2 - s1)
                } else {
                    1.0
                },
            )
        } else if factor <= s3 {
            (
                c2,
                c3,
                if s3 > s2 {
                    (factor - s2) / (s3 - s2)
                } else {
                    1.0
                },
            )
        } else {
            (
                c3,
                c4,
                if s4 > s3 {
                    (factor - s3) / (s4 - s3)
                } else {
                    1.0
                },
            )
        }
    } else {
        if factor <= s2 {
            (
                c1,
                c2,
                if s2 > s1 {
                    (factor - s1) / (s2 - s1)
                } else {
                    1.0
                },
            )
        } else {
            (
                c2,
                c3,
                if s3 > s2 {
                    (factor - s2) / (s3 - s2)
                } else {
                    1.0
                },
            )
        }
    };

    let local_factor = local_factor.clamp(0.0, 1.0);
    let r = ((1.0 - local_factor) * start[0] as f32 + local_factor * end[0] as f32) as u8;
    let g = ((1.0 - local_factor) * start[1] as f32 + local_factor * end[1] as f32) as u8;
    let b = ((1.0 - local_factor) * start[2] as f32 + local_factor * end[2] as f32) as u8;
    Rgba([r, g, b, 255])
}

fn gradient_color_at_multi(stops: &[(f32, Rgba<u8>)], factor: f32) -> Rgba<u8> {
    if stops.is_empty() {
        return Rgba([0, 0, 0, 255]);
    }
    let factor = factor.clamp(0.0, 1.0);
    let mut previous = stops[0];

    for current in stops.iter().copied().skip(1) {
        if factor <= current.0 {
            let span = current.0 - previous.0;
            let local_factor = if span > 0.0 {
                (factor - previous.0) / span
            } else {
                1.0
            }
            .clamp(0.0, 1.0);
            let r = ((1.0 - local_factor) * previous.1[0] as f32
                + local_factor * current.1[0] as f32) as u8;
            let g = ((1.0 - local_factor) * previous.1[1] as f32
                + local_factor * current.1[1] as f32) as u8;
            let b = ((1.0 - local_factor) * previous.1[2] as f32
                + local_factor * current.1[2] as f32) as u8;
            return Rgba([r, g, b, 255]);
        }
        previous = current;
    }

    previous.1
}

use std::io::Write;

#[tauri::command]
fn save_batch_as_zip(items: Vec<serde_json::Value>, path: String) -> Result<String, String> {
    let file = std::fs::File::create(&path).map_err(|e| e.to_string())?;
    let mut zip = zip::ZipWriter::new(file);
    let options =
        zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);

    for (i, item) in items.iter().enumerate() {
        let label = item["label"].as_str().unwrap_or("item");
        let b64 = item["image"].as_str().ok_or("Missing image data")?;
        let clean_b64 = strip_data_url_prefix(b64);
        let decoded = general_purpose::STANDARD
            .decode(clean_b64)
            .map_err(|e| e.to_string())?;

        let filename = format!("{}_{}_{}.png", i + 1, label.replace(' ', "_"), i);
        zip.start_file(filename, options)
            .map_err(|e| e.to_string())?;
        zip.write_all(&decoded).map_err(|e| e.to_string())?;
    }

    zip.finish().map_err(|e| e.to_string())?;
    Ok(format!(
        "Successfully saved {} items to {}",
        items.len(),
        path
    ))
}

#[tauri::command]
async fn save_to_path(
    b64: String,
    path: String,
    format: Option<String>,
    print_size_mm: Option<f32>,
) -> Result<String, String> {
    let clean_b64 = strip_data_url_prefix(&b64);
    let decoded = general_purpose::STANDARD
        .decode(clean_b64)
        .map_err(|e| e.to_string())?;

    let format_val = format.unwrap_or_else(|| "png".to_string()).to_lowercase();

    if format_val == "pdf" || format_val == "print_pdf" {
        let pdf_bytes = generate_pdf_from_image(&decoded, format_val == "print_pdf", print_size_mm)?;
        std::fs::write(&path, pdf_bytes).map_err(|e| format!("Failed to write PDF: {}", e))?;
    } else {
        std::fs::write(&path, decoded).map_err(|e| e.to_string())?;
    }

    Ok(format!("Saved successfully to: {}", path))
}

fn generate_pdf_from_image(
    image_bytes: &[u8],
    is_print_ready: bool,
    print_size_mm: Option<f32>,
) -> Result<Vec<u8>, String> {
    use printpdf::image_crate::GenericImageView;
    let img = printpdf::image_crate::load_from_memory(image_bytes)
        .map_err(|e| format!("Failed to load image for PDF: {}", e))?;
    let (width_px, height_px) = img.dimensions();

    let doc_title = "QR Studio Ultra Export";

    if is_print_ready {
        let size_mm = print_size_mm.unwrap_or(50.0);
        let page_w = Mm(size_mm + 10.0);
        let page_h = Mm(size_mm + 10.0);
        let img_w = Mm(size_mm);
        let img_h = Mm(size_mm);

        let (doc, page1, layer1) = PdfDocument::new(doc_title, page_w, page_h, "Layer 1");
        let current_layer = doc.get_page(page1).get_layer(layer1);

        let image_obj = PdfImage::from_dynamic_image(&img);

        let pos_x = (page_w.into_pt().0 - img_w.into_pt().0) / 2.0;
        let pos_y = (page_h.into_pt().0 - img_h.into_pt().0) / 2.0;

        image_obj.add_to_layer(
            current_layer,
            ImageTransform {
                translate_x: Some(Pt(pos_x).into()),
                translate_y: Some(Pt(pos_y).into()),
                scale_x: Some(img_w.into_pt().0 / width_px as f32),
                scale_y: Some(img_h.into_pt().0 / height_px as f32),
                ..Default::default()
            },
        );

        doc.save_to_bytes()
            .map_err(|e| format!("Failed to save PDF to bytes: {}", e))
    } else {
        let page_w = Pt(width_px as f32 + 40.0);
        let page_h = Pt(height_px as f32 + 40.0);
        let img_w = Pt(width_px as f32);
        let img_h = Pt(height_px as f32);

        let (doc, page1, layer1) = PdfDocument::new(doc_title, page_w.into(), page_h.into(), "Layer 1");
        let current_layer = doc.get_page(page1).get_layer(layer1);

        let image_obj = PdfImage::from_dynamic_image(&img);

        let pos_x = (page_w.0 - img_w.0) / 2.0;
        let pos_y = (page_h.0 - img_h.0) / 2.0;

        image_obj.add_to_layer(
            current_layer,
            ImageTransform {
                translate_x: Some(Pt(pos_x).into()),
                translate_y: Some(Pt(pos_y).into()),
                scale_x: Some(1.0),
                scale_y: Some(1.0),
                ..Default::default()
            },
        );

        doc.save_to_bytes()
            .map_err(|e| format!("Failed to save PDF to bytes: {}", e))
    }
}

#[tauri::command]
fn save_svg_to_path(options: QrOptions, path: String) -> Result<String, String> {
    let svg = build_svg_qr(&options)?;
    std::fs::write(&path, svg).map_err(|e| e.to_string())?;

    Ok(format!("Saved successfully to: {}", path))
}

#[tauri::command]
fn generate_ultra_qr_svg(options: QrOptions) -> Result<String, String> {
    build_svg_qr(&options)
}

#[derive(serde::Serialize)]
struct MobileSaveResult {
    message: String,
}

#[cfg(target_os = "android")]
fn save_to_android_gallery(
    app: &tauri::AppHandle,
    decoded: &[u8],
    filename: &str,
    mime_type: &str,
) -> Result<String, String> {
    let window = app.get_webview_window("main").ok_or_else(|| {
        "Could not access the main app window for Android gallery save.".to_string()
    })?;

    let (tx, rx) = mpsc::channel();
    let bytes = decoded.to_vec();
    let filename = filename.to_string();
    let mime_type = mime_type.to_string();

    window
        .with_webview(move |webview| {
            webview.jni_handle().exec(move |env, activity, _| {
                let result = (|| -> Result<String, String> {
                    let class_name = env
                        .new_string("com.cypher.qrstudioultra.MediaStoreSaver")
                        .map_err(|e| format!("Could not prepare Android saver class name: {e}"))?;
                    let saver_class = env
                        .call_method(
                            activity,
                            "getAppClass",
                            "(Ljava/lang/String;)Ljava/lang/Class;",
                            &[JValue::Object(&JObject::from(class_name))],
                        )
                        .map_err(|e| format!("Could not resolve Android media saver class: {e}"))?
                        .l()
                        .map_err(|e| format!("Could not find Android media saver: {e}"))?;
                    let saver_class = JClass::from(saver_class);
                    let saver_instance = env
                        .get_static_field(&saver_class, "INSTANCE", "Lcom/cypher/qrstudioultra/MediaStoreSaver;")
                        .map_err(|e| format!("Could not access Android media saver singleton: {e}"))?
                        .l()
                        .map_err(|e| format!("Android media saver singleton was invalid: {e}"))?;

                    let bytes_array = env
                        .byte_array_from_slice(&bytes)
                        .map_err(|e| format!("Could not prepare image bytes for Android save: {e}"))?;
                    let filename_java = env
                        .new_string(&filename)
                        .map_err(|e| format!("Could not prepare Android filename: {e}"))?;
                    let mime_java = env
                        .new_string(&mime_type)
                        .map_err(|e| format!("Could not prepare Android MIME type: {e}"))?;

                    let bytes_obj = JObject::from(bytes_array);
                    let filename_obj = JObject::from(filename_java);
                    let mime_obj = JObject::from(mime_java);

                    let saved_msg = env
                        .call_method(
                            &saver_instance,
                            "saveQrImage",
                            "(Landroid/app/Activity;[BLjava/lang/String;Ljava/lang/String;)Ljava/lang/String;",
                            &[
                                JValue::Object(activity),
                                JValue::Object(&bytes_obj),
                                JValue::Object(&filename_obj),
                                JValue::Object(&mime_obj),
                            ],
                        )
                        .map_err(|e| format!("Android gallery save failed: {e}"))?
                        .l()
                        .map_err(|e| format!("Android gallery save returned an invalid result: {e}"))?;

                    let saved_msg = env
                        .get_string(&JString::from(saved_msg))
                        .map_err(|e| format!("Could not read Android gallery save message: {e}"))?
                        .to_string_lossy()
                        .into_owned();

                    Ok(saved_msg)
                })();

                let _ = tx.send(result);
            });
        })
        .map_err(|e| format!("Could not schedule Android gallery save: {e}"))?;

    rx.recv_timeout(Duration::from_secs(15))
        .map_err(|_| "Android gallery save timed out before returning a result.".to_string())?
}

#[cfg(target_os = "android")]
fn run_android_media_action(
    app: &tauri::AppHandle,
    method_name: &'static str,
) -> Result<String, String> {
    let window = app.get_webview_window("main").ok_or_else(|| {
        "Could not access the main app window for Android media action.".to_string()
    })?;

    let (tx, rx) = mpsc::channel();

    window
        .with_webview(move |webview| {
            webview.jni_handle().exec(move |env, activity, _| {
                let result = (|| -> Result<String, String> {
                    let class_name = env
                        .new_string("com.cypher.qrstudioultra.MediaStoreSaver")
                        .map_err(|e| format!("Could not prepare Android saver class name: {e}"))?;
                    let saver_class = env
                        .call_method(
                            activity,
                            "getAppClass",
                            "(Ljava/lang/String;)Ljava/lang/Class;",
                            &[JValue::Object(&JObject::from(class_name))],
                        )
                        .map_err(|e| format!("Could not resolve Android media saver class: {e}"))?
                        .l()
                        .map_err(|e| format!("Could not find Android media saver: {e}"))?;
                    let saver_class = JClass::from(saver_class);
                    let saver_instance = env
                        .get_static_field(
                            &saver_class,
                            "INSTANCE",
                            "Lcom/cypher/qrstudioultra/MediaStoreSaver;",
                        )
                        .map_err(|e| {
                            format!("Could not access Android media saver singleton: {e}")
                        })?
                        .l()
                        .map_err(|e| format!("Android media saver singleton was invalid: {e}"))?;

                    let result = env
                        .call_method(
                            &saver_instance,
                            method_name,
                            "(Landroid/app/Activity;)Ljava/lang/String;",
                            &[JValue::Object(activity)],
                        )
                        .map_err(|e| format!("Android media action failed: {e}"))?
                        .l()
                        .map_err(|e| {
                            format!("Android media action returned an invalid result: {e}")
                        })?;

                    let result = env
                        .get_string(&JString::from(result))
                        .map_err(|e| format!("Could not read Android media action result: {e}"))?
                        .to_string_lossy()
                        .into_owned();

                    Ok(result)
                })();

                let _ = tx.send(result);
            });
        })
        .map_err(|e| format!("Could not schedule Android media action: {e}"))?;

    rx.recv_timeout(Duration::from_secs(15))
        .map_err(|_| "Android media action timed out before returning a result.".to_string())?
}

#[cfg(target_os = "android")]
fn print_android_image(
    app: &tauri::AppHandle,
    decoded: &[u8],
    title: &str,
    mime_type: &str,
) -> Result<String, String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Could not access the main app window for Android printing.".to_string())?;

    let (tx, rx) = mpsc::channel();
    let bytes = decoded.to_vec();
    let title = title.to_string();
    let mime_type = mime_type.to_string();

    window
        .with_webview(move |webview| {
            webview.jni_handle().exec(move |env, activity, _| {
                let result = (|| -> Result<String, String> {
                    let class_name = env
                        .new_string("com.cypher.qrstudioultra.MediaStoreSaver")
                        .map_err(|e| format!("Could not prepare Android printer class name: {e}"))?;
                    let saver_class = env
                        .call_method(
                            activity,
                            "getAppClass",
                            "(Ljava/lang/String;)Ljava/lang/Class;",
                            &[JValue::Object(&JObject::from(class_name))],
                        )
                        .map_err(|e| format!("Could not resolve Android printer class: {e}"))?
                        .l()
                        .map_err(|e| format!("Could not find Android printer class: {e}"))?;
                    let saver_class = JClass::from(saver_class);
                    let saver_instance = env
                        .get_static_field(&saver_class, "INSTANCE", "Lcom/cypher/qrstudioultra/MediaStoreSaver;")
                        .map_err(|e| format!("Could not access Android printer singleton: {e}"))?
                        .l()
                        .map_err(|e| format!("Android printer singleton was invalid: {e}"))?;

                    let bytes_array = env
                        .byte_array_from_slice(&bytes)
                        .map_err(|e| format!("Could not prepare image bytes for Android printing: {e}"))?;
                    let title_java = env
                        .new_string(&title)
                        .map_err(|e| format!("Could not prepare Android print title: {e}"))?;
                    let mime_java = env
                        .new_string(&mime_type)
                        .map_err(|e| format!("Could not prepare Android print MIME type: {e}"))?;

                    let bytes_obj = JObject::from(bytes_array);
                    let title_obj = JObject::from(title_java);
                    let mime_obj = JObject::from(mime_java);

                    let result = env
                        .call_method(
                            &saver_instance,
                            "printQrImage",
                            "(Landroid/app/Activity;[BLjava/lang/String;Ljava/lang/String;)Ljava/lang/String;",
                            &[
                                JValue::Object(activity),
                                JValue::Object(&bytes_obj),
                                JValue::Object(&title_obj),
                                JValue::Object(&mime_obj),
                            ],
                        )
                        .map_err(|e| format!("Android print failed: {e}"))?
                        .l()
                        .map_err(|e| format!("Android print returned an invalid result: {e}"))?;

                    let result = env
                        .get_string(&JString::from(result))
                        .map_err(|e| format!("Could not read Android print result: {e}"))?
                        .to_string_lossy()
                        .into_owned();

                    Ok(result)
                })();

                let _ = tx.send(result);
            });
        })
        .map_err(|e| format!("Could not schedule Android print: {e}"))?;

    rx.recv_timeout(Duration::from_secs(15))
        .map_err(|_| "Android print timed out before returning a result.".to_string())?
}

// Save into a user-visible folder on mobile whenever possible.
#[tauri::command]
async fn save_to_device(
    app: tauri::AppHandle,
    b64: String,
    format: String,
    print_size_mm: Option<f32>,
) -> Result<MobileSaveResult, String> {
    let clean_b64 = strip_data_url_prefix(&b64);
    let decoded = general_purpose::STANDARD
        .decode(clean_b64)
        .map_err(|e| e.to_string())?;

    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs();
    let format_normalized = format.to_lowercase();
    let (ext, mime_type) = match format_normalized.as_str() {
        "jpg" | "jpeg" => ("jpg", "image/jpeg"),
        "svg" => ("svg", "image/svg+xml"),
        "webp" => ("webp", "image/webp"),
        "pdf" | "print_pdf" => ("pdf", "application/pdf"),
        "transparent_png" | "png" => ("png", "image/png"),
        _ => ("png", "image/png"),
    };
    let filename = format!("QR_Studio_{}.{}", timestamp, ext);

    let final_bytes = if format_normalized == "pdf" || format_normalized == "print_pdf" {
        generate_pdf_from_image(&decoded, format_normalized == "print_pdf", print_size_mm)?
    } else {
        decoded
    };

    #[cfg(target_os = "android")]
    {
        let message = tauri::async_runtime::spawn_blocking(move || {
            save_to_android_gallery(&app, &final_bytes, &filename, mime_type)
        })
        .await
        .map_err(|e| format!("Android save task failed: {e}"))??;

        return Ok(MobileSaveResult { message });
    }

    #[cfg(not(target_os = "android"))]
    {
        let _ = mime_type;
        let target_dir = app
            .path()
            .picture_dir()
            .or_else(|_| app.path().download_dir())
            .map_err(|e| format!("Could not locate a save folder: {}", e))?
            .join("QR Studio Ultra");

        println!("Final target directory: {}", target_dir.display());

        if !target_dir.exists() {
            std::fs::create_dir_all(&target_dir)
                .map_err(|e| format!("Failed to create directory: {}", e))?;
        }

        let file_path = target_dir.join(&filename);
        std::fs::write(&file_path, final_bytes)
            .map_err(|e| format!("Failed to write file {}: {}", file_path.display(), e))?;

        let msg = format!("Saved to: {}", file_path.display());

        Ok(MobileSaveResult { message: msg })
    }
}

#[tauri::command]
async fn print_current_image(
    app: tauri::AppHandle,
    b64: String,
    title: String,
) -> Result<String, String> {
    let clean_b64 = strip_data_url_prefix(&b64);
    let decoded = general_purpose::STANDARD
        .decode(clean_b64)
        .map_err(|e| e.to_string())?;

    #[cfg(target_os = "android")]
    {
        return tauri::async_runtime::spawn_blocking(move || {
            print_android_image(&app, &decoded, &title, "image/png")
        })
        .await
        .map_err(|e| format!("Android print task failed: {e}"))?;
    }

    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        let _ = decoded;
        let _ = title;
        Err("Native printing is only implemented on Android in this command.".to_string())
    }
}

#[tauri::command]
async fn open_last_saved_image(app: tauri::AppHandle) -> Result<String, String> {
    #[cfg(target_os = "android")]
    {
        return tauri::async_runtime::spawn_blocking(move || {
            run_android_media_action(&app, "openLastSavedImage")
        })
        .await
        .map_err(|e| format!("Android open action failed: {e}"))?;
    }

    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Err("Open last saved image is only implemented on Android.".to_string())
    }
}

#[tauri::command]
async fn share_last_saved_image(app: tauri::AppHandle) -> Result<String, String> {
    #[cfg(target_os = "android")]
    {
        return tauri::async_runtime::spawn_blocking(move || {
            run_android_media_action(&app, "shareLastSavedImage")
        })
        .await
        .map_err(|e| format!("Android share action failed: {e}"))?;
    }

    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Err("Share last saved image is only implemented on Android.".to_string())
    }
}

#[allow(deprecated)]
#[tauri::command]
fn open_external_link(app: tauri::AppHandle, url: String) -> Result<String, String> {
    match app.shell().open(url, None) {
        Ok(_) => Ok("Opened successfully".to_string()),
        Err(e) => Err(e.to_string()),
    }
}

#[derive(Debug, serde::Serialize)]
struct DynamicQrProxyResponse {
    status: u16,
    body: String,
}

#[tauri::command]
async fn dynamic_qr_http_proxy(
    url: String,
    method: Option<String>,
    headers: Option<HashMap<String, String>>,
    body: Option<String>,
) -> Result<DynamicQrProxyResponse, String> {
    let method_value = method.unwrap_or_else(|| "GET".to_string()).to_uppercase();
    let parsed_method = reqwest::Method::from_bytes(method_value.as_bytes())
        .map_err(|_| "Invalid proxy HTTP method.".to_string())?;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("Could not build proxy HTTP client: {e}"))?;

    let mut request = client.request(parsed_method, &url);

    if let Some(header_map) = headers {
        for (key, value) in header_map {
            request = request.header(&key, &value);
        }
    }

    if let Some(body_value) = body {
        request = request.body(body_value);
    }

    let response = request
        .send()
        .await
        .map_err(|e| format!("Dynamic QR proxy request failed: {e}"))?;

    let status = response.status().as_u16();
    let response_body = response
        .text()
        .await
        .map_err(|e| format!("Dynamic QR proxy response read failed: {e}"))?;

    Ok(DynamicQrProxyResponse {
        status,
        body: response_body,
    })
}

fn get_eye_coords(modules: i32) -> Vec<(i32, i32, i32, i32)> {
    vec![
        (0, 7, 0, 7),                 // Top-left
        (modules - 7, modules, 0, 7), // Top-right
        (0, 7, modules - 7, modules), // Bottom-left
    ]
}

fn strip_data_url_prefix(value: &str) -> &str {
    if value.contains(',') {
        value.split(',').nth(1).unwrap_or(value)
    } else {
        value
    }
}

fn parse_svg_color(value: &str) -> Result<Color, String> {
    Color::from_hex(value).map_err(|e| e.to_string())
}

fn map_dot_type(shape: &str) -> DotType {
    match shape {
        "circle" => DotType::Dots,
        "rounded" => DotType::Rounded,
        _ => DotType::Square,
    }
}

fn map_corner_square_type(shape: &str) -> CornerSquareType {
    match shape {
        "circle" => CornerSquareType::Dot,
        "rounded" => CornerSquareType::ExtraRounded,
        _ => CornerSquareType::Square,
    }
}

fn map_corner_dot_type(shape: &str) -> CornerDotType {
    match shape {
        "square" => CornerDotType::Square,
        _ => CornerDotType::Dot,
    }
}

fn inject_svg_background(svg: String, bg_color: &str) -> String {
    if let Some(svg_start) = svg.find("<svg") {
        if let Some(relative_end) = svg[svg_start..].find('>') {
            let insert_at = svg_start + relative_end;
            let background = format!(r#"<rect width="100%" height="100%" fill="{}"/>"#, bg_color);
            let mut result = String::with_capacity(svg.len() + background.len());
            result.push_str(&svg[..insert_at + 1]);
            result.push_str(&background);
            result.push_str(&svg[insert_at + 1..]);
            return result;
        }
    }

    svg
}

#[derive(serde::Deserialize)]
struct GradientStopOption {
    color: String,
    offset: f32,
}

#[derive(serde::Deserialize)]
struct QrOptions {
    data: String,
    #[serde(rename = "errorCorrection")]
    error_correction: Option<String>,
    color1: String,
    color2: String,
    color3: Option<String>,
    color4: Option<String>,
    #[serde(rename = "gradientStops")]
    gradient_stops: Option<Vec<GradientStopOption>>,
    #[serde(rename = "bgColor")]
    bg_color: String,
    #[serde(rename = "eyeOut")]
    eye_out: String,
    #[serde(rename = "eyeIn")]
    eye_in: String,
    #[serde(rename = "fillType")]
    fill_type: String,
    #[serde(rename = "mainShape")]
    main_shape: String,
    #[serde(rename = "bgShape")]
    bg_shape: String,
    #[serde(rename = "eyeShape")]
    eye_shape: String,
    #[serde(rename = "logoB64")]
    logo_b64: Option<String>,
    #[serde(rename = "logoSize")]
    logo_size: Option<u32>,
    #[serde(rename = "logoOpacity")]
    logo_opacity: Option<u32>,
    #[serde(rename = "enableFrame")]
    enable_frame: Option<bool>,
    #[serde(rename = "frameText")]
    frame_text: Option<String>,
    #[serde(rename = "frameTextTop")]
    frame_text_top: Option<String>,
    #[serde(rename = "frameTextMode")]
    frame_text_mode: Option<String>,
    #[serde(rename = "frameTextTopMode")]
    frame_text_top_mode: Option<String>,
    #[serde(rename = "frameTextRadius")]
    frame_text_radius: Option<f32>,
    #[serde(rename = "frameTextTopRadius")]
    frame_text_top_radius: Option<f32>,
    #[serde(rename = "frameTextSpacing")]
    frame_text_spacing: Option<f32>,
    #[serde(rename = "frameTextTopSpacing")]
    frame_text_top_spacing: Option<f32>,
    #[serde(rename = "frameTextSize")]
    frame_text_size: Option<f32>,
    #[serde(rename = "frameTextTopSize")]
    frame_text_top_size: Option<f32>,
    #[serde(rename = "frameTextColor")]
    frame_text_color: Option<String>,
    #[serde(rename = "frameTextTopColor")]
    frame_text_top_color: Option<String>,
    #[serde(rename = "matchTextStyle")]
    match_text_style: Option<bool>,
    #[serde(rename = "matchTextTopStyle")]
    match_text_top_style: Option<bool>,
    #[serde(rename = "transparentTextBg")]
    transparent_text_bg: Option<bool>,
    #[serde(rename = "transparentTextTopBg")]
    transparent_text_top_bg: Option<bool>,
    #[serde(rename = "transparentFrameBg")]
    transparent_frame_bg: Option<bool>,
    #[serde(rename = "ringStyle")]
    ring_style: Option<String>,
    #[serde(rename = "ringColor")]
    ring_color: Option<String>,
    #[serde(rename = "ringColor2")]
    ring_color2: Option<String>,
    #[serde(rename = "ringColor3")]
    ring_color3: Option<String>,
    #[serde(rename = "ringColor4")]
    ring_color4: Option<String>,
    #[serde(rename = "ringUseFourthStop")]
    ring_use_fourth_stop: Option<bool>,
    #[serde(rename = "ringGradientMode")]
    ring_gradient_mode: Option<String>,
    #[serde(rename = "ringColorMode")]
    ring_color_mode: Option<String>,
    #[serde(rename = "centerOverlayMode")]
    center_overlay_mode: Option<String>,
    #[serde(rename = "centerOverlayStyle")]
    center_overlay_style: Option<String>,
    #[serde(rename = "centerOverlayColor")]
    center_overlay_color: Option<String>,
    #[serde(rename = "centerOverlayColor2")]
    center_overlay_color2: Option<String>,
    #[serde(rename = "centerOverlayColor3")]
    center_overlay_color3: Option<String>,
    #[serde(rename = "centerOverlayColor4")]
    center_overlay_color4: Option<String>,
    #[serde(rename = "centerOverlayUseFourthStop")]
    center_overlay_use_fourth_stop: Option<bool>,
    #[serde(rename = "centerOverlayGradientMode")]
    center_overlay_gradient_mode: Option<String>,
    #[serde(rename = "centerOverlayColorMode")]
    center_overlay_color_mode: Option<String>,
    #[serde(rename = "versionLock")]
    version_lock: Option<String>,
    #[serde(rename = "quietZone")]
    quiet_zone: Option<String>,
    stop1: Option<f32>,
    stop2: Option<f32>,
    stop3: Option<f32>,
    stop4: Option<f32>,
}

fn qr_error_correction_level(value: Option<&str>) -> ErrorCorrectionLevel {
    match value.unwrap_or("H").trim().to_ascii_uppercase().as_str() {
        "L" => ErrorCorrectionLevel::L,
        "M" => ErrorCorrectionLevel::M,
        "Q" => ErrorCorrectionLevel::Q,
        _ => ErrorCorrectionLevel::H,
    }
}

fn fast_qr_error_correction_level(value: Option<&str>) -> fast_qr::ECL {
    match value.unwrap_or("H").trim().to_ascii_uppercase().as_str() {
        "L" => fast_qr::ECL::L,
        "M" => fast_qr::ECL::M,
        "Q" => fast_qr::ECL::Q,
        _ => fast_qr::ECL::H,
    }
}

#[derive(serde::Serialize, serde::Deserialize)]
struct AiMagicResponse {
    gradient_start: String,
    gradient_mid: String,
    gradient_end: String,
    gradient_fourth: Option<String>,
    ring_color: String,
    curved_text_top: Option<String>,
    curved_text_bottom: Option<String>,
    center_image_prompt: String,
    overall_style_prompt: String,
    provider_used: Option<String>,
    model_used: Option<String>,
}

#[derive(serde::Deserialize, Default)]
struct AiProviderKeys {
    groq: Option<String>,
    gemini: Option<String>,
    deepseek: Option<String>,
    openrouter: Option<String>,
    openai: Option<String>,
}

#[tauri::command]
async fn ai_magic(
    prompt: String,
    preferred_provider: Option<String>,
    api_keys: Option<AiProviderKeys>,
    api_key: Option<String>,
) -> Result<AiMagicResponse, String> {
    let system_prompt = "You are a cinematic visual genius and master of emotional symbolism for QR Studio Ultra.

Your goal is to create breathtaking, emotionally powerful, and visually explosive center images that feel like album art or movie posters.

Core rules you must follow:
- Return ONLY valid JSON. No markdown code fences, no explanation, no prose.
- Use strict hex codes for all colors (#RRGGBB).
- center_image_prompt MUST be concise, premium, and useful (20 to 45 words).
- overall_style_prompt MUST be concise (under 30 words).
- center_image_prompt must be a vivid, detailed single-sentence artistic description.

JSON Schema:
{
  \"gradient_start\": \"#RRGGBB\",
  \"gradient_mid\": \"#RRGGBB\",
  \"gradient_end\": \"#RRGGBB\",
  \"gradient_fourth\": \"#RRGGBB (optional)\",
  \"ring_color\": \"#RRGGBB\",
  \"curved_text_top\": \"string\",
  \"curved_text_bottom\": \"string (optional)\",
  \"center_image_prompt\": \"string (20-45 words)\",
  \"overall_style_prompt\": \"string (concise)\"
}";

    let client = reqwest::Client::builder()
        .use_rustls_tls()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {}", e))?;

    let keys = api_keys.unwrap_or_default();
    let provider_order = build_ai_provider_order(preferred_provider.as_deref().unwrap_or("groq"));
    let mut errors = Vec::new();

    for provider in provider_order {
        let Some(provider_key) = get_ai_provider_key(provider, &keys, api_key.as_deref()) else {
            errors.push(format!(
                "{}: no API key configured",
                provider_label(provider)
            ));
            continue;
        };

        match call_ai_provider(&client, provider, &provider_key, system_prompt, &prompt).await {
            Ok(result) => return Ok(result),
            Err(error) => errors.push(format!("{}: {}", provider_label(provider), error)),
        }
    }

    Err(format!(
        "AI Magic failed for all configured providers. {}",
        errors.join(" | ")
    ))
}

fn build_ai_provider_order(preferred: &str) -> Vec<&'static str> {
    let providers = ["groq", "gemini", "deepseek", "openrouter", "openai"];
    let normalized = normalize_ai_provider(preferred);
    let mut ordered = vec![normalized];
    ordered.extend(
        providers
            .into_iter()
            .filter(|provider| *provider != normalized),
    );
    ordered
}

fn normalize_ai_provider(provider: &str) -> &'static str {
    match provider.to_ascii_lowercase().as_str() {
        "gemini" => "gemini",
        "deepseek" => "deepseek",
        "openrouter" => "openrouter",
        "openai" => "openai",
        _ => "groq",
    }
}

fn provider_label(provider: &str) -> &'static str {
    match provider {
        "gemini" => "Gemini",
        "deepseek" => "DeepSeek",
        "openrouter" => "OpenRouter",
        "openai" => "OpenAI",
        _ => "Groq",
    }
}

fn provider_model(provider: &str) -> &'static str {
    match provider {
        "gemini" => "gemini-2.5-flash",
        "deepseek" => "deepseek-chat",
        "openrouter" => "openrouter/auto",
        "openai" => "gpt-4o",
        _ => "llama-3.3-70b-versatile",
    }
}

fn get_ai_provider_key(
    provider: &str,
    keys: &AiProviderKeys,
    legacy_groq_key: Option<&str>,
) -> Option<String> {
    let configured = match provider {
        "gemini" => keys.gemini.as_deref(),
        "deepseek" => keys.deepseek.as_deref(),
        "openrouter" => keys.openrouter.as_deref(),
        "openai" => keys.openai.as_deref(),
        _ => keys.groq.as_deref().or(legacy_groq_key),
    };

    configured
        .filter(|key| !key.trim().is_empty())
        .map(|key| key.trim().to_string())
        .or_else(|| {
            let env_key = match provider {
                "gemini" => "GEMINI_API_KEY",
                "deepseek" => "DEEPSEEK_API_KEY",
                "openrouter" => "OPENROUTER_API_KEY",
                "openai" => "OPENAI_API_KEY",
                _ => "GROQ_API_KEY",
            };
            std::env::var(env_key)
                .ok()
                .filter(|key| !key.trim().is_empty())
        })
}

async fn call_ai_provider(
    client: &reqwest::Client,
    provider: &str,
    api_key: &str,
    system_prompt: &str,
    prompt: &str,
) -> Result<AiMagicResponse, String> {
    let model = provider_model(provider);
    let user_prompt = format!("{} Create a premium QR Studio Ultra design using the exact JSON schema. The center_image_prompt MUST be 20-45 words, vivid, single-sentence, and artistically masterful.", prompt);

    let mut retry_count = 0;
    let mut current_user_prompt = user_prompt.clone();

    loop {
        let content_res = if provider == "gemini" {
            call_gemini(client, api_key, model, system_prompt, &current_user_prompt).await
        } else {
            call_openai_compatible(
                client,
                provider,
                api_key,
                model,
                system_prompt,
                &current_user_prompt,
            )
            .await
        };

        match content_res {
            Ok(content) => {
                println!(
                    "[AI Magic] Provider: {}, Response length: {}",
                    provider_label(provider),
                    content.len()
                );
                match decode_ai_magic_content(&content) {
                    Ok(mut ai_res) => {
                        if ai_res.center_image_prompt.trim().is_empty() {
                            return Err("AI response left center_image_prompt empty".to_string());
                        }
                        ai_res.provider_used = Some(provider.to_string());
                        ai_res.model_used = Some(model.to_string());
                        return Ok(ai_res);
                    }
                    Err(e)
                        if e.contains("truncated")
                            || e.contains("EOF")
                            || e.contains("unexpected end")
                            || e.contains("unterminated string") =>
                    {
                        if retry_count < 2 {
                            retry_count += 1;
                            println!(
                                "[AI Magic] Incomplete JSON detected from {}. Retry {}/2...",
                                provider_label(provider),
                                retry_count
                            );
                            current_user_prompt = format!("{} IMPORTANT: Your previous response was truncated/incomplete. Return a smaller JSON object with shorter prompt strings. Return ONLY valid JSON.", user_prompt);
                            continue;
                        }
                        return Err(format!("AI Magic returned incomplete design data more than once from {}. Try again or switch provider.", provider_label(provider)));
                    }
                    Err(e) => return Err(e),
                }
            }
            Err(e) => return Err(e),
        }
    }
}

async fn call_openai_compatible(
    client: &reqwest::Client,
    provider: &str,
    api_key: &str,
    model: &str,
    system_prompt: &str,
    user_prompt: &str,
) -> Result<String, String> {
    let url = match provider {
        "deepseek" => "https://api.deepseek.com/chat/completions",
        "openrouter" => "https://openrouter.ai/api/v1/chat/completions",
        "openai" => "https://api.openai.com/v1/chat/completions",
        _ => "https://api.groq.com/openai/v1/chat/completions",
    };

    let mut request = client
        .post(url)
        .header("Authorization", format!("Bearer {}", api_key));

    if provider == "openrouter" {
        request = request
            .header("HTTP-Referer", "https://qr-studio-ultra.local")
            .header("X-Title", "QR Studio Ultra");
    }

    let response = request
        .json(&serde_json::json!({
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0.7,
            "max_tokens": 1500
        }))
        .send()
        .await
        .map_err(|e| format!("Network error: {}", e))?;

    let status = response.status();
    let body_text = response
        .text()
        .await
        .map_err(|e| format!("Failed to read response body: {}", e))?;

    if !status.is_success() {
        return Err(format!("API error (Status {}): {}", status, body_text));
    }

    let json: serde_json::Value = serde_json::from_str(&body_text).map_err(|e| {
        format!(
            "Failed to parse provider response as JSON. Error: {}. Raw: {}",
            e, body_text
        )
    })?;

    if let Some(error) = json.get("error") {
        return Err(format!("AI API Error Object: {}", error));
    }

    json["choices"][0]["message"]["content"]
        .as_str()
        .map(|content| content.to_string())
        .ok_or_else(|| format!("AI response missing content. Full JSON: {}", json))
}

async fn call_gemini(
    client: &reqwest::Client,
    api_key: &str,
    model: &str,
    system_prompt: &str,
    user_prompt: &str,
) -> Result<String, String> {
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
        model, api_key
    );

    let response = client
        .post(url)
        .json(&serde_json::json!({
            "systemInstruction": {
                "parts": [{"text": system_prompt}]
            },
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": user_prompt}]
                }
            ],
            "generationConfig": {
                "temperature": 0.7,
                "maxOutputTokens": 1500,
                "responseMimeType": "application/json"
            }
        }))
        .send()
        .await
        .map_err(|e| format!("Network error: {}", e))?;

    let status = response.status();
    let body_text = response
        .text()
        .await
        .map_err(|e| format!("Failed to read response body: {}", e))?;

    if !status.is_success() {
        return Err(format!("API error (Status {}): {}", status, body_text));
    }

    let json: serde_json::Value = serde_json::from_str(&body_text).map_err(|e| {
        format!(
            "Failed to parse Gemini response as JSON. Error: {}. Raw: {}",
            e, body_text
        )
    })?;

    json["candidates"][0]["content"]["parts"][0]["text"]
        .as_str()
        .map(|content| content.to_string())
        .ok_or_else(|| format!("Gemini response missing content. Full JSON: {}", json))
}

fn decode_ai_magic_content(content: &str) -> Result<AiMagicResponse, String> {
    let trimmed = content.trim();

    // Try to strip any markdown code block if the AI ignored the "no markdown blocks" rule
    let mut cleaned_content = trimmed
        .strip_prefix("```json")
        .unwrap_or(trimmed)
        .strip_prefix("```")
        .unwrap_or(trimmed)
        .trim();

    if cleaned_content.ends_with("```") {
        cleaned_content = cleaned_content
            .strip_suffix("```")
            .unwrap_or(cleaned_content)
            .trim();
    }

    // Basic repair for obvious truncation: if it ends with a comma and we expect more,
    // or if it ends mid-key/string, we might not be able to fix it perfectly,
    // but we can detect it.

    let parse_res: Result<AiMagicResponse, serde_json::Error> =
        serde_json::from_str(cleaned_content);

    match parse_res {
        Ok(res) => {
            // Validate hex colors
            validate_hex(&res.gradient_start)?;
            validate_hex(&res.gradient_mid)?;
            validate_hex(&res.gradient_end)?;
            validate_hex(&res.ring_color)?;
            if let Some(ref fourth) = res.gradient_fourth {
                validate_hex(fourth)?;
            }
            Ok(res)
        }
        Err(e) => {
            let err_msg = e.to_string();
            if err_msg.contains("EOF")
                || err_msg.contains("unexpected end")
                || err_msg.contains("unterminated string")
            {
                Err(format!("truncated: {}", err_msg))
            } else {
                Err(format!(
                    "Failed to decode design JSON: {}. Content was: {}",
                    e, cleaned_content
                ))
            }
        }
    }
}

fn validate_hex(hex: &str) -> Result<(), String> {
    let hex = hex.trim();
    if !hex.starts_with('#') || (hex.len() != 4 && hex.len() != 7) {
        return Err(format!("Invalid hex color: {}", hex));
    }
    // Check if remaining chars are valid hex
    if !hex[1..].chars().all(|c| c.is_ascii_hexdigit()) {
        return Err(format!("Invalid hex color: {}", hex));
    }
    Ok(())
}

fn svg_escape(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn strip_xml_declaration(svg: &str) -> &str {
    let trimmed = svg.trim_start();
    if trimmed.starts_with("<?xml") {
        if let Some(end) = trimmed.find("?>") {
            return trimmed[end + 2..].trim_start();
        }
    }
    trimmed
}

fn shape_path_d_rect(shape: &str, cx: f32, cy: f32, width: f32, height: f32) -> String {
    let half_w = width / 2.0;
    let half_h = height / 2.0;
    match shape {
        "circle" => {
            format!(
                "M {:.2} {:.2} A {:.2} {:.2} 0 1 0 {:.2} {:.2} A {:.2} {:.2} 0 1 0 {:.2} {:.2} Z",
                cx,
                cy - half_h,
                half_w,
                half_h,
                cx,
                cy + half_h,
                half_w,
                half_h,
                cx,
                cy - half_h
            )
        }
        "rounded" => {
            let r = width.min(height) * 0.2;
            let left = cx - half_w;
            let top = cy - half_h;
            let right = cx + half_w;
            let bottom = cy + half_h;
            format!(
                "M {:.2} {:.2} L {:.2} {:.2} Q {:.2} {:.2} {:.2} {:.2} L {:.2} {:.2} Q {:.2} {:.2} {:.2} {:.2} L {:.2} {:.2} Q {:.2} {:.2} {:.2} {:.2} L {:.2} {:.2} Q {:.2} {:.2} {:.2} {:.2} Z",
                left + r, top,
                right - r, top,
                right, top, right, top + r,
                right, bottom - r,
                right, bottom, right - r, bottom,
                left + r, bottom,
                left, bottom, left, bottom - r,
                left, top + r,
                left, top, left + r, top
            )
        }
        "diamond" => format!(
            "M {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} Z",
            cx,
            cy - half_h,
            cx + half_w,
            cy,
            cx,
            cy + half_h,
            cx - half_w,
            cy
        ),
        "octagon" => {
            let side_x = width * 0.28;
            let side_y = height * 0.28;
            let left = cx - half_w;
            let top = cy - half_h;
            let right = cx + half_w;
            let bottom = cy + half_h;
            format!(
                "M {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} Z",
                cx - side_x, top,
                cx + side_x, top,
                right, cy - side_y,
                right, cy + side_y,
                cx + side_x, bottom,
                cx - side_x, bottom,
                left, cy + side_y,
                left, cy - side_y
            )
        }
        _ => format!(
            "M {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} Z",
            cx - half_w,
            cy - half_h,
            cx + half_w,
            cy - half_h,
            cx + half_w,
            cy + half_h,
            cx - half_w,
            cy + half_h
        ),
    }
}

fn shape_path_d(shape: &str, cx: f32, cy: f32, size: f32) -> String {
    shape_path_d_rect(shape, cx, cy, size, size)
}

fn get_qr_svg_size(shape: &str) -> f32 {
    match shape {
        "diamond" => 340.0,
        "octagon" => 400.0,
        "rounded" => 460.0,
        "square" => 480.0,
        _ => 440.0,
    }
}

fn get_flat_badge_y(shape: &str, is_top: bool) -> f32 {
    match shape {
        "diamond" => {
            if is_top {
                148.0
            } else {
                640.0
            }
        }
        "octagon" => {
            if is_top {
                118.0
            } else {
                670.0
            }
        }
        "rounded" => {
            if is_top {
                98.0
            } else {
                690.0
            }
        }
        "circle" => {
            if is_top {
                88.0
            } else {
                700.0
            }
        }
        _ => {
            if is_top {
                88.0
            } else {
                700.0
            }
        }
    }
}

fn get_shape_perimeter(shape: &str, radius: f32) -> f32 {
    match shape {
        "square" => 8.0 * radius,
        "diamond" => 4.0 * radius * 2.0_f32.sqrt(),
        "octagon" => 8.0 * radius * 0.828,
        "rounded" => {
            let side = (radius - radius * 0.2) * 2.0;
            let arc = std::f32::consts::PI * (radius * 0.2) / 2.0;
            4.0 * side + 4.0 * arc
        }
        _ => 2.0 * std::f32::consts::PI * radius,
    }
}

fn get_frame_ring_clearance(ring_style: &str, text_size: f32) -> f32 {
    let frame_ring_size = 700.0_f32;
    let base_line = 4.0_f32.max(frame_ring_size * 0.034);
    let mut ring_inset = base_line / 2.0;

    if ring_style == "double" {
        ring_inset = frame_ring_size * 0.034 + (2.0_f32.max(frame_ring_size * 0.012) / 2.0);
    } else if ring_style == "diamond" {
        ring_inset = 6.0_f32.max(frame_ring_size * 0.034) / 2.0 + 8.0;
    } else if ring_style == "neon" {
        ring_inset = 4.0_f32.max(frame_ring_size * 0.028) / 2.0 + 10.0;
    }

    ring_inset + text_size * 0.65 + 10.0
}

fn get_curved_text_radius(requested_radius: f32, text_size: f32, ring_style: &str) -> f32 {
    let safe_radius = 700.0 / 2.0 - get_frame_ring_clearance(ring_style, text_size);
    requested_radius.clamp(200.0, safe_radius)
}

fn get_center_overlay_dimensions(logo_render_width: f32, logo_render_height: f32) -> (f32, f32) {
    let min_side = logo_render_width.min(logo_render_height);
    let line_width = 4.0_f32.max(min_side * 0.04);
    let gap = 2.0_f32.max(min_side * 0.03);
    (
        logo_render_width + line_width + gap * 2.0,
        logo_render_height + line_width + gap * 2.0,
    )
}

fn get_logo_render_dimensions_from_b64(
    logo_b64: &str,
    rendered_qr_size: f32,
    logo_size_percent: u32,
) -> Option<(f32, f32)> {
    let decoded = general_purpose::STANDARD
        .decode(strip_data_url_prefix(logo_b64))
        .ok()?;
    let logo = image::load_from_memory(&decoded).ok()?.to_rgba8();
    let trimmed = trim_transparent_logo(&logo);
    let max_size = ((rendered_qr_size) * (logo_size_percent as f32 / 100.0))
        .round()
        .max(1.0) as u32;
    let (width, height) = fit_contain_dimensions(trimmed.width(), trimmed.height(), max_size);
    Some((width as f32, height as f32))
}

fn approximate_char_width(ch: char, font_size: f32, spacing: f32) -> f32 {
    let width_factor = match ch {
        'I' | 'J' | 'L' | '1' => 0.36,
        'M' | 'W' => 0.9,
        ' ' => 0.35,
        _ => 0.62,
    };
    font_size * width_factor + spacing
}

fn get_path_point(shape: &str, progress: f32, radius: f32, cx: f32, cy: f32) -> (f32, f32, f32) {
    if shape == "circle" {
        let a = progress * std::f32::consts::PI * 2.0 - std::f32::consts::FRAC_PI_2;
        let x = cx + a.cos() * radius;
        let y = cy + a.sin() * radius;
        return (x, y, a + std::f32::consts::FRAC_PI_2);
    }

    if shape == "square" {
        let side = radius * 2.0;
        let p = (progress + 0.125).rem_euclid(1.0);
        if p < 0.25 {
            let f = p / 0.25;
            return (cx - radius + f * side, cy - radius, 0.0);
        } else if p < 0.5 {
            let f = (p - 0.25) / 0.25;
            return (
                cx + radius,
                cy - radius + f * side,
                std::f32::consts::FRAC_PI_2,
            );
        } else if p < 0.75 {
            let f = (p - 0.5) / 0.25;
            return (cx + radius - f * side, cy + radius, std::f32::consts::PI);
        } else {
            let f = (p - 0.75) / 0.25;
            return (
                cx - radius,
                cy + radius - f * side,
                -std::f32::consts::FRAC_PI_2,
            );
        }
    }

    if shape == "diamond" {
        let p = (progress + 0.125).rem_euclid(1.0);
        if p < 0.25 {
            let f = p / 0.25;
            return (
                cx + f * radius,
                cy - radius + f * radius,
                std::f32::consts::FRAC_PI_4,
            );
        } else if p < 0.5 {
            let f = (p - 0.25) / 0.25;
            return (
                cx + radius - f * radius,
                cy + f * radius,
                3.0 * std::f32::consts::FRAC_PI_4,
            );
        } else if p < 0.75 {
            let f = (p - 0.5) / 0.25;
            return (
                cx - f * radius,
                cy + radius - f * radius,
                -3.0 * std::f32::consts::FRAC_PI_4,
            );
        } else {
            let f = (p - 0.75) / 0.25;
            return (
                cx - radius + f * radius,
                cy - f * radius,
                -std::f32::consts::FRAC_PI_4,
            );
        }
    }

    if shape == "octagon" {
        let p = progress.rem_euclid(1.0);
        let seg = (p * 8.0).floor() as usize;
        let f = (p * 8.0).fract();
        let pts = [
            (cx - radius * 0.28, cy - radius, 0.0),
            (cx + radius * 0.28, cy - radius, std::f32::consts::FRAC_PI_4),
            (cx + radius, cy - radius * 0.28, std::f32::consts::FRAC_PI_2),
            (
                cx + radius,
                cy + radius * 0.28,
                3.0 * std::f32::consts::FRAC_PI_4,
            ),
            (cx + radius * 0.28, cy + radius, std::f32::consts::PI),
            (
                cx - radius * 0.28,
                cy + radius,
                -3.0 * std::f32::consts::FRAC_PI_4,
            ),
            (
                cx - radius,
                cy + radius * 0.28,
                -std::f32::consts::FRAC_PI_2,
            ),
            (
                cx - radius,
                cy - radius * 0.28,
                -std::f32::consts::FRAC_PI_4,
            ),
        ];
        let p1 = pts[seg];
        let p2 = pts[(seg + 1) % 8];
        return (p1.0 + (p2.0 - p1.0) * f, p1.1 + (p2.1 - p1.1) * f, p1.2);
    }

    if shape == "rounded" {
        let r = radius * 0.2;
        let side = (radius - r) * 2.0;
        let arc_len = std::f32::consts::PI * r / 2.0;
        let total_len = 4.0 * side + 4.0 * arc_len;
        let mut d = progress * total_len;
        d = (d + side / 2.0 + total_len).rem_euclid(total_len);

        if d < side {
            return (cx - (radius - r) + d, cy - radius, 0.0);
        } else if d < side + arc_len {
            let a =
                (d - side) / arc_len * std::f32::consts::FRAC_PI_2 - std::f32::consts::FRAC_PI_2;
            return (
                cx + (radius - r) + a.cos() * r,
                cy - (radius - r) + a.sin() * r,
                a + std::f32::consts::FRAC_PI_2,
            );
        } else if d < 2.0 * side + arc_len {
            return (
                cx + radius,
                cy - (radius - r) + (d - side - arc_len),
                std::f32::consts::FRAC_PI_2,
            );
        } else if d < 2.0 * side + 2.0 * arc_len {
            let a = (d - 2.0 * side - arc_len) / arc_len * std::f32::consts::FRAC_PI_2;
            return (
                cx + (radius - r) + a.cos() * r,
                cy + (radius - r) + a.sin() * r,
                a + std::f32::consts::FRAC_PI_2,
            );
        } else if d < 3.0 * side + 2.0 * arc_len {
            return (
                cx + (radius - r) - (d - 2.0 * side - 2.0 * arc_len),
                cy + radius,
                std::f32::consts::PI,
            );
        } else if d < 3.0 * side + 3.0 * arc_len {
            let a = (d - 3.0 * side - 2.0 * arc_len) / arc_len * std::f32::consts::FRAC_PI_2
                + std::f32::consts::FRAC_PI_2;
            return (
                cx - (radius - r) + a.cos() * r,
                cy + (radius - r) + a.sin() * r,
                a + std::f32::consts::FRAC_PI_2,
            );
        } else if d < 4.0 * side + 3.0 * arc_len {
            return (
                cx - radius,
                cy + (radius - r) - (d - 3.0 * side - 3.0 * arc_len),
                -std::f32::consts::FRAC_PI_2,
            );
        } else {
            let a = (d - 4.0 * side - 3.0 * arc_len) / arc_len * std::f32::consts::FRAC_PI_2
                + std::f32::consts::PI;
            return (
                cx - (radius - r) + a.cos() * r,
                cy - (radius - r) + a.sin() * r,
                a + std::f32::consts::FRAC_PI_2,
            );
        }
    }

    let a = progress * std::f32::consts::PI * 2.0 - std::f32::consts::FRAC_PI_2;
    (
        cx + a.cos() * radius,
        cy + a.sin() * radius,
        a + std::f32::consts::FRAC_PI_2,
    )
}

fn build_base_qr_svg(options: &QrOptions, size: u32) -> Result<String, String> {
    let dot_color_1 = parse_svg_color(&options.color1)?;
    let dot_color_2 = parse_svg_color(&options.color2)?;
    let eye_out = parse_svg_color(&options.eye_out)?;
    let eye_in = parse_svg_color(&options.eye_in)?;

    let dots = if options.fill_type.eq_ignore_ascii_case("solid") {
        DotsOptions::new(map_dot_type(&options.main_shape)).with_color(dot_color_1)
    } else {
        DotsOptions::new(map_dot_type(&options.main_shape))
            .with_gradient(Gradient::simple_linear(dot_color_1, dot_color_2))
    };

    let mut builder = QRCodeStyling::builder()
        .data(&options.data)
        .size(size)
        .margin(12)
        .qr_options(QROptions::new().with_error_correction_level(qr_error_correction_level(
            options.error_correction.as_deref(),
        )))
        .dots_options(dots)
        .corners_square_options(
            CornersSquareOptions::new(map_corner_square_type(&options.eye_shape))
                .with_color(eye_out),
        )
        .corners_dot_options(
            CornersDotOptions::new(map_corner_dot_type(&options.eye_shape)).with_color(eye_in),
        );

    if options.bg_shape == "circle" {
        builder = builder.shape(ShapeType::Circle);
    }

    if let Some(logo_b64) = options.logo_b64.as_ref().filter(|value| !value.is_empty()) {
        let logo_bytes = general_purpose::STANDARD
            .decode(strip_data_url_prefix(logo_b64))
            .map_err(|e| e.to_string())?;
        let trimmed_logo = trim_transparent_logo(
            &image::load_from_memory(&logo_bytes)
                .map_err(|e| e.to_string())?
                .to_rgba8(),
        );
        let mut trimmed_logo_buffer = Cursor::new(Vec::new());
        image::DynamicImage::ImageRgba8(trimmed_logo)
            .write_to(&mut trimmed_logo_buffer, ImageFormat::Png)
            .map_err(|e| e.to_string())?;
        let image_size = (options.logo_size.unwrap_or(22).clamp(10, 36) as f64) / 100.0;
        builder = builder
            .image(trimmed_logo_buffer.into_inner())
            .image_options(
                ImageOptions::default()
                    .with_image_size(image_size)
                    .with_margin(5)
                    .with_hide_background_dots(true),
            );
    }

    let qr = builder.build().map_err(|e| e.to_string())?;
    let svg = qr.render_svg().map_err(|e| e.to_string())?;
    Ok(inject_svg_background(svg, &options.bg_color))
}

fn build_linear_gradient_def(
    id: &str,
    c1: &str,
    c2: &str,
    c3: &str,
    c4: &str,
    use_fourth: bool,
    s1: f32,
    s2: f32,
    s3: f32,
    s4: f32,
) -> String {
    let mut defs = format!(
        r#"<linearGradient id="{}" x1="0%" y1="0%" x2="100%" y2="100%">"#,
        id
    );
    let _ = write!(defs, r#"<stop offset="{}%" stop-color="{}"/>"#, s1, c1);
    let _ = write!(defs, r#"<stop offset="{}%" stop-color="{}"/>"#, s2, c2);
    let _ = write!(defs, r#"<stop offset="{}%" stop-color="{}"/>"#, s3, c3);
    if use_fourth {
        let _ = write!(defs, r#"<stop offset="{}%" stop-color="{}"/>"#, s4, c4);
    }
    defs.push_str("</linearGradient>");
    defs
}

fn build_frame_gradient_def(options: &QrOptions) -> Option<String> {
    let ring_style = options.ring_style.as_deref().unwrap_or("solid");
    let ring_color_mode = options.ring_color_mode.as_deref().unwrap_or("solid");
    let use_gradient =
        ring_style != "solid" && ring_style != "none" && ring_color_mode == "gradient";
    if !use_gradient {
        return None;
    }

    let use_match_main = options
        .ring_gradient_mode
        .as_deref()
        .unwrap_or("match-main")
        == "match-main";
    let c1 = if use_match_main {
        &options.color1
    } else {
        options.ring_color.as_deref().unwrap_or(&options.color1)
    };
    let c2 = if use_match_main {
        &options.color2
    } else {
        options.ring_color2.as_deref().unwrap_or(&options.color2)
    };
    let c3 = if use_match_main {
        options.color3.as_deref().unwrap_or(&options.color2)
    } else {
        options.ring_color3.as_deref().unwrap_or(c2)
    };
    let use_fourth = if use_match_main {
        options.color4.is_some()
    } else {
        options.ring_use_fourth_stop.unwrap_or(false)
    };
    let c4 = if use_match_main {
        options.color4.as_deref().unwrap_or(c3)
    } else {
        options.ring_color4.as_deref().unwrap_or(c3)
    };

    let s1 = options.stop1.unwrap_or(0.0);
    let s2 = options
        .stop2
        .unwrap_or(if use_fourth { 33.0 } else { 50.0 });
    let s3 = options
        .stop3
        .unwrap_or(if use_fourth { 66.0 } else { 100.0 });
    let s4 = options.stop4.unwrap_or(100.0);

    Some(build_linear_gradient_def(
        "frameRingGradient",
        c1,
        c2,
        c3,
        c4,
        use_fourth,
        s1,
        s2,
        s3,
        s4,
    ))
}

fn build_center_overlay_gradient_def(options: &QrOptions) -> Option<String> {
    let mode = options.center_overlay_mode.as_deref().unwrap_or("none");
    if mode == "none"
        || options
            .logo_b64
            .as_ref()
            .filter(|v| !v.is_empty())
            .is_none()
    {
        return None;
    }
    if mode == "match" {
        return build_frame_gradient_def(options).map(|_| String::new());
    }

    let style = options.center_overlay_style.as_deref().unwrap_or("solid");
    let color_mode = options
        .center_overlay_color_mode
        .as_deref()
        .unwrap_or("solid");
    let use_gradient = style != "solid" && style != "none" && color_mode == "gradient";
    if !use_gradient {
        return None;
    }

    let gradient_mode = options
        .center_overlay_gradient_mode
        .as_deref()
        .unwrap_or("match-outer");
    let (c1, c2, c3, c4, use_fourth, s1, s2, s3, s4) = if gradient_mode == "match-main" {
        let use_fourth = options.color4.is_some();
        (
            options.color1.as_str(),
            options.color2.as_str(),
            options.color3.as_deref().unwrap_or(&options.color2),
            options
                .color4
                .as_deref()
                .unwrap_or(options.color3.as_deref().unwrap_or(&options.color2)),
            use_fourth,
            options.stop1.unwrap_or(0.0),
            options
                .stop2
                .unwrap_or(if use_fourth { 33.0 } else { 50.0 }),
            options
                .stop3
                .unwrap_or(if use_fourth { 66.0 } else { 100.0 }),
            options.stop4.unwrap_or(100.0),
        )
    } else if gradient_mode == "match-outer" {
        let use_match_main = options
            .ring_gradient_mode
            .as_deref()
            .unwrap_or("match-main")
            == "match-main";
        let c1 = if use_match_main {
            &options.color1
        } else {
            options.ring_color.as_deref().unwrap_or(&options.color1)
        };
        let c2 = if use_match_main {
            &options.color2
        } else {
            options.ring_color2.as_deref().unwrap_or(&options.color2)
        };
        let c3 = if use_match_main {
            options.color3.as_deref().unwrap_or(&options.color2)
        } else {
            options.ring_color3.as_deref().unwrap_or(c2)
        };
        let use_fourth = if use_match_main {
            options.color4.is_some()
        } else {
            options.ring_use_fourth_stop.unwrap_or(false)
        };
        let c4 = if use_match_main {
            options.color4.as_deref().unwrap_or(c3)
        } else {
            options.ring_color4.as_deref().unwrap_or(c3)
        };
        (
            c1,
            c2,
            c3,
            c4,
            use_fourth,
            options.stop1.unwrap_or(0.0),
            options
                .stop2
                .unwrap_or(if use_fourth { 33.0 } else { 50.0 }),
            options
                .stop3
                .unwrap_or(if use_fourth { 66.0 } else { 100.0 }),
            options.stop4.unwrap_or(100.0),
        )
    } else {
        let c1 = options.center_overlay_color.as_deref().unwrap_or("#000000");
        let c2 = options.center_overlay_color2.as_deref().unwrap_or(c1);
        let c3 = options.center_overlay_color3.as_deref().unwrap_or(c2);
        let c4 = options.center_overlay_color4.as_deref().unwrap_or(c3);
        let use_fourth = options.center_overlay_use_fourth_stop.unwrap_or(false);
        (
            c1,
            c2,
            c3,
            c4,
            use_fourth,
            options.stop1.unwrap_or(0.0),
            options
                .stop2
                .unwrap_or(if use_fourth { 33.0 } else { 50.0 }),
            options
                .stop3
                .unwrap_or(if use_fourth { 66.0 } else { 100.0 }),
            options.stop4.unwrap_or(100.0),
        )
    };

    Some(build_linear_gradient_def(
        "centerOverlayGradient",
        c1,
        c2,
        c3,
        c4,
        use_fourth,
        s1,
        s2,
        s3,
        s4,
    ))
}

fn build_ring_paths_rect(
    shape: &str,
    cx: f32,
    cy: f32,
    width: f32,
    height: f32,
    style: &str,
    stroke: &str,
    glow_id: &str,
) -> String {
    if style == "none" {
        return String::new();
    }
    let base_line = 4.0_f32.max(width.min(height) * 0.04);
    let mut attrs = String::new();
    let _ = write!(
        attrs,
        r#"fill="none" stroke="{}" stroke-linejoin="round" stroke-linecap="round" "#,
        stroke
    );

    match style {
        "double" => {
            let outer = shape_path_d_rect(shape, cx, cy, width, height);
            let inner = shape_path_d_rect(
                shape,
                cx,
                cy,
                width - base_line * 1.5,
                height - base_line * 1.5,
            );
            format!(
                r#"<path d="{}" {} stroke-width="{:.2}"/><path d="{}" {} stroke-width="{:.2}"/>"#,
                outer,
                attrs,
                base_line * 0.4,
                inner,
                attrs,
                base_line * 0.4
            )
        }
        "triple" => {
            let outer = shape_path_d_rect(shape, cx, cy, width, height);
            let mid = shape_path_d_rect(
                shape,
                cx,
                cy,
                width - base_line * 1.2,
                height - base_line * 1.2,
            );
            let inner = shape_path_d_rect(
                shape,
                cx,
                cy,
                width - base_line * 2.4,
                height - base_line * 2.4,
            );
            format!(
                r#"<path d="{}" {} stroke-width="{:.2}"/><path d="{}" {} stroke-width="{:.2}"/><path d="{}" {} stroke-width="{:.2}"/>"#,
                outer, attrs, base_line * 0.3,
                mid, attrs, base_line * 0.3,
                inner, attrs, base_line * 0.3
            )
        }
        "dotted" => {
            let path = shape_path_d_rect(shape, cx, cy, width, height);
            format!(
                r#"<path d="{}" {} stroke-width="{:.2}" stroke-dasharray="0.1 {:.2}"/>"#,
                path, attrs, base_line, base_line * 1.5
            )
        }
        "dashed" => {
            let path = shape_path_d_rect(shape, cx, cy, width, height);
            format!(
                r#"<path d="{}" {} stroke-width="{:.2}" stroke-dasharray="{:.2} {:.2}"/>"#,
                path, attrs, base_line, base_line * 2.5, base_line * 1.5
            )
        }
        "rounded" => {
            // Even if shape is square, we render a rounded path for the ring
            let r = width.min(height) * 0.15;
            let half_w = width / 2.0;
            let half_h = height / 2.0;
            let left = cx - half_w;
            let top = cy - half_h;
            let right = cx + half_w;
            let bottom = cy + half_h;
            let d = format!(
                "M {:.2} {:.2} L {:.2} {:.2} Q {:.2} {:.2} {:.2} {:.2} L {:.2} {:.2} Q {:.2} {:.2} {:.2} {:.2} L {:.2} {:.2} Q {:.2} {:.2} {:.2} {:.2} L {:.2} {:.2} Q {:.2} {:.2} {:.2} {:.2} Z",
                left + r, top,
                right - r, top,
                right, top, right, top + r,
                right, bottom - r,
                right, bottom, right - r, bottom,
                left + r, bottom,
                left, bottom, left, bottom - r,
                left, top + r,
                left, top, left + r, top
            );
            format!(r#"<path d="{}" {} stroke-width="{:.2}"/>"#, d, attrs, base_line)
        }
        "diamond" => {
            let half_w = width / 2.0;
            let half_h = height / 2.0;
            let d = format!(
                "M {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} Z",
                cx, cy - half_h,
                cx + half_w, cy,
                cx, cy + half_h,
                cx - half_w, cy
            );
            format!(r#"<path d="{}" {} stroke-width="{:.2}"/>"#, d, attrs, base_line)
        }
        "segmented" => {
            let path = shape_path_d_rect(shape, cx, cy, width, height);
            format!(
                r#"<path d="{}" {} stroke-width="{:.2}" stroke-dasharray="{:.2} {:.2}"/>"#,
                path, attrs, base_line, (width + height) * 0.1, base_line * 1.0
            )
        }
        "beaded" | "pearl" => {
            let mut g = String::new();
            let steps = 40;
            let radius = width / 2.0;
            let bead_size = if style == "pearl" { base_line * 0.6 } else { base_line * 0.8 };
            let opacity = if style == "pearl" { "0.8" } else { "1.0" };
            for i in 0..steps {
                let progress = i as f32 / steps as f32;
                let (px, py, _) = get_path_point(shape, progress, radius, cx, cy);
                let _ = write!(g, r#"<circle cx="{:.2}" cy="{:.2}" r="{:.2}" fill="{}" opacity="{}"/>"#, px, py, bead_size, stroke, opacity);
            }
            g
        }
        "rune" => {
            let mut g = String::new();
            let steps = 24;
            let radius = width / 2.0;
            let path = shape_path_d_rect(shape, cx, cy, width, height);
            let _ = write!(g, r#"<path d="{}" {} stroke-width="{:.2}" opacity="0.4"/>"#, path, attrs, base_line * 0.2);
            for i in 0..steps {
                let progress = i as f32 / steps as f32;
                let (px, py, angle) = get_path_point(shape, progress, radius, cx, cy);
                let x2 = px + angle.cos() * base_line * 1.5;
                let y2 = py + angle.sin() * base_line * 1.5;
                let _ = write!(g, r#"<line x1="{:.2}" y1="{:.2}" x2="{:.2}" y2="{:.2}" {} stroke-width="{:.2}"/>"#, px, py, x2, y2, attrs, base_line * 0.5);
            }
            g
        }
        "celestial" => {
            let mut g = String::new();
            let path = shape_path_d_rect(shape, cx, cy, width, height);
            let _ = write!(g, r#"<path d="{}" {} stroke-width="{:.2}" stroke-dasharray="2 10"/>"#, path, attrs, base_line * 0.3);
            let steps = 8;
            let radius = width / 2.0;
            for i in 0..steps {
                let progress = i as f32 / steps as f32;
                let (px, py, _) = get_path_point(shape, progress, radius, cx, cy);
                let _ = write!(g, r#"<circle cx="{:.2}" cy="{:.2}" r="{:.2}" fill="{}"/>"#, px, py, base_line * 0.8, stroke);
            }
            g
        }
        "eclipse" => {
            let path = shape_path_d_rect(shape, cx, cy, width, height);
            let p1 = format!(
                r#"<path d="{}" {} stroke-width="{:.2}" stroke-dasharray="{:.2} {:.2}"/>"#,
                path,
                attrs,
                base_line,
                (width + height) * 0.6,
                (width + height) * 0.4
            );
            let halo = shape_path_d_rect(shape, cx + base_line, cy + base_line, width, height);
            format!(
                r#"{}<path d="{}" {} stroke-width="{:.2}" opacity="0.3"/>"#,
                p1, halo, attrs, base_line * 0.5
            )
        }
        "hud" => {
            let path = shape_path_d_rect(shape, cx, cy, width, height);
            let corner_len = (width + height) * 0.05;
            format!(
                r#"<path d="{}" {} stroke-width="{:.2}" stroke-dasharray="{:.2} {:.2}"/>"#,
                path, attrs, base_line * 1.2, corner_len, (width + height) * 0.2
            )
        }
        "circuit" => {
            let mut g = String::new();
            let path = shape_path_d_rect(shape, cx, cy, width, height);
            let _ = write!(g, r#"<path d="{}" {} stroke-width="{:.2}" stroke-dasharray="10 20"/>"#, path, attrs, base_line * 0.4);
            let steps = 6;
            let radius = width / 2.0;
            for i in 0..steps {
                let progress = i as f32 / steps as f32;
                let (px, py, _) = get_path_point(shape, progress, radius, cx, cy);
                let _ = write!(g, r#"<rect x="{:.2}" y="{:.2}" width="{:.2}" height="{:.2}" fill="{}" transform="rotate({:.2} {:.2} {:.2})"/>"#, 
                    px - base_line, py - base_line, base_line * 2.0, base_line * 2.0, stroke, i as f32 * 60.0, px, py);
            }
            g
        }
        "targeting" => {
            let mut g = String::new();
            let path = shape_path_d_rect(shape, cx, cy, width, height);
            let _ = write!(g, r#"<path d="{}" {} stroke-width="{:.2}" stroke-dasharray="2 10"/>"#, path, attrs, base_line * 0.3);
            let crosshair_size = base_line * 4.0;
            let _ = write!(g, r#"<line x1="{:.2}" y1="{:.2}" x2="{:.2}" y2="{:.2}" {} stroke-width="{:.2}"/>"#, cx - crosshair_size, cy, cx + crosshair_size, cy, attrs, base_line * 0.5);
            let _ = write!(g, r#"<line x1="{:.2}" y1="{:.2}" x2="{:.2}" y2="{:.2}" {} stroke-width="{:.2}"/>"#, cx, cy - crosshair_size, cx, cy + crosshair_size, attrs, base_line * 0.5);
            g
        }
        "flame" => {
            let mut g = String::new();
            let steps = 30;
            let radius = width / 2.0;
            for i in 0..steps {
                let progress = i as f32 / steps as f32;
                let (px, py, angle) = get_path_point(shape, progress, radius, cx, cy);
                let h = if i % 2 == 0 { base_line * 2.5 } else { base_line * 1.5 };
                let x2 = px + angle.cos() * h;
                let y2 = py + angle.sin() * h;
                let _ = write!(g, r#"<line x1="{:.2}" y1="{:.2}" x2="{:.2}" y2="{:.2}" {} stroke-width="{:.2}"/>"#, px, py, x2, y2, attrs, base_line * 0.6);
            }
            g
        }
        "crystal" => {
            let mut g = String::new();
            let steps = 12;
            let radius = width / 2.0;
            for i in 0..steps {
                let progress = i as f32 / steps as f32;
                let (px, py, angle) = get_path_point(shape, progress, radius, cx, cy);
                let w = base_line * 2.0;
                let h = base_line * 3.0;
                let _ = write!(g, r#"<path d="M {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} L {:.2} {:.2} Z" fill="{}" opacity="0.6" transform="rotate({:.2} {:.2} {:.2})"/>"#,
                    px, py - h/2.0, px + w/2.0, py, px, py + h/2.0, px - w/2.0, py, stroke, angle.to_degrees(), px, py);
            }
            g
        }
        "gradient" => {
            let path = shape_path_d_rect(shape, cx, cy, width, height);
            let inner = shape_path_d_rect(
                shape,
                cx,
                cy,
                width - base_line * 0.8,
                height - base_line * 0.8,
            );
            format!(
                r#"<path d="{}" {} stroke-width="{:.2}"/><path d="{}" {} stroke-width="{:.2}" opacity="0.6"/>"#,
                path, attrs, base_line * 0.6,
                inner, attrs, base_line * 0.3
            )
        }
        "neon_glow" | "neon" => {
            let path = shape_path_d_rect(shape, cx, cy, width, height);
            format!(
                r##"<path d="{}" {} stroke-width="{:.2}" opacity="0.88" filter="url(#{})"/><path d="{}" fill="none" stroke="#FFFFFF" stroke-width="{:.2}" stroke-linejoin="round" stroke-linecap="round"/>"##,
                path,
                attrs,
                base_line,
                glow_id,
                path,
                2.0_f32.max(width.min(height) * 0.006)
            )
        }
        _ => {
            let path = shape_path_d_rect(shape, cx, cy, width, height);
            format!(
                r#"<path d="{}" {} stroke-width="{:.2}"/>"#,
                path, attrs, base_line
            )
        }
    }
}

fn build_ring_paths(
    shape: &str,
    cx: f32,
    cy: f32,
    size: f32,
    style: &str,
    stroke: &str,
    glow_id: &str,
) -> String {
    build_ring_paths_rect(shape, cx, cy, size, size, style, stroke, glow_id)
}

fn build_ring_svg(options: &QrOptions) -> String {
    let ring_style = options.ring_style.as_deref().unwrap_or("solid");
    let ring_color = options.ring_color.as_deref().unwrap_or("#000000");
    let use_gradient = options.ring_color_mode.as_deref().unwrap_or("solid") == "gradient"
        && ring_style != "solid"
        && ring_style != "none";
    let stroke = if use_gradient {
        "url(#frameRingGradient)"
    } else {
        ring_color
    };
    build_ring_paths(
        &options.bg_shape,
        400.0,
        400.0,
        700.0,
        ring_style,
        stroke,
        "frameNeonGlow",
    )
}

fn build_center_overlay_svg(
    options: &QrOptions,
    canvas_size: f32,
    rendered_qr_size: f32,
) -> String {
    if options
        .logo_b64
        .as_ref()
        .filter(|v| !v.is_empty())
        .is_none()
    {
        return String::new();
    }
    let mode = options.center_overlay_mode.as_deref().unwrap_or("none");
    if mode == "none" || (mode == "match" && !options.enable_frame.unwrap_or(false)) {
        return String::new();
    }

    let (style, stroke) = if mode == "match" {
        let ring_style = options.ring_style.as_deref().unwrap_or("solid");
        let use_gradient = options.ring_color_mode.as_deref().unwrap_or("solid") == "gradient"
            && ring_style != "solid"
            && ring_style != "none";
        let stroke = if use_gradient {
            "url(#frameRingGradient)"
        } else {
            options.ring_color.as_deref().unwrap_or("#000000")
        };
        (ring_style.to_string(), stroke.to_string())
    } else {
        let style = options
            .center_overlay_style
            .as_deref()
            .unwrap_or("solid")
            .to_string();
        let use_gradient = options
            .center_overlay_color_mode
            .as_deref()
            .unwrap_or("solid")
            == "gradient"
            && style != "solid"
            && style != "none";
        let stroke = if use_gradient {
            "url(#centerOverlayGradient)"
        } else {
            options.center_overlay_color.as_deref().unwrap_or("#000000")
        };
        (style, stroke.to_string())
    };

    if style == "none" {
        return String::new();
    }

    let Some(logo_b64) = options.logo_b64.as_deref() else {
        return String::new();
    };
    let Some((logo_width, logo_height)) = get_logo_render_dimensions_from_b64(
        logo_b64,
        rendered_qr_size,
        options.logo_size.unwrap_or(22).clamp(10, 36),
    ) else {
        return String::new();
    };
    let (overlay_width, overlay_height) = get_center_overlay_dimensions(logo_width, logo_height);
    let center = canvas_size / 2.0;
    build_ring_paths_rect(
        &options.bg_shape,
        center,
        center,
        overlay_width,
        overlay_height,
        &style,
        &stroke,
        "centerOverlayGlow",
    )
}

fn build_text_color(
    current_color: &str,
    match_style: bool,
    ring_style: &str,
    use_gradient: bool,
    ring_color: &str,
) -> String {
    if match_style {
        if use_gradient {
            "url(#frameRingGradient)".to_string()
        } else if ring_style == "neon" {
            "#FFFFFF".to_string()
        } else if ring_style == "diamond" {
            ring_color.to_string()
        } else {
            current_color.to_string()
        }
    } else {
        current_color.to_string()
    }
}

fn build_flat_text_svg(
    text: &str,
    is_top: bool,
    options: &QrOptions,
    ring_style: &str,
    use_gradient: bool,
) -> String {
    if text.is_empty() {
        return String::new();
    }

    let text_upper = svg_escape(&text.to_uppercase());
    let current_color = if is_top {
        options.frame_text_top_color.as_deref().unwrap_or("#000000")
    } else {
        options.frame_text_color.as_deref().unwrap_or("#000000")
    };
    let match_style = if is_top {
        options.match_text_top_style.unwrap_or(false)
    } else {
        options.match_text_style.unwrap_or(false)
    };
    let transparent_bg = if is_top {
        options.transparent_text_top_bg.unwrap_or(false)
    } else {
        options.transparent_text_bg.unwrap_or(false)
    };
    let font_size = if is_top {
        options.frame_text_top_size.unwrap_or(44.0)
    } else {
        options.frame_text_size.unwrap_or(44.0)
    };
    let badge_y = get_flat_badge_y(&options.bg_shape, is_top);
    let approx_width = text
        .chars()
        .map(|ch| approximate_char_width(ch, font_size, 0.0))
        .sum::<f32>();
    let badge_width = approx_width + 80.0;
    let badge_height = 70.0;
    let bx = 400.0 - badge_width / 2.0;
    let by = badge_y - badge_height / 2.0;
    let ring_color = options.ring_color.as_deref().unwrap_or("#000000");
    let fill = build_text_color(
        current_color,
        match_style,
        ring_style,
        use_gradient,
        ring_color,
    );
    let mut svg = String::new();

    if !transparent_bg {
        if match_style && (ring_style == "rounded" || options.bg_shape == "rounded") {
            let _ = write!(
                svg,
                r#"<rect x="{:.2}" y="{:.2}" width="{:.2}" height="{:.2}" rx="15" ry="15" fill="{}"/>"#,
                bx, by, badge_width, badge_height, options.bg_color
            );
        } else {
            let _ = write!(
                svg,
                r#"<rect x="{:.2}" y="{:.2}" width="{:.2}" height="{:.2}" fill="{}"/>"#,
                bx, by, badge_width, badge_height, options.bg_color
            );
        }

        if match_style && !matches!(ring_style, "none" | "neon" | "gradient") {
            let stroke_attr = if use_gradient {
                "url(#frameRingGradient)"
            } else {
                ring_color
            };
            let dash = if ring_style == "dotted" {
                r#" stroke-dasharray="2 6""#
            } else if ring_style == "dashed" {
                r#" stroke-dasharray="12 6""#
            } else {
                ""
            };
            let _ = write!(
                svg,
                r#"<rect x="{:.2}" y="{:.2}" width="{:.2}" height="{:.2}" {} fill="none" stroke="{}" stroke-width="3"{}{} />"#,
                bx,
                by,
                badge_width,
                badge_height,
                if ring_style == "rounded" || options.bg_shape == "rounded" {
                    r#"rx="15" ry="15""#
                } else {
                    ""
                },
                stroke_attr,
                dash,
                if ring_style == "double" { r#""# } else { "" }
            );
            if ring_style == "double" {
                let _ = write!(
                    svg,
                    r#"<rect x="{:.2}" y="{:.2}" width="{:.2}" height="{:.2}" {} fill="none" stroke="{}" stroke-width="1"/>"#,
                    bx + 5.0,
                    by + 5.0,
                    badge_width - 10.0,
                    badge_height - 10.0,
                    if ring_style == "rounded" || options.bg_shape == "rounded" {
                        r#"rx="12" ry="12""#
                    } else {
                        ""
                    },
                    stroke_attr,
                );
            }
        }
    }

    let _ = write!(
        svg,
        r#"<text x="400" y="{:.2}" text-anchor="middle" dominant-baseline="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="{:.2}" font-weight="700" fill="{}">{}</text>"#,
        badge_y, font_size, fill, text_upper
    );
    svg
}

fn build_curved_text_svg(
    text: &str,
    is_top: bool,
    options: &QrOptions,
    ring_style: &str,
    use_gradient: bool,
) -> String {
    if text.is_empty() {
        return String::new();
    }

    let font_size = if is_top {
        options.frame_text_top_size.unwrap_or(44.0)
    } else {
        options.frame_text_size.unwrap_or(44.0)
    };
    let requested_radius = if is_top {
        options.frame_text_top_radius.unwrap_or(350.0)
    } else {
        options.frame_text_radius.unwrap_or(350.0)
    };
    let spacing = if is_top {
        options.frame_text_top_spacing.unwrap_or(1.0)
    } else {
        options.frame_text_spacing.unwrap_or(1.0)
    };
    let current_color = if is_top {
        options.frame_text_top_color.as_deref().unwrap_or("#000000")
    } else {
        options.frame_text_color.as_deref().unwrap_or("#000000")
    };
    let match_style = if is_top {
        options.match_text_top_style.unwrap_or(false)
    } else {
        options.match_text_style.unwrap_or(false)
    };
    let ring_color = options.ring_color.as_deref().unwrap_or("#000000");
    let fill = build_text_color(
        current_color,
        match_style,
        ring_style,
        use_gradient,
        ring_color,
    );

    let curved_radius = get_curved_text_radius(requested_radius, font_size, ring_style);
    let chars: Vec<char> = text.to_uppercase().chars().collect();
    let char_widths: Vec<f32> = chars
        .iter()
        .map(|ch| approximate_char_width(*ch, font_size, spacing))
        .collect();
    let total_text_width: f32 = char_widths.iter().sum();
    let perimeter = get_shape_perimeter(&options.bg_shape, curved_radius);
    let width_to_progress = 1.0 / perimeter;
    let direction = if is_top { 1.0 } else { -1.0 };
    let mut current_progress = if is_top {
        -(total_text_width / 2.0) * width_to_progress
    } else {
        0.5 + (total_text_width / 2.0) * width_to_progress
    };

    let mut svg = String::new();
    for (index, ch) in chars.iter().enumerate() {
        let char_progress =
            current_progress + direction * (char_widths[index] / 2.0) * width_to_progress;
        let (x, y, angle) = get_path_point(
            &options.bg_shape,
            char_progress,
            curved_radius,
            400.0,
            400.0,
        );
        let rotation = if is_top {
            angle
        } else {
            angle + std::f32::consts::PI
        };
        let _ = write!(
            svg,
            r#"<text x="0" y="0" text-anchor="middle" dominant-baseline="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="{:.2}" font-weight="700" fill="{}" transform="translate({:.2} {:.2}) rotate({:.2})">{}</text>"#,
            font_size,
            fill,
            x,
            y,
            rotation.to_degrees(),
            svg_escape(&ch.to_string())
        );
        current_progress += direction * char_widths[index] * width_to_progress;
    }
    svg
}

fn build_frame_text_svg(options: &QrOptions) -> String {
    let top_text = options.frame_text_top.as_deref().unwrap_or("");
    let bottom_text = options.frame_text.as_deref().unwrap_or("");
    let top_mode = options.frame_text_top_mode.as_deref().unwrap_or("flat");
    let bottom_mode = options.frame_text_mode.as_deref().unwrap_or("flat");
    let ring_style = options.ring_style.as_deref().unwrap_or("solid");
    let use_gradient = options.ring_color_mode.as_deref().unwrap_or("solid") == "gradient"
        && ring_style != "solid"
        && ring_style != "none";

    let mut svg = String::new();
    if top_mode == "curved" {
        svg.push_str(&build_curved_text_svg(
            top_text,
            true,
            options,
            ring_style,
            use_gradient,
        ));
    } else {
        svg.push_str(&build_flat_text_svg(
            top_text,
            true,
            options,
            ring_style,
            use_gradient,
        ));
    }

    if bottom_mode == "curved" {
        svg.push_str(&build_curved_text_svg(
            bottom_text,
            false,
            options,
            ring_style,
            use_gradient,
        ));
    } else {
        svg.push_str(&build_flat_text_svg(
            bottom_text,
            false,
            options,
            ring_style,
            use_gradient,
        ));
    }
    svg
}

fn build_framed_svg(options: &QrOptions) -> Result<String, String> {
    let qr_size = get_qr_svg_size(&options.bg_shape) as u32;
    let qr_offset = (800.0 - qr_size as f32) / 2.0;
    let inner_qr_svg = build_base_qr_svg(options, qr_size)?;
    let nested_qr = strip_xml_declaration(&inner_qr_svg);
    let bg_fill = if options.transparent_frame_bg.unwrap_or(false) {
        String::new()
    } else {
        format!(
            r#"<path d="{}" fill="{}"/>"#,
            shape_path_d(&options.bg_shape, 400.0, 400.0, 800.0),
            options.bg_color
        )
    };
    let gradient_def = build_frame_gradient_def(options).unwrap_or_default();
    let center_gradient_def = build_center_overlay_gradient_def(options).unwrap_or_default();
    let neon_def = if options.ring_style.as_deref().unwrap_or("solid") == "neon" {
        r#"<filter id="frameNeonGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="14" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>"#.to_string()
    } else {
        String::new()
    };
    let center_neon_def = if (options.center_overlay_mode.as_deref().unwrap_or("none") == "custom"
        && options.center_overlay_style.as_deref().unwrap_or("solid") == "neon")
        || (options.center_overlay_mode.as_deref().unwrap_or("none") == "match"
            && options.enable_frame.unwrap_or(false)
            && options.ring_style.as_deref().unwrap_or("solid") == "neon")
    {
        r#"<filter id="centerOverlayGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="8" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>"#.to_string()
    } else {
        String::new()
    };

    Ok(format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800"><defs>{}{}{}{}<clipPath id="frameInnerClip"><path d="{}"/></clipPath></defs>{}{}<g clip-path="url(#frameInnerClip)"><g transform="translate({:.2} {:.2})">{}</g></g>{}{}</svg>"#,
        gradient_def,
        center_gradient_def,
        neon_def,
        center_neon_def,
        shape_path_d(&options.bg_shape, 400.0, 400.0, 660.0),
        bg_fill,
        build_ring_svg(options),
        qr_offset,
        qr_offset,
        nested_qr,
        build_center_overlay_svg(options, 800.0, qr_size as f32),
        build_frame_text_svg(options)
    ))
}

fn build_svg_qr(options: &QrOptions) -> Result<String, String> {
    if options.enable_frame.unwrap_or(false) {
        build_framed_svg(options)
    } else {
        let base = build_base_qr_svg(options, 600)?;
        let nested_qr = strip_xml_declaration(&base);
        let center_gradient_def = build_center_overlay_gradient_def(options).unwrap_or_default();
        let center_neon_def = if options.center_overlay_style.as_deref().unwrap_or("solid")
            == "neon"
        {
            r#"<filter id="centerOverlayGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="8" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>"#.to_string()
        } else {
            String::new()
        };
        Ok(format!(
            r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600"><defs>{}{}</defs>{}{}</svg>"#,
            center_gradient_def,
            center_neon_def,
            nested_qr,
            build_center_overlay_svg(options, 600.0, 600.0)
        ))
    }
}

#[tauri::command]
fn generate_ultra_qr(options: QrOptions) -> Result<String, String> {
    let error_correction = fast_qr_error_correction_level(options.error_correction.as_deref());
    let data = options.data;
    let color1 = options.color1;
    let color2 = options.color2;
    let color3 = options.color3.unwrap_or_else(|| color2.clone());
    let color4 = options.color4;
    let bg_color = options.bg_color;
    let eye_out = options.eye_out;
    let eye_in = options.eye_in;
    let fill_type = options.fill_type;
    let main_shape = options.main_shape;
    let bg_shape = options.bg_shape;
    let eye_shape = options.eye_shape;
    let logo_b64 = options.logo_b64;
    let logo_size_percent = options.logo_size.unwrap_or(22).clamp(10, 36);
    let logo_opacity_percent = options.logo_opacity.unwrap_or(100).clamp(15, 100);
    let version_lock = options.version_lock.as_deref().unwrap_or("auto");

    let mut builder = QRBuilder::new(data);
    builder.ecl(error_correction);

    if version_lock != "auto" {
        if let Ok(v_num) = version_lock.parse::<u8>() {
            let version = match v_num {
                1 => fast_qr::Version::V01,
                2 => fast_qr::Version::V02,
                3 => fast_qr::Version::V03,
                4 => fast_qr::Version::V04,
                5 => fast_qr::Version::V05,
                6 => fast_qr::Version::V06,
                7 => fast_qr::Version::V07,
                8 => fast_qr::Version::V08,
                9 => fast_qr::Version::V09,
                10 => fast_qr::Version::V10,
                11 => fast_qr::Version::V11,
                12 => fast_qr::Version::V12,
                13 => fast_qr::Version::V13,
                14 => fast_qr::Version::V14,
                15 => fast_qr::Version::V15,
                16 => fast_qr::Version::V16,
                17 => fast_qr::Version::V17,
                18 => fast_qr::Version::V18,
                19 => fast_qr::Version::V19,
                20 => fast_qr::Version::V20,
                21 => fast_qr::Version::V21,
                22 => fast_qr::Version::V22,
                23 => fast_qr::Version::V23,
                24 => fast_qr::Version::V24,
                25 => fast_qr::Version::V25,
                26 => fast_qr::Version::V26,
                27 => fast_qr::Version::V27,
                28 => fast_qr::Version::V28,
                29 => fast_qr::Version::V29,
                30 => fast_qr::Version::V30,
                31 => fast_qr::Version::V31,
                32 => fast_qr::Version::V32,
                33 => fast_qr::Version::V33,
                34 => fast_qr::Version::V34,
                35 => fast_qr::Version::V35,
                36 => fast_qr::Version::V36,
                37 => fast_qr::Version::V37,
                38 => fast_qr::Version::V38,
                39 => fast_qr::Version::V39,
                40 => fast_qr::Version::V40,
                _ => fast_qr::Version::V01,
            };
            builder.version(version);
        }
    }

    let qrcode = builder.build().map_err(|e| {
        let err_msg = e.to_string();
        if version_lock != "auto" && err_msg.to_lowercase().contains("data too big") {
            format!("Data too big for Version {}. Increase version or use Auto.", version_lock)
        } else {
            err_msg
        }
    })?;

    let width = 600u32;
    let height = 600u32;
    let mut img = RgbaImage::new(width, height);

    let c1 = hex_to_rgba(&color1);
    let c2 = hex_to_rgba(&color2);
    let c3 = hex_to_rgba(&color3);
    let c4 = color4.as_ref().map(|value| hex_to_rgba(value));
    let bg = hex_to_rgba(&bg_color);
    let e_out = hex_to_rgba(&eye_out);
    let e_in = hex_to_rgba(&eye_in);

    let stops = if options.stop1.is_some() {
        Some([
            options.stop1.unwrap_or(0.0),
            options.stop2.unwrap_or(33.0),
            options.stop3.unwrap_or(66.0),
            options.stop4.unwrap_or(100.0),
        ])
    } else {
        None
    };
    let gradient_stops = options.gradient_stops.as_ref().and_then(|stops| {
        if stops.len() < 2 {
            return None;
        }
        let mut parsed = stops
            .iter()
            .map(|stop| {
                (
                    stop.offset.clamp(0.0, 100.0) / 100.0,
                    hex_to_rgba(&stop.color),
                )
            })
            .collect::<Vec<_>>();
        parsed.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
        Some(parsed)
    });

    let modules = qrcode.size as i32;
    let margin = match options.quiet_zone.as_deref().unwrap_or("auto") {
        "compact" => 2.0,
        "standard" => 4.0,
        "print-safe" => 6.0,
        _ => 4.0, // "auto" or unknown
    };
    let total_modules = modules as f32 + (margin * 2.0);
    let sample_offsets = [(0.25f32, 0.25f32), (0.75, 0.25), (0.25, 0.75), (0.75, 0.75)];
    let eye_coords = get_eye_coords(modules);

    for x in 0..width {
        for y in 0..height {
            let mut sum_r = 0.0f32;
            let mut sum_g = 0.0f32;
            let mut sum_b = 0.0f32;

            for (sample_dx, sample_dy) in sample_offsets {
                let mod_x_f32 = ((x as f32 + sample_dx) / width as f32) * total_modules;
                let mod_y_f32 = ((y as f32 + sample_dy) / height as f32) * total_modules;

                let qr_x_f32 = mod_x_f32 - margin;
                let qr_y_f32 = mod_y_f32 - margin;

                let qr_x = qr_x_f32.floor() as i32;
                let qr_y = qr_y_f32.floor() as i32;

                let mut is_eye = false;
                let mut is_eye_reserved = false;
                let mut eye_rel_x = 0.0f32;
                let mut eye_rel_y = 0.0f32;

                for (x1, x2, y1, y2) in &eye_coords {
                    if qr_x >= *x1 && qr_x < *x2 && qr_y >= *y1 && qr_y < *y2 {
                        is_eye = true;
                        eye_rel_x = qr_x_f32 - (*x1 as f32);
                        eye_rel_y = qr_y_f32 - (*y1 as f32);
                        break;
                    }
                    // Reserved area for eyes (usually 1 module around the eye)
                    if qr_x >= *x1 - 1 && qr_x < *x2 + 1 && qr_y >= *y1 - 1 && qr_y < *y2 + 1 {
                        is_eye_reserved = true;
                    }
                }

                let in_qr_bounds = qr_x >= 0 && qr_y >= 0 && qr_x < modules && qr_y < modules;
                let module_is_dark = in_qr_bounds && qrcode[qr_y as usize][qr_x as usize].value();

                let local_x = (qr_x_f32 - qr_x_f32.floor()).clamp(0.0, 0.9999);
                let local_y = (qr_y_f32 - qr_y_f32.floor()).clamp(0.0, 0.9999);

                let mut paint = false;
                let mut sample_color = bg;

                if is_eye {
                    let dx = eye_rel_x - 3.5;
                    let dy = eye_rel_y - 3.5;

                    if eye_shape == "circle" {
                        let dist = (dx * dx + dy * dy).sqrt();
                        if dist <= 1.5 {
                            paint = true;
                            sample_color = e_in;
                        } else if (2.5..=3.5).contains(&dist) {
                            paint = true;
                            sample_color = e_out;
                        }
                    } else if eye_shape == "diamond" {
                        let dist = dx.abs() + dy.abs();
                        if dist <= 2.0 {
                            paint = true;
                            sample_color = e_in;
                        } else if (3.0..=5.0).contains(&dist) {
                            paint = true;
                            sample_color = e_out;
                        }
                    } else if eye_shape == "rounded" {
                        let adx = dx.abs();
                        let ady = dy.abs();
                        let mut in_inner = false;
                        if adx <= 1.5 && ady <= 1.5 {
                            if adx < 1.0 || ady < 1.0 {
                                in_inner = true;
                            } else {
                                let cx = adx - 1.0;
                                let cy = ady - 1.0;
                                if cx * cx + cy * cy <= 0.25 {
                                    in_inner = true;
                                }
                            }
                        }

                        let mut in_outer = false;
                        if adx <= 3.5 && ady <= 3.5 {
                            if adx < 2.5 || ady < 2.5 {
                                in_outer = true;
                            } else {
                                let cx = adx - 2.5;
                                let cy = ady - 2.5;
                                if cx * cx + cy * cy <= 1.0 {
                                    in_outer = true;
                                }
                            }
                        }

                        if in_inner {
                            paint = true;
                            sample_color = e_in;
                        } else if in_outer && (adx >= 2.5 || ady >= 2.5) {
                            paint = true;
                            sample_color = e_out;
                        }
                    } else if module_is_dark {
                        paint = true;
                        if dx.abs() <= 1.5 && dy.abs() <= 1.5 {
                            sample_color = e_in;
                        } else {
                            sample_color = e_out;
                        }
                    }
                } else if !is_eye_reserved && module_is_dark {
                    if main_shape == "circle" {
                        let dx = local_x - 0.5;
                        let dy = local_y - 0.5;
                        if dx * dx + dy * dy <= 0.21 {
                            paint = true;
                        }
                    } else if main_shape == "rounded" {
                        let dx = (local_x - 0.5).abs();
                        let dy = (local_y - 0.5).abs();
                        if dx < 0.34 || dy < 0.34 {
                            paint = true;
                        } else {
                            let cx = dx - 0.34;
                            let cy = dy - 0.34;
                            if cx * cx + cy * cy <= 0.028 {
                                paint = true;
                            }
                        }
                    } else if main_shape == "diamond" {
                        let dx = (local_x - 0.5).abs();
                        let dy = (local_y - 0.5).abs();
                        if dx + dy <= 0.52 {
                            paint = true;
                        }
                    } else {
                        paint = true;
                    }

                    if paint {
                        sample_color = if fill_type == "Linear" {
                            let factor = (y as f32 + sample_dy) / height as f32;
                            if let Some(ref gradient_stops) = gradient_stops {
                                gradient_color_at_multi(gradient_stops, factor)
                            } else {
                                gradient_color_at(c1, c2, c3, c4, factor, stops)
                            }
                        } else {
                            c1
                        };
                    }
                }

                if paint {
                    sum_r += sample_color[0] as f32;
                    sum_g += sample_color[1] as f32;
                    sum_b += sample_color[2] as f32;
                } else {
                    sum_r += bg[0] as f32;
                    sum_g += bg[1] as f32;
                    sum_b += bg[2] as f32;
                }
            }

            let samples = sample_offsets.len() as f32;
            img.put_pixel(
                x,
                y,
                Rgba([
                    (sum_r / samples).round() as u8,
                    (sum_g / samples).round() as u8,
                    (sum_b / samples).round() as u8,
                    255,
                ]),
            );
        }
    }

    if let Some(logo_str) = logo_b64 {
        let clean_b64 = strip_data_url_prefix(&logo_str);

        if let Ok(decoded) = general_purpose::STANDARD.decode(clean_b64) {
            if let Ok(logo_img) = image::load_from_memory(&decoded) {
                let trimmed_logo = trim_transparent_logo(&logo_img.to_rgba8());
                let logo_size =
                    ((width as f32) * (logo_size_percent as f32 / 100.0)).round() as u32;
                let (target_width, target_height) = fit_contain_dimensions(
                    trimmed_logo.width(),
                    trimmed_logo.height(),
                    logo_size.max(1),
                );
                let resized_logo = image::DynamicImage::ImageRgba8(trimmed_logo)
                    .resize(
                        target_width,
                        target_height,
                        image::imageops::FilterType::Lanczos3,
                    )
                    .to_rgba8();

                let x_offset = (width - resized_logo.width()) / 2;
                let y_offset = (height - resized_logo.height()) / 2;

                let padding = 12u32;

                let padded_width = resized_logo.width() + padding * 2;
                let padded_height = resized_logo.height() + padding * 2;
                let padded_x = x_offset.saturating_sub(padding);
                let padded_y = y_offset.saturating_sub(padding);

                for local_x in 0..padded_width {
                    for local_y in 0..padded_height {
                        let target_x = padded_x + local_x;
                        let target_y = padded_y + local_y;
                        if target_x >= width || target_y >= height {
                            continue;
                        }
                        if point_in_shape_rect(
                            &bg_shape,
                            local_x as f32,
                            local_y as f32,
                            padded_width as f32,
                            padded_height as f32,
                        ) {
                            img.put_pixel(target_x, target_y, Rgba([255, 255, 255, 255]));
                        }
                    }
                }

                for local_x in 0..resized_logo.width() {
                    for local_y in 0..resized_logo.height() {
                        if !point_in_shape_rect(
                            &bg_shape,
                            local_x as f32,
                            local_y as f32,
                            resized_logo.width() as f32,
                            resized_logo.height() as f32,
                        ) {
                            continue;
                        }

                        let target_x = x_offset + local_x;
                        let target_y = y_offset + local_y;
                        if target_x >= width || target_y >= height {
                            continue;
                        }

                        let src = *resized_logo.get_pixel(local_x, local_y);
                        if src[3] == 0 {
                            continue;
                        }

                        let mut adjusted_src = src;
                        adjusted_src[3] = ((adjusted_src[3] as f32)
                            * (logo_opacity_percent as f32 / 100.0))
                            .round()
                            .clamp(0.0, 255.0) as u8;
                        if adjusted_src[3] == 0 {
                            continue;
                        }

                        let dst = img.get_pixel_mut(target_x, target_y);
                        blend_pixel(dst, adjusted_src);
                    }
                }
            }
        }
    }

    let mut buffer = Cursor::new(Vec::new());
    img.write_to(&mut buffer, ImageFormat::Png)
        .map_err(|e| e.to_string())?;
    Ok(format!(
        "data:image/png;base64,{}",
        general_purpose::STANDARD.encode(buffer.into_inner())
    ))
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_encrypt_decrypt_qr_payload_roundtrip() {
        let plaintext = "offline secret for a QR code";
        let encrypted = encrypt_qr_payload(
            plaintext.to_string(),
            "strong passphrase".to_string(),
            None,
            None,
        )
        .expect("payload should encrypt");

        assert!(encrypted.starts_with(ENCRYPTED_QR_PREFIX));
        assert_ne!(encrypted, plaintext);

        let decrypted = decrypt_qr_payload(encrypted, "strong passphrase".to_string())
            .expect("payload should decrypt");
        assert_eq!(decrypted, plaintext);
    }

    #[test]
    fn test_encrypt_decrypt_qr_payload_aes_256_gcm_roundtrip() {
        let plaintext = "offline AES secret for a QR code";
        let encrypted = encrypt_qr_payload(
            plaintext.to_string(),
            "strong passphrase".to_string(),
            Some(ENCRYPTED_QR_ALGORITHM_AES256.to_string()),
            None,
        )
        .expect("payload should encrypt");

        let decrypted = decrypt_qr_payload(encrypted, "strong passphrase".to_string())
            .expect("payload should decrypt");
        assert_eq!(decrypted, plaintext);
    }

    #[test]
    fn test_decrypt_qr_payload_wrong_password_fails() {
        let encrypted = encrypt_qr_payload(
            "secret".to_string(),
            "correct passphrase".to_string(),
            None,
            None,
        )
        .expect("payload should encrypt");

        let result = decrypt_qr_payload(encrypted, "wrong passphrase".to_string());
        assert!(result.is_err());
    }

    fn decode_encrypted_qr_payload(encrypted: &str) -> EncryptedQrPayload {
        let encoded = encrypted
            .strip_prefix(ENCRYPTED_QR_PREFIX)
            .expect("payload should have prefix");
        let json = general_purpose::URL_SAFE_NO_PAD
            .decode(encoded)
            .expect("payload should decode");
        serde_json::from_slice(&json).expect("payload should be JSON")
    }

    fn encode_encrypted_qr_payload(payload: &EncryptedQrPayload) -> String {
        let json = serde_json::to_vec(payload).expect("payload should serialize");
        format!(
            "{}{}",
            ENCRYPTED_QR_PREFIX,
            general_purpose::URL_SAFE_NO_PAD.encode(json)
        )
    }

    #[test]
    fn test_encrypt_qr_payload_includes_forensic_date() {
        let plaintext = "dated evidence note";
        let encrypted = encrypt_qr_payload(
            plaintext.to_string(),
            "strong passphrase".to_string(),
            None,
            Some("30/04/2026".to_string()),
        )
        .expect("payload should encrypt");
        let payload = decode_encrypted_qr_payload(&encrypted);

        assert_eq!(payload.created_date.as_deref(), Some("30/04/2026"));
        let decrypted = decrypt_qr_payload(encrypted, "strong passphrase".to_string())
            .expect("payload should decrypt");
        assert_eq!(decrypted, plaintext);
    }

    #[test]
    fn test_decrypt_qr_payload_forensic_date_tamper_fails() {
        let encrypted = encrypt_qr_payload(
            "dated evidence note".to_string(),
            "strong passphrase".to_string(),
            None,
            Some("30/04/2026".to_string()),
        )
        .expect("payload should encrypt");
        let mut payload = decode_encrypted_qr_payload(&encrypted);
        payload.created_date = Some("01/05/2026".to_string());
        let tampered = encode_encrypted_qr_payload(&payload);

        let result = decrypt_qr_payload(tampered, "strong passphrase".to_string());
        assert!(result.is_err());
    }

    #[test]
    fn test_encrypt_qr_payload_rejects_invalid_forensic_date() {
        let result = encrypt_qr_payload(
            "secret".to_string(),
            "strong passphrase".to_string(),
            None,
            Some("2026-04-30".to_string()),
        );
        assert!(result.is_err());
    }

    #[test]
    fn test_decrypt_qr_payload_invalid_payload_fails() {
        let result = decrypt_qr_payload(
            "not-an-encrypted-payload".to_string(),
            "passphrase".to_string(),
        );
        assert!(result.is_err());
    }

    #[test]
    fn test_eye_coords() {
        let coords = get_eye_coords(21);
        assert_eq!(coords.len(), 3);
        assert_eq!(coords[0], (0, 7, 0, 7));
        assert_eq!(coords[1], (14, 21, 0, 7));
        assert_eq!(coords[2], (0, 7, 14, 21));
    }

    #[test]
    fn test_hex_to_rgba() {
        let black = hex_to_rgba("#000000");
        assert_eq!(black, Rgba([0, 0, 0, 255]));

        let white = hex_to_rgba("#FFFFFF");
        assert_eq!(white, Rgba([255, 255, 255, 255]));

        let short_red = hex_to_rgba("#F00");
        assert_eq!(short_red, Rgba([255, 0, 0, 255]));

        let invalid = hex_to_rgba("invalid");
        assert_eq!(invalid, Rgba([0, 0, 0, 255]));
    }

    #[test]
    fn test_point_in_shape_square() {
        assert!(point_in_shape("square", 5.0, 5.0, 10.0));
        assert!(point_in_shape("square", 0.0, 0.0, 10.0));
        assert!(point_in_shape("square", 10.0, 10.0, 10.0));
    }

    #[test]
    fn test_point_in_shape_circle() {
        assert!(point_in_shape("circle", 5.0, 5.0, 10.0));
        assert!(!point_in_shape("circle", 0.0, 0.0, 10.0));
    }

    #[test]
    fn test_styled_qr_uses_high_error_correction() {
        let qr = QRCodeStyling::builder()
            .data("https://example.com")
            .size(300)
            .qr_options(QROptions::new().with_error_correction_level(ErrorCorrectionLevel::H))
            .build()
            .expect("styled qr should build");

        assert_eq!(
            qr.options().qr_options.error_correction_level,
            ErrorCorrectionLevel::H
        );
    }

    #[test]
    fn test_qr_error_correction_level_uses_requested_level() {
        assert_eq!(qr_error_correction_level(Some("M")), ErrorCorrectionLevel::M);
        assert_eq!(qr_error_correction_level(Some("q")), ErrorCorrectionLevel::Q);
        assert_eq!(qr_error_correction_level(Some("invalid")), ErrorCorrectionLevel::H);
    }

    #[test]
    fn test_fast_qr_error_correction_level_uses_requested_level() {
        assert_eq!(fast_qr_error_correction_level(Some("L")).to_string(), "L");
        assert_eq!(fast_qr_error_correction_level(Some("M")).to_string(), "M");
        assert_eq!(fast_qr_error_correction_level(Some("Q")).to_string(), "Q");
        assert_eq!(fast_qr_error_correction_level(None).to_string(), "H");
    }

    #[test]
    fn test_build_svg_qr_with_frame_contains_overlay_markup() {
        let mut logo_buffer = Cursor::new(Vec::new());
        image::DynamicImage::ImageRgba8(RgbaImage::from_pixel(2, 2, Rgba([0, 170, 136, 255])))
            .write_to(&mut logo_buffer, ImageFormat::Png)
            .expect("test png should encode");
        let logo_b64 = format!(
            "data:image/png;base64,{}",
            general_purpose::STANDARD.encode(logo_buffer.into_inner())
        );

        let options = QrOptions {
            data: "https://example.com".to_string(),
            error_correction: Some("H".to_string()),
            color1: "#000000".to_string(),
            color2: "#222222".to_string(),
            color3: Some("#444444".to_string()),
            color4: None,
            gradient_stops: None,
            bg_color: "#FFFFFF".to_string(),
            eye_out: "#111111".to_string(),
            eye_in: "#333333".to_string(),
            fill_type: "Solid".to_string(),
            main_shape: "square".to_string(),
            bg_shape: "square".to_string(),
            eye_shape: "square".to_string(),
            logo_b64: Some(logo_b64),
            logo_size: Some(22),
            logo_opacity: Some(100),
            enable_frame: Some(true),
            frame_text: Some("Scan Me".to_string()),
            frame_text_top: Some("Top".to_string()),
            frame_text_mode: Some("flat".to_string()),
            frame_text_top_mode: Some("curved".to_string()),
            frame_text_radius: Some(350.0),
            frame_text_top_radius: Some(350.0),
            frame_text_spacing: Some(1.0),
            frame_text_top_spacing: Some(1.0),
            frame_text_size: Some(44.0),
            frame_text_top_size: Some(44.0),
            frame_text_color: Some("#A946E0".to_string()),
            frame_text_top_color: Some("#A946E0".to_string()),
            match_text_style: Some(false),
            match_text_top_style: Some(false),
            transparent_text_bg: Some(false),
            transparent_text_top_bg: Some(true),
            transparent_frame_bg: Some(false),
            ring_style: Some("solid".to_string()),
            ring_color: Some("#A946E0".to_string()),
            ring_color2: Some("#8b5e3c".to_string()),
            ring_color3: Some("#e6a756".to_string()),
            ring_color4: Some("#ffd166".to_string()),
            ring_use_fourth_stop: Some(true),
            ring_gradient_mode: Some("custom".to_string()),
            ring_color_mode: Some("solid".to_string()),
            center_overlay_mode: Some("custom".to_string()),
            center_overlay_style: Some("solid".to_string()),
            center_overlay_color: Some("#00AA88".to_string()),
            center_overlay_color2: Some("#22BB99".to_string()),
            center_overlay_color3: Some("#44CCAA".to_string()),
            center_overlay_color4: Some("#66DDBB".to_string()),
            center_overlay_use_fourth_stop: Some(true),
            center_overlay_gradient_mode: Some("custom".to_string()),
            center_overlay_color_mode: Some("solid".to_string()),
            version_lock: Some("auto".to_string()),
            quiet_zone: Some("auto".to_string()),
            stop1: None,
            stop2: None,
            stop3: None,
            stop4: None,
        };

        let svg = build_svg_qr(&options).expect("svg should generate");
        assert!(svg.contains("<svg"));
        assert!(svg.contains("frameInnerClip"));
        assert!(svg.contains("SCAN ME"));
        assert!(svg.contains(">T<") || svg.contains(">O<") || svg.contains(">P<"));
        assert!(svg.contains("#00AA88"));
    }
}

#[tauri::command]
async fn list_scanner_devices(app: tauri::AppHandle) -> Result<Vec<ScannerDevice>, String> {
    use tauri_plugin_shell::ShellExt;

    let sidecar_command = app
        .shell()
        .sidecar("scanner-helper")
        .map_err(|e| format!("Failed to create sidecar command: {}", e))?
        .args(["list"]);

    let output = sidecar_command
        .output()
        .await
        .map_err(|e| format!("Failed to execute scanner-helper: {}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("scanner-helper exited with error: {}", stderr));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let result: serde_json::Value = serde_json::from_str(&stdout)
        .map_err(|e| format!("Failed to parse scanner-helper output: {}", e))?;

    if result["ok"].as_bool().unwrap_or(false) {
        let devices: Vec<ScannerDevice> = serde_json::from_value(result["devices"].clone())
            .map_err(|e| format!("Failed to parse devices list: {}", e))?;
        Ok(devices)
    } else {
        let error = result["error"].as_str().unwrap_or("Unknown error");
        let details = result["details"].as_str().unwrap_or("");
        Err(format!("{}: {}", error, details))
    }
}

#[tauri::command]
async fn scan_from_device(
    app: tauri::AppHandle,
    device_id: String,
    options: ScanOptions,
    output_path: Option<String>,
) -> Result<String, String> {
    use tauri_plugin_shell::ShellExt;

    let temp_dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Failed to get cache dir: {}", e))?;
    std::fs::create_dir_all(&temp_dir)
        .map_err(|e| format!("Failed to create scanner cache dir: {}", e))?;
    let temp_file = temp_dir.join("qr-studio-ultra-scan.png");
    let scan_output = output_path.unwrap_or_else(|| temp_file.to_string_lossy().to_string());

    let driver = options.driver.unwrap_or_else(|| "twain".to_string());
    let source = options.source.unwrap_or_else(|| "Flatbed".to_string());
    let resolution = options.resolution.unwrap_or(200).to_string();
    let color_mode = options.color_mode.unwrap_or_else(|| "Color".to_string());

    let sidecar_command = app
        .shell()
        .sidecar("scanner-helper")
        .map_err(|e| format!("Failed to create sidecar command: {}", e))?
        .args([
            "scan",
            "--device",
            &device_id,
            "--driver",
            &driver,
            "--source",
            &source,
            "--resolution",
            &resolution,
            "--color",
            &color_mode,
            "--output",
            &scan_output,
        ]);

    let output = sidecar_command
        .output()
        .await
        .map_err(|e| format!("Failed to execute scanner-helper: {}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("scanner-helper exited with error: {}", stderr));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let result: serde_json::Value = serde_json::from_str(&stdout)
        .map_err(|e| format!("Failed to parse scanner-helper output: {}", e))?;

    if result["ok"].as_bool().unwrap_or(false) {
        let image_path = result["imagePath"]
            .as_str()
            .ok_or_else(|| "Missing imagePath in result".to_string())?;
        Ok(image_path.to_string())
    } else {
        let error = result["error"].as_str().unwrap_or("Unknown error");
        let details = result["details"].as_str().unwrap_or("");
        Err(format!("{}: {}", error, details))
    }
}

#[tauri::command]
fn copy_scanned_image(image_path: String, output_path: String) -> Result<String, String> {
    std::fs::copy(&image_path, &output_path)
        .map_err(|e| format!("Could not save scanned image: {}", e))?;
    Ok(format!("Saved scanned image to: {}", output_path))
}

#[tauri::command]
fn read_scanned_image_data_url(image_path: String) -> Result<String, String> {
    let bytes =
        std::fs::read(&image_path).map_err(|e| format!("Could not read scanned image: {}", e))?;
    let mime_type = match std::path::Path::new(&image_path)
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.to_ascii_lowercase())
        .as_deref()
    {
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("bmp") => "image/bmp",
        Some("webp") => "image/webp",
        _ => "image/png",
    };
    Ok(format!(
        "data:{};base64,{}",
        mime_type,
        general_purpose::STANDARD.encode(bytes)
    ))
}

#[derive(Debug, Clone, serde::Serialize)]
struct ScannedImageDecodeResult {
    text: String,
    format: String,
    attempt: String,
}

fn decode_qr_from_gray_image(image: GrayImage, attempt: &str) -> Option<ScannedImageDecodeResult> {
    if let Ok(mut zedbar_image) =
        zedbar::Image::from_gray(image.as_raw(), image.width(), image.height())
    {
        let config = zedbar::DecoderConfig::new()
            .test_inverted(true)
            .retry_undecoded_regions(true)
            .scan_density(1, 1);
        let mut scanner = zedbar::Scanner::with_config(config);
        let result = scanner.scan(&mut zedbar_image);
        for symbol in result.symbols() {
            let text = symbol
                .data_string()
                .map(str::to_string)
                .unwrap_or_else(|| String::from_utf8_lossy(symbol.data()).to_string());
            if !text.trim().is_empty() {
                return Some(ScannedImageDecodeResult {
                    text,
                    format: symbol.symbol_type().to_string(),
                    attempt: attempt.to_string(),
                });
            }
        }
    }

    let mut prepared = rqrr::PreparedImage::prepare(image);
    for grid in prepared.detect_grids() {
        if let Ok((_meta, text)) = grid.decode() {
            if !text.trim().is_empty() {
                return Some(ScannedImageDecodeResult {
                    text,
                    format: "QR_CODE".to_string(),
                    attempt: attempt.to_string(),
                });
            }
        }
    }
    None
}

fn threshold_gray_image(image: &GrayImage, threshold: u8) -> GrayImage {
    let mut out = image.clone();
    for pixel in out.pixels_mut() {
        let value = if pixel[0] < threshold { 0 } else { 255 };
        *pixel = Luma([value]);
    }
    out
}

fn find_non_white_gray_bounds(image: &GrayImage, threshold: u8) -> Option<(u32, u32, u32, u32)> {
    let (width, height) = image.dimensions();
    let mut min_x = width;
    let mut min_y = height;
    let mut max_x = 0;
    let mut max_y = 0;
    let mut found = false;

    for y in 0..height {
        for x in 0..width {
            if image.get_pixel(x, y)[0] < threshold {
                found = true;
                min_x = min_x.min(x);
                min_y = min_y.min(y);
                max_x = max_x.max(x);
                max_y = max_y.max(y);
            }
        }
    }

    if found {
        Some((min_x, min_y, max_x - min_x + 1, max_y - min_y + 1))
    } else {
        None
    }
}

fn crop_gray_with_padding(
    image: &GrayImage,
    rect: (u32, u32, u32, u32),
    padding: u32,
) -> GrayImage {
    let (width, height) = image.dimensions();
    let x = rect.0.saturating_sub(padding);
    let y = rect.1.saturating_sub(padding);
    let right = (rect.0 + rect.2 + padding).min(width);
    let bottom = (rect.1 + rect.3 + padding).min(height);
    imageops::crop_imm(
        image,
        x,
        y,
        right.saturating_sub(x).max(1),
        bottom.saturating_sub(y).max(1),
    )
    .to_image()
}

fn upper_middle_gray_crop(image: &GrayImage) -> GrayImage {
    let (width, height) = image.dimensions();
    let x = ((width as f32) * 0.20).round() as u32;
    let y = ((height as f32) * 0.10).round() as u32;
    let crop_width = ((width as f32) * 0.60).round() as u32;
    let crop_height = ((height as f32) * 0.45).round() as u32;
    imageops::crop_imm(
        image,
        x.min(width.saturating_sub(1)),
        y.min(height.saturating_sub(1)),
        crop_width.min(width.saturating_sub(x)).max(1),
        crop_height.min(height.saturating_sub(y)).max(1),
    )
    .to_image()
}

fn scaled_gray(image: &GrayImage, scale: u32) -> GrayImage {
    imageops::resize(
        image,
        image.width().saturating_mul(scale).max(1),
        image.height().saturating_mul(scale).max(1),
        imageops::FilterType::Nearest,
    )
}

#[tauri::command]
fn decode_scanned_image_file(image_path: String) -> Result<ScannedImageDecodeResult, String> {
    let bytes = std::fs::read(&image_path)
        .map_err(|e| format!("Could not read scanned image for native decoding: {}", e))?;
    let dynamic = image::load_from_memory(&bytes)
        .map_err(|e| format!("Could not load scanned image for native decoding: {}", e))?;
    let gray = dynamic.to_luma8();

    let mut attempts: Vec<(String, GrayImage)> = vec![
        ("Native original".to_string(), gray.clone()),
        ("Native grayscale".to_string(), gray.clone()),
        (
            "Native threshold".to_string(),
            threshold_gray_image(&gray, 210),
        ),
        (
            "Native rotated original".to_string(),
            imageops::rotate180(&gray),
        ),
    ];

    if let Some(bounds) = find_non_white_gray_bounds(&gray, 245) {
        let padded =
            crop_gray_with_padding(&gray, bounds, (gray.width().min(gray.height()) / 28).max(8));
        attempts.push(("Native content crop".to_string(), padded.clone()));
        attempts.push((
            "Native content crop threshold".to_string(),
            threshold_gray_image(&padded, 210),
        ));
        attempts.push((
            "Native content crop rotated".to_string(),
            imageops::rotate180(&padded),
        ));
        attempts.push((
            "Native scaled content crop".to_string(),
            scaled_gray(&padded, 2),
        ));
    }

    let upper = upper_middle_gray_crop(&gray);
    attempts.push(("Native upper-middle crop".to_string(), upper.clone()));
    attempts.push((
        "Native upper-middle threshold".to_string(),
        threshold_gray_image(&upper, 210),
    ));
    attempts.push((
        "Native upper-middle rotated".to_string(),
        imageops::rotate180(&upper),
    ));
    attempts.push(("Native scaled crop".to_string(), scaled_gray(&upper, 2)));
    attempts.push(("Native scaled crop 3x".to_string(), scaled_gray(&upper, 3)));

    for (label, attempt_image) in attempts {
        if let Some(result) = decode_qr_from_gray_image(attempt_image, &label) {
            return Ok(result);
        }
    }

    Err("No QR or barcode was found after native decode attempts.".to_string())
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
struct ScannerDevice {
    id: String,
    name: String,
    driver: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
struct ScanOptions {
    device_id: String,
    driver: Option<String>,
    source: Option<String>,
    resolution: Option<u32>,
    color_mode: Option<String>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init());

    #[cfg(any(target_os = "android", target_os = "ios"))]
    let builder = builder.plugin(tauri_plugin_barcode_scanner::init());

    builder
        .invoke_handler(tauri::generate_handler![
            generate_ultra_qr,
            save_to_device,
            save_to_path,
            save_svg_to_path,
            generate_ultra_qr_svg,
            encrypt_qr_payload,
            decrypt_qr_payload,
            save_batch_as_zip,
            open_external_link,
            open_last_saved_image,
            share_last_saved_image,
            print_current_image,
            ai_magic,
            list_scanner_devices,
            scan_from_device,
            copy_scanned_image,
            read_scanned_image_data_url,
            decode_scanned_image_file,
            dynamic_qr_http_proxy
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
