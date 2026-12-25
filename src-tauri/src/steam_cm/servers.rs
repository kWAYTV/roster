use std::time::Duration;

use super::error::CmError;

const DIRECTORY: &str = "https://api.steampowered.com/ISteamDirectory/GetCMListForConnect/v1/?cellid=0&cmtype=websockets";
const TIMEOUT: Duration = Duration::from_secs(8);

/// WebSocket CM endpoints (`host:port`), least loaded first.
pub fn websocket_endpoints() -> Result<Vec<String>, CmError> {
    let body = ureq::get(DIRECTORY)
        .config()
        .timeout_global(Some(TIMEOUT))
        .build()
        .call()
        .map_err(|e| CmError::Network(format!("Steam server list: {e}")))?
        .body_mut()
        .read_to_string()
        .map_err(|e| CmError::Network(format!("Steam server list: {e}")))?;
    let endpoints = parse(&body);
    if endpoints.is_empty() {
        return Err(CmError::Network("Steam listed no servers.".into()));
    }
    Ok(endpoints)
}

fn parse(body: &str) -> Vec<String> {
    let Ok(json) = serde_json::from_str::<serde_json::Value>(body) else {
        return Vec::new();
    };
    let Some(list) = json["response"]["serverlist"].as_array() else {
        return Vec::new();
    };
    let mut servers: Vec<(f64, String)> = list
        .iter()
        .filter(|server| server["type"] == "websockets" && server["realm"] == "steamglobal")
        .filter_map(|server| {
            let endpoint = server["endpoint"].as_str()?.to_string();
            let load = server["wtd_load"].as_f64().unwrap_or(f64::MAX);
            Some((load, endpoint))
        })
        .collect();
    servers.sort_by(|a, b| a.0.total_cmp(&b.0));
    servers.into_iter().map(|(_, endpoint)| endpoint).collect()
}

#[cfg(test)]
mod tests {
    use super::parse;

    #[test]
    fn keeps_global_websockets_by_load() {
        let body = r#"{"response":{"serverlist":[
            {"endpoint":"b:443","type":"websockets","realm":"steamglobal","wtd_load":50.0},
            {"endpoint":"c:27017","type":"netfilter","realm":"steamglobal","wtd_load":1.0},
            {"endpoint":"a:443","type":"websockets","realm":"steamglobal","wtd_load":10.0},
            {"endpoint":"d:443","type":"websockets","realm":"steamchina","wtd_load":1.0}
        ]}}"#;
        assert_eq!(parse(body), vec!["a:443", "b:443"]);
    }
}
