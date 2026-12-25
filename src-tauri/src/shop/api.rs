//! nfa.pub's account shop API (documented at nfa.pub/docs).

use std::time::Duration;

use serde::Serialize;

const BASE: &str = "https://www.nfa.pub/api/v1";
const READ_TIMEOUT: Duration = Duration::from_secs(20);
// A purchase can wait on a supplier; a timed-out buy is replayed with the same key.
const BUY_TIMEOUT: Duration = Duration::from_secs(180);
const CS2: &str = "CS2";

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Product {
    /// Value for the buy call's `type`.
    pub kind: String,
    pub name: String,
    pub price_cents: u64,
    pub available: Option<u64>,
}

/// CS2 products the key can buy, cheapest first.
pub fn products(key: &str) -> Result<Vec<Product>, String> {
    let body = call(get("/products").query("result", "json"), key, READ_TIMEOUT)?;
    Ok(parse_products(&body))
}

fn parse_products(body: &serde_json::Value) -> Vec<Product> {
    let mut products: Vec<Product> = body["products"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|item| item["game"] == CS2 && item["inStock"] != false)
        .filter_map(|item| {
            Some(Product {
                kind: item["buy"]["type"].as_str()?.to_string(),
                name: item["name"].as_str()?.to_string(),
                price_cents: item["priceCents"].as_u64()?,
                available: item["available"].as_u64(),
            })
        })
        .collect();
    products.sort_by_key(|product| product.price_cents);
    products
}

/// Balance the key can spend, in euro cents.
pub fn balance(key: &str) -> Result<u64, String> {
    let body = call(get("/balance").query("result", "json"), key, READ_TIMEOUT)?;
    body["balance_cents"]
        .as_u64()
        .ok_or_else(|| "nfa.pub sent an unexpected answer.".to_string())
}

pub struct Order {
    pub id: String,
    pub accounts: Vec<String>,
    pub charged_cents: u64,
}

/// Buy `quantity` accounts. Calls with the same `order_key` never charge twice.
pub fn buy(key: &str, kind: &str, quantity: u32, order_key: &str) -> Result<Order, String> {
    let response = ureq::post(format!("{BASE}/cs2"))
        .query("type", kind)
        .query("quantity", quantity.to_string())
        .query("result", "json")
        .config()
        .timeout_global(Some(BUY_TIMEOUT))
        .http_status_as_error(false)
        .build()
        .header("X-API-Key", key.trim())
        .header("Accept", "application/json")
        .header("Idempotency-Key", order_key)
        .send_empty();
    let body = finish(response)?;
    let accounts: Vec<String> = body["accounts"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|line| line.as_str().map(str::to_string))
        .collect();
    let charged = body["charged_eur"].as_f64().unwrap_or(0.0);
    Ok(Order {
        id: body["order_id"].as_str().unwrap_or_default().to_string(),
        accounts,
        charged_cents: (charged * 100.0).round() as u64,
    })
}

fn get(path: &str) -> ureq::RequestBuilder<ureq::typestate::WithoutBody> {
    ureq::get(format!("{BASE}{path}"))
}

fn call(
    request: ureq::RequestBuilder<ureq::typestate::WithoutBody>,
    key: &str,
    timeout: Duration,
) -> Result<serde_json::Value, String> {
    let response = request
        .config()
        .timeout_global(Some(timeout))
        .http_status_as_error(false)
        .build()
        .header("X-API-Key", key.trim())
        .header("Accept", "application/json")
        .call();
    finish(response)
}

fn finish(
    response: Result<ureq::http::Response<ureq::Body>, ureq::Error>,
) -> Result<serde_json::Value, String> {
    let response = response.map_err(|e| format!("Could not reach nfa.pub: {e}"))?;
    let status = response.status().as_u16();
    let code = response
        .headers()
        .get("X-Error-Code")
        .and_then(|value| value.to_str().ok())
        .map(str::to_string);
    let text = response
        .into_body()
        .read_to_string()
        .map_err(|e| format!("Could not read nfa.pub's answer: {e}"))?;
    let body: serde_json::Value = serde_json::from_str(&text).unwrap_or(serde_json::Value::Null);
    if (200..300).contains(&status) && body["ok"] != false {
        return Ok(body);
    }
    Err(describe_error(status, code.as_deref(), &body))
}

fn describe_error(status: u16, code: Option<&str>, body: &serde_json::Value) -> String {
    let code = code.or_else(|| body["code"].as_str());
    match code {
        Some("E1001") => return "nfa.pub didn't accept this API key.".into(),
        Some("E1401") => return "Not enough nfa.pub balance.".into(),
        Some("E1701") => return "This API key is read-only. Use a full key to buy.".into(),
        _ => {}
    }
    if let Some(sentence) = body["error"].as_str().filter(|text| !text.is_empty()) {
        return sentence.to_string();
    }
    match (status, code) {
        (429, _) => "nfa.pub is rate limiting. Try again in a minute.".into(),
        (_, Some(code)) => format!("nfa.pub refused the request ({code})."),
        _ => format!("nfa.pub answered with HTTP {status}."),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn keeps_buyable_cs2_products_by_price() {
        let body = json!({"ok": true, "products": [
            {"id": "premier-ready", "name": "Premier", "game": "CS2", "priceCents": 450,
             "available": 12, "inStock": true, "buy": {"type": "premier"}},
            {"id": "prime-ready", "name": "Prime", "game": "CS2", "priceCents": 300,
             "available": null, "inStock": true, "buy": {"type": "prime"}},
            {"id": "rust-1", "name": "Rust", "game": "Rust", "priceCents": 100,
             "inStock": true, "buy": {"type": "1-99"}},
            {"id": "gone", "name": "Gone", "game": "CS2", "priceCents": 100,
             "inStock": false, "buy": {"type": "gone"}},
            {"id": "manual", "name": "Manual", "game": "CS2", "priceCents": 100, "inStock": true}
        ]});
        let products = parse_products(&body);
        let kinds: Vec<&str> = products.iter().map(|p| p.kind.as_str()).collect();
        assert_eq!(kinds, vec!["prime", "premier"]);
        assert_eq!(products[0].available, None);
        assert_eq!(products[1].available, Some(12));
    }

    #[test]
    fn explains_known_errors() {
        let body = json!({"ok": false, "code": "E1401", "error": "Insufficient balance."});
        assert_eq!(
            describe_error(402, None, &body),
            "Not enough nfa.pub balance."
        );
        let body = json!({"ok": false, "code": "E1501", "error": "Out of stock."});
        assert_eq!(describe_error(409, Some("E1501"), &body), "Out of stock.");
        assert!(describe_error(429, None, &json!(null)).contains("rate limiting"));
    }
}
