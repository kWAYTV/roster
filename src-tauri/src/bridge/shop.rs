use serde::Serialize;
use tauri::AppHandle;

use super::run_blocking;
use crate::intake::Imported;
use crate::shop::{self, Product};

const MAX_QUANTITY: u32 = 10;

#[derive(Serialize)]
pub struct Storefront {
    has_key: bool,
    balance_cents: u64,
    products: Vec<Product>,
}

/// What the buy dialog shows. Without a saved key there is nothing to list.
#[tauri::command]
pub async fn shop_storefront() -> Result<Storefront, String> {
    run_blocking(|| {
        let Some(key) = shop::saved_key() else {
            return Ok(Storefront {
                has_key: false,
                balance_cents: 0,
                products: Vec::new(),
            });
        };
        Ok(Storefront {
            has_key: true,
            balance_cents: shop::balance(&key)?,
            products: shop::products(&key)?,
        })
    })
    .await
}

/// Check the key against nfa.pub, then keep it.
#[tauri::command]
pub async fn save_shop_key(key: String) -> Result<(), String> {
    run_blocking(move || {
        let key = key.trim().to_string();
        if key.is_empty() {
            return Err("Paste an API key.".into());
        }
        shop::balance(&key)?;
        shop::save_key(&key)
    })
    .await
}

#[tauri::command]
pub fn forget_shop_key() -> Result<(), String> {
    shop::forget_key()
}

/// Buy accounts and import them without signing in.
#[tauri::command]
pub async fn buy_accounts(
    app: AppHandle,
    kind: String,
    quantity: u32,
    order_key: String,
) -> Result<Imported, String> {
    run_blocking(move || {
        if !(1..=MAX_QUANTITY).contains(&quantity) {
            return Err(format!(
                "Buy between 1 and {MAX_QUANTITY} accounts at a time."
            ));
        }
        let key = shop::saved_key().ok_or("Add your nfa.pub API key first.")?;
        let order = shop::buy(&key, &kind, quantity, &order_key)?;
        crate::log::append(format!(
            "nfa.pub order {} delivered {} account(s), charged {}",
            order.id,
            order.accounts.len(),
            euros(order.charged_cents)
        ));
        if order.accounts.is_empty() {
            return Err(format!(
                "nfa.pub delivered no accounts (order {}).",
                order.id
            ));
        }
        // Keep a copy on disk first, so a failed import never loses a paid account.
        let receipt = save_receipt(&order.id, &order.accounts);
        let count = order.accounts.len();
        let imported =
            super::intake::import_and_refresh(&app, &order.accounts.join("\n"), true);
        match imported {
            Ok(imported) => Ok(Imported {
                message: bought(count, order.charged_cents),
                steamids: imported.steamids,
            }),
            Err(error) => Err(match receipt {
                Ok(path) => format!(
                    "Bought {count}, but the import failed: {error}. The accounts are saved in {}",
                    path.display()
                ),
                Err(_) => format!("Bought {count}, but the import failed: {error}"),
            }),
        }
    })
    .await
}

fn bought(count: usize, charged_cents: u64) -> String {
    match count {
        1 => format!("Bought 1 account for {}", euros(charged_cents)),
        _ => format!("Bought {count} accounts for {}", euros(charged_cents)),
    }
}

fn save_receipt(order: &str, lines: &[String]) -> std::io::Result<std::path::PathBuf> {
    let dir = crate::app_data::dir().join("orders");
    std::fs::create_dir_all(&dir)?;
    let name: String = order
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
        .collect();
    let path = dir.join(format!(
        "{}.txt",
        if name.is_empty() { "order" } else { &name }
    ));
    std::fs::write(&path, lines.join("\n"))?;
    Ok(path)
}

fn euros(cents: u64) -> String {
    format!("€{}.{:02}", cents / 100, cents % 100)
}

#[cfg(test)]
mod tests {
    use super::euros;

    #[test]
    fn formats_euros() {
        assert_eq!(euros(450), "€4.50");
        assert_eq!(euros(5), "€0.05");
    }
}
